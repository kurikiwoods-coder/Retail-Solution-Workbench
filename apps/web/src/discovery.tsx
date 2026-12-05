import { useId, useState } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { listRecords, projectPath, recordPath, stakeholdersPath, writeRecord, type Project, type Stakeholder } from './api'
import { authorizations, sourceTypes, useResource, type DiscoverySource, type DiscoveryText, type Evidence, type SourceRevision } from './assessment-data'
import { ArchiveFilter, ListState, RecordDialog, TextField, readText } from './directory'
import type { Messages } from './i18n'

interface DiscoveryProps {
  project: Project
  messages: Messages
  text: DiscoveryText
}

function SourceFields({ revision, project, text }: { revision?: SourceRevision; project: Project; text: DiscoveryText }) {
  const path = stakeholdersPath(project.id)
  const { value: stakeholders } = useResource((signal) => listRecords<Stakeholder>(path, signal, true), path)
  return <>
    <TextField name="title" label={text.sourceTitle} value={revision?.title} required />
    <label className="grid gap-2 text-sm font-medium">{text.sourceType}
      <select className="record-input" name="type" defaultValue={revision?.type ?? 'INTERVIEW'}>
        {sourceTypes.map((type) => <option key={type} value={type}>{text[type]}</option>)}
      </select>
    </label>
    <TextField name="origin" label={text.origin} value={revision?.origin} maxLength={400} required />
    <label className="grid gap-2 text-sm font-medium">{text.authorization}
      <select className="record-input" name="authorization" defaultValue={revision?.authorization ?? 'UNREVIEWED'}>
        {authorizations.map((authorization) => <option key={authorization} value={authorization}>{text[authorization]}</option>)}
      </select>
    </label>
    <StakeholderField stakeholders={stakeholders} stakeholderId={revision?.stakeholder_id ?? ''} text={text} />
    <TextField name="content" label={text.content} value={revision?.content} maxLength={100000} multiline required />
  </>
}

function StakeholderField({ stakeholders, stakeholderId, text }: { stakeholders?: Stakeholder[]; stakeholderId: string; text: DiscoveryText }) {
  const [selected, setSelected] = useState(stakeholderId)
  return <label className="grid gap-2 text-sm font-medium">{text.stakeholder}
    <select className="record-input" name="stakeholder_id" disabled={!stakeholders} value={selected} onChange={(event) => setSelected(event.target.value)}>
      <option value="">{text.noStakeholder}</option>
      {stakeholders?.filter((person) => person.status === 'ACTIVE' || person.id === stakeholderId).map((person) => (
        <option key={person.id} value={person.id}>{person.name}</option>
      ))}
    </select>
  </label>
}

function SourceHistory({ path, text, messages }: { path: string; text: DiscoveryText; messages: Messages }) {
  const history = useResource((signal) => listRecords<SourceRevision>(path, signal), path)
  return <div className="grid gap-3">
    {!history.value && <ListState status={history.failed ? 'failed' : 'loading'} retry={history.refresh} messages={messages} />}
    {history.value?.map((revision) => <details key={revision.id} className="rounded-md border p-3">
      <summary className="font-medium">{text.revision} {revision.revision} · {revision.title}</summary>
      <dl className="scope-values">
        <div><dt>{text.sourceType}</dt><dd>{text[revision.type]}</dd></div>
        <div><dt>{text.origin}</dt><dd>{revision.origin}</dd></div>
        <div><dt>{text.authorization}</dt><dd>{text[revision.authorization]}</dd></div>
        <div><dt>{text.digest}</dt><dd><code>{revision.sha256}</code></dd></div>
      </dl>
      <p className="whitespace-pre-wrap wrap-anywhere text-sm">{revision.content}</p>
    </details>)}
  </div>
}

function EvidenceFields({ sources, sourcePath, messages, text }: { sources: DiscoverySource[]; sourcePath: string; messages: Messages; text: DiscoveryText }) {
  const [sourceId, setSourceId] = useState(sources[0]?.id ?? '')
  const revisionPath = `${recordPath(sourcePath, sourceId)}/revisions`
  const controlId = useId()
  return <>
    <div className="grid gap-2">
      <Label htmlFor={controlId}>{text.sources}</Label>
      <select id={controlId} className="record-input" value={sourceId} onChange={(event) => setSourceId(event.target.value)}>
        {sources.map((source) => <option key={source.id} value={source.id}>{source.current_revision.title}</option>)}
      </select>
    </div>
    {sourceId && <EvidenceRevisionField key={revisionPath} path={revisionPath} messages={messages} text={text} />}
    <TextField name="locator" label={text.locator} maxLength={400} required />
    <TextField name="excerpt" label={text.excerpt} multiline required />
  </>
}

function EvidenceRevisionField({ path, messages, text }: { path: string; messages: Messages; text: DiscoveryText }) {
  const revisions = useResource((signal) => listRecords<SourceRevision>(path, signal), path)
  return <>
    <label className="grid gap-2 text-sm font-medium">{text.sourceRevision}
      <select className="record-input" name="source_revision_id" required>
        <option value="" disabled>{revisions.failed ? messages.recordLoadFailed : messages.recordLoading}</option>
        {revisions.value?.map((revision) => <option key={revision.id} value={revision.id}>{revision.title} · {text.revision} {revision.revision}</option>)}
      </select>
    </label>
    {revisions.failed && <Button type="button" variant="outline" onClick={revisions.refresh}>{messages.retry}</Button>}
  </>
}

export function DiscoveryPage({ project, messages, text }: DiscoveryProps) {
  const sourcePath = `${projectPath(project.id)}/sources`
  const evidencePath = `${projectPath(project.id)}/evidence`
  const sources = useResource((signal) => listRecords<DiscoverySource>(sourcePath, signal, true), sourcePath)
  const evidence = useResource((signal) => listRecords<Evidence>(evidencePath, signal, true), evidencePath)
  const [showArchivedSources, setShowArchivedSources] = useState(false)
  const [showArchivedEvidence, setShowArchivedEvidence] = useState(false)
  const writable = project.status === 'ACTIVE'
  const activeSources = sources.value?.filter((source) => source.status === 'ACTIVE') ?? []
  const visibleSources = showArchivedSources ? sources.value ?? [] : activeSources
  const visibleEvidence = evidence.value?.filter((item) => showArchivedEvidence || (
    item.status === 'ACTIVE' && activeSources.some((source) => source.id === item.source_id)
  )) ?? []

  function sourceDialog(source?: DiscoverySource) {
    const revision = source?.current_revision
    const title = revision ? text.reviseSource : text.newSource
    return <RecordDialog title={title} submitLabel={revision ? messages.saveChanges : text.createSource} messages={messages}
      trigger={<Button size={revision ? 'sm' : 'default'} variant={revision ? 'outline' : 'default'} className={revision ? undefined : 'primary-action'}>
        {!revision && <Plus aria-hidden="true" />}{title}
      </Button>}
      onSubmit={async (data) => {
        const fields = {
          title: readText(data, 'title'), type: readText(data, 'type'), origin: readText(data, 'origin'),
          authorization: readText(data, 'authorization'), content: String(data.get('content') ?? ''),
          stakeholder_id: data.has('stakeholder_id') ? readText(data, 'stakeholder_id') || null : revision?.stakeholder_id ?? null,
        }
        if (source && revision) {
          await writeRecord(`${recordPath(sourcePath, source.id)}/revisions`, 'POST', { ...fields, revision: revision.revision })
          evidence.refresh()
        } else {
          await writeRecord(sourcePath, 'POST', fields)
        }
        sources.refresh()
      }}>
      <SourceFields revision={revision} project={project} text={text} />
    </RecordDialog>
  }

  return <div className="grid gap-5">
    <section className="surface" aria-labelledby="discovery-sources">
      <div className="section-toolbar"><h2 id="discovery-sources">{text.sources}</h2>{writable && sourceDialog()}</div>
      {!sources.value ? <ListState status={sources.failed ? 'failed' : 'loading'} retry={sources.refresh} messages={messages} /> : <>
        <div className="table-toolbar"><ArchiveFilter enabled={showArchivedSources} onChange={setShowArchivedSources} messages={messages} /></div>
        {visibleSources.length ? <div className="divide-y">{visibleSources.map((source) => {
          const revision = source.current_revision
          const path = recordPath(sourcePath, source.id)
          return <article key={source.id} className="grid gap-3 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><h3 className="font-semibold">{revision.title}</h3><p className="text-sm text-muted-foreground">{text[revision.type]} · {revision.origin} · {text[revision.authorization]} · {text.revision} {revision.revision}{source.status === 'ARCHIVED' && ` · ${messages.archived}`}</p></div>
              {writable && source.status === 'ACTIVE' && <div className="record-actions">
                {sourceDialog(source)}
                <RecordDialog title={text.archiveSource} description={messages.archiveDescription} submitLabel={text.archiveSource} messages={messages}
                  trigger={<Button size="sm" variant="outline">{text.archiveSource}</Button>}
                  onSubmit={async () => { await writeRecord(`${path}/archive`, 'POST', { revision: revision.revision }); sources.refresh(); evidence.refresh() }} />
              </div>}
            </div>
            <SourceHistoryPanel path={`${path}/revisions`} title={text.sourceRevisions} text={text} messages={messages} />
          </article>
        })}</div> : <p className="workspace-state">{text.noSources}</p>}
      </>}
    </section>
    <section className="surface" aria-labelledby="discovery-evidence">
      <div className="section-toolbar"><h2 id="discovery-evidence">{text.evidence}</h2>
        {writable && <RecordDialog title={text.newEvidence} submitLabel={text.createEvidence} messages={messages}
          trigger={<Button className="primary-action" disabled={!activeSources.length}><Plus aria-hidden="true" />{text.newEvidence}</Button>}
          onSubmit={async (data) => {
            await writeRecord(evidencePath, 'POST', { source_revision_id: readText(data, 'source_revision_id'), locator: readText(data, 'locator'), excerpt: String(data.get('excerpt') ?? '') })
            evidence.refresh()
          }}><EvidenceFields sources={activeSources} sourcePath={sourcePath} messages={messages} text={text} /></RecordDialog>}
      </div>
      {!evidence.value ? <ListState status={evidence.failed ? 'failed' : 'loading'} retry={evidence.refresh} messages={messages} /> : <>
        <div className="table-toolbar"><ArchiveFilter enabled={showArchivedEvidence} onChange={setShowArchivedEvidence} messages={messages} /></div>
        {visibleEvidence.length ? <Table>
          <TableHeader><TableRow>{[text.locator, text.excerpt, text.sourceRevision, messages.actions].map((heading) => <TableHead key={heading} scope="col">{heading}</TableHead>)}</TableRow></TableHeader>
          <TableBody>{visibleEvidence.map((item) => <TableRow key={item.id}>
            <TableCell className="whitespace-normal">{item.locator}</TableCell>
            <TableCell className="whitespace-pre-wrap wrap-anywhere">{item.excerpt}</TableCell>
            <TableCell><details><summary>{item.source_revision_title} · {text.revision} {item.source_revision}</summary>
              {item.source_revision !== item.current_source_revision && <p>{text.supersededSourceRevision}</p>}
              <p>{text.sourceRevision} <code>{item.source_revision_id}</code></p><p>{text.digest} <code>{item.sha256}</code></p>
            </details></TableCell>
            <TableCell>{item.status === 'ARCHIVED' ? messages.archived : writable && activeSources.some((source) => source.id === item.source_id) && (
              <RecordDialog title={text.archiveEvidence} description={messages.archiveDescription} submitLabel={text.archiveEvidence} messages={messages}
                trigger={<Button size="sm" variant="outline">{text.archiveEvidence}</Button>}
                onSubmit={async () => { await writeRecord(`${recordPath(evidencePath, item.id)}/archive`, 'POST', {}); evidence.refresh() }} />
            )}</TableCell>
          </TableRow>)}</TableBody>
        </Table> : <p className="workspace-state">{text.noEvidence}</p>}
      </>}
    </section>
  </div>
}

function SourceHistoryPanel({ path, title, text, messages }: { path: string; title: string; text: DiscoveryText; messages: Messages }) {
  const [open, setOpen] = useState(false)
  return <details onToggle={(event) => setOpen(event.currentTarget.open)} className="text-sm">
    <summary>{title}</summary>
    {open && <div className="mt-2"><SourceHistory path={path} messages={messages} text={text} /></div>}
  </details>
}
