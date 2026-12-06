import { useEffect, useState, type MouseEvent } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ApiError, customersPath, getRecord, projectPath, recordPath, stakeholdersPath, writeRecord, type DirectoryRecord, type Project, type ProjectDetails, type Stakeholder } from './api'
import { discoveryText } from './assessment-data'
import { ArchiveDialog, ArchiveFilter, ListState, RecordDialog, RecordStatus, TextField, readText, useDirectory } from './directory'
import { DiscoveryPage } from './discovery'
import { MaturityPage } from './maturity'
import { RequirementsPage, CapabilitiesPage } from './requirements'
import { FitGapPage } from './fit-gap'
import { fitGapText } from './fit-gap-data'
import { ScenariosPage } from './scenarios'
import { ReportsPage } from './reports'
import { readErrorKey, type ReadErrorKey } from './request-errors'
import { TraceabilityPage } from './traceability'
import { KnowledgePage } from './knowledge'
import { ProcessesPage } from './processes'
import { SolutionsPage } from './solutions'
import { valueText } from './value-data'
import type { Locale, Messages } from './i18n'

const scopeFields = ['scope', 'exclusions', 'systems', 'assumptions'] as const
export const projectSections = ['discovery', 'maturity', 'requirements', 'capabilities', 'fit-gap', 'scenarios', 'reports', 'traceability', 'knowledge', 'processes', 'solutions'] as const
export type ProjectSection = typeof projectSections[number]

interface ProjectScopeProps {
  project: Project
  messages: Messages
  onChange: (project: Project) => void
}

function ProjectCustomerField({ customers, customerId, messages }: {
  customers: ReturnType<typeof useDirectory<DirectoryRecord>>
  customerId: string | null
  messages: Messages
}) {
  const [selected, setSelected] = useState(customerId ?? '')
  const choices = customers.records.filter(({ id, status }) => status === 'ACTIVE' || id === customerId)

  return <div className="grid gap-2">
    <Label htmlFor="scope-customer">{messages.customer}</Label>
    <select id="scope-customer" name="customer_id" className="record-input" value={selected} onChange={(event) => setSelected(event.target.value)} disabled={customers.status !== 'ready'}>
      <option value="">{messages.noCustomer}</option>
      {choices.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>)}
    </select>
    {customers.status !== 'ready' && customers.status !== 'loading' && <>
      <p role="alert" className="text-sm text-destructive">{messages[customers.status]}</p>
      <Button type="button" variant="outline" size="sm" onClick={customers.retry}>{messages.retry}</Button>
    </>}
  </div>
}

function ProjectScope({ project, messages, onChange }: ProjectScopeProps) {
  const customers = useDirectory<DirectoryRecord>(customersPath)
  const associated = customers.records.find(({ id }) => id === project.customer_id)
  const values = [
    [messages.customer, associated?.name ?? (project.customer_id ? '—' : messages.noCustomer)],
    [messages.scope, project.scope],
    [messages.exclusions, project.exclusions],
    [messages.storeCount, project.store_count],
    [messages.systems, project.systems],
    [messages.assumptions, project.assumptions],
  ] as const

  return <section className="surface" aria-labelledby="project-scope-heading">
    <div className="section-toolbar">
      <h2 id="project-scope-heading">{messages.projectScope}</h2>
      {project.status === 'ACTIVE' && <div className="record-actions">
        <RecordDialog title={messages.editProject} submitLabel={messages.saveChanges} messages={messages}
          trigger={<Button variant="outline" size="sm">{messages.editProject}</Button>}
          onSubmit={async (data) => {
            const count = readText(data, 'store_count')
            const customer = data.has('customer_id') ? readText(data, 'customer_id') || null : project.customer_id
            const changes: Omit<ProjectDetails, 'customer_id'> & { customer_id?: string | null; revision: number } = {
              name: readText(data, 'name'), revision: project.revision, scope: readText(data, 'scope'),
              exclusions: readText(data, 'exclusions'), systems: readText(data, 'systems'), assumptions: readText(data, 'assumptions'),
              store_count: count ? Number(count) : null,
            }
            if (customer !== project.customer_id) changes.customer_id = customer
            onChange(await writeRecord<Project>(projectPath(project.id), 'PATCH', changes))
          }}
        >
          <TextField name="name" label={messages.name} value={project.name} required />
          <ProjectCustomerField customers={customers} customerId={project.customer_id} messages={messages} />
          <div className="grid gap-2">
            <Label htmlFor="scope-stores">{messages.storeCount}</Label>
            <Input id="scope-stores" type="number" name="store_count" min={1} max={1000000} step={1} defaultValue={project.store_count ?? ''} />
          </div>
          {scopeFields.map((field) => <TextField key={field} name={field} label={messages[field]} value={project[field]} multiline />)}
        </RecordDialog>
        <ArchiveDialog path={projectPath(project.id)} record={project} label={messages.archiveProject} messages={messages} onArchived={onChange} />
      </div>}
    </div>
    <dl className="scope-values">{values.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || '—'}</dd></div>)}</dl>
  </section>
}

function StakeholderDirectory({ project, messages }: { project: Project; messages: Messages }) {
  const path = stakeholdersPath(project.id)
  const { records, status, retry, update } = useDirectory<Stakeholder>(path)
  const [showArchived, setShowArchived] = useState(false)
  const stakeholders = records.filter((stakeholder) => showArchived || stakeholder.status === 'ACTIVE')
  const writable = project.status === 'ACTIVE'

  function stakeholderForm(stakeholder?: Stakeholder) {
    return <RecordDialog
      title={stakeholder ? messages.editStakeholder : messages.newStakeholder}
      submitLabel={stakeholder ? messages.saveChanges : messages.createStakeholder}
      messages={messages}
      trigger={stakeholder ? <Button variant="outline" size="sm">{messages.editStakeholder}</Button> : (
        <Button className="primary-action" disabled={status !== 'ready'}><Plus aria-hidden="true" />{messages.newStakeholder}</Button>
      )}
      onSubmit={async (data) => {
        const fields = { name: readText(data, 'name'), role: readText(data, 'role'), notes: readText(data, 'notes') }
        update(stakeholder
          ? await writeRecord<Stakeholder>(recordPath(path, stakeholder.id), 'PATCH', { ...fields, revision: stakeholder.revision })
          : await writeRecord<Stakeholder>(path, 'POST', fields))
      }}
    >
      <TextField name="name" label={messages.stakeholderName} value={stakeholder?.name} required />
      <TextField name="role" label={messages.role} value={stakeholder?.role} />
      <TextField name="notes" label={messages.notes} value={stakeholder?.notes} multiline />
    </RecordDialog>
  }

  return <section className="surface" aria-labelledby="stakeholders-heading">
    <div className="section-toolbar"><h2 id="stakeholders-heading">{messages.stakeholders}</h2>{writable && stakeholderForm()}</div>
    {status !== 'ready' ? <ListState status={status} retry={retry} messages={messages} /> : <>
      <div className="table-toolbar"><ArchiveFilter enabled={showArchived} onChange={setShowArchived} messages={messages} /></div>
      {stakeholders.length === 0 ? <p className="workspace-state">{messages.noStakeholders}</p> : <Table>
        <TableHeader><TableRow>
          <TableHead scope="col">{messages.stakeholderName}</TableHead>
          <TableHead scope="col">{messages.role}</TableHead>
          <TableHead scope="col">{messages.notes}</TableHead>
          <TableHead scope="col">{messages.status}</TableHead>
          <TableHead scope="col">{messages.actions}</TableHead>
        </TableRow></TableHeader>
        <TableBody>{stakeholders.map((stakeholder) => <TableRow key={stakeholder.id}>
          <TableCell className="font-medium whitespace-normal">{stakeholder.name}</TableCell>
          <TableCell className="whitespace-normal">{stakeholder.role}</TableCell>
          <TableCell className="whitespace-pre-wrap wrap-anywhere">{stakeholder.notes}</TableCell>
          <TableCell><RecordStatus record={stakeholder} messages={messages} /></TableCell>
          <TableCell>{writable && stakeholder.status === 'ACTIVE' && <div className="record-actions">
            {stakeholderForm(stakeholder)}
            <ArchiveDialog path={recordPath(path, stakeholder.id)} record={stakeholder} label={messages.archiveStakeholder} messages={messages} onArchived={update} />
          </div>}</TableCell>
        </TableRow>)}</TableBody>
      </Table>}
    </>}
  </section>
}

export function ProjectDetailPage({ id, section, locale, messages, onChange, onNavigate }: {
  id: string
  section?: ProjectSection
  locale: Locale
  messages: Messages
  onChange: (project: Project) => void
  onNavigate: (event: MouseEvent<HTMLAnchorElement>) => void
}) {
  const [project, setProject] = useState<Project>()
  const [status, setStatus] = useState<'loading' | 'ready' | 'missing' | ReadErrorKey>('loading')
  const [attempt, setAttempt] = useState(0)
  const text = discoveryText[locale]
  const fitText = fitGapText[locale]
  const value = valueText[locale]
  const sectionText = {
    ...text, ...fitText, ...value, traceability: messages.traceability, knowledge: messages.knowledge,
    processes: messages.processes, solutions: messages.solutions,
  }
  const base = projectPath(id)

  useEffect(() => {
    const controller = new AbortController()
    getRecord<Project>(projectPath(id), controller.signal).then((record) => {
      if (!controller.signal.aborted) {
        setProject(record)
        setStatus('ready')
      }
    }, (error: unknown) => {
      if (!controller.signal.aborted) setStatus(error instanceof ApiError && error.status === 404 ? 'missing' : readErrorKey(error))
    })
    return () => controller.abort()
  }, [id, attempt])

  function update(record: Project) {
    setProject(record)
    onChange(record)
  }

  return <>
    <Button asChild variant="outline" size="sm"><a href="/projects" onClick={onNavigate}>{messages.backToProjects}</a></Button>
    {status === 'missing' && <h1 className="mt-4 text-xl font-semibold">{messages.projectUnavailable}</h1>}
    {status !== 'ready' && status !== 'missing' && <ListState status={status} retry={() => {
      setStatus('loading')
      setAttempt((previous) => previous + 1)
    }} messages={messages} />}
    {status === 'ready' && project && <>
      <div className="page-heading mt-4"><h1>{section ? sectionText[section] : project.name}</h1>{section && <p>{project.name}</p>}<RecordStatus record={project} messages={messages} /></div>
      <nav className="project-sections" aria-label={text.sections}>
        <a href={base} aria-current={!section ? 'page' : undefined} onClick={onNavigate}>{text.projectDetails}</a>
        {projectSections.map((item) => <a key={item} href={`${base}/${item}`} aria-current={section === item ? 'page' : undefined} onClick={onNavigate}>{sectionText[item]}</a>)}
      </nav>
      {section === 'discovery' && <DiscoveryPage project={project} messages={messages} text={text} />}
      {section === 'maturity' && <MaturityPage project={project} messages={messages} text={text} locale={locale} />}
      {section === 'requirements' && <RequirementsPage project={project} messages={messages} text={fitText} discovery={text} />}
      {section === 'capabilities' && <CapabilitiesPage project={project} messages={messages} text={fitText} discovery={text} />}
      {section === 'fit-gap' && <FitGapPage project={project} messages={messages} text={fitText} discovery={text} locale={locale} />}
      {section === 'scenarios' && <ScenariosPage project={project} messages={messages} text={value} locale={locale} />}
      {section === 'reports' && <ReportsPage project={project} messages={messages} text={value} locale={locale} />}
      {section === 'traceability' && <TraceabilityPage project={project} messages={messages} locale={locale} />}
      {section === 'knowledge' && <KnowledgePage project={project} messages={messages} locale={locale} onNavigate={onNavigate} />}
      {section === 'processes' && <ProcessesPage project={project} messages={messages} locale={locale} />}
      {section === 'solutions' && <SolutionsPage project={project} messages={messages} locale={locale} />}
      {!section && <div className="grid gap-5"><ProjectScope project={project} messages={messages} onChange={update} /><StakeholderDirectory project={project} messages={messages} /></div>}
    </>}
  </>
}
