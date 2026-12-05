import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ApiError, exportsPath, listRecords, projectPath, recordPath, scenariosPath, writeRecord, type Project } from './api'
import { useResource, type Assessment } from './assessment-data'
import { ListState, RecordDialog, TextField, readText } from './directory'
import { formatDate, numberFormat } from './format'
import { localeNames, resolveLocale, type Locale, type Messages } from './i18n'
import { CatalogSelect } from './requirements'
import type { Scenario, ValueText } from './value-data'

interface ReportFile {
  format: 'csv' | 'md' | 'html'
  sha256: string
  byte_count: number
}

interface ReportExport {
  id: string
  project_id: string
  series_id: string
  version: number
  status: 'DRAFT' | 'APPROVED' | 'STALE'
  created_at: string
  assessment_id: string
  assessment_revision: number
  scenario_id: string
  scenario_revision: number
  files: ReportFile[]
  reviewer: string | null
  reason: string | null
}

interface ReportProps {
  project: Project
  text: ValueText
  messages: Messages
  locale: Locale
}

const fileLabels = { csv: 'CSV', md: 'Markdown', html: 'HTML' } satisfies Record<ReportFile['format'], string>

function DraftDialog({ assessments, scenarios, path, refresh, text, messages, locale }: {
  assessments: Assessment[]
  scenarios: Scenario[]
  path: string
  refresh: () => void
  text: ValueText
  messages: Messages
  locale: Locale
}) {
  return <RecordDialog title={text.createDraft} submitLabel={text.createDraft} messages={messages}
    trigger={<Button className="primary-action"><Plus aria-hidden="true" />{text.createDraft}</Button>}
    onSubmit={async (data) => {
      const assessment = assessments.find(({ id }) => id === readText(data, 'assessment_id'))
      const scenario = scenarios.find(({ id }) => id === readText(data, 'scenario_id'))
      const risks = readText(data, 'risks').split(/\r?\n/).map((risk) => risk.trim()).filter(Boolean)
      if (!assessment || !scenario || risks.length > 100 || risks.some((risk) => risk.length > 400)) throw new ApiError(422)
      await writeRecord<ReportExport>(path, 'POST', {
        assessment_id: assessment.id, assessment_revision: assessment.current_revision.revision,
        scenario_id: scenario.id, scenario_revision: scenario.current_revision.revision, risks,
      }, resolveLocale(readText(data, 'document_locale')))
      refresh()
    }}
  >
    <CatalogSelect name="document_locale" label={messages.documentLanguage} value={locale} required>
      {Object.entries(localeNames).map(([code, name]) => <option key={code} value={code} lang={code}>{name}</option>)}
    </CatalogSelect>
    <CatalogSelect name="assessment_id" label={text.assessmentRevision} value="" required>
      <option value="" disabled>{text.chooseAssessment}</option>
      {assessments.map(({ id, current_revision: revision }) => <option key={id} value={id}>
        {revision.name} · {text.revision} {revision.revision}
      </option>)}
    </CatalogSelect>
    <CatalogSelect name="scenario_id" label={text.scenarioRevision} value="" required>
      <option value="" disabled>{text.chooseScenario}</option>
      {scenarios.map(({ id, current_revision: revision }) => <option key={id} value={id}>
        {revision.name} · {text.revision} {revision.revision}
      </option>)}
    </CatalogSelect>
    <TextField name="risks" label={text.reportRisks} multiline maxLength={40100} />
  </RecordDialog>
}

function ApprovalDialog({ path, refresh, text, messages }: {
  path: string
  refresh: () => void
  text: ValueText
  messages: Messages
}) {
  return <RecordDialog title={text.approveReport} submitLabel={text.approveReport} messages={messages}
    trigger={<Button variant="outline" size="sm">{text.approveReport}</Button>}
    onSubmit={async (data) => {
      await writeRecord<ReportExport>(`${path}/approve`, 'POST', {
        reviewer: readText(data, 'reviewer'), reason: readText(data, 'reason'),
      })
      refresh()
    }}
  >
    <TextField name="reviewer" label={text.reviewer} required />
    <TextField name="reason" label={text.reason} multiline maxLength={400} required />
  </RecordDialog>
}

function FileTable({ files, path, locale, text }: { files: ReportFile[]; path: string; locale: Locale; text: ValueText }) {
  return <Table>
    <caption className="sr-only">{text.downloads}</caption>
    <TableHeader><TableRow>
      <TableHead scope="col">{text.downloads}</TableHead>
      <TableHead scope="col">{text.fileSize}</TableHead>
      <TableHead scope="col">{text.sha256}</TableHead>
    </TableRow></TableHeader>
    <TableBody>{files.map((file) => <TableRow key={file.format}>
      <TableCell><a className="font-medium underline underline-offset-4" href={`/api/v1${path}/files/${file.format}`} download>
        {fileLabels[file.format]}
      </a></TableCell>
      <TableCell>{numberFormat(locale).format(file.byte_count)}</TableCell>
      <TableCell className="whitespace-normal"><code className="break-all">{file.sha256}</code></TableCell>
    </TableRow>)}</TableBody>
  </Table>
}

export function ReportsPage({ project, text, messages, locale }: ReportProps) {
  const path = exportsPath(project.id)
  const assessmentsPath = `${projectPath(project.id)}/assessments`
  const valuesPath = scenariosPath(project.id)
  const reports = useResource((signal) => listRecords<ReportExport>(path, signal), path)
  const assessments = useResource((signal) => listRecords<Assessment>(assessmentsPath, signal), assessmentsPath)
  const scenarios = useResource((signal) => listRecords<Scenario>(valuesPath, signal), valuesPath)
  const approvedSeries = new Set(reports.value?.filter(({ status }) => status === 'APPROVED').map(({ series_id }) => series_id))

  return <section className="surface" aria-label={text.reports}>
    <div className="section-toolbar">
      <h2>{text.reports}</h2>
      {project.status === 'ACTIVE' && !!assessments.value?.length && !!scenarios.value?.length &&
        <DraftDialog assessments={assessments.value} scenarios={scenarios.value} path={path} text={text} messages={messages} locale={locale} refresh={reports.refresh} />}
    </div>
    {project.status === 'ACTIVE' && <>
      {!assessments.value && <ListState status={assessments.failed ? 'failed' : 'loading'} retry={assessments.refresh} messages={messages} />}
      {!scenarios.value && <ListState status={scenarios.failed ? 'failed' : 'loading'} retry={scenarios.refresh} messages={messages} />}
      {assessments.value && scenarios.value && (!assessments.value.length || !scenarios.value.length) &&
        <p className="workspace-state">{text.reportPrerequisites}</p>}
    </>}
    {!reports.value ? <ListState status={reports.failed ? 'failed' : 'loading'} retry={reports.refresh} messages={messages} /> :
      reports.value.length ? <div className="divide-y">{reports.value.map((report) => {
        const reportPath = recordPath(path, report.id)
        const assessment = assessments.value?.find(({ id }) => id === report.assessment_id)?.current_revision
        const scenario = scenarios.value?.find(({ id }) => id === report.scenario_id)?.current_revision
        const label = `${text[report.status]} · ${text.reportVersion} ${report.version}`
        const canApprove = project.status === 'ACTIVE' && report.status === 'DRAFT' && !approvedSeries.has(report.series_id)
        return <article key={report.id} aria-label={label}>
          <div className="section-toolbar">
            <div>
              <h3 className="font-semibold">{label}</h3>
              <time className="text-sm text-muted-foreground" dateTime={report.created_at}>{formatDate(locale, report.created_at, true)}</time>
            </div>
            {canApprove && <ApprovalDialog path={reportPath} text={text} messages={messages} refresh={reports.refresh} />}
          </div>
          <dl className="scope-values">
            <div><dt>{text.assessmentRevision}</dt><dd>{assessment?.revision === report.assessment_revision ? assessment.name : report.assessment_id} · {text.revision} {report.assessment_revision}</dd></div>
            <div><dt>{text.scenarioRevision}</dt><dd>{scenario?.revision === report.scenario_revision ? scenario.name : report.scenario_id} · {text.revision} {report.scenario_revision}</dd></div>
            {report.reviewer && <div><dt>{text.reviewer}</dt><dd>{report.reviewer}</dd></div>}
            {report.reason && <div><dt>{text.reason}</dt><dd>{report.reason}</dd></div>}
          </dl>
          <FileTable files={report.files} path={reportPath} locale={locale} text={text} />
        </article>
      })}</div> : <p className="workspace-state">{text.noReports}</p>}
  </section>
}
