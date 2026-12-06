import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { listRecords, writeRecord, type DirectoryRecord } from './api'
import type { Messages } from './i18n'
import { readErrorKey, writeErrorKey, type ReadErrorKey, type WriteErrorKey } from './request-errors'
import { EditingLanguage, useUnsavedForm } from './unsaved-changes'

export function useDirectory<T extends DirectoryRecord>(path: string) {
  const [records, setRecords] = useState<T[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | ReadErrorKey>('loading')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    listRecords<T>(path, controller.signal, true).then((values) => {
      if (!controller.signal.aborted) {
        setRecords(values)
        setStatus('ready')
      }
    }, (error: unknown) => {
      if (!controller.signal.aborted) setStatus(readErrorKey(error))
    })
    return () => controller.abort()
  }, [path, attempt])

  return {
    records,
    status,
    retry: () => {
      setStatus('loading')
      setAttempt((current) => current + 1)
    },
    update: (record: T) => setRecords((current) => upsertRecord(current, record)),
  }
}

export function upsertRecord<T extends DirectoryRecord>(records: T[], record: T): T[] {
  if (!records.some(({ id }) => id === record.id)) {
    const index = records.findIndex((item) => record.created_at > item.created_at
      || (record.created_at === item.created_at && record.id < item.id))
    if (index === -1) return [...records, record]
    return [...records.slice(0, index), record, ...records.slice(index)]
  }
  return records.map((item) => item.id === record.id && item.revision <= record.revision ? record : item)
}

export function ListState({ status, retry, messages }: {
  status: 'loading' | ReadErrorKey
  retry: () => void
  messages: Messages
}) {
  if (status === 'loading') return <p className="workspace-state" role="status">{messages.recordLoading}</p>
  return <div className="workspace-state"><p role="alert">{messages[status]}</p><Button variant="outline" onClick={retry}>{messages.retry}</Button></div>
}

export function ArchiveFilter({ enabled, onChange, messages }: { enabled: boolean; onChange: (show: boolean) => void; messages: Messages }) {
  return <label className="archive-filter"><input type="checkbox" checked={enabled} onChange={(event) => onChange(event.target.checked)} />{messages.showArchived}</label>
}

export function RecordStatus({ record, messages }: { record: DirectoryRecord; messages: Messages }) {
  return <span className={record.status === 'ARCHIVED' ? 'text-muted-foreground' : 'active-project-marker'}>
    {record.status === 'ARCHIVED' ? messages.archived : messages.active}
  </span>
}

interface RecordDialogProps {
  title: string
  description?: string
  submitLabel: string
  messages: Messages
  trigger: ReactNode
  children?: ReactNode | ((requestDiscard: ReturnType<typeof useUnsavedForm>['requestClose']) => ReactNode)
  onSubmit: (data: FormData) => Promise<void>
}

export function RecordDialog({ title, description, submitLabel, messages, trigger, children, onSubmit }: RecordDialogProps) {
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const submitting = useRef(false)
  const [error, setError] = useState<WriteErrorKey | null>(null)
  const { formProps, rebase, requestClose } = useUnsavedForm()
  const uncertain = error === 'recordWriteUncertain'

  function updateOpen(next: boolean) {
    if (submitting.current) return
    if (next) {
      setError(null)
      setOpen(true)
    } else {
      requestClose(() => setOpen(false))
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current || uncertain) return
    const form = event.currentTarget
    submitting.current = true
    setPending(true)
    setError(null)
    try {
      await onSubmit(new FormData(form))
      rebase()
      setOpen(false)
    } catch (failure) {
      setError(writeErrorKey(failure))
    } finally {
      submitting.current = false
      setPending(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={updateOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent showCloseButton={false} className="record-dialog">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className={description ? undefined : 'sr-only'}>{description ?? title}</DialogDescription>
        </DialogHeader>
        <form {...formProps} className="grid gap-4" onSubmit={submit}>
          <fieldset className="grid gap-4" disabled={pending}>
            {typeof children === 'function' ? children(requestClose) : children}
          </fieldset>
          {error && <p role="alert" className="text-sm text-destructive">{messages[error]}</p>}
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="outline" disabled={pending}>{messages.cancel}</Button></DialogClose>
            <Button className="primary-action" type="submit" disabled={pending || uncertain}>{pending ? messages.saving : submitLabel}</Button>
          </DialogFooter>
        </form>
        <EditingLanguage messages={messages} />
      </DialogContent>
    </Dialog>
  )
}

export function ArchiveDialog<T extends DirectoryRecord>({ path, record, label, messages, onArchived }: {
  path: string
  record: T
  label: string
  messages: Messages
  onArchived: (archived: T) => void
}) {
  return <RecordDialog
    title={label}
    description={messages.archiveDescription}
    submitLabel={label}
    messages={messages}
    trigger={<Button size="sm" variant="outline">{label}</Button>}
    onSubmit={async () => {
      const archived = await writeRecord<T>(`${path}/archive`, 'POST', { revision: record.revision })
      onArchived(archived)
      requestAnimationFrame(() => document.getElementById('content')?.focus())
    }}
  >
    <p className="text-sm font-medium">{record.name}</p>
  </RecordDialog>
}

export function TextField({ name, label, value = '', multiline = false, required = false, maxLength = multiline ? 4000 : 100 }: {
  name: string
  label: string
  value?: string
  multiline?: boolean
  required?: boolean
  maxLength?: number
}) {
  const id = useId()
  return <div className="grid gap-2">
    <Label htmlFor={id}>{label}</Label>
    {multiline
      ? <textarea id={id} name={name} defaultValue={value} maxLength={maxLength} rows={3} className="record-input" required={required} />
      : <Input id={id} name={name} defaultValue={value} maxLength={maxLength} required={required} autoComplete="off" />}
  </div>
}

export function readText(data: FormData, field: string) {
  return String(data.get(field) ?? '').trim()
}
