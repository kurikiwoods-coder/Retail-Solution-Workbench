import { useState } from 'react'
import { ArrowRight, Download, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ApiError, listRecords, projectPath, writeRecord, type Project } from './api'
import { useResource, type Evidence } from './assessment-data'
import { ListState, RecordDialog, TextField, readText } from './directory'
import type { Requirement } from './fit-gap-data'
import type { Locale, Messages } from './i18n'
import { CatalogOptions, CatalogSelect } from './requirements'
import { processKinds, processPath, solutionText, type ProcessKind, type ProcessRevision, type SolutionText, type Step } from './solution-data'

interface References {
  requirements: Requirement[]
  evidence: Evidence[]
}
interface Props {
  project: Project
  messages: Messages
  locale: Locale
}
interface EditorProps extends References {
  current?: ProcessRevision
  kind: ProcessKind
  path: string
  text: SolutionText
  messages: Messages
  refresh: () => void
}

function ProcessEditor({ current, kind, path, text, messages, requirements, evidence, refresh }: EditorProps) {
  const [steps, setSteps] = useState<{ id: string; label: string }[]>([])
  const [transitions, setTransitions] = useState<number[]>([])
  const [serial, setSerial] = useState(0)
  const label = current ? text.revise : text.newProcess

  function reset() {
    setSteps(current?.nodes.map(({ id, label }) => ({ id, label })) ?? [{ id: 'step-1', label: '' }])
    setTransitions(current?.edges.map((_, index) => index + 1) ?? [])
    setSerial(Math.max(current?.nodes.length ?? 1, current?.edges.length ?? 0))
  }
  function addStep() {
    let next = serial + 1
    while (steps.some(({ id }) => id === 'step-' + next)) next += 1
    setSerial(next)
    setSteps((items) => [...items, { id: 'step-' + next, label: '' }])
  }
  function saveNode(data: FormData, id: string): Step {
    const evidence_ids = data.getAll(id + '-evidence').map(String)
    const refs = data.getAll(id + '-requirements').map(String)
    if (evidence_ids.length > 10 || refs.length > 10) throw new ApiError(422)
    return {
      id, label: readText(data, id + '-label'), evidence_ids,
      requirements: refs.map((ref) => {
        const record = requirements.find(({ id }) => id === ref)
        if (!record) throw new ApiError(422)
        return { requirement_id: record.id, revision: record.current_revision.revision }
      }),
    }
  }

  return <RecordDialog title={label + ' · ' + text[kind]} description={text.guide} submitLabel={text.save} messages={messages}
    trigger={<Button size="sm" variant={current ? 'outline' : 'default'} onClick={reset}><Plus aria-hidden="true" />{label}</Button>}
    onSubmit={async (data) => {
      const edges = transitions.map((key) => ({
        source: readText(data, 'source-' + key), target: readText(data, 'target-' + key), label: readText(data, 'transition-' + key),
      }))
      if (edges.some(({ source, target }) => !source || !target || source === target)) throw new ApiError(422)
      await writeRecord(path, 'POST', {
        revision: current?.revision ?? 0,
        title: readText(data, 'title'),
        nodes: steps.map(({ id }) => saveNode(data, id)),
        edges,
      })
      refresh()
    }}
  >
    <TextField name="title" label={text.title} value={current?.title} required />
    <fieldset className="grid gap-3">
      <legend className="mb-2 text-sm font-semibold">{text.steps}</legend>
      {steps.map(({ id, label }, index) => {
        const saved = current?.nodes.find((node) => node.id === id)
        return <fieldset className="grid gap-2 rounded-md border p-3" key={id}>
          <legend className="px-1 text-sm font-medium">{text.step} {index + 1}</legend>
          <label className="grid gap-2 text-sm font-medium">{text.stepName}
            <input className="record-input" name={id + '-label'} value={label}
              onChange={(event) => {
                const value = event.target.value
                setSteps((items) => items.map((item) => item.id === id ? { ...item, label: value } : item))
              }} maxLength={100} required />
          </label>
          <CatalogOptions name={id + '-requirements'} label={text.requirements} value={saved?.requirements.map(({ requirement_id }) => requirement_id)}
            choices={requirements.map((item) => ({ id: item.id, label: item.uid + ' · ' + item.current_revision.statement }))} />
          <CatalogOptions name={id + '-evidence'} label={text.evidence} value={saved?.evidence_ids}
            choices={evidence.map((item) => ({ id: item.id, label: item.source_revision_title + ' · ' + item.locator }))} />
          <div><Button type="button" variant="outline" size="sm" disabled={steps.length === 1}
            onClick={() => setSteps((items) => items.filter((item) => item.id !== id))}>
            <Trash2 aria-hidden="true" />{text.removeStep}
          </Button></div>
        </fieldset>
      })}
      <div><Button type="button" variant="outline" size="sm" disabled={steps.length >= 32} onClick={addStep}>
        <Plus aria-hidden="true" />{text.addStep}
      </Button></div>
    </fieldset>
    <fieldset className="grid gap-3">
      <legend className="mb-2 text-sm font-semibold">{text.transitions}</legend>
      {transitions.map((key, index) => {
        const saved = current?.edges[key - 1]
        const choices = <>
          <option value="" disabled>{text.chooseStep}</option>
          {steps.map(({ id, label }, position) => <option key={id} value={id}>{label || text.step + ' ' + (position + 1)}</option>)}
        </>
        return <fieldset className="grid gap-2 rounded-md border p-3" key={key}>
          <legend className="px-1 text-sm font-medium">{text.transition} {index + 1}</legend>
          <CatalogSelect label={text.from} name={'source-' + key} value={saved?.source ?? ''} required>{choices}</CatalogSelect>
          <CatalogSelect label={text.to} name={'target-' + key} value={saved?.target ?? ''} required>{choices}</CatalogSelect>
          <TextField name={'transition-' + key} label={text.transitionLabel} value={saved?.label} />
          <div><Button type="button" variant="outline" size="sm" onClick={() => setTransitions((items) => items.filter((item) => item !== key))}>
            <Trash2 aria-hidden="true" />{text.removeTransition}
          </Button></div>
        </fieldset>
      })}
      <div><Button type="button" variant="outline" size="sm" disabled={steps.length < 2 || transitions.length >= 64}
        onClick={() => { setTransitions((items) => [...items, serial + 1]); setSerial(serial + 1) }}>
        <Plus aria-hidden="true" />{text.addTransition}
      </Button></div>
    </fieldset>
  </RecordDialog>
}

function ProcessDiagram({ process, path, text }: { process: ProcessRevision; path: string; text: SolutionText }) {
  const diagram = '/api/v1' + path + '/' + process.revision + '/diagram.svg'
  return <div className="grid min-w-0 gap-3">
    <div className="record-actions">
      <span className="text-sm font-medium">{text.revision} {process.revision} · {text[process.status]}</span>
      <Button asChild variant="outline" size="sm"><a href={diagram} download><Download aria-hidden="true" />{text.downloadDiagram}</a></Button>
    </div>
    <figure className="grid min-w-0 gap-2">
      <div className="min-w-0 overflow-auto rounded-md border bg-white">
        <img src={diagram} alt={text.diagramAlt + ' · ' + process.title} className="max-w-none" />
      </div>
      <figcaption className="text-sm text-muted-foreground wrap-anywhere">{process.title} · SHA-256 <code>{process.diagram_sha256}</code></figcaption>
    </figure>
    <ol className="grid gap-1 rounded-md border p-3 text-sm" aria-label={text.steps}>
      {process.nodes.map((node) => <li key={node.id} className="wrap-anywhere">
        <span className="font-medium">{node.label}</span>
        {node.requirements.length > 0 && ' · ' + text.requirements + ' ' + node.requirements.length}
        {node.evidence_ids.length > 0 && ' · ' + text.evidence + ' ' + node.evidence_ids.length}
      </li>)}
    </ol>
    {process.edges.length > 0 && <ul className="grid gap-2 text-sm" aria-label={text.transitions}>
      {process.edges.map(({ source, target, label }) =>
        <li key={source + '/' + target} className="flex flex-wrap items-center gap-2 wrap-anywhere">
          {process.nodes.find(({ id }) => id === source)?.label}<ArrowRight className="size-4" aria-hidden="true" />
          {process.nodes.find(({ id }) => id === target)?.label}{label && ' · ' + label}
        </li>)}
    </ul>}
  </div>
}

function ProcessPanel({ kind, project, messages, text, references }: Omit<Props, 'locale'> & {
  kind: ProcessKind
  text: SolutionText
  references?: References
}) {
  const path = processPath(projectPath(project.id), kind)
  const revisions = useResource((signal) => listRecords<ProcessRevision>(path, signal), path, true)
  const [selected, setSelected] = useState<number>()
  const current = revisions.value?.[0]
  const shown = selected === undefined ? current : revisions.value?.find(({ revision }) => revision === selected)

  return <section className="surface" aria-label={text[kind]}>
    <div className="section-toolbar">
      <h2>{text[kind]}</h2>
      {project.status === 'ACTIVE' && references && revisions.value && !revisions.failed &&
        <ProcessEditor current={current} kind={kind} path={path} text={text} messages={messages} {...references}
          refresh={() => { setSelected(undefined); revisions.refresh() }} />}
    </div>
    {!revisions.value || revisions.failed ? <ListState status={revisions.failed ? 'failed' : 'loading'} retry={revisions.refresh} messages={messages} /> :
      shown ? <div className="grid min-w-0 gap-3 p-4">
        <label className="grid max-w-lg gap-2 text-sm font-medium">{text.history}
          <select className="record-input" value={shown.revision} onChange={(event) => setSelected(Number(event.target.value))}>
            {revisions.value.map((revision) =>
              <option key={revision.revision} value={revision.revision}>{text.revision} {revision.revision} · {revision.title} · {text[revision.status]}</option>)}
          </select>
        </label>
        <ProcessDiagram process={shown} path={path} text={text} />
      </div> : <p className="workspace-state">{text.noProcess}</p>}
  </section>
}

export function ProcessesPage({ project, messages, locale }: Props) {
  const base = projectPath(project.id)
  const text = solutionText[locale]
  const requirements = useResource((signal) => listRecords<Requirement>(base + '/requirements', signal), base)
  const evidence = useResource((signal) => listRecords<Evidence>(base + '/evidence', signal), base)
  const references = requirements.value && evidence.value ? {
    requirements: requirements.value,
    evidence: evidence.value.filter((entry) => entry.status === 'ACTIVE' && entry.source_revision === entry.current_source_revision),
  } : undefined

  return <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5">
    {project.status === 'ACTIVE' && !references && <>
      {!requirements.value && <ListState status={requirements.failed ? 'failed' : 'loading'} retry={requirements.refresh} messages={messages} />}
      {!evidence.value && <ListState status={evidence.failed ? 'failed' : 'loading'} retry={evidence.refresh} messages={messages} />}
    </>}
    {processKinds.map((kind) =>
      <ProcessPanel key={kind} kind={kind} project={project} messages={messages} text={text} references={references} />)}
  </div>
}
