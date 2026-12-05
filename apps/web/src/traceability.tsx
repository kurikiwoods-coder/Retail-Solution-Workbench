import { useId, useState } from 'react'
import { ArrowRight, Download, Plus, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ApiError, getRecord, listRecords, projectPath, recordPath, writeRecord, type Project } from './api'
import { useResource } from './assessment-data'
import { ListState, RecordDialog, readText } from './directory'
import type { Locale, Messages } from './i18n'
import { CatalogSelect } from './requirements'
import { traceRelations, traceText, type TraceExport, type TraceGraph, type TraceImpact, type TraceNode, type TraceText } from './traceability-data'

function nodeLabel(node: TraceNode, text: TraceText) {
  return node.uid + ' · ' + text.revision + ' ' + node.revision + ' · ' + node.title
}

function LinkDialog({ nodes, path, text, messages, onCreate }: {
  nodes: TraceNode[]
  path: string
  text: TraceText
  messages: Messages
  onCreate: () => void
}) {
  const choices = nodes.map((node) => <option key={node.id} value={node.id}>{nodeLabel(node, text)}</option>)

  return <RecordDialog title={text.newLink} description={text.pinHelp} submitLabel={text.createLink} messages={messages}
    trigger={<Button size="sm" className="primary-action"><Plus aria-hidden="true" />{text.newLink}</Button>}
    onSubmit={async (data) => {
      const source = nodes.find(({ id }) => id === readText(data, 'source'))
      const target = nodes.find(({ id }) => id === readText(data, 'target'))
      if (!source || !target || source.id === target.id) throw new ApiError(422)
      await writeRecord(path, 'POST', {
        source_requirement_id: source.id, source_revision: source.revision,
        target_requirement_id: target.id, target_revision: target.revision,
        relation: readText(data, 'relation'),
      })
      onCreate()
    }}
  >
    <CatalogSelect label={text.sourceRequirement} name="source" value="" required>
      <option value="" disabled>{text.chooseRequirement}</option>
      {choices}
    </CatalogSelect>
    <CatalogSelect label={text.relation} name="relation" value={traceRelations[0]} required>
      {traceRelations.map((relation) => <option key={relation} value={relation}>{text[relation]}</option>)}
    </CatalogSelect>
    <CatalogSelect label={text.targetRequirement} name="target" value="" required>
      <option value="" disabled>{text.chooseRequirement}</option>
      {choices}
    </CatalogSelect>
  </RecordDialog>
}

function TraceStatus({ stale, label }: { stale?: boolean; label: string }) {
  return <span className="trace-status" data-stale={stale || undefined}>{label}</span>
}

function NodeButton({ node, revision = node.revision, selected, onSelect, text }: {
  node: TraceNode
  revision?: number
  selected: string
  onSelect: (id: string) => void
  text: TraceText
}) {
  return <button className="trace-node" type="button" aria-pressed={selected === node.id} onClick={() => onSelect(node.id)}>
    <span className="trace-node-id">{node.uid} · {text.revision} {revision}</span>
    {revision === node.revision && <span className="trace-node-title">{node.title}</span>}
  </button>
}

function GraphLinks({ graph, selected, onSelect, impact, text }: {
  graph: TraceGraph
  selected: string
  onSelect: (id: string) => void
  impact?: TraceImpact
  text: TraceText
}) {
  const byId = new Map(graph.nodes.map((node) => [node.id, node]))
  const distances = new Map(impact?.impacted.map(({ id, distance }) => [id, distance]))
  if (impact) distances.set(impact.requirement_id, 0)

  return <ul className="trace-links" aria-label={text.graph}>
    {graph.edges.map((edge) => {
      const source = byId.get(edge.source_requirement_id)
      const target = byId.get(edge.target_requirement_id)
      if (!source || !target) return null
      const distance = distances.get(source.id)
      const targetDistance = distances.get(target.id)
      const affected = distance !== undefined && targetDistance !== undefined && distance === targetDistance + 1
      return <li className="trace-link" data-impact={affected || undefined} key={edge.id}>
        <NodeButton node={source} revision={edge.source_revision} selected={selected} onSelect={onSelect} text={text} />
        <div className="trace-relation">
          <span className="font-medium">{text[edge.relation]}</span>
          <ArrowRight size={16} aria-hidden="true" />
          <TraceStatus stale={edge.status === 'STALE'} label={text[edge.status]} />
          {affected && <span className="trace-impact-label">{text.shortestPath}</span>}
        </div>
        <NodeButton node={target} revision={edge.target_revision} selected={selected} onSelect={onSelect} text={text} />
      </li>
    })}
  </ul>
}

function ImpactPanel({ node, impact, messages, text }: {
  node?: TraceNode
  impact: ReturnType<typeof useResource<TraceImpact>>
  messages: Messages
  text: TraceText
}) {
  if (!node) return <p className="text-sm text-muted-foreground">{text.impactHint}</p>
  if (!impact.value || impact.value.requirement_id !== node.id || impact.value.revision !== node.revision) {
    return <ListState status={impact.failed ? 'failed' : 'loading'} retry={impact.refresh} messages={messages} />
  }
  if (!impact.value.impacted.length) return <p role="status" className="text-sm text-muted-foreground">{text.noImpact}</p>

  return <Table>
    <caption className="sr-only">{text.impact}</caption>
    <TableHeader><TableRow>
      <TableHead scope="col">{text.sourceRequirement}</TableHead>
      <TableHead scope="col">{text.hopDistance}</TableHead>
      <TableHead scope="col">{messages.scope}</TableHead>
      <TableHead scope="col">{messages.status}</TableHead>
    </TableRow></TableHeader>
    <TableBody>{impact.value.impacted.map((item) => <TableRow key={item.id}>
      <TableCell className="whitespace-normal wrap-anywhere">{nodeLabel(item, text)}</TableCell>
      <TableCell>{item.distance}</TableCell>
      <TableCell>{text[item.scope]}</TableCell>
      <TableCell><TraceStatus stale={item.provenance_status === 'STALE'} label={text[item.provenance_status]} /></TableCell>
    </TableRow>)}</TableBody>
  </Table>
}

function TraceExports({ path, project, messages, text, locale }: {
  path: string
  project: Project
  messages: Messages
  text: TraceText
  locale: Locale
}) {
  const snapshots = useResource((signal) => listRecords<TraceExport>(path, signal), path)

  return <section className="surface" aria-label={text.snapshots}>
    <div className="section-toolbar">
      <h2>{text.snapshots}</h2>
      {project.status === 'ACTIVE' && <RecordDialog title={text.createSnapshot} description={text.snapshotHelp}
        trigger={<Button variant="outline" size="sm">{text.createSnapshot}</Button>} messages={messages}
        submitLabel={text.createSnapshot}
        onSubmit={async () => { await writeRecord(path, 'POST', {}); snapshots.refresh() }}
      />}
    </div>
    {!snapshots.value ? <ListState status={snapshots.failed ? 'failed' : 'loading'} retry={snapshots.refresh} messages={messages} /> :
      !snapshots.value.length ? <p className="workspace-state">{text.noSnapshots}</p> :
      <Table>
        <caption className="sr-only">{text.snapshots}</caption>
        <TableHeader><TableRow>
          <TableHead scope="col">{text.snapshotVersion}</TableHead>
          <TableHead scope="col">{text.formatVersion}</TableHead>
          <TableHead scope="col">{messages.createdAt}</TableHead>
          <TableHead scope="col">SHA-256</TableHead>
          <TableHead scope="col">{messages.actions}</TableHead>
        </TableRow></TableHeader>
        <TableBody>{snapshots.value.map((item) => <TableRow key={item.id}>
          <TableCell>{item.version}</TableCell>
          <TableCell>{item.format_version}</TableCell>
          <TableCell><time dateTime={item.created_at}>{new Date(item.created_at).toLocaleString(locale)}</time></TableCell>
          <TableCell className="max-w-52 whitespace-normal"><code className="break-all">{item.sha256}</code></TableCell>
          <TableCell><Button asChild variant="outline" size="sm">
            <a href={'/api/v1' + recordPath(path, item.id) + '/file'} download
              aria-label={text.download + ' · ' + text.snapshotVersion + ' ' + item.version}>
              <Download aria-hidden="true" />{text.download}
            </a>
          </Button></TableCell>
        </TableRow>)}</TableBody>
      </Table>}
  </section>
}

export function TraceabilityPage({ project, messages, locale }: { project: Project; messages: Messages; locale: Locale }) {
  const text = traceText[locale]
  const path = projectPath(project.id) + '/traceability'
  const selectorId = useId()
  const [selected, setSelected] = useState('')
  const graph = useResource((signal) => getRecord<TraceGraph>(path, signal), path, true)
  const node = graph.value?.nodes.find(({ id }) => id === selected)
  const impactPath = recordPath(path + '/impact', node?.id ?? '')
  const impact = useResource((signal) => node ? getRecord<TraceImpact>(impactPath, signal) : Promise.resolve(undefined),
    impactPath + '/' + (node?.revision ?? ''))
  const currentImpact = impact.value?.requirement_id === node?.id && impact.value?.revision === node?.revision ? impact.value : undefined
  const linkable = graph.value?.nodes.filter(({ status, provenance_status }) => status === 'ACTIVE' && provenance_status === 'CURRENT') ?? []

  function select(id: string) {
    if (id === selected) return
    impact.refresh()
    setSelected(id)
  }

  function refresh() {
    graph.refresh()
    impact.refresh()
  }

  return <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5">
    <section className="surface" aria-label={text.graph}>
      <div className="section-toolbar">
        <h2>{text.graph}</h2>
        <div className="record-actions">
          <Button variant="outline" size="sm" onClick={refresh}><RefreshCw aria-hidden="true" />{text.refresh}</Button>
          {project.status === 'ACTIVE' && linkable.length >= 2 && <LinkDialog nodes={linkable} path={path}
            text={text} messages={messages} onCreate={refresh} />}
        </div>
      </div>
      {(!graph.value || graph.failed) && <ListState status={graph.failed ? 'failed' : 'loading'} retry={refresh} messages={messages} />}
      {graph.value && (graph.value.nodes.length ?
        <div className="trace-graph">
          {graph.value.edges.length ? <>
            <p className="text-sm text-muted-foreground">{text.graphDirections}</p>
            <GraphLinks graph={graph.value} selected={selected} onSelect={select} impact={currentImpact} text={text} />
          </> : <p className="text-sm text-muted-foreground">{text.noLinks}</p>}
          <section className="trace-impact" aria-label={text.impact}>
            <h3 className="font-semibold">{text.impact}</h3>
            <label htmlFor={selectorId} className="text-sm font-medium">{text.changedRequirement}</label>
            <select id={selectorId} className="record-input" value={node?.id ?? ''} onChange={(event) => select(event.target.value)}>
              <option value="">{text.chooseRequirement}</option>
              {graph.value.nodes.map((item) => <option key={item.id} value={item.id}>{nodeLabel(item, text)}</option>)}
            </select>
            {node && <div className="record-actions">
              <TraceStatus stale={node.provenance_status === 'STALE'} label={text[node.provenance_status]} />
              <span className="text-sm text-muted-foreground">{text[node.scope]}{node.status === 'ARCHIVED' && ' · ' + text.ARCHIVED}</span>
            </div>}
            <ImpactPanel node={node} impact={impact} messages={messages} text={text} />
          </section>
        </div> : <p className="workspace-state">{text.noRequirements}</p>)}
    </section>
    <TraceExports path={path + '/exports'} project={project} messages={messages} text={text} locale={locale} />
  </div>
}
