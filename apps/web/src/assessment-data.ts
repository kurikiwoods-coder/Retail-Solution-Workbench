import { useEffect, useMemo, useState } from 'react'
import maturityText from '../../../core/maturity_text.json'
import type { Locale } from './i18n'
import { readErrorKey, type ReadErrorKey } from './request-errors'

export type SourceType = 'INTERVIEW' | 'NOTE' | 'REPORT' | 'OTHER'
export type Authorization = 'UNREVIEWED' | 'LOCAL_ONLY' | 'EXTERNAL_APPROVED'
export const sourceTypes: SourceType[] = ['INTERVIEW', 'NOTE', 'REPORT', 'OTHER']
export const authorizations: Authorization[] = ['UNREVIEWED', 'LOCAL_ONLY', 'EXTERNAL_APPROVED']

export interface SourceRevision {
  id: string
  revision: number
  title: string
  type: SourceType
  origin: string
  authorization: Authorization
  content: string
  stakeholder_id: string | null
  sha256: string
  created_at: string
}

export interface DiscoverySource {
  id: string
  project_id: string
  status: 'ACTIVE' | 'ARCHIVED'
  created_at: string
  updated_at: string
  current_revision: SourceRevision
}

export interface Evidence {
  id: string
  project_id: string
  source_id: string
  source_revision_id: string
  source_revision_title: string
  source_revision: number
  current_source_revision: number
  locator: string
  excerpt: string
  sha256: string
  status: 'ACTIVE' | 'ARCHIVED'
  created_at: string
}

export const dimensionIds = ['PROCUREMENT', 'INVENTORY', 'WAREHOUSE', 'STORE_OPERATIONS', 'CRM', 'FINANCE', 'DATA_BI', 'INTEGRATION'] as const
export type DimensionId = typeof dimensionIds[number]
export type PriorityLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'UNKNOWN'
export const priorityLevels: PriorityLevel[] = ['UNKNOWN', 'LOW', 'MEDIUM', 'HIGH']
export type AnswerValue = 1 | 2 | 3 | 4 | 5 | 'UNKNOWN' | 'N/A'

export interface RubricQuestion {
  id: string
  dimension_id: DimensionId
  prompt: string
  weight: number
  anchor_1: string
  anchor_3: string
  anchor_5: string
}

type QuestionTextField = 'prompt' | keyof typeof maturityText.anchors

export function questionText(question: RubricQuestion, field: QuestionTextField, locale: Locale) {
  if (question.id !== `${question.dimension_id}-1`) return question[field]
  const translation = field === 'prompt' ? maturityText.prompts[question.dimension_id] : maturityText.anchors[field]
  return translation?.['en-US'] === question[field] ? translation[locale] : question[field]
}

export interface Rubric {
  version: number
  dimensions: { id: DimensionId; weight: number }[]
  questions: RubricQuestion[]
  missing_dimensions: DimensionId[]
  created_at: string
}

export interface AssessmentStats {
  score: number | null
  answered: number
  applicable: number
  unknown: number
  not_applicable: number
  coverage: number | null
}

export interface AssessmentRevision {
  revision: number
  name: string
  rubric_version: number
  missing_dimensions?: DimensionId[]
  answers: Record<string, { value: AnswerValue; evidence_ids?: string[] }>
  priorities: Partial<Record<DimensionId, { impact: PriorityLevel; feasibility: PriorityLevel; rationale: string }>>
  result: { overall: AssessmentStats; dimensions: Record<DimensionId, AssessmentStats> }
  created_at: string
}

export interface Assessment {
  id: string
  project_id: string
  created_at: string
  updated_at: string
  current_revision: AssessmentRevision
}

interface ResourceResult<T> {
  scope: { key: string }
  revision: number
  attempt: number
  value?: T
  failed?: ReadErrorKey
}

export function useResource<T>(load: (signal: AbortSignal) => Promise<T>, key: string, retainValue = false, revision = 0) {
  const scope = useMemo(() => ({ key }), [key])
  const [result, setResult] = useState<ResourceResult<T>>()
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    load(controller.signal).then((value) => {
      if (!controller.signal.aborted) setResult({ scope, revision, attempt, value })
    }, (error: unknown) => {
      if (!controller.signal.aborted) setResult((previous) => ({
        scope, revision, attempt, failed: readErrorKey(error),
        value: retainValue && previous?.scope === scope ? previous.value : undefined,
      }))
    })
    return () => controller.abort()
  }, [scope, revision, attempt, retainValue])
  const sameResource = result?.scope === scope
  const current = sameResource && result.revision === revision && result.attempt === attempt
  return {
    value: current || sameResource && retainValue ? result.value : undefined,
    failed: current ? result.failed : undefined,
    refresh: () => setAttempt((previous) => previous + 1),
  }
}

export const discoveryText = {
  'en-US': {
    discovery: 'Discovery', maturity: 'Maturity assessment', sections: 'Project sections', projectDetails: 'Project details',
    sources: 'Sources', newSource: 'New source', sourceTitle: 'Source title', sourceType: 'Source type',
    origin: 'Origin', authorization: 'Authorization', content: 'Content', stakeholder: 'Stakeholder',
    createSource: 'Create source', reviseSource: 'Revise source', sourceRevisions: 'Source revisions', archiveSource: 'Archive source',
    noSources: 'No sources yet', evidence: 'Evidence', newEvidence: 'New evidence', locator: 'Locator', excerpt: 'Excerpt',
    createEvidence: 'Create evidence', sourceRevision: 'Source revision', supersededSourceRevision: 'Superseded source revision',
    noEvidence: 'No evidence yet', archiveEvidence: 'Archive evidence',
    revision: 'Revision', noStakeholder: 'No stakeholder', createAssessment: 'Create assessment', newAssessment: 'New assessment',
    assessmentName: 'Assessment name', assess: 'Assessments', noAssessments: 'No assessments yet', reviseAssessment: 'Revise assessment',
    assessmentRevisions: 'Assessment revisions', editRubric: 'Edit rubric', rubric: 'Rubric', rubricVersion: 'Rubric version',
    saveRubricVersion: 'Save rubric version', overallScore: 'Overall score', score: 'Score', coverage: 'Coverage',
    unknown: 'Unknown', notApplicable: 'Not applicable', answered: 'Answered / applicable', dimension: 'Dimension',
    incompleteCoverage: 'Incomplete coverage', missingDimensions: 'Dimensions without questions', missingQuestions: 'No questions configured',
    priorityGaps: 'Priority gaps', impact: 'Impact', feasibility: 'Feasibility', rationale: 'Rationale',
    weight: 'Weight', question: 'Question', anchor: 'Score anchor', compare: 'Compare revisions',
    addQuestion: 'Add question', removeQuestion: 'Remove question',
    selectedRevision: 'Comparison revision', viewAssessment: 'View assessment', noGaps: 'No priorities recorded',
    digest: 'SHA-256', rubricHistory: 'Rubric versions', selectAssessment: 'Assessment', current: 'Current',
    INTERVIEW: 'Interview', NOTE: 'Note', REPORT: 'Report', OTHER: 'Other',
    UNREVIEWED: 'Unreviewed', LOCAL_ONLY: 'Local only', EXTERNAL_APPROVED: 'External approval',
    PROCUREMENT: 'Procurement', INVENTORY: 'Inventory', WAREHOUSE: 'Warehouse', STORE_OPERATIONS: 'Store operations',
    CRM: 'CRM', FINANCE: 'Finance', DATA_BI: 'Data and BI', INTEGRATION: 'Integration',
    LOW: 'Low', MEDIUM: 'Medium', HIGH: 'High', UNKNOWN: 'Unknown',
  },
  'zh-CN': {
    discovery: '调研', maturity: '成熟度评估', sections: '项目栏目', projectDetails: '项目详情',
    sources: '来源', newSource: '新建来源', sourceTitle: '来源标题', sourceType: '来源类型',
    origin: '出处', authorization: '授权状态', content: '内容', stakeholder: '干系人',
    createSource: '创建来源', reviseSource: '修订来源', sourceRevisions: '来源版本', archiveSource: '归档来源',
    noSources: '暂无来源', evidence: '证据', newEvidence: '新建证据', locator: '位置', excerpt: '摘录',
    createEvidence: '创建证据', sourceRevision: '来源版本', supersededSourceRevision: '来源已有新版本',
    noEvidence: '暂无证据', archiveEvidence: '归档证据',
    revision: '版本', noStakeholder: '未关联干系人', createAssessment: '创建评估', newAssessment: '新建评估',
    assessmentName: '评估名称', assess: '评估', noAssessments: '暂无评估', reviseAssessment: '修订评估',
    assessmentRevisions: '评估版本', editRubric: '编辑评分标准', rubric: '评分标准', rubricVersion: '评分标准版本',
    saveRubricVersion: '保存评分标准版本', overallScore: '总分', score: '评分', coverage: '覆盖率',
    unknown: '未知', notApplicable: '不适用', answered: '已回答 / 适用', dimension: '维度',
    incompleteCoverage: '覆盖不完整', missingDimensions: '缺少题目的维度', missingQuestions: '未配置题目',
    priorityGaps: '优先差距', impact: '影响', feasibility: '可行性', rationale: '依据',
    weight: '权重', question: '问题', anchor: '评分锚点', compare: '比较版本',
    addQuestion: '新增问题', removeQuestion: '移除问题',
    selectedRevision: '对比版本', viewAssessment: '查看评估', noGaps: '暂无优先级',
    digest: 'SHA-256', rubricHistory: '评分标准版本', selectAssessment: '评估', current: '当前',
    INTERVIEW: '访谈', NOTE: '笔记', REPORT: '报告', OTHER: '其他',
    UNREVIEWED: '未审核', LOCAL_ONLY: '限本地使用', EXTERNAL_APPROVED: '已批准外部使用',
    PROCUREMENT: '采购', INVENTORY: '库存', WAREHOUSE: '仓储', STORE_OPERATIONS: '门店运营',
    CRM: '客户关系', FINANCE: '财务', DATA_BI: '数据与商业智能', INTEGRATION: '集成',
    LOW: '低', MEDIUM: '中', HIGH: '高', UNKNOWN: '未知',
  },
} satisfies Record<Locale, Record<string, string>>

export type DiscoveryText = (typeof discoveryText)[Locale]
