import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ApiError, listRecords, recordPath, scenariosPath, writeRecord, type Project } from './api'
import { useResource } from './assessment-data'
import { ListState, RecordDialog, TextField, readText } from './directory'
import { currencyFormat, numberFormat, percentFormat } from './format'
import type { Locale, Messages } from './i18n'
import { lineKinds, variantKeys, type CashLine, type LineKind, type Scenario, type ScenarioInput, type ScenarioResult, type ScenarioRevision, type ValueText, type VariantKey } from './value-data'

type RowIds = Record<VariantKey, Record<LineKind, string[]>>
const maxLines = 100
const decimalPattern = String.raw`(?:[0-9]{1,18}(?:\.[0-9]{1,6})?|\.[0-9]{1,6})`
const annualAmountsPattern = `${decimalPattern}(?:\\s*,\\s*${decimalPattern})*`

interface ScenarioRecordProps {
  text: ValueText
  messages: Messages
  locale: Locale
}

function rowIds(revision?: ScenarioRevision): RowIds {
  function variantRows(key: VariantKey) {
    return {
      recurring_costs: revision?.variants[key].recurring_costs.map(({ id }) => id) ?? [],
      recurring_benefits: revision?.variants[key].recurring_benefits.map(({ id }) => id) ?? [],
    }
  }
  return { LOW: variantRows('LOW'), BASE: variantRows('BASE'), HIGH: variantRows('HIGH') }
}

function NumericField({ name, label, value, pattern = decimalPattern, required = false }: {
  name: string
  label: string
  value?: string
  pattern?: string
  required?: boolean
}) {
  return <label className="grid gap-2 text-sm font-medium">{label}
    <Input name={name} inputMode="decimal" defaultValue={value} pattern={pattern} required={required} autoComplete="off" />
  </label>
}

function CashFields({ prefix, line, text, remove }: { prefix: string; line?: CashLine; text: ValueText; remove: () => void }) {
  return <div className="grid gap-3 rounded-md border p-3">
    <TextField name={`${prefix}-label`} label={text.lineName} value={line?.label} required />
    <NumericField name={`${prefix}-amounts`} label={text.annualAmounts} value={line?.amounts.join(', ')} pattern={annualAmountsPattern} required />
    <TextField name={`${prefix}-assumption`} label={text.lineAssumption} value={line?.assumption} maxLength={400} />
    <Button type="button" size="sm" variant="outline" className="justify-self-start" onClick={remove}>{text.removeLine}</Button>
  </div>
}

function ScenarioEditor({ collection, scenario, text, messages, refresh }: {
  collection: string
  scenario?: Scenario
  text: ValueText
  messages: Messages
  refresh: () => void
}) {
  const revision = scenario?.current_revision
  const [rows, setRows] = useState(() => rowIds(revision))
  const title = revision ? text.createRevision : text.newScenario

  function changeRows(key: VariantKey, kind: LineKind, ids: string[]) {
    setRows((current) => ({ ...current, [key]: { ...current[key], [kind]: ids } }))
  }

  async function save(data: FormData) {
    const currency = readText(data, 'currency').toUpperCase()
    const horizon = Number(readText(data, 'horizon_years'))
    function cashLines(key: VariantKey, kind: LineKind) {
      return rows[key][kind].map((id) => {
        const prefix = `${key}-${kind}-${id}`
        const amounts = readText(data, `${prefix}-amounts`).split(',').map((amount) => amount.trim())
        if (amounts.length !== 1 && amounts.length !== horizon) throw new ApiError(422)
        return {
          id, currency, amounts,
          label: readText(data, `${prefix}-label`),
          assumption: readText(data, `${prefix}-assumption`),
        }
      })
    }
    function variant(key: VariantKey) {
      const annualCogs = readText(data, `${key}-annual_cogs`)
      const daysReduced = readText(data, `${key}-days_reduced`)
      if (Boolean(annualCogs) !== Boolean(daysReduced)) throw new ApiError(422)
      return {
        initial_cost: readText(data, `${key}-initial_cost`),
        recurring_costs: cashLines(key, 'recurring_costs'),
        recurring_benefits: cashLines(key, 'recurring_benefits'),
        inventory: annualCogs ? { annual_cogs: annualCogs, days_reduced: daysReduced } : null,
      }
    }
    const payload: ScenarioInput = {
      name: readText(data, 'name'),
      currency,
      horizon_years: horizon,
      assumptions: readText(data, 'assumptions'),
      risks: readText(data, 'risks'),
      variants: { LOW: variant('LOW'), BASE: variant('BASE'), HIGH: variant('HIGH') },
    }
    if (scenario && revision) {
      await writeRecord(`${recordPath(collection, scenario.id)}/revisions`, 'POST', { ...payload, revision: revision.revision })
    } else {
      await writeRecord(collection, 'POST', payload)
    }
    setRows(rowIds())
    refresh()
  }

  return <RecordDialog title={title} submitLabel={revision ? text.createRevision : text.createScenario} messages={messages}
    trigger={<Button size={revision ? 'sm' : 'default'} variant={revision ? 'outline' : 'default'}
      className={revision ? undefined : 'primary-action'} onClick={() => setRows(rowIds(revision))}>
      {!revision && <Plus aria-hidden="true" />}{title}
    </Button>}
    onSubmit={save}
  >
    <div className="scenario-editor grid gap-4">
      <TextField name="name" label={text.scenarioName} value={revision?.name} required />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-2 text-sm font-medium">{text.currency}
          <Input name="currency" defaultValue={revision?.currency ?? 'USD'} maxLength={3} pattern="[A-Za-z]{3}" required autoComplete="off" />
        </label>
        <label className="grid gap-2 text-sm font-medium">{text.horizon}
          <Input name="horizon_years" type="number" defaultValue={revision?.horizon_years ?? 3} min={1} max={50} required />
        </label>
      </div>
      <TextField name="assumptions" label={text.assumptions} value={revision?.assumptions} multiline />
      <TextField name="risks" label={text.risks} value={revision?.risks} multiline />
      <p className="text-sm text-muted-foreground">{text.amountsHelp}</p>
      {variantKeys.map((key) => {
        const saved = revision?.variants[key]
        return <fieldset key={key} className="grid gap-4 rounded-md border p-3">
          <legend className="px-1 text-sm font-semibold">{text[key]}</legend>
          <NumericField name={`${key}-initial_cost`} label={text.initialCost} value={saved?.initial_cost ?? '0'} required />
          {lineKinds.map((kind) => <fieldset key={kind} className="grid gap-2">
            <legend className="mb-1 text-sm font-medium">{text[kind]}</legend>
            {rows[key][kind].map((id) => <CashFields key={id} prefix={`${key}-${kind}-${id}`} text={text}
              line={saved?.[kind].find((item) => item.id === id)}
              remove={() => changeRows(key, kind, rows[key][kind].filter((item) => item !== id))}
            />)}
            <Button size="sm" type="button" variant="outline" className="justify-self-start" disabled={rows[key][kind].length >= maxLines}
              onClick={() => changeRows(key, kind, [...rows[key][kind], crypto.randomUUID()])}>
              <Plus aria-hidden="true" />{kind === 'recurring_costs' ? text.addCost : text.addBenefit}
            </Button>
          </fieldset>)}
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-medium">{text.inventoryInputs}</legend>
            <p className="text-sm text-muted-foreground">{text.inventoryHelp}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <NumericField name={`${key}-annual_cogs`} label={text.annualCogs} value={saved?.inventory?.annual_cogs} />
              <NumericField name={`${key}-days_reduced`} label={text.daysReduced} value={saved?.inventory?.days_reduced} />
            </div>
          </fieldset>
        </fieldset>
      })}
    </div>
  </RecordDialog>
}

function payback(result: ScenarioResult, text: ValueText, decimal: Intl.NumberFormat) {
  if (result.payback_years !== null) return `${decimal.format(result.payback_years as `${number}`)} ${text.years}`
  return result.payback_status === 'NON_POSITIVE_NET' ? text.nonPositiveNet : text.notReached
}

function ScenarioResultView({ revision, text, locale }: { revision: ScenarioRevision; text: ValueText; locale: Locale }) {
  const percent = percentFormat(locale, 4)
  const decimal = numberFormat(locale, { maximumFractionDigits: 20 })
  const currency = currencyFormat(locale, revision.currency)
  const money = (value: string) => currency.format(value as `${number}`)
  return <>
    <Table>
      <caption className="sr-only">{revision.name} · {text.revision} {revision.revision}</caption>
      <TableHeader><TableRow>
        <TableHead scope="col">{text.scenario}</TableHead>
        {[text.tco, text.totalBenefits, text.netBenefit, text.roi, text.payback, text.inventory].map((label) => <TableHead key={label} scope="col">{label}</TableHead>)}
      </TableRow></TableHeader>
      <TableBody>{variantKeys.map((key) => {
        const result = revision.results[key]
        return <TableRow key={key}>
          <th scope="row" className="text-left font-medium">{text[key]}</th>
          <TableCell>{money(result.tco)}</TableCell>
          <TableCell>{money(result.total_benefits)}</TableCell>
          <TableCell>{result.annual_net_benefit === null ? text.varies : money(result.annual_net_benefit)}</TableCell>
          <TableCell>{result.roi_ratio === null ? text.zeroTco : percent.format(result.roi_ratio)}</TableCell>
          <TableCell>{payback(result, text, decimal)}</TableCell>
          <TableCell>{result.inventory_capital_release === null ? '—' : money(result.inventory_capital_release)}</TableCell>
        </TableRow>
      })}</TableBody>
    </Table>
    <p className="px-4 py-2 text-sm text-muted-foreground">{text.inventoryNote}</p>
    <dl className="scope-values">
      <div><dt>{text.assumptions}</dt><dd>{revision.assumptions || '—'}</dd></div>
      <div><dt>{text.risks}</dt><dd>{revision.risks || '—'}</dd></div>
    </dl>
    <div className="grid gap-2 px-4 pb-4">
      {variantKeys.map((key) => {
        const result = revision.results[key]
        const variant = revision.variants[key]
        return <details key={key} className="rounded-md border px-3 py-2 text-sm">
          <summary className="font-medium">{text[key]} · {text.cashFlows}</summary>
          <Table>
            <caption className="sr-only">{text[key]} · {text.cashFlows}</caption>
            <TableHeader><TableRow>{[text.year, text.recurring_benefits, text.recurring_costs, text.netBenefit, text.cumulativeCashFlow].map((label) => <TableHead key={label} scope="col">{label}</TableHead>)}</TableRow></TableHeader>
            <TableBody>{result.annual_cash_flows.map((flow) => <TableRow key={flow.year}>
              <th scope="row" className="text-left font-medium">{flow.year}</th>
              <TableCell>{money(flow.benefits)}</TableCell><TableCell>{money(flow.recurring_costs)}</TableCell>
              <TableCell>{money(flow.net_benefit)}</TableCell><TableCell>{money(flow.cumulative_cash_flow)}</TableCell>
            </TableRow>)}</TableBody>
          </Table>
          <div className="grid gap-2 px-3 py-2">
            <h5 className="font-semibold">{text.inputs}</h5>
            <p>{text.initialCost} · {money(variant.initial_cost)}</p>
            <p>{text.payback} · {result.payback_method === 'STABLE' ? text.stable : text.yearEnd}</p>
            {variant.inventory && <p>{text.annualCogs} · {money(variant.inventory.annual_cogs)} / {text.daysReduced} · {decimal.format(variant.inventory.days_reduced as `${number}`)}</p>}
            {lineKinds.map((kind) => !!variant[kind].length && <div key={kind}>
              <p className="font-medium">{text[kind]}</p>
              <ul className="ml-5 list-disc break-words">{variant[kind].map((line) => <li key={line.id}>
                {line.label} · {line.amounts.map(money).join(' · ')}{line.assumption && ` · ${line.assumption}`}
              </li>)}</ul>
            </div>)}
          </div>
        </details>
      })}
    </div>
  </>
}

function ScenarioHistory({ path, current, ...props }: ScenarioRecordProps & { path: string; current: number }) {
  const history = useResource((signal) => listRecords<ScenarioRevision>(path, signal), path)
  if (!history.value) return <ListState status={history.failed ? 'failed' : 'loading'} retry={history.refresh} messages={props.messages} />
  const { text } = props
  const revisions = history.value.filter((revision) => revision.revision !== current)
  return <div className="grid gap-2 px-4 pb-4">
    {!revisions.length && <p className="text-sm text-muted-foreground">{text.noPriorRevisions}</p>}
    {revisions.map((revision) => <details key={revision.revision} className="rounded-md border py-2">
      <summary className="px-4 text-sm font-medium">
        {text.revision} {revision.revision} · {revision.name} · {revision.currency} · {text.formula} {revision.formula_version}
      </summary>
      <ScenarioResultView revision={revision} text={text} locale={props.locale} />
    </details>)}
  </div>
}

export function ScenariosPage({ project, text, messages, locale }: ScenarioRecordProps & { project: Project }) {
  const path = scenariosPath(project.id)
  const scenarios = useResource((signal) => listRecords<Scenario>(path, signal), path)
  const [history, setHistory] = useState<string>()
  return <section className="surface" aria-label={text.scenarios}>
    <div className="section-toolbar">
      <h2>{text.scenarios}</h2>
      {project.status === 'ACTIVE' && <ScenarioEditor collection={path} text={text} messages={messages} refresh={scenarios.refresh} />}
    </div>
    {!scenarios.value ? <ListState status={scenarios.failed ? 'failed' : 'loading'} retry={scenarios.refresh} messages={messages} /> :
      scenarios.value.length ? <div className="divide-y">{scenarios.value.map((scenario) => {
        const revision = scenario.current_revision
        return <article key={scenario.id} aria-label={revision.name}>
          <div className="section-toolbar">
            <div className="min-w-0 break-words">
              <h3 className="font-semibold">{revision.name}</h3>
              <p className="text-sm text-muted-foreground">
                {text.revision} {revision.revision} · {revision.currency} · {revision.horizon_years} {text.years} · {text.formula} {revision.formula_version}
              </p>
            </div>
            <div className="record-actions">
              {project.status === 'ACTIVE' && <ScenarioEditor collection={path} scenario={scenario} text={text} messages={messages} refresh={scenarios.refresh} />}
              <Button type="button" size="sm" variant="outline" aria-expanded={history === scenario.id}
                onClick={() => setHistory(history === scenario.id ? undefined : scenario.id)}>{text.history}</Button>
            </div>
          </div>
          <ScenarioResultView revision={revision} text={text} locale={locale} />
          {history === scenario.id && <ScenarioHistory key={revision.revision} current={revision.revision}
            path={`${recordPath(path, scenario.id)}/revisions`} text={text} messages={messages} locale={locale} />}
        </article>
      })}</div> : <p className="workspace-state">{text.noScenarios}</p>}
  </section>
}
