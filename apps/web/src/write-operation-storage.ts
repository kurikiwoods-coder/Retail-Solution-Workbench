const prefix = 'retail-workbench.write-operation.'
const uuid = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i
const listeners = new Set<() => void>()

export interface PendingWrite {
  id: string
  method: string
  path: string
  digest: string
  locale: string
}

export function persistentWrites() {
  return typeof window !== 'undefined'
}

function notify() {
  listeners.forEach((listener) => listener())
}

export function subscribeToPendingWrites(listener: () => void) {
  const storageChanged = (event: StorageEvent) => {
    if (event.key === null || event.key.startsWith(prefix)) listener()
  }
  listeners.add(listener)
  window.addEventListener('storage', storageChanged)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', storageChanged)
  }
}

export function pendingWrites(): PendingWrite[] {
  const records: PendingWrite[] = []
  for (let index = 0; index < localStorage.length; index++) {
    const key = localStorage.key(index)
    if (!key?.startsWith(prefix)) continue
    const id = key.slice(prefix.length)
    const saved = localStorage.getItem(key)
    if (!saved || !uuid.test(id)) continue
    try {
      const record: Partial<PendingWrite> = JSON.parse(saved)
      if (record?.id === id && typeof record.path === 'string' && record.path.startsWith('/')
        && typeof record.locale === 'string' && typeof record.digest === 'string' && /^[\da-f]{64}$/i.test(record.digest)
        && (record.method === 'POST' || record.method === 'PATCH')) records.push(record as PendingWrite)
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error
    }
  }
  return records
}

export function rememberPendingWrite(operation: PendingWrite) {
  localStorage.setItem(prefix + operation.id, JSON.stringify(operation))
  notify()
}

export function forgetPendingWrite(id: string) {
  localStorage.removeItem(prefix + id)
  notify()
}

export function lockWrite<T>(scope: string, run: () => Promise<T>, busy: () => never): Promise<T> {
  return navigator.locks.request(prefix + scope, { ifAvailable: true }, (lock) => lock ? run() : busy())
}

export async function writeFingerprint(id: string, payload: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${id}\0${payload}`))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}
