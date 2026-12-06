import { createContext, useCallback, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { localeNames, resolveLocale, type Locale, type Messages } from './i18n'

type IsDirty = () => boolean

export function useUnsavedChanges() {
  const forms = useRef(new Set<IsDirty>())
  const pending = useRef<(() => void) | null>(null)
  const [confirming, setConfirming] = useState(false)
  const isDirty = useCallback(() => Array.from(forms.current).some((check) => check()), [])
  const beforeUnload = useCallback((event: BeforeUnloadEvent) => {
    if (isDirty()) {
      event.preventDefault()
      event.returnValue = true
    }
  }, [isDirty])
  const refresh = useCallback(() => {
    if (isDirty()) window.addEventListener('beforeunload', beforeUnload)
    else window.removeEventListener('beforeunload', beforeUnload)
  }, [beforeUnload, isDirty])

  useEffect(() => () => window.removeEventListener('beforeunload', beforeUnload), [beforeUnload])

  const register = useCallback((check: IsDirty) => {
    forms.current.add(check)
    return () => {
      forms.current.delete(check)
      refresh()
    }
  }, [refresh])

  const request = useCallback((action: () => void, check = isDirty) => {
    if (pending.current) return
    if (!check()) {
      action()
      return
    }
    pending.current = action
    setConfirming(true)
  }, [isDirty])

  function resolve(discard: boolean) {
    const action = pending.current
    pending.current = null
    setConfirming(false)
    if (discard) action?.()
  }

  return { register, refresh, request, isDirty, confirming, resolve }
}

const UnsavedChanges = createContext<(Pick<ReturnType<typeof useUnsavedChanges>, 'register' | 'refresh' | 'request'> & {
  locale: Locale
  setLocale: (locale: Locale) => void
}) | null>(null)

export function UnsavedChangesProvider({ children, guard, locale, setLocale, messages }: {
  children: ReactNode
  guard: ReturnType<typeof useUnsavedChanges>
  locale: Locale
  setLocale: (locale: Locale) => void
  messages: Messages
}) {
  return <UnsavedChanges.Provider value={{ ...guard, locale, setLocale }}>
    {children}
    <Dialog open={guard.confirming} onOpenChange={(open) => { if (!open) guard.resolve(false) }}>
      <DialogContent role="alertdialog" showCloseButton={false} onPointerDownOutside={(event) => event.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{messages.unsavedTitle}</DialogTitle>
          <DialogDescription>{messages.unsavedDescription}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => guard.resolve(false)}>{messages.continueEditing}</Button>
          <Button variant="destructive" onClick={() => guard.resolve(true)}>{messages.discardChanges}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </UnsavedChanges.Provider>
}

function useUnsavedChangesContext() {
  const context = useContext(UnsavedChanges)
  if (!context) throw new Error('Unsaved changes provider unavailable')
  return context
}

export function EditingLanguage({ messages }: { messages: Messages }) {
  const { locale, setLocale } = useUnsavedChangesContext()
  return <label className="flex items-center gap-2 text-sm">
    {messages.inDialogLanguage}
    <select className="record-input" value={locale} onChange={(event) => setLocale(resolveLocale(event.target.value))}>
      <option value="en-US" lang="en-US">{localeNames['en-US']}</option>
      <option value="zh-CN" lang="zh-CN">{localeNames['zh-CN']}</option>
    </select>
  </label>
}

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
type FieldValue = readonly (string | boolean | File)[]

function isField(element: EventTarget | null): element is Field {
  if (element instanceof HTMLInputElement) return !['button', 'reset', 'submit', 'hidden'].includes(element.type)
  return element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement
}

function readField(field: Field): FieldValue {
  if (field instanceof HTMLSelectElement) return Array.from(field.selectedOptions, (option) => option.value)
  if (field instanceof HTMLInputElement) {
    if (field.type === 'checkbox' || field.type === 'radio') return [field.checked]
    if (field.type === 'file') return Array.from(field.files ?? [])
  }
  return [field.value, field.validity.badInput]
}

export function useUnsavedForm() {
  const { register, refresh, request } = useUnsavedChangesContext()
  const form = useRef<HTMLFormElement | null>(null)
  const initial = useRef(new Map<Field, FieldValue>())
  const initialStructure = useRef('')
  const edited = useRef(new Set<Field>())
  const structureObserver = useRef<MutationObserver | undefined>(undefined)

  const readStructure = useCallback(() => JSON.stringify(
    Array.from(form.current?.querySelectorAll<HTMLInputElement>('input[type="hidden"][data-track-edits]') ?? [],
      ({ name, value }) => [name, value]),
  ), [])

  const rebase = useCallback(() => {
    const fields = Array.from(form.current?.elements ?? []).filter(isField)
    initial.current = new Map(fields.map((field) => [field, readField(field)]))
    initialStructure.current = readStructure()
    edited.current.clear()
    refresh()
  }, [readStructure, refresh])

  const ref = useCallback((element: HTMLFormElement | null) => {
    structureObserver.current?.disconnect()
    form.current = element
    rebase()
    if (element) {
      structureObserver.current = new MutationObserver(refresh)
      structureObserver.current.observe(element, { subtree: true, childList: true, attributes: true, attributeFilter: ['value'] })
    }
  }, [rebase, refresh])

  const isDirty = useCallback((within?: HTMLElement) => {
    if (!within && form.current && initialStructure.current !== readStructure()) return true
    for (const field of edited.current) {
      if (field.form !== form.current || !form.current) {
        edited.current.delete(field)
        initial.current.delete(field)
        continue
      }
      if (within && !within.contains(field)) continue
      const original = initial.current.get(field)
      const current = readField(field)
      if (!original || original.length !== current.length || current.some((value, index) => value !== original[index])) return true
    }
    return false
  }, [readStructure])

  useEffect(() => register(isDirty), [register, isDirty])

  function track(event: FormEvent<HTMLFormElement>) {
    if (!isField(event.target) || event.target.form !== form.current) return
    if (event.target instanceof HTMLInputElement && event.target.type === 'radio' && event.target.name) {
      for (const field of Array.from(event.currentTarget.elements)) {
        if (field instanceof HTMLInputElement && field.type === 'radio' && field.name === event.target.name) edited.current.add(field)
      }
    } else {
      edited.current.add(event.target)
    }
    refresh()
  }

  return {
    formProps: {
      ref,
      onFocusCapture: (event: FormEvent<HTMLFormElement>) => {
        const field = event.target
        if (!isField(field) || field.form !== form.current) return
        if (!edited.current.has(field)) initial.current.set(field, readField(field))
      },
      onInputCapture: track,
      onChangeCapture: track,
      onReset: () => queueMicrotask(refresh),
    },
    rebase,
    requestClose: (close: () => void, within?: HTMLElement) => request(close, () => isDirty(within)),
  }
}
