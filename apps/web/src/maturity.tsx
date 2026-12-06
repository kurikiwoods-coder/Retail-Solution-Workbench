import { useId, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { listRecords, projectPath, recordPath, writeRecord, type Project } from './api'
import { dimensionIds, priorityLevels, questionText, useResource, type AnswerValue, type Assessment, type AssessmentRevision, type DimensionId, type DiscoveryText, type Evidence, type PriorityLevel, type Rubric, type RubricQuestion } from './assessment-data'
import { ListState, RecordDialog, TextField, readText } from './directory'
import type { Locale, Messages } from './i18n'

const anchors = [1, 3, 5] as const
const scores = [1, 2, 3, 4, 5] as const

interface MaturityProps {
  project: Project
  messages: Messages
  text: DiscoveryText
  locale: Locale
}

function NumericField({ name, label, weight }: { name: string; label: string; weight: number }) {
  const id = useId()
  return <div className="grid gap-2"><Label htmlFor={id}>{label}</Label><Input id={id} name={name} type="number" min={1} max={100} step={1} defaultValue={weight} required /></div>
}

function MissingDimensions({ dimensions, text }: { dimensions?: DimensionId[]; text: DiscoveryText }) {
  if (!dimensions?.length) return null
  return <p className="text-sm"><strong>{text.incompleteCoverage}</strong> · {text.missingDimensions} · {dimensions.map((id) => text[id]).join(' · ')}</p>
}

function RubricEditor({ rubric, path, text, locale, messages, refresh }: { rubric: Rubric; path: string; text: DiscoveryText; locale: Locale; messages: Messages; refresh: () => void }) {
  return <RecordDialog title={text.editRubric} submitLabel={text.saveRubricVersion} messages={messages}
    trigger={<Button variant="outline" size="sm">{text.editRubric}</Button>}
    onSubmit={async (data) => {
      const dimensions = rubric.dimensions.map((dimension) => ({ ...dimension, weight: Number(readText(data, `dimension-${dimension.id}`)) }))
      const questions = data.getAll('question').map(String).map((id) => ({
        id, dimension_id: readText(data, `belongs-${id}`), prompt: readText(data, `prompt-${id}`), weight: Number(readText(data, `weight-${id}`)),
        anchor_1: readText(data, `anchor-1-${id}`), anchor_3: readText(data, `anchor-3-${id}`), anchor_5: readText(data, `anchor-5-${id}`),
      }))
      await writeRecord(path, 'POST', { version: rubric.version, dimensions, questions })
      refresh()
    }}>
    <RubricFields rubric={rubric} text={text} locale={locale} />
  </RecordDialog>
}

function RubricFields({ rubric, text, locale }: { rubric: Rubric; text: DiscoveryText; locale: Locale }) {
  const [questions, setQuestions] = useState(rubric.questions)

  function addQuestion(dimensionId: DimensionId) {
    const question: RubricQuestion = {
      id: crypto.randomUUID(), dimension_id: dimensionId, prompt: '', weight: 1, anchor_1: '', anchor_3: '', anchor_5: '',
    }
    setQuestions((current) => [...current, question])
  }

  return <>{rubric.dimensions.map((dimension) => {
    const dimensionQuestions = questions.filter((question) => question.dimension_id === dimension.id)
    return <fieldset key={dimension.id} className="grid gap-3 rounded-md border p-3">
      <legend className="px-1 font-semibold">{text[dimension.id]}</legend>
      <NumericField name={`dimension-${dimension.id}`} label={`${text[dimension.id]} ${text.weight}`} weight={dimension.weight} />
      {dimensionQuestions.map((question, index) => {
        const label = question.prompt ? question.id : `${text[dimension.id]} ${index + 1}`
        const prompt = questionText(question, 'prompt', locale)
        return <div key={question.id} className="grid gap-3 border-t pt-3">
          <input name="question" type="hidden" value={question.id} data-track-edits />
          <input name={`belongs-${question.id}`} type="hidden" value={dimension.id} />
          <TextField name={`prompt-${question.id}`} label={`${text.question} ${label}`} value={question.prompt} maxLength={400} required />
          {prompt !== question.prompt && <p className="text-sm text-muted-foreground">{prompt}</p>}
          <NumericField name={`weight-${question.id}`} label={`${label} ${text.weight}`} weight={question.weight} />
          {anchors.map((score) => {
            const field = `anchor_${score}` as const
            const anchor = questionText(question, field, locale)
            return <div key={score} className="grid gap-2">
              <TextField name={`anchor-${score}-${question.id}`} label={`${text.anchor} ${score} · ${label}`} value={question[field]} maxLength={400} required />
              {anchor !== question[field] && <p className="text-sm text-muted-foreground">{anchor}</p>}
            </div>
          })}
          <Button type="button" variant="outline" size="sm" className="justify-self-start" disabled={dimensionQuestions.length === 1} onClick={() => setQuestions((current) => current.filter(({ id }) => id !== question.id))}>{text.removeQuestion}</Button>
        </div>
      })}
      <Button type="button" variant="outline" size="sm" className="justify-self-start" disabled={questions.length >= 100} onClick={() => addQuestion(dimension.id)}>{text.addQuestion}</Button>
    </fieldset>
  })}</>
}

function AssessmentFields({ rubrics, assessment, evidence, text, locale, requestDiscard }: {
  rubrics: Rubric[]; assessment?: AssessmentRevision; evidence: Evidence[]; text: DiscoveryText; locale: Locale
  requestDiscard: (action: () => void, within?: HTMLElement) => void
}) {
  const [version, setVersion] = useState(assessment?.rubric_version ?? rubrics[0]?.version)
  const rubric = rubrics.find((item) => item.version === version)
  const rubricFields = useRef<HTMLDivElement>(null)
  return <>
    <TextField name="name" label={text.assessmentName} value={assessment?.name} required />
    <label className="grid gap-2 text-sm font-medium">{text.rubricVersion}
      <select name="rubric_version" className="record-input" value={version} onChange={(event) => {
        const next = Number(event.target.value)
        requestDiscard(() => setVersion(next), rubricFields.current ?? undefined)
      }} required>
        {rubrics.map((item) => <option key={item.version} value={item.version}>{text.revision} {item.version}</option>)}
      </select>
    </label>
    <div ref={rubricFields} className="grid gap-4">
    <MissingDimensions dimensions={rubric?.missing_dimensions} text={text} />
    {rubric?.dimensions.map((dimension) => <fieldset key={`${rubric.version}-${dimension.id}`} className="grid gap-4 rounded-md border p-3">
      <legend className="px-1 font-semibold">{text[dimension.id]}</legend>
      {rubric.questions.filter((question) => question.dimension_id === dimension.id).map((question) => {
        const answer = assessment?.answers[question.id]
        return <div key={question.id} className="grid gap-2">
          <label className="grid gap-2 text-sm font-medium">{questionText(question, 'prompt', locale)}
            <select name={`answer-${question.id}`} defaultValue={answer?.value ?? 'UNKNOWN'} className="record-input">
              <option value="UNKNOWN">{text.unknown}</option><option value="N/A">{text.notApplicable}</option>
              {scores.map((score) => <option key={score} value={score}>{score}</option>)}
            </select>
          </label>
          <ul className="space-y-1 text-xs text-muted-foreground">{anchors.map((score) => <li key={score}>{score} · {questionText(question, `anchor_${score}`, locale)}</li>)}</ul>
          <p className="text-xs text-muted-foreground">{text.weight} {question.weight}</p>
          {evidence.length > 0 && <label className="grid gap-2 text-sm font-medium">{text.evidence} · {question.id}
            <select name={`evidence-${question.id}`} className="record-input" multiple size={Math.min(4, evidence.length)} defaultValue={answer?.evidence_ids ?? []}>
              {evidence.map((item) => <option key={item.id} value={item.id}>
                {item.source_revision_title} · {text.revision} {item.source_revision} · {item.locator} · {item.excerpt.slice(0, 100)}
                {item.source_revision !== item.current_source_revision && ` · ${text.supersededSourceRevision}`}
              </option>)}
            </select>
          </label>}
        </div>
      })}
      <div className="grid gap-3 border-t pt-3 sm:grid-cols-2">
        {(['impact', 'feasibility'] as const).map((factor) => <label key={factor} className="grid gap-2 text-sm font-medium">{text[factor]} · {text[dimension.id]}
          <select name={`${factor}-${dimension.id}`} className="record-input" defaultValue={assessment?.priorities?.[dimension.id]?.[factor] ?? 'UNKNOWN'}>
            {priorityLevels.map((level) => <option key={level} value={level}>{text[level]}</option>)}
          </select>
        </label>)}
      </div>
      <TextField name={`rationale-${dimension.id}`} label={`${text.rationale} · ${text[dimension.id]}`} value={assessment?.priorities?.[dimension.id]?.rationale} multiline />
    </fieldset>)}
    </div>
  </>
}

function ResultTable({ revision, text, locale }: { revision: AssessmentRevision; text: DiscoveryText; locale: Locale }) {
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 })
  const missing = revision.missing_dimensions ?? []
  const rows = [[text.overallScore, revision.result.overall, false] as const, ...dimensionIds.map((id) => [text[id], revision.result.dimensions[id], missing.includes(id)] as const)]
  return <div className="grid gap-2">
    <MissingDimensions dimensions={missing} text={text} />
    <Table>
    <TableHeader><TableRow>{[text.dimension, text.score, text.answered, text.coverage, text.unknown, text.notApplicable].map((label) => <TableHead key={label} scope="col">{label}</TableHead>)}</TableRow></TableHeader>
    <TableBody>{rows.map(([label, stats, dimensionMissing]) => stats && <TableRow key={label}>
      <TableCell>{label}</TableCell><TableCell>{stats.score === null ? '—' : number.format(stats.score)}</TableCell>
      <TableCell>{stats.answered} / {stats.applicable}</TableCell><TableCell>{dimensionMissing ? text.missingQuestions : stats.coverage === null ? '—' : percent.format(stats.coverage)}</TableCell>
      <TableCell>{stats.unknown}</TableCell><TableCell>{stats.not_applicable}</TableCell>
    </TableRow>)}</TableBody>
    </Table>
  </div>
}

function PriorityGaps({ revision, text }: { revision: AssessmentRevision; text: DiscoveryText }) {
  const priorities = dimensionIds.flatMap((id) => {
    const priority = revision.priorities?.[id]
    return priority ? [{ id, ...priority }] : []
  })
  return <div className="border-t">
    <h4 className="p-4 font-semibold">{text.priorityGaps}</h4>
    {priorities.length ? <Table>
      <TableHeader><TableRow>{[text.dimension, text.impact, text.feasibility, text.rationale].map((label) => <TableHead key={label} scope="col">{label}</TableHead>)}</TableRow></TableHeader>
      <TableBody>{priorities.map((item) => <TableRow key={item.id}>
        <TableCell>{text[item.id]}</TableCell><TableCell>{text[item.impact]}</TableCell><TableCell>{text[item.feasibility]}</TableCell>
        <TableCell className="whitespace-pre-wrap wrap-anywhere">{item.rationale}</TableCell>
      </TableRow>)}</TableBody>
    </Table> : <p className="px-4 pb-4 text-sm text-muted-foreground">{text.noGaps}</p>}
  </div>
}

function AssessmentHistory({ assessment, path, text, locale, messages }: { assessment: Assessment; path: string; text: DiscoveryText; locale: Locale; messages: Messages }) {
  const history = useResource((signal) => listRecords<AssessmentRevision>(path, signal), path)
  const [selected, setSelected] = useState<number>()
  const current = assessment.current_revision
  const previous = history.value?.filter((item) => item.revision !== current.revision) ?? []
  const comparison = previous.find((item) => item.revision === selected) ?? previous[0]
  if (!history.value) return <ListState status={history.failed ?? 'loading'} retry={history.refresh} messages={messages} />
  return <div className="grid gap-3 p-4">
    <p className="text-sm">{text.current} · {text.revision} {current.revision} · {text.rubricVersion} {current.rubric_version}</p>
    {comparison && <>
      <label className="grid max-w-sm gap-2 text-sm font-medium">{text.selectedRevision}
        <select className="record-input" value={comparison.revision} onChange={(event) => setSelected(Number(event.target.value))}>
          {previous.map((item) => <option key={item.revision} value={item.revision}>{text.revision} {item.revision} · {text.rubricVersion} {item.rubric_version}</option>)}
        </select>
      </label>
      <section aria-label={text.compare} className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0"><h5 className="mb-2 text-sm font-medium">{text.selectedRevision} · {text.revision} {comparison.revision}</h5><ResultTable revision={comparison} text={text} locale={locale} /></div>
        <div className="min-w-0"><h5 className="mb-2 text-sm font-medium">{text.current} · {text.revision} {current.revision}</h5><ResultTable revision={current} text={text} locale={locale} /></div>
      </section>
    </>}
  </div>
}

export function MaturityPage({ project, messages, text, locale }: MaturityProps) {
  const projectBase = projectPath(project.id)
  const rubricPath = `${projectBase}/rubric/versions`
  const assessmentPath = `${projectBase}/assessments`
  const evidencePath = `${projectBase}/evidence`
  const rubrics = useResource((signal) => listRecords<Rubric>(rubricPath, signal), rubricPath)
  const assessments = useResource((signal) => listRecords<Assessment>(assessmentPath, signal), assessmentPath)
  const evidence = useResource((signal) => listRecords<Evidence>(evidencePath, signal), evidencePath)
  const [history, setHistory] = useState<string>()
  const writable = project.status === 'ACTIVE'
  const latestRubric = rubrics.value?.[0]

  function assessmentDialog(assessment?: Assessment) {
    const revision = assessment?.current_revision
    const title = revision ? text.reviseAssessment : text.newAssessment
    return <RecordDialog title={title} submitLabel={revision ? messages.saveChanges : text.createAssessment} messages={messages}
      trigger={<Button disabled={!latestRubric} size={revision ? 'sm' : 'default'} variant={revision ? 'outline' : 'default'} className={revision ? undefined : 'primary-action'}>
        {!revision && <Plus aria-hidden="true" />}{title}
      </Button>}
      onSubmit={async (data) => {
        const rubricVersion = Number(readText(data, 'rubric_version'))
        const rubric = rubrics.value?.find((item) => item.version === rubricVersion)
        if (!rubric) throw new Error('Missing rubric')
        const answers = Object.fromEntries(rubric.questions.map((question) => {
          const input = readText(data, `answer-${question.id}`)
          const value = input === 'UNKNOWN' || input === 'N/A' ? input : Number(input) as AnswerValue
          const evidenceIds = data.getAll(`evidence-${question.id}`).map(String)
          return [question.id, { value, evidence_ids: evidenceIds }]
        }))
        const priorities = Object.fromEntries(rubric.dimensions.flatMap(({ id }) => {
          const impact = readText(data, `impact-${id}`) as PriorityLevel
          const feasibility = readText(data, `feasibility-${id}`) as PriorityLevel
          const rationale = readText(data, `rationale-${id}`)
          return impact === 'UNKNOWN' && feasibility === 'UNKNOWN' && !rationale ? [] : [[id, { impact, feasibility, rationale }]]
        }))
        const fields = { name: readText(data, 'name'), rubric_version: rubricVersion, answers, priorities }
        if (assessment && revision) await writeRecord(`${recordPath(assessmentPath, assessment.id)}/revisions`, 'POST', { ...fields, revision: revision.revision })
        else await writeRecord(assessmentPath, 'POST', fields)
        assessments.refresh()
      }}>
      {(requestDiscard) => <AssessmentFields rubrics={rubrics.value ?? []} assessment={revision} text={text} locale={locale} evidence={evidence.value ?? []} requestDiscard={requestDiscard} />}
    </RecordDialog>
  }

  return <div className="grid gap-5">
    <section className="surface" aria-labelledby="rubric-heading">
      <div className="section-toolbar"><h2 id="rubric-heading">{text.rubric}</h2>
        {writable && latestRubric && <RubricEditor rubric={latestRubric} path={rubricPath} text={text} locale={locale} messages={messages} refresh={rubrics.refresh} />}
      </div>
      {!rubrics.value ? <ListState status={rubrics.failed ?? 'loading'} retry={rubrics.refresh} messages={messages} /> : (
        <details className="p-4 text-sm"><summary>{text.rubricHistory}{latestRubric && ` · ${text.current} ${latestRubric.version}`}</summary>
          <div className="mt-3 grid gap-2">{rubrics.value.map((rubric) => <details key={rubric.version} className="rounded-md border p-3">
            <summary className="font-medium">{text.rubricVersion} {rubric.version}</summary>
            <MissingDimensions dimensions={rubric.missing_dimensions} text={text} />
            <div className="mt-3 grid gap-3">{rubric.dimensions.map((dimension) => <div key={dimension.id}>
              <h3 className="font-medium">{text[dimension.id]} · {text.weight} {dimension.weight}</h3>
              <ul className="mt-1 space-y-2">{rubric.questions.filter((question) => question.dimension_id === dimension.id).map((question) => <li key={question.id}>
                {questionText(question, 'prompt', locale)} · {text.weight} {question.weight}
                <ul className="text-muted-foreground">{anchors.map((score) => <li key={score}>{score} · {questionText(question, `anchor_${score}`, locale)}</li>)}</ul>
              </li>)}</ul>
            </div>)}</div>
          </details>)}</div>
        </details>
      )}
    </section>
    <section className="surface" aria-labelledby="assessment-heading">
      <div className="section-toolbar"><h2 id="assessment-heading">{text.assess}</h2>{writable && assessmentDialog()}</div>
      {!assessments.value ? <ListState status={assessments.failed ?? 'loading'} retry={assessments.refresh} messages={messages} /> : (
        assessments.value.length ? <div className="divide-y">{assessments.value.map((assessment) => {
          const revision = assessment.current_revision
          return <article key={assessment.id}>
            <div className="section-toolbar"><div><h3 className="font-semibold">{revision.name}</h3><p className="text-sm text-muted-foreground">{text.revision} {revision.revision} · {text.rubricVersion} {revision.rubric_version}</p></div>
              <div className="record-actions">
                {writable && assessmentDialog(assessment)}
                <Button type="button" size="sm" variant="outline" aria-expanded={history === assessment.id} onClick={() => setHistory(history === assessment.id ? undefined : assessment.id)}>{text.assessmentRevisions}</Button>
              </div>
            </div>
            <ResultTable revision={revision} text={text} locale={locale} />
            <PriorityGaps revision={revision} text={text} />
            {history === assessment.id && <AssessmentHistory key={`${assessment.id}-${revision.revision}`} assessment={assessment} locale={locale} path={`${recordPath(assessmentPath, assessment.id)}/revisions`} text={text} messages={messages} />}
          </article>
        })}</div> : <p className="workspace-state">{text.noAssessments}</p>
      )}
    </section>
  </div>
}
