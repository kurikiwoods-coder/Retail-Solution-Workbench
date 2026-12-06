import { currentLocale, type Locale } from './i18n'
import { withWriteActivity } from './write-activity'
import { forgetPendingWrite, lockWrite, pendingWrites, persistentWrites, rememberPendingWrite, writeFingerprint } from './write-operation-storage'

export interface DirectoryRecord {
  id: string
  name: string
  status: 'ACTIVE' | 'ARCHIVED'
  revision: number
  created_at: string
  updated_at: string
}

export interface ProjectDetails {
  name: string
  customer_id: string | null
  scope: string
  exclusions: string
  store_count: number | null
  systems: string
  assumptions: string
}

export interface Project extends DirectoryRecord, ProjectDetails {}

export interface StakeholderDetails {
  name: string
  role: string
  notes: string
}

export interface Stakeholder extends DirectoryRecord, StakeholderDetails {
  project_id: string
}

export type ApiErrorKind = 'timeout' | 'cancelled' | 'network' | 'client' | 'server' | 'response' | 'write-pending' | 'write-uncertain' | 'write-storage'

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly kind: ApiErrorKind = status >= 500 ? 'server' : 'client',
    readonly writeOutcomeUnknown = false,
    readonly code?: string,
  ) {
    super(status ? `HTTP ${status}` : kind)
    this.name = 'ApiError'
  }
}

export const customersPath = '/customers'
export const projectsPath = '/projects'
export const projectPath = (id: string) => `${projectsPath}/${encodeURIComponent(id)}`
export const stakeholdersPath = (projectId: string) => `${projectPath(projectId)}/stakeholders`
export const recordPath = (collection: string, id: string) => `${collection}/${encodeURIComponent(id)}`

interface RequestControl {
  headers?: HeadersInit
  signal?: AbortSignal
  timeoutMs?: number
}

function requestTimeout(path: string, writing: boolean) {
  if (!writing) return 10_000
  if (/^\/projects\/[^/]+\/(knowledge\/(runs|documents)(\/|$)|exports(\/|$)|solutions\/proposals(\/|$)|traceability\/exports$)/.test(path)) {
    return 60_000
  }
  return 15_000
}

async function request<T>(path: string, { signal, timeoutMs, ...options }: RequestInit & RequestControl): Promise<T> {
  if (signal?.aborted) throw new ApiError(0, 'cancelled')
  const headers = new Headers(options.headers)
  if (!headers.has('Accept-Language')) headers.set('Accept-Language', currentLocale())
  const writing = options.method === 'POST' || options.method === 'PATCH'
  const controller = new AbortController()
  let abortKind: 'cancelled' | 'timeout' | undefined
  function abort(kind: 'cancelled' | 'timeout') {
    if (abortKind) return
    abortKind = kind
    controller.abort()
  }
  const cancel = () => abort('cancelled')
  signal?.addEventListener('abort', cancel, { once: true })
  const timer = setTimeout(() => abort('timeout'), timeoutMs ?? requestTimeout(path, writing))
  try {
    const response = await fetch(`/api/v1${path}`, { ...options, headers, signal: controller.signal })
    controller.signal.throwIfAborted()
    if (!response.ok) {
      if (writing && response.status === 409) {
        let code: string | undefined
        try {
          const conflict = await response.json()
          if (typeof conflict?.error?.code === 'string' && typeof conflict.error.message === 'string') {
            code = conflict.error.code
          }
        } catch {
          controller.signal.throwIfAborted()
        }
        controller.signal.throwIfAborted()
        const identified = headers.has('Write-Operation-ID') || headers.has('Project-Create-ID')
        const uncertain = code?.startsWith('operation_') || (identified && !code)
        throw new ApiError(409, uncertain ? 'write-uncertain' : 'client', uncertain, code)
      }
      void response.body?.cancel().catch(() => {})
      const kind = response.status >= 500 ? 'server' : response.status >= 400 ? 'client' : 'response'
      throw new ApiError(response.status, kind, writing && kind !== 'client')
    }
    const body = await response.text()
    controller.signal.throwIfAborted()
    try {
      return JSON.parse(body) as T
    } catch {
      throw new ApiError(response.status, 'response', writing)
    }
  } catch (error) {
    if (error instanceof ApiError) throw error
    throw new ApiError(0, abortKind ?? 'network', writing)
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', cancel)
  }
}

export async function listRecords<T>(path: string, signal: AbortSignal, includeArchived?: boolean, timeoutMs?: number): Promise<T[]> {
  const records: T[] = []
  const limit = 100
  for (let offset = 0; ; offset += limit) {
    const params = new URLSearchParams({ limit: String(limit), offset: String(offset) })
    if (includeArchived !== undefined) params.set('include_archived', String(includeArchived))
    const page = await request<T[]>(`${path}?${params}`, { signal, timeoutMs })
    records.push(...page)
    if (page.length < limit) return records
  }
}

export function getRecord<T>(path: string, signal: AbortSignal, timeoutMs?: number) {
  return request<T>(path, { signal, timeoutMs })
}

const writeAttempts = new Map<string, 'pending' | 'uncertain'>()

interface WriteReceipt {
  state: 'committed' | 'pending'
  resource_id: string | null
  revision: number | null
}

export async function checkWriteReceipt(id: string, signal?: AbortSignal): Promise<WriteReceipt | null> {
  try {
    const receipt = await request<WriteReceipt>(`/write-operations/${encodeURIComponent(id)}`, { signal })
    if (!receipt || (receipt.state !== 'committed' && receipt.state !== 'pending')
      || (receipt.resource_id !== null && typeof receipt.resource_id !== 'string')
      || (receipt.revision !== null && !Number.isInteger(receipt.revision))) throw new ApiError(200, 'response')
    return receipt
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null
    throw error
  }
}

const writePending = (): never => { throw new ApiError(0, 'write-pending') }
const writeUncertain = (): never => { throw new ApiError(0, 'write-uncertain', true) }

function assertNotCancelled(signal?: AbortSignal) {
  if (signal?.aborted) throw new ApiError(0, 'cancelled')
}

export function isProviderWrite(path: string, method: string) {
  return method === 'POST' && /^\/projects\/[^/]+\/knowledge\/runs$/.test(path)
}

function tryClearWrite(clear: () => void) {
  try {
    clear()
  } catch {}
}

async function dispatchPersistentWrite<T>(path: string, method: 'POST' | 'PATCH', payload: string, headers: Headers, control?: RequestControl) {
  try {
    const fingerprint = await writeFingerprint('', payload)
    const scope = JSON.stringify([method, path, fingerprint])
    return await lockWrite(scope, async () => {
      assertNotCancelled(control?.signal)
      const matching = pendingWrites().filter((operation) => operation.method === method && operation.path === path)
      let previous
      for (const operation of matching) {
        if (operation.digest === await writeFingerprint(operation.id, payload)) {
          previous = operation
          break
        }
      }
      if (previous) {
        let receipt
        try {
          receipt = await checkWriteReceipt(previous.id, control?.signal)
        } catch {
          return writeUncertain()
        }
        if (receipt || isProviderWrite(path, method)) return writeUncertain()
      }
      assertNotCancelled(control?.signal)
      const id = previous?.id ?? crypto.randomUUID()
      const locale = previous?.locale ?? headers.get('Accept-Language') ?? currentLocale()
      const digest = previous?.digest ?? await writeFingerprint(id, payload)
      assertNotCancelled(control?.signal)
      rememberPendingWrite({ id, method, path, digest, locale })
      headers.set('Accept-Language', locale)
      headers.set('Write-Operation-ID', id)
      try {
        const result = await request<T>(path, { ...control, method, headers, body: payload })
        tryClearWrite(() => forgetPendingWrite(id))
        return result
      } catch (error) {
        if (error instanceof ApiError && !error.writeOutcomeUnknown) tryClearWrite(() => forgetPendingWrite(id))
        throw error
      }
    }, writePending)
  } catch (error) {
    if (!(error instanceof ApiError)) throw new ApiError(0, 'write-storage')
    throw error
  }
}

async function dispatchLocalWrite<T>(path: string, method: 'POST' | 'PATCH', payload: string, headers: Headers, control?: RequestControl) {
  const digest = await writeFingerprint('', payload)
  assertNotCancelled(control?.signal)
  const key = JSON.stringify([method, path, digest])
  const previous = writeAttempts.get(key)
  if (previous === 'pending') throw new ApiError(0, 'write-pending')
  if (previous === 'uncertain') throw new ApiError(0, 'write-uncertain', true)
  writeAttempts.set(key, 'pending')
  try {
    const result = await request<T>(path, { ...control, method, headers, body: payload })
    writeAttempts.delete(key)
    return result
  } catch (error) {
    if (error instanceof ApiError && error.writeOutcomeUnknown) writeAttempts.set(key, 'uncertain')
    else writeAttempts.delete(key)
    throw error
  }
}

export function writeRecord<T>(path: string, method: 'POST' | 'PATCH', body: object, locale?: Locale, control?: RequestControl) {
  return withWriteActivity(async () => {
    assertNotCancelled(control?.signal)
    const payload = JSON.stringify(body)
    const headers = new Headers(control?.headers)
    headers.set('Content-Type', 'application/json')
    if (locale) headers.set('Accept-Language', locale)
    return persistentWrites()
      ? dispatchPersistentWrite<T>(path, method, payload, headers, control)
      : dispatchLocalWrite<T>(path, method, payload, headers, control)
  })
}

export function listProjects(signal: AbortSignal, includeArchived = false) {
  return listRecords<Project>(projectsPath, signal, includeArchived)
}

const projectCreationKey = 'retail-workbench.pending-project-creation'
interface ProjectCreation {
  id: string
  digest: string
}

let rememberedProject: ProjectCreation | null = null

function pendingProject() {
  if (!persistentWrites()) return rememberedProject
  try {
    const saved = localStorage.getItem(projectCreationKey) ?? sessionStorage.getItem(projectCreationKey)
    if (saved && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.[a-f0-9]{64}$/.test(saved)) {
      const [id, digest] = saved.split('.')
      return { id, digest }
    }
  } catch {
    return rememberedProject
  }
  return null
}

export function pendingProjectCreation() {
  return pendingProject()?.id
}

function rememberProjectCreation(attempt: ProjectCreation | null) {
  rememberedProject = attempt
  if (!persistentWrites()) return
  if (attempt) localStorage.setItem(projectCreationKey, `${attempt.id}.${attempt.digest}`)
  else localStorage.removeItem(projectCreationKey)
  tryClearWrite(() => sessionStorage.removeItem(projectCreationKey))
}

async function dispatchProjectCreation(name: string, creationId: string, reconcile: boolean) {
  const previous = pendingProject()
  if (!reconcile && previous) throw new ApiError(0, 'write-uncertain', true)
  const id = previous?.id ?? creationId
  if (reconcile) {
    try {
      const project = await request<Project>(projectPath(id), {})
      tryClearWrite(() => rememberProjectCreation(null))
      return project
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 404) {
        throw new ApiError(0, 'write-uncertain', true)
      }
      if (!previous || !name || await writeFingerprint(id, name) !== previous.digest) {
        throw new ApiError(422, 'client', true)
      }
    }
  }
  if (!reconcile) {
    const digest = await writeFingerprint(id, name)
    if (pendingProject()) throw new ApiError(0, 'write-uncertain', true)
    rememberProjectCreation({ id, digest })
  }
  try {
    const project = await request<Project>(projectsPath, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Project-Create-ID': id },
      body: JSON.stringify({ name }),
    })
    tryClearWrite(() => rememberProjectCreation(null))
    return project
  } catch (error) {
    if (error instanceof ApiError && !error.writeOutcomeUnknown) tryClearWrite(() => rememberProjectCreation(null))
    throw error
  }
}

export function createProject(name: string, creationId: string, reconcile = false) {
  return withWriteActivity(async () => {
    const run = () => dispatchProjectCreation(name, creationId, reconcile)
    if (!persistentWrites()) return run()
    try {
      return await lockWrite(projectCreationKey, run, writePending)
    } catch (error) {
      if (!(error instanceof ApiError)) throw new ApiError(0, 'write-storage')
      throw error
    }
  })
}

export const scenariosPath = (projectId: string) => `${projectPath(projectId)}/scenarios`
export const exportsPath = (projectId: string) => `${projectPath(projectId)}/exports`
