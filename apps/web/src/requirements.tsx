import { type ReactNode } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { listRecords, projectPath, recordPath, stakeholdersPath, writeRecord, type Project, type Stakeholder } from './api'
import { dimensionIds, useResource, type DiscoverySource, type DiscoveryText, type Evidence } from './assessment-data'
import { ListState, RecordDialog, TextField, readText } from './directory'
import { levels, type Capability, type CapabilityRevision, type FitGapText, type Requirement, type RequirementRevision } from './fit-gap-data'
import type { Messages } from './i18n'

export interface CatalogProps {
  project: Project
  messages: Messages
  text: FitGapText
  discovery: DiscoveryText
}

export function CatalogSelect({ label, name, value, children, required = false, onChange }: {
  label: string; name: string; value?: string; children: ReactNode; required?: boolean; onChange?: (value: string) => void
}) {
  return <label className="grid gap-2 text-sm font-medium">{label}
    <select className="record-input" name={name} defaultValue={value} required={required}
      onChange={(event) => onChange?.(event.target.value)}>{children}</select>
  </label>
}

export function CatalogCheckbox({ label, name, checked }: { label: string; name: string; checked?: boolean }) {
  return <label className="flex items-center gap-2 text-sm"><input type="checkbox" name={name} defaultChecked={checked} />{label}</label>
}

export function CatalogOptions({ label, name, choices, value = [] }: {
  label: string; name: string; choices: { id: string; label: string; disabled?: boolean }[]; value?: string[]
}) {
  return <label className="grid gap-2 text-sm font-medium">{label}
    <select className="record-input" name={name} multiple size={Math.max(2, Math.min(5, choices.length))} defaultValue={value}>
      {choices.map((item) => <option key={item.id} value={item.id} disabled={item.disabled}>{item.label}</option>)}
    </select>
  </label>
}

function History<T extends { revision: number }>({ path, messages, discovery, display }: {
  path: string; messages: Messages; discovery: DiscoveryText; display: (record: T) => ReactNode
}) {
  const { value, failed, refresh } = useResource((signal) => listRecords<T>(path, signal), path)
  return value ? <div className="mt-2 grid gap-2">{value.map((item) => <div key={item.revision} className="rounded-md border p-3">
    <h4 className="mb-2 font-medium">{discovery.revision} {item.revision}</h4>{display(item)}
  </div>)}</div> : <ListState status={failed ?? 'loading'} retry={refresh} messages={messages} />
}

function VersionHistory<T extends { revision: number }>({ path, messages, discovery, label, display }: {
  path: string; messages: Messages; discovery: DiscoveryText; label: string; display: (record: T) => ReactNode
}) {
  return <details className="mt-2 text-sm">
    <summary>{label}</summary>
    <History path={path} messages={messages} discovery={discovery} display={display} />
  </details>
}

function catalogAction({ label, edit, disabled }: { label: string; edit: boolean; disabled?: boolean }) {
  return edit ? <Button variant="outline" size="sm" disabled={disabled}>{label}</Button> : (
    <Button className="primary-action" disabled={disabled}><Plus aria-hidden="true" />{label}</Button>
  )
}

export function RequirementsPage({ project, messages, text, discovery }: CatalogProps) {
  const base = projectPath(project.id)
  const path = base + '/requirements'
  const evidencePath = base + '/evidence'
  const stakeholders = stakeholdersPath(project.id)
  const records = useResource((signal) => listRecords<Requirement>(path, signal), path)
  const evidence = useResource((signal) => listRecords<Evidence>(evidencePath, signal), evidencePath)
  const people = useResource((signal) => listRecords<Stakeholder>(stakeholders, signal, true), stakeholders)
  const writable = project.status === 'ACTIVE'

  function fields(revision: RequirementRevision) {
    return <dl className="scope-values">
      <div><dt>{text.category}</dt><dd>{discovery[revision.category]}</dd></div>
      <div><dt>{text.priority}</dt><dd>{text[revision.priority]}</dd></div>
      <div><dt>{text.acceptance}</dt><dd>{revision.acceptance_criterion}</dd></div>
      <div><dt>{discovery.stakeholder}</dt><dd>{people.value?.find(({ id }) => id === revision.stakeholder_id)?.name ?? revision.stakeholder_id ?? '—'}</dd></div>
      <div><dt>{discovery.evidence}</dt><dd>{revision.evidence_ids.length ? revision.evidence_ids.map((id) => evidence.value?.find((item) => item.id === id)?.locator ?? id).join(' · ') : '—'}</dd></div>
    </dl>
  }

  function form(record?: Requirement) {
    const revision = record?.current_revision
    const title = record ? text.reviseRequirement : text.newRequirement
    const options = (evidence.value ?? []).map((item) => ({ id: item.id, label: item.locator + ' · ' + item.excerpt.slice(0, 80) }))
    for (const id of revision?.evidence_ids ?? []) {
      if (!options.some((option) => option.id === id)) options.push({ id, label: id })
    }
    return <RecordDialog title={title} submitLabel={record ? messages.saveChanges : text.createRequirement} messages={messages}
      trigger={catalogAction({ label: title, edit: !!record, disabled: !evidence.value || !people.value })}
      onSubmit={async (data) => {
        const values = { statement: readText(data, 'statement'), category: readText(data, 'category'),
          stakeholder_id: readText(data, 'stakeholder_id') || null, priority: readText(data, 'priority'),
          acceptance_criterion: readText(data, 'acceptance'), in_scope: data.has('in_scope'), evidence_ids: data.getAll('evidence_ids').map(String) }
        if (record && revision) await writeRecord(recordPath(path, record.id) + '/revisions', 'POST', { ...values, revision: revision.revision })
        else await writeRecord(path, 'POST', values)
        records.refresh()
      }}>
      <TextField name="statement" label={text.statement} value={revision?.statement} required multiline />
      <CatalogSelect label={text.category} name="category" value={revision?.category}>{dimensionIds.map((id) => <option key={id} value={id}>{discovery[id]}</option>)}</CatalogSelect>
      <CatalogSelect label={discovery.stakeholder} name="stakeholder_id" value={revision?.stakeholder_id ?? ''}>
        <option value="">{discovery.noStakeholder}</option>
        {people.value?.filter((person) => person.status === 'ACTIVE' || person.id === revision?.stakeholder_id).map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </CatalogSelect>
      <CatalogSelect label={text.priority} name="priority" value={revision?.priority ?? 'MEDIUM'}>{levels.map((level) => <option key={level} value={level}>{text[level]}</option>)}</CatalogSelect>
      <TextField name="acceptance" label={text.acceptance} value={revision?.acceptance_criterion} required multiline />
      <CatalogCheckbox name="in_scope" label={text.inScope} checked={revision?.in_scope ?? true} />
      <CatalogOptions name="evidence_ids" label={discovery.evidence} choices={options} value={revision?.evidence_ids} />
    </RecordDialog>
  }

  return <section className="surface" aria-labelledby="requirements-heading">
    <div className="section-toolbar"><h2 id="requirements-heading" className="sr-only">{text.requirement}</h2>{writable && form()}</div>
    {(evidence.failed || people.failed) && <ListState status={evidence.failed ?? people.failed ?? 'recordLoadFailed'} retry={() => { evidence.refresh(); people.refresh() }} messages={messages} />}
    {!records.value ? <ListState status={records.failed ?? 'loading'} retry={records.refresh} messages={messages} /> : (
      records.value.length ? <div className="divide-y">{records.value.map((record) => <article key={record.id} className="p-4">
        <div className="flex flex-wrap justify-between gap-3"><div><h3 className="font-semibold">{record.uid} · {record.current_revision.statement}</h3>
          <p className="text-sm text-muted-foreground">{record.current_revision.in_scope ? text.inScope : text.outOfScope} · {discovery.revision} {record.current_revision.revision}</p></div>
          {writable && form(record)}</div>
        {fields(record.current_revision)}
        <VersionHistory path={recordPath(path, record.id) + '/revisions'} messages={messages} discovery={discovery} label={text.versions}
          display={(item: RequirementRevision) => <><p className="font-medium">{item.statement}</p>{fields(item)}</>} />
      </article>)}</div> : <p className="workspace-state">{text.emptyRequirements}</p>
    )}
  </section>
}

export function CapabilitiesPage({ project, messages, text, discovery }: CatalogProps) {
  const base = projectPath(project.id)
  const path = base + '/capabilities'
  const sourcePath = base + '/sources'
  const records = useResource((signal) => listRecords<Capability>(path, signal), path)
  const sources = useResource((signal) => listRecords<DiscoverySource>(sourcePath, signal, true), sourcePath)
  const activeSources = sources.value?.filter((source) => source.status === 'ACTIVE') ?? []
  const writable = project.status === 'ACTIVE'

  function fields(revision: CapabilityRevision) {
    const source = sources.value?.find((item) => item.current_revision.id === revision.source_revision_id)
    return <dl className="scope-values">
      <div><dt>{text.statement}</dt><dd>{revision.statement}</dd></div><div><dt>{text.constraints}</dt><dd>{revision.constraints || '—'}</dd></div>
      <div><dt>{discovery.sourceRevision}</dt><dd>{source?.current_revision.title ?? revision.source_revision_id}</dd></div>
      <div><dt>{text.validity}</dt><dd>{text[revision.validity]}</dd></div>
      <div><dt>{text.verification}</dt><dd>{text[revision.verification_state]}</dd></div>
    </dl>
  }

  function form(record?: Capability) {
    const revision = record?.current_revision
    const title = record ? text.reviseCapability : text.newCapability
    const previousSource = revision?.source_revision_id
    return <RecordDialog title={title} submitLabel={record ? messages.saveChanges : text.createCapability} messages={messages}
      trigger={catalogAction({ label: title, edit: !!record, disabled: revision ? !sources.value : !activeSources.length })}
      onSubmit={async (data) => {
        const values = { product: readText(data, 'product'), module: readText(data, 'module'), product_version: readText(data, 'product_version'),
          statement: readText(data, 'statement'), constraints: readText(data, 'constraints'), source_revision_id: readText(data, 'source_revision_id'),
          validity: readText(data, 'validity'), verification_state: readText(data, 'verification_state') }
        if (record && revision) await writeRecord(recordPath(path, record.id) + '/revisions', 'POST', { ...values, revision: revision.revision })
        else await writeRecord(path, 'POST', values)
        records.refresh()
      }}>
      <TextField name="product" label={text.product} value={revision?.product} required />
      <TextField name="module" label={text.module} value={revision?.module} required />
      <TextField name="product_version" label={text.productVersion} value={revision?.product_version} required />
      <TextField name="statement" label={text.statement} value={revision?.statement} required multiline />
      <TextField name="constraints" label={text.constraints} value={revision?.constraints} multiline />
      <CatalogSelect name="source_revision_id" label={discovery.sourceRevision} value={previousSource ?? ''} required>
        <option value="" disabled>{text.chooseSource}</option>
        {previousSource && !activeSources.some((item) => item.current_revision.id === previousSource) && <option value={previousSource}>{text.historicalSource} · {previousSource}</option>}
        {activeSources.map(({ current_revision: item }) => <option key={item.id} value={item.id}>{item.title} · {discovery.revision} {item.revision}</option>)}
      </CatalogSelect>
      <CatalogSelect name="validity" label={text.validity} value={revision?.validity}><option value="ACTIVE">{text.ACTIVE}</option><option value="RETIRED">{text.RETIRED}</option></CatalogSelect>
      <CatalogSelect name="verification_state" label={text.verification} value={revision?.verification_state}><option value="UNVERIFIED">{text.UNVERIFIED}</option><option value="VERIFIED">{text.VERIFIED}</option></CatalogSelect>
    </RecordDialog>
  }

  return <section className="surface" aria-labelledby="capabilities-heading">
    <div className="section-toolbar"><h2 id="capabilities-heading" className="sr-only">{text.capability}</h2>{writable && form()}</div>
    {sources.failed && <ListState status={sources.failed} retry={sources.refresh} messages={messages} />}
    {writable && sources.value && activeSources.length === 0 && <p className="px-4 py-2 text-sm text-muted-foreground">{text.sourceMissing}</p>}
    {!records.value ? <ListState status={records.failed ?? 'loading'} retry={records.refresh} messages={messages} /> : (
      records.value.length ? <div className="divide-y">{records.value.map((record) => {
        const current = record.current_revision
        return <article key={record.id} className="p-4">
          <div className="flex flex-wrap justify-between gap-3">
            <div><h3 className="font-semibold">{current.product} · {current.module} · {current.product_version}</h3>
              <p className="text-sm text-muted-foreground">{discovery.revision} {current.revision}</p></div>
            {writable && form(record)}
          </div>
          {fields(current)}
          <VersionHistory path={recordPath(path, record.id) + '/revisions'} messages={messages} discovery={discovery} label={text.versions}
            display={(item: CapabilityRevision) => <><p className="font-medium">{item.product} · {item.module} · {item.product_version}</p>{fields(item)}</>} />
        </article>
      })}</div> : <p className="workspace-state">{text.emptyCapabilities}</p>
    )}
  </section>
}
