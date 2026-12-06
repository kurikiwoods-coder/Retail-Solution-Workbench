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
import { projectPath, type Project } from './api'
import { ArchiveFilter, RecordStatus } from './directory'
import type { Locale, Messages } from './i18n'

interface ProjectFormProps {
  messages: Messages
  onCreate: (name: string) => Promise<void>
  disabled?: boolean
}

function ProjectForm({ messages, onCreate, disabled }: ProjectFormProps) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [pending, setPending] = useState(false)
  const submitting = useRef(false)
  const [error, setError] = useState<'nameRequired' | 'failedToCreate' | null>(null)

  function updateOpen(next: boolean) {
    if (submitting.current) return
    setOpen(next)
    if (!next) {
      setName('')
      setError(null)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current) return
    const cleanedName = name.trim()
    if (!cleanedName) {
      setError('nameRequired')
      return
    }
    submitting.current = true
    setError(null)
    setPending(true)
    try {
      await onCreate(cleanedName)
      setOpen(false)
      setName('')
    } catch {
      setError('failedToCreate')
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
        <form onSubmit={submit} noValidate className="grid gap-5">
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
                if (error) setError(null)
              }}
              aria-invalid={error === 'nameRequired' || undefined}
              aria-describedby={error ? 'project-form-error' : undefined}
              disabled={pending}
              autoComplete="off"
            />
            {error && <p id="project-form-error" role="alert" className="text-sm text-destructive">{messages[error]}</p>}
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={pending}>{messages.cancel}</Button>
            </DialogClose>
            <Button type="submit" className="primary-action" disabled={pending}>
              {pending ? messages.creatingProject : messages.createProject}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

interface ProjectListProps extends ProjectFormProps {
  projects: Project[]
  selectedId: string
  onSelect: (id: string) => void
  onOpen: (event: MouseEvent<HTMLAnchorElement>, id: string) => void
  load: 'loading' | 'ready' | 'failed'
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
        {load === 'failed' && (
          <div className="workspace-state">
            <p role="alert">{messages.listLoadFailed}</p>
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
