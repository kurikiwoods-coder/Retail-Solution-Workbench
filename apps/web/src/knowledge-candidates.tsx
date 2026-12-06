import { useRef, useState, type FormEvent, type MouseEventHandler } from 'react'
import { ArrowUpRight, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { getRecord, listRecords, projectPath, recordPath, writeRecord, type Project } from './api'
import { dimensionIds, discoveryText, useResource } from './assessment-data'
import { ListState, RecordDialog, TextField, readText } from './directory'
import { fitGapText, levels, type Requirement } from './fit-gap-data'
import type { Locale, Messages } from './i18n'
import { Citation } from './knowledge-citation'
import type { Candidate, ExtractionRun, ExtractionTask, KnowledgeText, Provider, ReviewDecision } from './knowledge-data'
import { CatalogSelect } from './requirements'
import { writeErrorKey, type WriteErrorKey } from './request-errors'
import { useUnsavedForm } from './unsaved-changes'

interface Props {
  path: string
  project: Project
  text: KnowledgeText
  messages: Messages
  locale: Locale
  update: number
  onNavigate: MouseEventHandler<HTMLAnchorElement>
}

function ExtractForm({ path, project, text, messages, locale, provider, onRun }: Props & {
  provider: Provider
  onRun: () => void
}) {
  const [task, setTask] = useState<ExtractionTask>('REQUIREMENT')
  const [requirementId, setRequirementId] = useState('')
  const [authorized, setAuthorized] = useState(false)
  const [pending, setPending] = useState(false)
  const submitting = useRef(false)
  const [run, setRun] = useState<ExtractionRun>()
  const [failure, setFailure] = useState<WriteErrorKey>()
  const { formProps, rebase } = useUnsavedForm()
  const requirementsPath = projectPath(project.id) + '/requirements'
  const requirements = useResource((signal) => task === 'FIT_GAP' ?
    listRecords<Requirement>(requirementsPath, signal) : Promise.resolve(undefined), requirementsPath + '/' + task)

  async function extract(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current || failure === 'recordWriteUncertain' || !authorized) return
    const data = new FormData(event.currentTarget)
    const query = readText(data, 'query')
    const requirement = requirements.value?.find(({ id }) => id === readText(data, 'requirement'))
    if (!query || task === 'FIT_GAP' && !requirement) return
    submitting.current = true
    setAuthorized(false)
    setPending(true)
    setFailure(undefined)
    setRun(undefined)
    try {
      const result = await writeRecord<ExtractionRun>(path + '/runs', 'POST', {
        task, query, authorized: true,
        ...(requirement && { requirement_id: requirement.id, requirement_revision: requirement.current_revision.revision }),
      })
      setRun(result)
      if (result.status !== 'FAILED') rebase()
      onRun()
    } catch (error) {
      const message = writeErrorKey(error)
      setFailure(message)
      if (message === 'recordWriteUncertain') onRun()
    } finally {
      submitting.current = false
      setPending(false)
    }
  }

  if (!provider.enabled) return <p className="text-sm text-muted-foreground">{text.providerDisabled}</p>

  return <>
    <form {...formProps} className="grid max-w-2xl gap-3" onSubmit={extract}>
      <fieldset className="grid gap-3" disabled={pending}>
        <legend className="sr-only">{text.extracted}</legend>
        <label className="grid gap-2 text-sm font-medium">{text.task}
          <select className="record-input" name="task" value={task} onChange={(event) =>
            setTask(event.target.value === 'FIT_GAP' ? 'FIT_GAP' : 'REQUIREMENT')}>
            <option value="REQUIREMENT">{text.REQUIREMENT}</option>
            <option value="FIT_GAP">{text.FIT_GAP}</option>
          </select>
        </label>
        {task === 'FIT_GAP' && (requirements.value ?
          <CatalogSelect label={fitGapText[locale].requirement} name="requirement" value={requirementId} onChange={setRequirementId} required>
            <option value="" disabled>{text.chooseRequirement}</option>
            {requirements.value.map(({ id, uid, current_revision }) =>
              <option key={id} value={id}>{uid} · {current_revision.statement} · {text.revision} {current_revision.revision}</option>)}
          </CatalogSelect> : <ListState status={requirements.failed ?? 'loading'} retry={requirements.refresh} messages={messages} />)}
        <TextField name="query" label={text.providerSearch} maxLength={160} required />
        <p className="text-sm text-muted-foreground">{text.provider} · {provider.kind && text[provider.kind]}</p>
        <label className="flex items-start gap-2 text-sm">
          <input className="mt-1" type="checkbox" checked={authorized} onChange={(event) => setAuthorized(event.target.checked)} />
          {text.providerConsent}
        </label>
        <div><Button type="submit" className="primary-action" disabled={failure === 'recordWriteUncertain' || !authorized || task === 'FIT_GAP' && !requirements.value?.length}>
          <Sparkles aria-hidden="true" />{pending ? text.pendingExtraction : text.providerRun}
        </Button></div>
      </fieldset>
    </form>
    {pending && <p role="status" className="text-sm">{text.pendingExtraction}</p>}
    {failure && <p role="alert" className="text-sm text-destructive">{failure === 'recordSaveFailed' ? text.extractionError : messages[failure]}</p>}
    {run && <p className="text-sm" role={run.status === 'FAILED' ? 'alert' : 'status'}>
      {text[run.status]}{run.reason && ' · ' + text[run.reason]}
    </p>}
  </>
}

function CandidateReview({ candidate, decision, locale, messages, text, path, refresh }: {
  candidate: Candidate
  decision: ReviewDecision
  locale: Locale
  messages: Messages
  text: KnowledgeText
  path: string
  refresh: () => void
}) {
  const label = text[{ APPROVED: 'approve', EDITED: 'edit', REJECTED: 'reject' }[decision] as 'approve' | 'edit' | 'reject']
  const requirement = candidate.task === 'REQUIREMENT' && decision !== 'REJECTED'
  const fit = fitGapText[locale]
  const discovery = discoveryText[locale]

  return <RecordDialog title={label} submitLabel={label} messages={messages}
    trigger={<Button variant="outline" size="sm">{label}</Button>}
    onSubmit={async (data) => {
      await writeRecord(path, 'POST', {
        decision, reviewer: readText(data, 'reviewer'), rationale: readText(data, 'reason'),
        ...(decision === 'EDITED' && { statement: readText(data, 'statement') }),
        ...(requirement && {
          category: readText(data, 'category'), priority: readText(data, 'priority'),
          acceptance_criterion: readText(data, 'acceptance'),
        }),
      })
      refresh()
    }}
  >
    {decision === 'EDITED' ? <TextField name="statement" label={fit.statement} value={candidate.statement} maxLength={400} multiline required /> :
      <p className="text-sm wrap-anywhere">{candidate.statement}</p>}
    {requirement && <>
      <CatalogSelect name="category" label={fit.category} value="" required>
        <option value="" disabled>{text.chooseCategory}</option>
        {dimensionIds.map((id) => <option key={id} value={id}>{discovery[id]}</option>)}
      </CatalogSelect>
      <CatalogSelect name="priority" label={fit.priority} value="MEDIUM" required>
        {levels.map((level) => <option key={level} value={level}>{fit[level]}</option>)}
      </CatalogSelect>
      <TextField name="acceptance" label={fit.acceptance} maxLength={400} required />
    </>}
    <TextField name="reviewer" label={text.reviewer} required />
    <TextField name="reason" label={text.reason} maxLength={400} multiline required />
  </RecordDialog>
}

function CandidateCard({ candidate, props, refresh }: { candidate: Candidate; props: Props; refresh: () => void }) {
  const { project, locale, messages, text, path } = props
  const review = candidate.review
  const base = projectPath(project.id)
  const candidatePath = recordPath(path + '/candidates', candidate.id) + '/review'
  const decisions: ReviewDecision[] = []
  if (project.status === 'ACTIVE' && !review) {
    if (candidate.status === 'PENDING') {
      decisions.push('APPROVED')
      if (candidate.task === 'REQUIREMENT') decisions.push('EDITED')
    }
    if (candidate.status === 'PENDING' || candidate.status === 'STALE') decisions.push('REJECTED')
  }

  return <article className="grid min-w-0 gap-3 p-4" aria-label={candidate.statement}>
    <div className="record-actions">
      <h3 className="text-sm font-semibold">{text[candidate.task]}</h3>
      <span className="rounded-full bg-muted px-2 py-0.5 text-xs">{text[candidate.status]}</span>
      {candidate.stale && candidate.status !== 'STALE' && <span className="rounded-full bg-muted px-2 py-0.5 text-xs">{text.STALE}</span>}
    </div>
    <p className="wrap-anywhere">{candidate.statement}</p>
    {(candidate.requirement_id || candidate.capability_id) && <dl className="grid gap-1 text-sm text-muted-foreground">
      {candidate.requirement_id && <div className="wrap-anywhere">
        <dt className="inline">{fitGapText[locale].requirement} </dt>
        <dd className="inline"><code>{candidate.requirement_id}</code> · {text.revision} {candidate.requirement_revision}</dd>
      </div>}
      {candidate.capability_id && <div className="wrap-anywhere">
        <dt className="inline">{fitGapText[locale].capability} </dt>
        <dd className="inline"><code>{candidate.capability_id}</code> · {text.revision} {candidate.capability_revision}</dd>
      </div>}
    </dl>}
    {candidate.status === 'STALE' && <p className="text-sm text-muted-foreground">{text.stale}</p>}
    <details open className="rounded-md border p-3">
      <summary className="cursor-pointer text-sm font-medium">{text.citations}</summary>
      <div className="mt-2"><Citation entry={candidate.citation} text={text} /></div>
    </details>
    {decisions.length > 0 && <div className="record-actions">
      {decisions.map((decision) => <CandidateReview key={decision} candidate={candidate} decision={decision} locale={locale}
        messages={messages} text={text} path={candidatePath} refresh={refresh} />)}
    </div>}
    {review && <details open className="rounded-md border p-3">
      <summary className="cursor-pointer text-sm font-medium">{text.history}</summary>
      <dl className="mt-2 grid gap-1 text-sm wrap-anywhere">
        <div><dt className="inline font-medium">{messages.status} </dt><dd className="inline">{text[review.decision]}</dd></div>
        <div><dt className="inline font-medium">{text.reviewer} </dt><dd className="inline">{review.reviewer}</dd></div>
        <div><dt className="inline font-medium">{text.reason} </dt><dd className="inline">{review.rationale}</dd></div>
        {review.statement !== candidate.statement && <div>
          <dt className="inline font-medium">{fitGapText[locale].statement} </dt><dd className="inline">{review.statement}</dd>
        </div>}
        <div><dt className="sr-only">{messages.createdAt}</dt><dd><time dateTime={review.created_at}>{new Date(review.created_at).toLocaleString(locale)}</time></dd></div>
        {review.result_id && <div>
          <dt className="inline font-medium">{text.result} </dt>
          <dd className="inline"><a className="underline underline-offset-4" href={base + (candidate.task === 'REQUIREMENT' ? '/requirements' : '/fit-gap')} onClick={props.onNavigate}>
            <code>{review.result_id}</code>
          </a></dd>
        </div>}
      </dl>
    </details>}
  </article>
}

export function KnowledgeCandidates(props: Props) {
  const { path, project, text, messages, locale, update } = props
  const provider = useResource((signal) => getRecord<Provider>(path + '/provider', signal), path)
  const runs = useResource((signal) => listRecords<ExtractionRun>(path + '/runs', signal), path, true)
  const candidates = useResource((signal) => listRecords<Candidate>(path + '/candidates', signal), path, true, update)

  function refresh() {
    candidates.refresh()
    runs.refresh()
  }

  return <>
    <section className="surface" aria-label={text.extracted}>
      <div className="section-toolbar">
        <h2>{text.extracted}</h2>
        {project.status === 'ACTIVE' && <Button asChild variant="outline" size="sm">
          <a href={projectPath(project.id) + '/requirements'} onClick={props.onNavigate}>{text.manual}<ArrowUpRight aria-hidden="true" /></a>
        </Button>}
      </div>
      {project.status === 'ACTIVE' && <div className="grid gap-3 p-4">
        {provider.value ? <ExtractForm {...props} provider={provider.value} onRun={refresh} /> :
          <ListState status={provider.failed ?? 'loading'} retry={provider.refresh} messages={messages} />}
      </div>}
      <details className="border-t p-4">
        <summary className="cursor-pointer text-sm font-medium">{text.providerHistory}</summary>
        <div className="mt-3">
          {!runs.value || runs.failed ? <ListState status={runs.failed ?? 'loading'} retry={runs.refresh} messages={messages} /> :
            runs.value.length ? <ul className="grid gap-2">
              {runs.value.map((entry) => <li key={entry.id} className="grid gap-1 rounded-md border p-3 text-sm wrap-anywhere">
                <span>{text[entry.task]} · {entry.query}</span>
                <span className="text-muted-foreground">{text[entry.status]}{entry.reason && ' · ' + text[entry.reason]}</span>
                <time className="text-xs text-muted-foreground" dateTime={entry.created_at}>{new Date(entry.created_at).toLocaleString(locale)}</time>
              </li>)}
            </ul> : <p className="text-sm text-muted-foreground">{text.noRuns}</p>}
        </div>
      </details>
    </section>
    <section className="surface" aria-label={text.candidateQueue}>
      <div className="section-toolbar"><h2>{text.candidateQueue}</h2></div>
      {!candidates.value || candidates.failed ?
        <ListState status={candidates.failed ?? 'loading'} retry={candidates.refresh} messages={messages} /> :
        candidates.value.length ? <div className="divide-y">
          {candidates.value.map((candidate) => <CandidateCard key={candidate.id} candidate={candidate} props={props} refresh={refresh} />)}
        </div> : <p className="workspace-state">{text.noCandidates}</p>}
    </section>
  </>
}
