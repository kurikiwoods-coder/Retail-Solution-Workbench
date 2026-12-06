import { useRef, useState, type FormEvent, type MouseEvent } from 'react'
import { FolderOpen, Plus, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ApiError, pendingProjectCreation, projectPath, type Project } from './api'
import { ArchiveFilter, RecordStatus } from './directory'
import type { Locale, Messages } from './i18n'
import { writeErrorKey, type ReadErrorKey, type WriteErrorKey } from './request-errors'
import { EditingLanguage, useUnsavedForm } from './unsaved-changes'

interface ProjectFormProps {
  messages: Messages
  onCreate: (name: string, creationId: string, reconcile: boolean) => Promise<void>
  disabled?: boolean
}

function ProjectForm({ messages, onCreate, disabled }: ProjectFormProps) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [pending, setPending] = useState(false)
  const submitting = useRef(false)
  const attempt = useRef<string | null>(null)
  const [error, setError] = useState<WriteErrorKey | 'nameRequired' | 'failedToCreate' | 'recoverProjectName' | null>(null)
  const { formProps, rebase, requestClose } = useUnsavedForm()
  const uncertain = error === 'recordWriteUncertain' || error === 'recoverProjectName'

  function updateOpen(next: boolean) {
    if (submitting.current) return
    if (next) {
      if (pendingProjectCreation()) setError('recordWriteUncertain')
      setOpen(true)
    } else {
      requestClose(() => {
        setOpen(false)
        setName('')
        setError(null)
        attempt.current = null
      })
    }
  }

  async function save(reconcile: boolean) {
    if (submitting.current || uncertain !== reconcile) return
    const cleanedName = reconcile ? attempt.current || name.trim() : name.trim()
    if (!reconcile && !cleanedName) {
      setError('nameRequired')
      return
    }
    submitting.current = true
    const id = reconcile ? pendingProjectCreation() : undefined
    attempt.current = cleanedName
    setError(null)
    setPending(true)
    try {
      await onCreate(cleanedName, id ?? crypto.randomUUID(), reconcile)
      rebase()
      setOpen(false)
      setName('')
      attempt.current = null
    } catch (failure) {
      const message = writeErrorKey(failure)
      if (reconcile && failure instanceof ApiError && failure.status === 422 && failure.writeOutcomeUnknown) {
        setError('recoverProjectName')
      } else {
        setError(message === 'recordSaveFailed' ? 'failedToCreate' : message)
      }
    } finally {
      submitting.current = false
      setPending(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={updateOpen}>
      <DialogTrigger asChild>
        <Button className="primary-action" disabled={disabled}><Plus aria-hidden="true" />{messages.newProject}</Button>
      </DialogTrigger>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{messages.newProject}</DialogTitle>
          <DialogDescription>{messages.newProjectDescription}</DialogDescription>
        </DialogHeader>
        <form {...formProps} onSubmit={(event: FormEvent<HTMLFormElement>) => {
          event.preventDefault()
          void save(false)
        }} noValidate className="grid gap-5">
          <div className="grid gap-2">
            <Label htmlFor="project-name">{messages.name}</Label>
            <Input
              id="project-name"
              name="name"
              required
              maxLength={100}
              value={name}
              onChange={(event) => {
                setName(event.target.value)
                if (error && !uncertain) setError(null)
              }}
              aria-invalid={error === 'nameRequired' || undefined}
              aria-describedby={error ? 'project-form-error' : undefined}
              disabled={pending || uncertain && Boolean(attempt.current)}
              autoComplete="off"
            />
            {error && <p id="project-form-error" role="alert" className="text-sm text-destructive">{messages[error]}</p>}
          </div>
          <DialogFooter>
            {uncertain && <Button type="button" variant="outline" disabled={pending} onClick={() => void save(true)}>
              {messages.reconcileProject}
            </Button>}
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={pending}>{messages.cancel}</Button>
            </DialogClose>
            <Button type="submit" className="primary-action" disabled={pending || uncertain}>
              {pending ? messages.creatingProject : messages.createProject}
            </Button>
          </DialogFooter>
        </form>
        <EditingLanguage messages={messages} />
      </DialogContent>
    </Dialog>
  )
}

interface ProjectListProps extends ProjectFormProps {
  projects: Project[]
  selectedId: string
  onSelect: (id: string) => void
  onOpen: (event: MouseEvent<HTMLAnchorElement>, id: string) => void
  load: 'loading' | 'ready' | ReadErrorKey
  onRetry: () => void
  locale: Locale
}

export function ProjectsPage({ projects, selectedId, onSelect, onOpen, load, onRetry, onCreate, messages, locale }: ProjectListProps) {
  const [query, setQuery] = useState('')
  const [showArchived, setShowArchived] = useState(false)
  const normalizedQuery = query.trim().toLocaleLowerCase(locale)
  const filtered = projects.filter((project) => (
    (showArchived || project.status === 'ACTIVE') && project.name.toLocaleLowerCase(locale).includes(normalizedQuery)
  ))
  const formatter = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'short', day: 'numeric' })

  return (
    <>
      <div className="page-heading page-heading--with-action">
        <div>
          <h1>{messages.projects}</h1>
          <p>{messages.projectsIntro}</p>
        </div>
        <ProjectForm messages={messages} onCreate={onCreate} disabled={load !== 'ready'} />
      </div>
      <section className="surface" aria-label={messages.projects}>
        {load === 'loading' && <p className="workspace-state" role="status">{messages.loading}</p>}
        {load !== 'loading' && load !== 'ready' && (
          <div className="workspace-state">
            <p role="alert">{load === 'recordLoadFailed' ? messages.listLoadFailed : messages[load]}</p>
            <Button variant="outline" onClick={onRetry}>{messages.retry}</Button>
          </div>
        )}
        {load === 'ready' && projects.length === 0 && (
          <div className="workspace-state empty-state">
            <FolderOpen aria-hidden="true" />
            <p className="empty-title">{messages.projectsEmpty}</p>
            <p>{messages.projectsEmptyDetail}</p>
          </div>
        )}
        {load === 'ready' && projects.length > 0 && (
          <>
            <div className="table-toolbar">
              <Search aria-hidden="true" size={16} />
              <Input
                aria-label={messages.filterProjects}
                placeholder={messages.filterProjects}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className="project-filter"
              />
              <ArchiveFilter enabled={showArchived} onChange={setShowArchived} messages={messages} />
            </div>
            {filtered.length === 0 ? <p role="status" className="workspace-state">{messages.noMatches}</p> : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col">{messages.name}</TableHead>
                    <TableHead scope="col">{messages.createdAt}</TableHead>
                    <TableHead scope="col">{messages.actions}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((project) => (
                    <TableRow key={project.id}>
                      <TableCell className="font-medium whitespace-normal">{project.name}</TableCell>
                      <TableCell><time dateTime={project.created_at}>{formatter.format(new Date(project.created_at))}</time></TableCell>
                      <TableCell><div className="record-actions">
                        {project.status === 'ARCHIVED' ? <RecordStatus record={project} messages={messages} /> : selectedId === project.id ? <span className="active-project-marker">{messages.selected}</span> : (
                          <Button size="sm" variant="outline" onClick={() => onSelect(project.id)}>
                            {messages.selectProject}
                          </Button>
                        )}
                        <Button asChild size="sm" variant="outline">
                          <a href={projectPath(project.id)} onClick={(event) => onOpen(event, project.id)}>{messages.openProject}</a>
                        </Button>
                      </div></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </>
        )}
      </section>
    </>
  )
}
