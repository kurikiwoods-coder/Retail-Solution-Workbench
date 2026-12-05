import type { Locale } from './i18n'

export const variantKeys = ['LOW', 'BASE', 'HIGH'] as const
export const lineKinds = ['recurring_costs', 'recurring_benefits'] as const
export type VariantKey = typeof variantKeys[number]
export type LineKind = typeof lineKinds[number]

export interface CashLine {
  id: string
  label: string
  currency: string
  amounts: string[]
  assumption: string
}

export interface ScenarioVariant {
  initial_cost: string
  recurring_costs: CashLine[]
  recurring_benefits: CashLine[]
  inventory: { annual_cogs: string; days_reduced: string } | null
}

export interface ScenarioInput {
  name: string
  currency: string
  horizon_years: number
  assumptions: string
  risks: string
  variants: Record<VariantKey, ScenarioVariant>
}

export interface ScenarioResult {
  annual_cash_flows: {
    year: number
    benefits: string
    recurring_costs: string
    net_benefit: string
    cumulative_cash_flow: string
  }[]
  annual_net_benefit: string | null
  total_benefits: string
  total_recurring_costs: string
  tco: string
  roi_ratio: `${number}` | null
  roi_status: 'CALCULATED' | 'ZERO_TCO'
  payback_years: string | null
  payback_status: 'ACHIEVED' | 'NON_POSITIVE_NET' | 'NOT_REACHED'
  payback_method: 'STABLE' | 'YEAR_END_CUMULATIVE'
  inventory_capital_release: string | null
}

export interface ScenarioRevision extends ScenarioInput {
  project_id: string
  scenario_id: string
  revision: number
  formula_version: string
  created_at: string
  results: Record<VariantKey, ScenarioResult>
}

export interface Scenario {
  id: string
  project_id: string
  created_at: string
  updated_at: string
  current_revision: ScenarioRevision
}

export const valueText = {
  'en-US': {
    scenarios: 'Value scenarios', reports: 'Reports', newScenario: 'New scenario', createScenario: 'Create scenario',
    createRevision: 'Create revision', scenarioName: 'Scenario name', revision: 'Revision', history: 'Scenario history',
    noScenarios: 'No scenarios yet', noPriorRevisions: 'No prior revisions', currency: 'Currency', horizon: 'Horizon (years)', formula: 'Formula version',
    LOW: 'Low', BASE: 'Base', HIGH: 'High', initialCost: 'Initial cost', annualCogs: 'Annual COGS',
    daysReduced: 'Inventory days reduced', inventory: 'Inventory capital release', assumptions: 'Assumptions', risks: 'Risks',
    inventoryInputs: 'Inventory inputs', inventoryNote: 'One-time working capital release, excluded from ROI and payback.',
    inventoryHelp: 'Enter both values to calculate the optional capital release.',
    recurring_costs: 'Recurring costs', recurring_benefits: 'Recurring benefits', totalBenefits: 'Total benefits',
    addCost: 'Add cost', addBenefit: 'Add benefit', removeLine: 'Remove line', lineName: 'Line name',
    annualAmounts: 'Annual amounts', lineAssumption: 'Line assumption',
    amountsHelp: 'Use one amount for all years or comma-separated amounts in year order. Use a decimal point and omit thousands separators.',
    tco: 'TCO', roi: 'ROI', payback: 'Payback', netBenefit: 'Annual net benefit', varies: 'Varies by year',
    year: 'Year', years: 'years', cashFlows: 'Annual cash flows', cumulativeCashFlow: 'Cumulative cash flow',
    stable: 'Stable annual net benefit', yearEnd: 'Year-end cumulative cash flow',
    zeroTco: 'Undefined for zero TCO', nonPositiveNet: 'No positive annual net benefit',
    notReached: 'Beyond the modeled horizon', inputs: 'Scenario inputs',
    createDraft: 'Create draft report', noReports: 'No reports yet', reportVersion: 'Report version',
    reportPrerequisites: 'Create a maturity assessment and a value scenario to generate a report.',
    assessment: 'Assessment', scenario: 'Scenario', assessmentRevision: 'Assessment revision', scenarioRevision: 'Scenario revision',
    reportRisks: 'Additional risks, one per line', approveReport: 'Approve report', reviewer: 'Reviewer', reason: 'Approval reason',
    sha256: 'SHA-256', fileSize: 'Bytes', downloads: 'Report files', DRAFT: 'Draft', APPROVED: 'Approved', STALE: 'Stale',
    chooseAssessment: 'Choose an assessment', chooseScenario: 'Choose a scenario',
  },
  'zh-CN': {
    scenarios: '价值测算', reports: '报告', newScenario: '新建场景', createScenario: '创建场景',
    createRevision: '创建新版本', scenarioName: '场景名称', revision: '版本', history: '场景版本历史',
    noScenarios: '暂无测算场景', noPriorRevisions: '暂无历史版本', currency: '币种', horizon: '测算周期（年）', formula: '计算公式版本',
    LOW: '低值', BASE: '基准', HIGH: '高值', initialCost: '初始成本', annualCogs: '年度销售成本',
    daysReduced: '库存周转天数减少量', inventory: '释放的库存资金', assumptions: '假设', risks: '风险',
    inventoryInputs: '库存测算输入', inventoryNote: '一次性释放营运资金，不计入投资回报率和回收期。',
    inventoryHelp: '可选。填写这两个数值即可计算库存资金释放额。',
    recurring_costs: '经常性成本', recurring_benefits: '经常性收益', totalBenefits: '总收益',
    addCost: '添加成本', addBenefit: '添加收益', removeLine: '移除此项', lineName: '项目名称',
    annualAmounts: '年度金额', lineAssumption: '项目假设',
    amountsHelp: '可输入一个金额用于所有年份，或按年份顺序以英文逗号分隔。请使用小数点，勿输入千位分隔符。',
    tco: '总拥有成本', roi: '投资回报率', payback: '投资回收期', netBenefit: '年度净收益', varies: '各年度不同',
    year: '年份', years: '年', cashFlows: '年度现金流', cumulativeCashFlow: '累计现金流',
    stable: '基于稳定的年度净收益', yearEnd: '基于年末累计现金流',
    zeroTco: '总拥有成本为零，无法计算', nonPositiveNet: '没有年度净收益为正',
    notReached: '测算期内未回收', inputs: '场景输入',
    createDraft: '创建报告草稿', noReports: '暂无报告', reportVersion: '报告版本',
    reportPrerequisites: '创建成熟度评估和价值测算场景后即可生成报告。',
    assessment: '成熟度评估', scenario: '测算场景', assessmentRevision: '评估版本', scenarioRevision: '测算版本',
    reportRisks: '其他风险，每行一项', approveReport: '批准报告', reviewer: '审核人', reason: '批准理由',
    sha256: 'SHA-256', fileSize: '字节数', downloads: '报告文件', DRAFT: '草稿', APPROVED: '已批准', STALE: '已失效',
    chooseAssessment: '选择评估', chooseScenario: '选择场景',
  },
} satisfies Record<Locale, Record<string, string>>

export type ValueText = typeof valueText[Locale]
