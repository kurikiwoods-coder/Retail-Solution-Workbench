import { useId, useRef, useState, type FormEvent } from 'react'
import { FileUp, Plus, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ApiError, getRecord, listRecords, projectPath, recordPath, writeRecord, type Project } from './api'
import { useResource } from './assessment-data'
import { ArchiveFilter, ListState, RecordDialog, TextField, readText } from './directory'
import type { Locale, Messages } from './i18n'
import { KnowledgeCandidates } from './knowledge-candidates'
import { Citation } from './knowledge-citation'
import { knowledgeText, type DocumentRevision, type KnowledgeCitation, type KnowledgeDocument, type KnowledgeText } from './knowledge-data'

interface KnowledgeProps {
  project: Project
  messages: Messages
  locale: Locale
  onNavigate: React.MouseEventHandler<HTMLAnchorElement>
}

interface DocumentAreaProps {
  path: string
  messages: Messages
  text: KnowledgeText
}

function UploadDialog({ path, messages, text, document, refresh }: DocumentAreaProps & {
  document?: KnowledgeDocument
  refresh: () => void
}) {
  const fileId = useId()
  const label = document ? text.revise : text.upload
  const failureMessages = { ...messages, recordInvalid: text.invalidFile }
  return <RecordDialog title={label} description={text.formats} submitLabel={label} messages={failureMessages}
    trigger={<Button size="sm" variant={document ? 'outline' : 'default'} className={document ? undefined : 'primary-action'}>
      <FileUp aria-hidden="true" />{label}
    </Button>}
    onSubmit={async (data) => {
      const file = data.get('document')
      if (!(file instanceof File) || !file.size || file.size > 2 * 1024 * 1024 || !/\.(txt|md|docx)$/i.test(file.name)) throw new ApiError(422)
      const bytes = new Uint8Array(await file.arrayBuffer())
      const blocks: string[] = []
      for (let offset = 0; offset < bytes.length; offset += 8192) {
        blocks.push(String.fromCharCode(...bytes.subarray(offset, offset + 8192)))
      }
      const file_base64 = btoa(blocks.join(''))
      await writeRecord(path, 'POST', {
        title: readText(data, 'title'), file_name: file.name, file_base64,
        provider_eligible: data.has('provider_eligible'), ...(document && { revision: document.revision }),
      })
      refresh()
    }}
  >
    <TextField name="title" label={text.documentTitle} value={document?.current_revision?.title} required />
    <div className="grid gap-2">
      <label htmlFor={fileId} className="text-sm font-medium">{text.documentFile}</label>
      <Input id={fileId} name="document" type="file" accept=".txt,.md,.docx" required />
    </div>
    <label className="flex items-start gap-2 text-sm">
      <input className="mt-1" name="provider_eligible" type="checkbox" />{text.authorize}
    </label>
  </RecordDialog>
}

function RevisionDetails({ entry, text, onSearch }: {
  entry: DocumentRevision
  text: KnowledgeText
  onSearch?: (entry: DocumentRevision) => void
}) {
  return <div className="grid gap-2 text-sm">
    <p className="font-medium wrap-anywhere">{entry.title} · {text.revision} {entry.revision}</p>
    <div className="record-actions text-muted-foreground">
      <span className="wrap-anywhere">{entry.file_name}</span>
      <span>{entry.format}</span>
      <span>{text.chunks} {entry.chunk_count}</span>
      <span>{entry.provider_eligible ? text.eligible : text.localOnly}</span>
    </div>
    <p className="wrap-anywhere text-muted-foreground">SHA-256 <code>{entry.sha256}</code></p>
    {onSearch && <div><Button variant="outline" size="sm" onClick={() => onSearch(entry)}>{text.searchRevision}</Button></div>}
  </div>
}

function RevisionHistory({ path, text, messages, onSearch }: DocumentAreaProps & {
  onSearch: (entry: DocumentRevision) => void
}) {
  const history = useResource((signal) => listRecords<DocumentRevision>(path, signal), path)
  return !history.value ? <ListState status={history.failed ?? 'loading'} retry={history.refresh} messages={messages} /> :
    <ul className="grid gap-3">{history.value.map((entry) => <li key={entry.id} className="rounded-md border p-3">
      <RevisionDetails entry={entry} text={text} onSearch={onSearch} />
    </li>)}</ul>
}

function DocumentList({ project, path, text, messages, onSearch, onChange }: DocumentAreaProps & {
  project: Project
  onSearch: (entry: DocumentRevision) => void
  onChange: () => void
}) {
  const [archived, setArchived] = useState(false)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const documents = useResource((signal) => listRecords<KnowledgeDocument>(path, signal, true), path, true)
  const visible = documents.value?.filter((record) => archived || record.status !== 'ARCHIVED')
  function refresh() {
    documents.refresh()
    onChange()
  }

  return <section className="surface" aria-label={text.documents}>
    <div className="section-toolbar">
      <h2>{text.documents}</h2>
      <div className="record-actions">
        <ArchiveFilter enabled={archived} onChange={setArchived} messages={messages} />
        {project.status === 'ACTIVE' && <UploadDialog path={path} text={text} messages={messages} refresh={refresh} />}
      </div>
    </div>
    {!visible || documents.failed ? <ListState status={documents.failed ?? 'loading'} retry={documents.refresh} messages={messages} /> :
      visible.length ? <div className="divide-y">
        {visible.map((record) => {
          const source = recordPath(path, record.id)
          const revisions = source + '/revisions'
          const current = record.current_revision
          return <article key={record.id} className="grid min-w-0 gap-3 p-4" aria-label={current?.title ?? record.id}>
            {record.status === 'ARCHIVED' && <p className="text-sm text-muted-foreground">{messages.archived}</p>}
            {current ? <RevisionDetails entry={current} text={text} /> :
              <p className="text-sm text-muted-foreground">{text.externalRevision}</p>}
            {project.status === 'ACTIVE' && record.status === 'ACTIVE' && <div className="record-actions">
              <UploadDialog document={record} path={revisions} text={text} messages={messages} refresh={refresh} />
              <RecordDialog title={text.archive} description={messages.archiveDescription} submitLabel={text.archive} messages={messages}
                trigger={<Button variant="outline" size="sm">{text.archive}</Button>}
                onSubmit={async () => {
                  await writeRecord(source + '/archive', 'POST', { revision: record.revision })
                  refresh()
                }}
              >
                <p className="text-sm wrap-anywhere">{current?.title ?? record.id}</p>
              </RecordDialog>
            </div>}
            <details onToggle={(event) => {
              const open = event.currentTarget.open
              setExpanded((items) => {
                const next = new Set(items)
                if (open) next.add(record.id)
                else next.delete(record.id)
                return next
              })
            }}>
              <summary className="cursor-pointer text-sm font-medium">{text.versionHistory}</summary>
              {expanded.has(record.id) && <div className="mt-2">
                <RevisionHistory key={record.revision} path={revisions} text={text} messages={messages} onSearch={onSearch} />
              </div>}
            </details>
          </article>
        })}
      </div> : <p className="workspace-state">{text.noDocuments}</p>}
  </section>
}

function EvidenceAction({ path, messages, text }: DocumentAreaProps) {
  const [saved, setSaved] = useState(false)
  return saved ? <p className="text-sm font-medium" role="status">{text.savedEvidence}</p> :
    <RecordDialog title={text.saveEvidence} submitLabel={text.saveEvidence} messages={messages}
      trigger={<Button variant="outline" size="sm">{text.saveEvidence}</Button>}
      onSubmit={async () => {
        await writeRecord(path, 'POST', {})
        setSaved(true)
      }}
    />
}

function SearchResults({ path, messages, text, query, citationPath }: DocumentAreaProps & { query: string; citationPath?: string }) {
  const results = useResource((signal) => getRecord<KnowledgeCitation[]>(path, signal), path)
  if (!results.value) return <ListState status={results.failed ?? 'loading'} retry={results.refresh} messages={messages} />
  if (!results.value.length) return <p role="status" className="text-sm text-muted-foreground">{text.noResults}</p>
  return <ul className="grid gap-3">{results.value.map((entry) => <li key={entry.chunk_id} className="grid justify-items-start gap-3 rounded-md border p-3">
    <Citation entry={entry} text={text} query={query} />
    {citationPath && <EvidenceAction path={recordPath(citationPath, entry.chunk_id) + '/evidence'} messages={messages} text={text} />}
  </li>)}</ul>
}

export function KnowledgePage({ project, messages, locale, onNavigate }: KnowledgeProps) {
  const path = projectPath(project.id) + '/knowledge'
  const text = knowledgeText[locale]
  const searchId = useId()
  const searchInput = useRef<HTMLInputElement>(null)
  const [pin, setPin] = useState<DocumentRevision>()
  const [search, setSearch] = useState<{ path: string; query: string; sequence: number }>()
  const [update, setUpdate] = useState(0)

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const q = searchInput.current?.value.trim() ?? ''
    if (!q) return
    const params = new URLSearchParams({ q })
    if (pin) {
      params.set('source_id', pin.source_id)
      params.set('revision', String(pin.revision))
    }
    setSearch((previous) => ({ path: path + '/search?' + params, query: q, sequence: (previous?.sequence ?? 0) + 1 }))
  }

  return <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5">
    <DocumentList project={project} path={path + '/documents'} messages={messages} text={text}
      onSearch={(entry) => { setPin(entry); setSearch(undefined); searchInput.current?.focus() }}
      onChange={() => { setUpdate((previous) => previous + 1); if (!pin) setSearch(undefined) }}
    />
    <section className="surface" aria-label={text.search}>
      <div className="section-toolbar"><h2>{text.search}</h2></div>
      <div className="grid gap-3 p-4">
        <form className="grid gap-2" onSubmit={submitSearch}>
          <label htmlFor={searchId} className="text-sm font-medium">{text.query}</label>
          <div className="flex flex-wrap gap-2">
            <Input ref={searchInput} id={searchId} type="search" className="flex-1 min-w-36" maxLength={200} required />
            <Button type="submit" variant="outline"><Search aria-hidden="true" />{text.find}</Button>
          </div>
        </form>
        {pin ? <div className="record-actions">
          <p className="text-sm text-muted-foreground wrap-anywhere">{text.pinnedSearch} · {pin.title} · {text.revision} {pin.revision}</p>
          <Button variant="outline" size="sm" onClick={() => { setPin(undefined); setSearch(undefined); searchInput.current?.focus() }}>{text.searchCurrent}</Button>
        </div> : <p className="text-sm text-muted-foreground">{text.currentSearch}</p>}
        {search && <SearchResults key={search.sequence} path={search.path} messages={messages} text={text} query={search.query}
          citationPath={!pin && project.status === 'ACTIVE' ? path + '/citations' : undefined} />}
      </div>
    </section>
    <KnowledgeCandidates path={path} project={project} messages={messages} text={text} locale={locale} update={update} onNavigate={onNavigate} />
  </div>
}
