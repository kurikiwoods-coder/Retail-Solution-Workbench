let activeWrites = 0
const listeners = new Set<() => void>()

export function hasWriteActivity() {
  return activeWrites > 0
}

export function subscribeToWriteActivity(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export async function withWriteActivity<T>(run: () => Promise<T>): Promise<T> {
  activeWrites++
  if (activeWrites === 1) listeners.forEach((listener) => listener())
  try {
    return await run()
  } finally {
    activeWrites--
    if (!activeWrites) listeners.forEach((listener) => listener())
  }
}
