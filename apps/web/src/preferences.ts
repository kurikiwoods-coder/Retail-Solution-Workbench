export function readPreference(key: string) {
  try {
    return localStorage.getItem(`retail-workbench.${key}`) ?? ''
  } catch {
    return ''
  }
}

export function writePreference(key: string, value: string) {
  try {
    localStorage.setItem(`retail-workbench.${key}`, value)
  } catch {
    return
  }
}
