import assert from 'node:assert/strict'
import { getEventListeners, once } from 'node:events'
import { createServer as createHttpServer } from 'node:http'
import { createRequire } from 'node:module'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { request as directRequest, withInstance } from './m02-runtime.mjs'

const app = new URL('../../apps/web/', import.meta.url)
const requireFromApp = createRequire(new URL('package.json', app))
const { createServer } = await import(pathToFileURL(requireFromApp.resolve('vite')).href)
const vite = await createServer({
  root: fileURLToPath(app),
  server: { middlewareMode: true, watch: null, ws: false },
  appType: 'custom',
})
const { ApiError, getRecord, listRecords, writeRecord } = await vite.ssrLoadModule('/src/api.ts')
const { readErrorKey, writeErrorKey } = await vite.ssrLoadModule('/src/request-errors.ts')
const { translations } = await vite.ssrLoadModule('/src/i18n.ts')
await vite.close()

globalThis.document = { documentElement: { lang: 'zh-CN' } }
const nativeFetch = globalThis.fetch
const python = process.argv[2]
const signalFor = () => new AbortController().signal

function expectError(request, kind, { status = 0, uncertain = false, message } = {}) {
  return assert.rejects(request, error => {
    assert(error instanceof ApiError)
    assert.equal(error.kind, kind)
    assert.equal(error.status, status)
    assert.equal(error.writeOutcomeUnknown, uncertain)
    if (message) assert.equal(writeErrorKey(error), message)
    return true
  })
}

async function withHttp(handler, run) {
  const server = createHttpServer(handler).listen(0, '127.0.0.1')
  await once(server, 'listening')
  const origin = `http://127.0.0.1:${server.address().port}`
  try {
    await run(origin)
  } finally {
    const closed = once(server, 'close')
    server.close()
    server.closeAllConnections()
    await closed
  }
}

test('GET times out before headers and during body, then manual retry succeeds', async ({ mock }) => {
  let bodyResponseStarted = false
  let bodyAttempt = 0
  await withHttp((request, response) => {
    if (request.url.endsWith('/silent')) return
    response.setHeader('Content-Type', 'application/json')
    if (bodyAttempt++ === 0) {
      response.write('{"pending":')
      bodyResponseStarted = true
      return
    }
    response.end('{"pending":false}')
  }, async origin => {
    mock.method(globalThis, 'fetch', (url, options) => nativeFetch(new URL(url, origin), options))
    await expectError(getRecord('/silent', signalFor(), 150), 'timeout')
    const signal = signalFor()
    await expectError(getRecord('/body', signal, 250), 'timeout')
    assert(bodyResponseStarted)
    assert.equal(getEventListeners(signal, 'abort').length, 0)
    assert.deepEqual(await getRecord('/body', signal, 1_000), { pending: false })
    assert.equal(bodyAttempt, 2)
  })
})

test('caller cancellation during body wins over timeout and sends a single abort', async ({ mock }) => {
  const caller = new AbortController()
  let fetchSignal
  let abortEvents = 0
  let sends = 0
  await withHttp((request, response) => {
    response.setHeader('Content-Type', 'application/json')
    response.write('{"active":')
  }, async origin => {
    mock.method(globalThis, 'fetch', async (url, options) => {
      sends++
      fetchSignal = options.signal
      fetchSignal.addEventListener('abort', () => abortEvents++)
      const response = await nativeFetch(new URL(url, origin), options)
      return {
        ok: response.ok,
        async text() {
          const body = response.text()
          caller.abort()
          return body
        },
      }
    })
    await expectError(getRecord('/cancel', caller.signal, 250), 'cancelled')
    await delay(260)
    assert(fetchSignal.aborted)
    assert.equal(abortEvents, 1)
    assert.equal(getEventListeners(caller.signal, 'abort').length, 0)
    await expectError(getRecord('/cancelled-before-send', caller.signal), 'cancelled')
    await expectError(writeRecord('/cancelled-before-send', 'POST', {}, undefined, { signal: caller.signal }), 'cancelled')
    assert.equal(sends, 1)
  })
})

test('body disconnect and malformed or truncated JSON report distinct outcomes', async ({ mock }) => {
  await withHttp((request, response) => {
    response.setHeader('Content-Type', 'application/json')
    if (request.url.endsWith('/disconnect')) {
      response.write('{"value":')
      setTimeout(() => response.destroy(), 30)
    } else {
      response.end(request.url.endsWith('/malformed') ? 'invalid' : '{"value":')
    }
  }, async origin => {
    mock.method(globalThis, 'fetch', (url, options) => nativeFetch(new URL(url, origin), options))
    await expectError(getRecord('/disconnect', signalFor(), 1_000), 'network')
    await expectError(getRecord('/malformed', signalFor(), 1_000), 'response', { status: 200 })
    await expectError(writeRecord('/truncated', 'POST', {}), 'response', {
      status: 200, uncertain: true, message: 'recordWriteUncertain',
    })
    await expectError(writeRecord('/truncated', 'POST', {}), 'write-uncertain', { uncertain: true })
  })
})

test('successful large body just before its deadline removes timer and caller listener', async ({ mock }) => {
  const caller = new AbortController()
  const value = 'x'.repeat(2 * 1024 * 1024)
  let transportSignal
  mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/v1/large')
    transportSignal = options.signal
    const text = JSON.stringify({ value })
    return new Response(new ReadableStream({
      start(controller) {
        setTimeout(() => {
          controller.enqueue(new TextEncoder().encode(text))
          controller.close()
        }, 99)
      },
    }))
  })
  mock.timers.enable({ apis: ['setTimeout'] })
  const get = getRecord('/large', caller.signal, 100)
  await Promise.resolve()
  mock.timers.tick(99)
  assert.equal((await get).value.length, value.length)
  assert.equal(getEventListeners(caller.signal, 'abort').length, 0)
  caller.abort()
  mock.timers.tick(1)
  assert.equal(transportSignal.aborted, false)
})

test('HTTP classification preserves 4xx semantics, protects uncertain 5xx and supports recovery', async ({ mock }) => {
  const statuses = [409, 422, 404, 503, 503, 200]
  mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.headers.get('Accept-Language'), 'en-US')
    assert.equal(options.headers.get('Content-Type'), 'application/json')
    assert.equal(options.headers.get('X-Local-Test'), 'preserved')
    return Response.json({ ok: true }, { status: statuses.shift() })
  })
  const attempt = path => writeRecord(path, 'PATCH', { revision: 1 }, 'en-US', { headers: { 'X-Local-Test': 'preserved' } })
  const path = '/synthetic/record'
  await expectError(attempt(path), 'client', { status: 409, message: 'recordConflict' })
  await expectError(attempt(path), 'client', { status: 422, message: 'recordInvalid' })
  await expectError(attempt(path), 'client', { status: 404, message: 'recordUnavailable' })
  await expectError(attempt(path), 'server', { status: 503, uncertain: true, message: 'recordWriteUncertain' })
  await expectError(attempt(path), 'write-uncertain', { uncertain: true })
  await expectError(attempt('/synthetic/other'), 'server', { status: 503, uncertain: true })
  assert.deepEqual(await attempt('/synthetic/recovered'), { ok: true })
  assert.deepEqual(statuses, [])
})

test('blocks a repeated click during an outstanding POST and allows intentional consecutive creates', async ({ mock }) => {
  let sendCount = 0
  const started = Promise.withResolvers()
  const held = Promise.withResolvers()
  mock.method(globalThis, 'fetch', async () => {
    const id = ++sendCount
    if (id === 1) {
      started.resolve()
      await held.promise
    }
    return Response.json({ id }, { status: 201 })
  })
  const create = () => writeRecord('/synthetic/create', 'POST', { name: 'Duplicate names are allowed' })
  const first = create()
  await started.promise
  await expectError(create(), 'write-pending', { message: 'recordWritePending' })
  assert.equal(sendCount, 1)
  held.resolve()
  assert.deepEqual(await first, { id: 1 })
  assert.deepEqual(await create(), { id: 2 })
})

test('caller cancellation during fingerprinting prevents sending the write', async ({ mock }) => {
  const hashing = Promise.withResolvers()
  const caller = new AbortController()
  mock.method(globalThis.crypto.subtle, 'digest', () => hashing.promise)
  const transport = mock.method(globalThis, 'fetch', async () => Response.json({}))
  const write = writeRecord('/synthetic/hash', 'POST', { name: 'Hash before send' }, undefined, { signal: caller.signal })
  caller.abort()
  hashing.resolve(new ArrayBuffer(32))
  await expectError(write, 'cancelled', { message: 'recordWriteCancelled' })
  assert.equal(transport.mock.callCount(), 0)
})

test('normal and long-operation deadlines and clean pagination preserve request options', async ({ mock }) => {
  const original = globalThis.setTimeout
  const deadlines = []
  mock.method(globalThis, 'setTimeout', (callback, milliseconds, ...args) => {
    deadlines.push(milliseconds)
    return original(callback, milliseconds, ...args)
  })
  const calls = []
  mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push([url, options.method, options.headers.get('Accept-Language')])
    return Response.json([])
  })
  await listRecords('/projects', signalFor(), true)
  await writeRecord('/projects', 'POST', { name: 'Policy' })
  await writeRecord('/projects/synthetic/exports', 'POST', {})
  await writeRecord('/projects/synthetic/knowledge/runs', 'POST', {})
  await writeRecord('/projects/synthetic/solutions/proposals', 'POST', {}, 'en-US')
  await getRecord('/projects/synthetic', signalFor(), 900)
  assert.deepEqual(deadlines, [10000, 15000, 60000, 60000, 60000, 900])
  assert.deepEqual(calls[0], ['/api/v1/projects?limit=100&offset=0&include_archived=true', undefined, 'zh-CN'])
  assert.deepEqual(calls[4], ['/api/v1/projects/synthetic/solutions/proposals', 'POST', 'en-US'])
})

test('read failures select distinct English and Chinese messages', () => {
  const cases = [
    [new ApiError(0, 'timeout'), 'Request timed out. Check your connection and try again.', '请求超时，请检查网络后重试。'],
    [new ApiError(0, 'cancelled'), 'Request was cancelled.', '请求已取消。'],
    [new ApiError(0, 'network'), 'Network connection failed.', '网络连接失败。'],
    [new ApiError(503), 'The service is temporarily unavailable.', '服务暂时不可用。'],
    [new ApiError(422), 'Could not load the records. Try again.', '无法加载记录，请重试。'],
  ]
  for (const [error, english, chinese] of cases) {
    const key = readErrorKey(error)
    assert.equal(translations['en-US'][key], english)
    assert.equal(translations['zh-CN'][key], chinese)
  }
})

test('SQLite commit survives a dropped POST response and manual retry sends no second request', { skip: !python }, async ({ mock }) => {
  await withInstance(python, ({ withServer }) => withServer(async upstream => {
    const name = 'Synthetic post-commit response loss'
    let committed
    let sends = 0
    await withHttp(async (request, response) => {
      try {
        const chunks = []
        for await (const chunk of request) chunks.push(chunk)
        sends++
        const body = JSON.parse(Buffer.concat(chunks).toString())
        committed = await directRequest(upstream, '/projects', 201, 'POST', body)
        response.writeHead(201, { 'Content-Type': 'application/json' })
        response.write('{"id":')
      } catch (error) {
        response.destroy(error)
      }
    }, async proxy => {
      mock.method(globalThis, 'fetch', (url, options) => {
        const destination = options.method === 'POST' ? proxy : upstream
        return nativeFetch(new URL(url, destination), options)
      })
      const create = () => writeRecord('/projects', 'POST', { name }, undefined, { timeoutMs: 800 })
      await expectError(create(), 'timeout', { uncertain: true, message: 'recordWriteUncertain' })
      assert(committed?.id)
      assert.deepEqual(await getRecord('/projects/' + committed.id, signalFor()), committed)
      await expectError(create(), 'write-uncertain', { uncertain: true })
      const results = await listRecords('/projects', signalFor())
      assert.equal(results.filter(project => project.name === name).length, 1)
      assert.equal(sends, 1)
    })
  }))
})

test('persistent writes retain ambiguous 409 and never replay an absent provider receipt', async ({ mock }) => {
  const saved = new Map()
  let allowStorage = true
  let allowRemoval = true
  const storage = {
    get length() {
      if (!allowStorage) throw new DOMException('Unavailable', 'SecurityError')
      return saved.size
    },
    key: index => [...saved.keys()][index],
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, value),
    removeItem(key) {
      if (!allowRemoval) throw new DOMException('Unavailable', 'SecurityError')
      saved.delete(key)
    },
  }
  const replace = (target, key, value) => {
    const previous = Object.getOwnPropertyDescriptor(target, key)
    Object.defineProperty(target, key, { configurable: true, value })
    return () => previous ? Object.defineProperty(target, key, previous) : delete target[key]
  }
  const restore = [replace(globalThis, 'window', {}), replace(globalThis, 'localStorage', storage),
    replace(globalThis.navigator, 'locks', { request: async (_name, _options, run) => run({}) })]
  try {
    const sends = []
    const provider = '/projects/synthetic/knowledge/runs'
    const customer = '/customers'
    const fetch = mock.method(globalThis, 'fetch', async (url, options) => {
      if (url.endsWith(provider)) {
        sends.push(options.headers.get('Write-Operation-ID'))
        return new Response('incomplete conflict envelope', { status: 409 })
      }
      if (url.endsWith(customer)) return Response.json({ id: 'synthetic' }, { status: 201 })
      assert.match(url, /\/write-operations\//)
      return Response.json({ error: { code: 'not_found', message: 'No matching operation.' } }, { status: 404 })
    })
    const attempt = () => writeRecord(provider, 'POST', { mode: 'synthetic' })
    allowStorage = false
    await expectError(attempt(), 'write-storage', { message: 'recordWriteStorageFailed' })
    assert.equal(fetch.mock.callCount(), 0)
    allowStorage = true
    await expectError(attempt(), 'write-uncertain', { status: 409, uncertain: true })
    assert.equal(saved.size, 1)
    await expectError(attempt(), 'write-uncertain', { uncertain: true })
    assert.equal(sends.length, 1)
    assert.equal(fetch.mock.calls[1].arguments[0], '/api/v1/write-operations/' + sends[0])
    saved.set(`retail-workbench.write-operation.${crypto.randomUUID()}`, '{')
    allowRemoval = false
    assert.deepEqual(await writeRecord(customer, 'POST', { name: 'Synthetic storage cleanup' }), { id: 'synthetic' })
    assert.equal(saved.size, 3)
  } finally {
    restore.reverse().forEach(reset => reset())
  }
})
