import { Fragment, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { getRecord, listRecords, projectPath, recordPath, writeRecord } from './api'
import { useResource, type DiscoverySource } from './assessment-data'
import { ListState, RecordDialog, TextField, readText } from './directory'
import { classifications, type Candidate, type Capability, type Matrix, type Review } from './fit-gap-data'
import { CatalogCheckbox, CatalogOptions, CatalogSelect, type CatalogProps } from './requirements'
import type { Locale } from './i18n'
import { writeErrorKey, type WriteErrorKey } from './request-errors'

interface MatrixProps extends CatalogProps {
  locale: Locale
}

interface RowProps extends MatrixProps {
  row: Matrix['rows'][number]
  capabilities: Capability[]
  sources: DiscoverySource[]
  updateMatrix: () => void
}

function capabilityName(capability: Capability) {
  const revision = capability.current_revision
  return [revision.product, revision.module, revision.product_version].join(' · ')
}

function RequirementReview({ row, project, capabilities, sources, updateMatrix, messages, text, discovery, locale }: RowProps) {
  const requirement = row.requirement
  const current = requirement.current_revision
  const base = recordPath(projectPath(project.id) + '/requirements', requirement.id)
  const candidatePath = base + '/candidates'
  const reviewPath = base + '/reviews'
  const candidates = useResource((signal) => listRecords<Candidate>(candidatePath, signal), candidatePath)
  const reviews = useResource((signal) => listRecords<Review>(reviewPath, signal), reviewPath)
  const [suggesting, setSuggesting] = useState(false)
  const submittingSuggestion = useRef(false)
  const [suggestionError, setSuggestionError] = useState<WriteErrorKey>()
  const percentage = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 })
  const eligibleSources = new Set(sources.filter((source) => source.status === 'ACTIVE').map((source) => source.current_revision.id))
  const options = capabilities.filter(({ current_revision: revision }) => revision.validity === 'ACTIVE')
  const available = options.filter((record) => !candidates.value?.some((item) => item.capability_id === record.id && item.capability_revision === record.current_revision.revision))

  function candidateInformation(item: Candidate) {
    const capability = capabilities.find(({ id }) => id === item.capability_id)
    const revision = capability?.current_revision
    const verified = revision?.verification_state === 'VERIFIED' && item.capability_revision === revision.revision
    const eligible = verified && revision.validity === 'ACTIVE' && eligibleSources.has(revision.source_revision_id)
    return {
      label: capability ? capabilityName(capability) : item.capability_id,
      verified,
      eligible,
      statement: revision?.revision === item.capability_revision ? revision.statement : '',
    }
  }

  async function suggest() {
    if (submittingSuggestion.current || suggestionError === 'recordWriteUncertain') return
    submittingSuggestion.current = true
    setSuggesting(true)
    setSuggestionError(undefined)
    try {
      await writeRecord(candidatePath + '/suggest', 'POST', { revision: current.revision })
      candidates.refresh()
    } catch (error) {
      const message = writeErrorKey(error)
      setSuggestionError(message)
      if (message === 'recordWriteUncertain') candidates.refresh()
    } finally {
      submittingSuggestion.current = false
      setSuggesting(false)
    }
  }

  return <div className="grid gap-4 border-t p-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h4 className="font-semibold">{text.candidates}</h4>
      {project.status === 'ACTIVE' && <div className="record-actions">
        <Button variant="outline" size="sm" onClick={suggest} disabled={suggesting || suggestionError === 'recordWriteUncertain' || !candidates.value}>{suggesting ? messages.saving : text.suggestions}</Button>
        <RecordDialog title={text.addCandidate} submitLabel={text.addCandidate} messages={messages}
          trigger={<Button variant="outline" size="sm" disabled={!available.length || !candidates.value}>{text.addCandidate}</Button>}
          onSubmit={async (data) => {
            const capability = available.find(({ id }) => id === readText(data, 'capability_id'))
            if (!capability) throw new Error('Missing capability')
            await writeRecord(candidatePath, 'POST', { revision: current.revision, capability_id: capability.id, capability_revision: capability.current_revision.revision })
            candidates.refresh()
          }}>
          <CatalogSelect name="capability_id" label={text.candidateCapability} required>
            {available.map((capability) => <option key={capability.id} value={capability.id}>{capabilityName(capability)} · {text[capability.current_revision.verification_state]}</option>)}
          </CatalogSelect>
        </RecordDialog>
        <RecordDialog title={text.recordReview} submitLabel={text.saveReview} description={text.onlyEligible} messages={messages}
          trigger={<Button className="primary-action" size="sm" disabled={!reviews.value || !candidates.value}>{text.recordReview}</Button>}
          onSubmit={async (data) => {
            await writeRecord(reviewPath, 'POST', {
              revision: current.revision, previous_review_id: reviews.value?.[0]?.id ?? null,
              candidate_ids: data.getAll('candidate_ids').map(String),
              status: readText(data, 'status'), category: readText(data, 'category'), reviewer: readText(data, 'reviewer'),
              rationale: readText(data, 'rationale'), assumptions: readText(data, 'assumptions'), constraints: readText(data, 'constraints'),
              critical_blocker: data.has('critical_blocker'),
            })
            updateMatrix()
          }}>
          <CatalogSelect name="status" label={text.reviewDecision}><option value="APPROVED">{text.APPROVED}</option><option value="REJECTED">{text.REJECTED}</option></CatalogSelect>
          <CatalogSelect name="category" label={text.classification} value="UNKNOWN">{classifications.map((key) => <option key={key} value={key}>{text[key]}</option>)}</CatalogSelect>
          <CatalogOptions name="candidate_ids" label={text.candidates} choices={(candidates.value ?? []).map((candidate) => {
            const info = candidateInformation(candidate)
            return { id: candidate.id, label: info.label + ' · ' + text[candidate.origin] + (info.eligible ? '' : ' · ' + text.candidateIneligible) }
          })} />
          <TextField name="reviewer" label={text.reviewer} required />
          <TextField name="rationale" label={discovery.rationale} required multiline />
          <TextField name="assumptions" label={messages.assumptions} multiline />
          <TextField name="constraints" label={text.constraints} multiline />
          <CatalogCheckbox name="critical_blocker" label={text.criticalBlocker} />
        </RecordDialog>
      </div>}
    </div>
    {suggestionError && <p role="alert" className="text-sm text-destructive">{messages[suggestionError]}</p>}
    {!candidates.value ? <ListState status={candidates.failed ?? 'loading'} retry={candidates.refresh} messages={messages} /> : (
      candidates.value.length ? <Table><TableHeader><TableRow>
        {[text.capability, text.candidateOrigin, text.verification, text.similarity].map((label) => <TableHead key={label} scope="col">{label}</TableHead>)}
      </TableRow></TableHeader><TableBody>{candidates.value.map((item) => {
        const info = candidateInformation(item)
        return <TableRow key={item.id}><TableCell className="whitespace-normal">{info.label} · {discovery.revision} {item.capability_revision}
          {info.statement && <p className="text-sm text-muted-foreground">{info.statement}</p>}
        </TableCell><TableCell>{text[item.origin]}</TableCell><TableCell>{info.verified ? text.VERIFIED : text.UNVERIFIED}
          {!info.eligible && <p className="text-sm text-muted-foreground">{text.candidateIneligible}</p>}</TableCell>
        <TableCell>{item.similarity === null ? '—' : percentage.format(item.similarity)}</TableCell></TableRow>
      })}</TableBody></Table> : <p className="text-sm text-muted-foreground">{text.noCandidates}</p>
    )}
    <details open={row.review_state === 'STALE'}>
      <summary className="font-medium">{text.reviewHistory}</summary>
      {!reviews.value ? <ListState status={reviews.failed ?? 'loading'} retry={reviews.refresh} messages={messages} /> : (
        reviews.value.length ? <div className="mt-2 grid gap-2">{reviews.value.map((review) => <div key={review.id} className="grid gap-2 rounded-md border p-3 text-sm">
          <p className="font-semibold">{text[review.status]} · {text[review.category]} · {review.reviewer} · {discovery.revision} {review.requirement_revision}</p>
          <dl className="scope-values">
            <div><dt>{discovery.rationale}</dt><dd>{review.rationale}</dd></div>
            <div><dt>{messages.assumptions}</dt><dd>{review.assumptions || '—'}</dd></div>
            <div><dt>{text.constraints}</dt><dd>{review.constraints || '—'}</dd></div>
            {review.invalidated_reason && <div><dt>{text.reviewReason}</dt><dd>{review.invalidated_reason}</dd></div>}
          </dl>
        </div>)}</div> : <p className="mt-2 text-sm text-muted-foreground">{text.noReviews}</p>
      )}
    </details>
  </div>
}

export function FitGapPage({ project, messages, text, discovery, locale }: MatrixProps) {
  const base = projectPath(project.id)
  const path = base + '/fit-gap'
  const capabilitiesPath = base + '/capabilities'
  const sourcesPath = base + '/sources'
  const matrix = useResource((signal) => getRecord<Matrix>(path, signal), path)
  const capabilities = useResource((signal) => listRecords<Capability>(capabilitiesPath, signal), capabilitiesPath)
  const sources = useResource((signal) => listRecords<DiscoverySource>(sourcesPath, signal), sourcesPath)
  const [openId, setOpenId] = useState<string>()
  const percentage = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 })

  if (!matrix.value) return <section className="surface"><ListState status={matrix.failed ?? 'loading'} retry={matrix.refresh} messages={messages} /></section>
  const { summary, rows } = matrix.value

  return <div className="grid gap-5">
    <section className="surface" aria-labelledby="fit-gap-coverage">
      <div className="section-toolbar"><h2 id="fit-gap-coverage">{discovery.coverage}</h2></div>
      <dl className="scope-values">
        <div><dt>{discovery.coverage}</dt><dd>{summary.coverage === null ? '—' : percentage.format(summary.coverage)}</dd></div>
        <div><dt>{text.coverageNumerator}</dt><dd>{summary.numerator}</dd></div>
        <div><dt>{text.coverageDenominator}</dt><dd>{summary.denominator}</dd></div>
        <div><dt>{text.criticalBlockers}</dt><dd>{summary.critical_blockers}</dd></div>
        {classifications.map((key) => <div key={key}><dt>{text[key]}</dt><dd>{summary.category_counts[key] ?? 0}</dd></div>)}
      </dl>
    </section>
    <section className="surface" aria-label={text['fit-gap']}>
      {rows.length ? <Table><TableHeader><TableRow>
        {[text.requirement, text.effectiveCategory, text.reviewState, messages.actions].map((label) => <TableHead key={label} scope="col">{label}</TableHead>)}
      </TableRow></TableHeader><TableBody>{rows.map((row) => {
        const { requirement } = row
        const current = requirement.current_revision
        const open = openId === requirement.id
        const panelId = 'review-' + requirement.id
        return <Fragment key={requirement.id}>
          <TableRow>
            <TableCell className="whitespace-normal"><p className="wrap-anywhere font-semibold">{requirement.uid} · {current.statement}</p>
              <p className="text-sm text-muted-foreground">{current.in_scope ? text.inScope : text.outOfScope}</p></TableCell>
            <TableCell>{text[row.effective_category]}</TableCell>
            <TableCell>{text[row.review_state]}</TableCell>
            <TableCell><Button size="sm" variant="outline" aria-expanded={open} aria-controls={open ? panelId : undefined}
              onClick={() => setOpenId(open ? undefined : requirement.id)}>{text.candidates}</Button></TableCell>
          </TableRow>
          {open && <TableRow><TableCell colSpan={4} className="whitespace-normal">
            <div id={panelId} role="region" aria-label={requirement.uid + ' · ' + text.candidates}>
              {capabilities.value && sources.value ? (
                <RequirementReview row={row} project={project} capabilities={capabilities.value} sources={sources.value}
                  updateMatrix={matrix.refresh} messages={messages} text={text} discovery={discovery} locale={locale} />
              ) : <ListState status={capabilities.failed ?? sources.failed ?? 'loading'} retry={() => { capabilities.refresh(); sources.refresh() }} messages={messages} />}
            </div>
          </TableCell></TableRow>}
        </Fragment>
      })}</TableBody></Table> : <p className="workspace-state">{text.emptyRequirements}</p>}
    </section>
  </div>
}
