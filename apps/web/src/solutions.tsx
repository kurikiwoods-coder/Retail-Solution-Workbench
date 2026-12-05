import { useState } from 'react'
import { Download, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ApiError, getRecord, listRecords, projectPath, recordPath, writeRecord, type Project } from './api'
import { useResource, type Evidence } from './assessment-data'
import { ListState, RecordDialog, TextField, readText } from './directory'
import type { Capability, Requirement } from './fit-gap-data'
import { formatDate, numberFormat } from './format'
import { localeNames, resolveLocale, type Locale, type Messages } from './i18n'
import { CatalogOptions, CatalogSelect } from './requirements'
import { processPath, proposalSections, solutionText, type ProcessRevision, type Proposal, type ProposalDraft, type ProposalOption, type RevisionPin, type SolutionText } from './solution-data'

interface Props {
  project: Project
  messages: Messages
  locale: Locale
}
interface Inputs {
  asIs: ProcessRevision
  toBe: ProcessRevision
  requirements: Requirement[]
  capabilities: Capability[]
  evidence: Evidence[]
}
type Details = Proposal & ProposalDraft

function DraftDialog({ inputs, path, text, messages, locale, refresh }: {
  inputs: Inputs
  path: string
  text: SolutionText
  messages: Messages
  locale: Locale
  refresh: () => void
}) {
  const [options, setOptions] = useState([1])
  const [selected, setSelected] = useState(1)
  const [next, setNext] = useState(2)
  const { asIs, toBe, requirements, capabilities, evidence } = inputs
  const requirementChoices = requirements.map(({ id, uid, current_revision }) => ({
    id, label: uid + ' · ' + current_revision.statement + ' · ' + text.revision + ' ' + current_revision.revision,
  }))
  const capabilityChoices = capabilities.map(({ id, current_revision }) => ({
    id, label: current_revision.product + ' · ' + current_revision.statement + ' · ' + text.revision + ' ' + current_revision.revision,
  }))
  const evidenceChoices = evidence.map(({ id, source_revision_title, locator }) => ({ id, label: source_revision_title + ' · ' + locator }))

  function pins(data: FormData, key: string, records: (Requirement | Capability)[]): RevisionPin[] {
    return data.getAll(key).map((ref) => {
      const record = records.find(({ id }) => id === ref)
      if (!record) throw new ApiError(422)
      return { id: record.id, revision: record.current_revision.revision }
    })
  }

  function removeOption(id: number) {
    const remaining = options.filter((item) => item !== id)
    setOptions(remaining)
    if (selected === id) setSelected(remaining[0])
  }

  return <RecordDialog title={text.createProposal} description={text.proposalGuide} submitLabel={text.createProposal} messages={messages}
    trigger={<Button size="sm" className="primary-action" onClick={() => { setOptions([1]); setSelected(1); setNext(2) }}>
      <Plus aria-hidden="true" />{text.createProposal}
    </Button>}
    onSubmit={async (data) => {
      const selectedOptions = options.map((option): ProposalOption => ({
        title: readText(data, 'title-' + option), description: readText(data, 'description-' + option),
        selected: selected === option, capabilities: pins(data, 'capabilities-' + option, capabilities),
        requirements: pins(data, 'requirements-' + option, requirements),
        evidence_ids: data.getAll('evidence-' + option).map(String),
      }))
      if (selectedOptions.some((option) =>
        [option.requirements.length, option.capabilities.length, option.evidence_ids.length].some((count) => count > 20))) {
        throw new ApiError(422)
      }
      const draft = {
        title: readText(data, 'title'), as_is_revision: asIs.revision, to_be_revision: toBe.revision, options: selectedOptions,
        ...Object.fromEntries(proposalSections.map((section) => [section, readText(data, section)])),
      }
      await writeRecord(path, 'POST', draft, resolveLocale(readText(data, 'document_locale')))
      refresh()
    }}
  >
    <TextField name="title" label={text.title} required />
    <CatalogSelect name="document_locale" label={messages.documentLanguage} value={locale} required>
      {Object.entries(localeNames).map(([code, name]) => <option key={code} value={code} lang={code}>{name}</option>)}
    </CatalogSelect>
    <div className="grid gap-1 text-sm text-muted-foreground wrap-anywhere">
      <p>{text.AS_IS} · {text.revision} {asIs.revision} · {asIs.title}</p>
      <p>{text.TO_BE} · {text.revision} {toBe.revision} · {toBe.title}</p>
    </div>
    <fieldset className="grid gap-3">
      <legend className="mb-2 text-sm font-semibold">{text.option}</legend>
      {options.map((id, index) => <fieldset key={id} className="grid gap-2 rounded-md border p-3">
        <legend className="px-1 text-sm font-medium">{text.option} {index + 1}</legend>
        <label className="flex items-center gap-2 text-sm">
          <input type="radio" name="selected" checked={selected === id} onChange={() => setSelected(id)} />
          {text.selected}
        </label>
        <TextField name={'title-' + id} label={text.optionTitle} required />
        <TextField name={'description-' + id} label={text.description} multiline required />
        <CatalogOptions name={'requirements-' + id} label={text.requirements} choices={requirementChoices} />
        <CatalogOptions name={'capabilities-' + id} label={text.capabilities} choices={capabilityChoices} />
        <CatalogOptions name={'evidence-' + id} label={text.evidence} choices={evidenceChoices} />
        <div><Button type="button" variant="outline" size="sm" disabled={options.length === 1} onClick={() => removeOption(id)}>
          <Trash2 aria-hidden="true" />{text.removeOption}
        </Button></div>
      </fieldset>)}
      <p className="text-sm text-muted-foreground">{text.needReview}</p>
      <div><Button type="button" variant="outline" size="sm" disabled={options.length >= 8}
        onClick={() => { setOptions([...options, next]); setNext(next + 1) }}>
        <Plus aria-hidden="true" />{text.addOption}
      </Button></div>
    </fieldset>
    {proposalSections.map((section) => <TextField key={section} name={section} label={text[section]} multiline required />)}
  </RecordDialog>
}

function ApprovalDialog({ path, text, messages, onApproved }: {
  path: string
  text: SolutionText
  messages: Messages
  onApproved: (version: number) => void
}) {
  return <RecordDialog title={text.approve} submitLabel={text.approve} messages={messages}
    trigger={<Button size="sm" variant="outline">{text.approve}</Button>}
    onSubmit={async (data) => {
      const approved = await writeRecord<Proposal>(path + '/approve', 'POST', {
        reviewer: readText(data, 'reviewer'), rationale: readText(data, 'rationale'),
      })
      onApproved(approved.version)
    }}>
    <TextField name="reviewer" label={text.reviewer} required />
    <TextField name="rationale" label={text.rationale} maxLength={400} multiline required />
  </RecordDialog>
}

function ProposalDetails({ path, text, messages }: { path: string; text: SolutionText; messages: Messages }) {
  const detail = useResource((signal) => getRecord<Details>(path, signal), path)
  if (!detail.value) return <ListState status={detail.failed ? 'failed' : 'loading'} retry={detail.refresh} messages={messages} />

  return <div className="grid gap-3 p-4">
    <dl className="grid gap-3 text-sm sm:grid-cols-2">
      {proposalSections.map((section) => <div key={section}>
        <dt className="font-medium">{text[section]}</dt>
        <dd className="whitespace-pre-wrap text-muted-foreground wrap-anywhere">{detail.value?.[section]}</dd>
      </div>)}
    </dl>
    <ul className="grid gap-2" aria-label={text.option}>{detail.value.options.map((option, index) =>
      <li key={index} className="rounded-md border p-3 text-sm wrap-anywhere">
        <h4 className="font-medium">{option.title}{option.selected && ' · ' + text.selected}</h4>
        <p className="whitespace-pre-wrap text-muted-foreground">{option.description}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {text.requirements} {option.requirements.length} · {text.capabilities} {option.capabilities.length} · {text.evidence} {option.evidence_ids.length}
        </p>
      </li>)}</ul>
  </div>
}

function ProposalFiles({ record, path, text, locale }: { record: Proposal; path: string; text: SolutionText; locale: Locale }) {
  return <Table>
    <caption className="sr-only">{text.files}</caption>
    <TableHeader><TableRow>
      <TableHead scope="col">{text.files}</TableHead>
      <TableHead scope="col">{text.size}</TableHead>
      <TableHead scope="col">SHA-256</TableHead>
    </TableRow></TableHeader>
    <TableBody>{record.files.map((file) => <TableRow key={file.format}>
      <TableCell><a className="inline-flex items-center gap-2 font-medium underline underline-offset-4"
        href={'/api/v1' + path + '/files/' + file.format} download>
        <Download className="size-4" aria-hidden="true" />{text[file.format]}
      </a></TableCell>
      <TableCell>{numberFormat(locale).format(file.byte_count)}</TableCell>
      <TableCell className="max-w-60 whitespace-normal"><code className="break-all">{file.sha256}</code></TableCell>
    </TableRow>)}</TableBody>
  </Table>
}

function ProposalCard({ record, path, text, messages, locale, approve, refresh }: {
  record: Proposal
  path: string
  text: SolutionText
  messages: Messages
  locale: Locale
  approve: boolean
  refresh: () => void
}) {
  const [open, setOpen] = useState(false)
  const [justApprovedVersion, setJustApprovedVersion] = useState<number | null>(null)
  const approvedVersion = record.approved_child_version ?? justApprovedVersion
  const label = record.title + ' · ' + text.version + ' ' + record.version

  return <article aria-label={label}>
    <div className="section-toolbar">
      <div className="grid gap-1">
        <h3 className="font-semibold wrap-anywhere">{label}</h3>
        <p className="text-sm text-muted-foreground">
          {text[record.status]}{record.stale && record.status !== 'STALE' && ' · ' + text.STALE} · <time dateTime={record.created_at}>{formatDate(locale, record.created_at, true)}</time>
        </p>
        {approvedVersion !== null && <p className="text-sm text-muted-foreground">{text.approvedAsVersion} {approvedVersion}</p>}
      </div>
      {approve && approvedVersion === null &&
        <ApprovalDialog path={path} text={text} messages={messages} onApproved={(version) => {
          setJustApprovedVersion(version)
          refresh()
        }} />}
    </div>
    <dl className="scope-values">
      <div><dt>{text.AS_IS}</dt><dd>{text.revision} {record.as_is_revision}</dd></div>
      <div><dt>{text.TO_BE}</dt><dd>{text.revision} {record.to_be_revision}</dd></div>
      {record.reviewer && <div><dt>{text.reviewer}</dt><dd>{record.reviewer}</dd></div>}
      {record.rationale && <div><dt>{text.rationale}</dt><dd>{record.rationale}</dd></div>}
    </dl>
    <details onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer px-4 pb-3 text-sm font-medium">{text.outline}</summary>
      {open && <ProposalDetails path={path} text={text} messages={messages} />}
    </details>
    <ProposalFiles record={record} path={path} text={text} locale={locale} />
  </article>
}

export function SolutionsPage({ project, messages, locale }: Props) {
  const base = projectPath(project.id)
  const path = base + '/solutions/proposals'
  const text = solutionText[locale]
  const proposals = useResource((signal) => listRecords<Proposal>(path, signal), path, true)
  const inputs = useResource(async (signal) => {
    const [asIs, toBe, requirements, capabilities, evidence] = await Promise.all([
      getRecord<ProcessRevision[]>(processPath(base, 'AS_IS') + '?limit=1&offset=0', signal),
      getRecord<ProcessRevision[]>(processPath(base, 'TO_BE') + '?limit=1&offset=0', signal),
      listRecords<Requirement>(base + '/requirements', signal),
      listRecords<Capability>(base + '/capabilities', signal),
      listRecords<Evidence>(base + '/evidence', signal),
    ])
    if (asIs[0]?.status !== 'CURRENT' || toBe[0]?.status !== 'CURRENT') return null
    return {
      asIs: asIs[0], toBe: toBe[0], requirements,
      evidence: evidence.filter((item) => item.status === 'ACTIVE' && item.source_revision === item.current_source_revision),
      capabilities: capabilities.filter(({ current_revision }) => current_revision.validity === 'ACTIVE' && current_revision.verification_state === 'VERIFIED'),
    }
  }, base)

  return <section className="surface min-w-0" aria-label={text.proposals}>
    <div className="section-toolbar">
      <h2>{text.proposals}</h2>
      {project.status === 'ACTIVE' && inputs.value &&
        <DraftDialog inputs={inputs.value} path={path} text={text} messages={messages} locale={locale} refresh={proposals.refresh} />}
    </div>
    {project.status === 'ACTIVE' && (inputs.value === null ?
      <p className="workspace-state">{text.prerequisites}</p> :
      inputs.value === undefined && <ListState status={inputs.failed ? 'failed' : 'loading'} retry={inputs.refresh} messages={messages} />)}
    {!proposals.value || proposals.failed ? <ListState status={proposals.failed ? 'failed' : 'loading'} retry={proposals.refresh} messages={messages} /> :
      proposals.value.length ? <div className="divide-y">
        {proposals.value.map((record) =>
          <ProposalCard key={record.id} record={record} path={recordPath(path, record.id)} text={text} messages={messages} locale={locale}
            approve={project.status === 'ACTIVE' && record.status === 'DRAFT' && !record.stale} refresh={proposals.refresh} />)}
      </div> : <p className="workspace-state">{text.noProposals}</p>}
  </section>
}
