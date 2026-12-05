import type { DimensionId } from './assessment-data'

export const levels = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const
export const classifications = ['STANDARD', 'CONFIGURATION', 'INTEGRATION', 'CUSTOMIZATION', 'UNSUPPORTED', 'UNKNOWN'] as const
export type Classification = typeof classifications[number]

export interface RequirementRevision {
  revision: number
  statement: string
  category: DimensionId
  stakeholder_id: string | null
  priority: typeof levels[number]
  acceptance_criterion: string
  in_scope: boolean
  evidence_ids: string[]
}

export interface Requirement {
  id: string
  uid: string
  current_revision: RequirementRevision
}

export interface CapabilityRevision {
  revision: number
  product: string
  module: string
  product_version: string
  statement: string
  constraints: string
  source_revision_id: string
  validity: 'ACTIVE' | 'RETIRED'
  verification_state: 'UNVERIFIED' | 'VERIFIED'
}

export interface Capability {
  id: string
  current_revision: CapabilityRevision
}

export interface Candidate {
  id: string
  requirement_revision: number
  capability_id: string
  capability_revision: number
  origin: 'MANUAL' | 'RULE'
  similarity: number | null
}

export interface Review {
  id: string
  requirement_revision: number
  candidate_ids: string[]
  status: 'APPROVED' | 'REJECTED'
  category: Classification
  reviewer: string
  rationale: string
  assumptions: string
  constraints: string
  critical_blocker: boolean
  invalidated_at: string | null
  invalidated_reason: string | null
}

export interface Matrix {
  summary: { numerator: number; denominator: number; coverage: number | null; category_counts: Record<Classification, number>; critical_blockers: number }
  rows: { requirement: Requirement; review: Review | null; effective_category: Classification; review_state: 'DRAFT' | 'APPROVED' | 'REJECTED' | 'STALE' }[]
}

export const fitGapText = {
  'en-US': {
    requirements: 'Requirements', capabilities: 'Capabilities', 'fit-gap': 'Fit-Gap',
    newRequirement: 'New requirement', reviseRequirement: 'Revise requirement', createRequirement: 'Create requirement',
    statement: 'Statement', category: 'Category', priority: 'Priority', acceptance: 'Acceptance criterion', inScope: 'In scope',
    outOfScope: 'Out of scope', requirement: 'Requirement', versions: 'Version history', emptyRequirements: 'No requirements yet',
    newCapability: 'New capability', reviseCapability: 'Revise capability', createCapability: 'Create capability', capability: 'Capability',
    product: 'Product', module: 'Module', productVersion: 'Product version', constraints: 'Constraints',
    validity: 'Validity', verification: 'Verification', emptyCapabilities: 'No capabilities yet',
    suggestions: 'Suggest candidates', addCandidate: 'Add candidate', candidateCapability: 'Candidate capability', candidates: 'Candidates',
    candidateOrigin: 'Candidate origin', similarity: 'Similarity', noCandidates: 'No candidates yet', candidateIneligible: 'Ineligible for approval',
    recordReview: 'Record review', reviewDecision: 'Review decision', classification: 'Classification', reviewer: 'Reviewer',
    saveReview: 'Save review', criticalBlocker: 'Critical blocker', reviewState: 'Review state', effectiveCategory: 'Effective category',
    coverageNumerator: 'Coverage numerator', coverageDenominator: 'Coverage denominator', criticalBlockers: 'Critical blockers',
    reviewHistory: 'Review history', reviewReason: 'Reason marked stale', noReviews: 'No reviews yet',
    chooseSource: 'Choose a source revision', sourceMissing: 'Add a discovery source to create a capability.',
    historicalSource: 'Historical source', onlyEligible: 'Approval requires current, verified capabilities and active source evidence.',
    LOW: 'Low', MEDIUM: 'Medium', HIGH: 'High', CRITICAL: 'Critical',
    ACTIVE: 'Active', RETIRED: 'Retired', UNVERIFIED: 'Unverified', VERIFIED: 'Verified',
    STANDARD: 'Standard', CONFIGURATION: 'Configuration', INTEGRATION: 'Integration', CUSTOMIZATION: 'Customization',
    UNSUPPORTED: 'Unsupported', UNKNOWN: 'Unknown', APPROVED: 'Approved', REJECTED: 'Rejected', DRAFT: 'Draft',
    STALE: 'Stale', MANUAL: 'Manual', RULE: 'Rule',
  },
  'zh-CN': {
    requirements: '需求', capabilities: '产品能力', 'fit-gap': '适配差距',
    newRequirement: '新建需求', reviseRequirement: '修订需求', createRequirement: '创建需求',
    statement: '描述', category: '类别', priority: '优先级', acceptance: '验收标准', inScope: '范围内',
    outOfScope: '范围外', requirement: '需求', versions: '版本历史', emptyRequirements: '暂无需求',
    newCapability: '新建能力', reviseCapability: '修订能力', createCapability: '创建能力', capability: '能力',
    product: '产品', module: '模块', productVersion: '产品版本', constraints: '限制',
    validity: '有效状态', verification: '核验状态', emptyCapabilities: '暂无能力',
    suggestions: '生成候选项', addCandidate: '添加候选项', candidateCapability: '候选能力', candidates: '候选项',
    candidateOrigin: '候选来源', similarity: '相似度', noCandidates: '暂无候选项', candidateIneligible: '不符合批准条件',
    recordReview: '记录评审', reviewDecision: '评审决定', classification: '分类', reviewer: '评审人',
    saveReview: '保存评审', criticalBlocker: '关键阻碍', reviewState: '评审状态', effectiveCategory: '生效分类',
    coverageNumerator: '覆盖率分子', coverageDenominator: '覆盖率分母', criticalBlockers: '关键阻碍数',
    reviewHistory: '评审历史', reviewReason: '失效原因', noReviews: '暂无评审',
    chooseSource: '选择来源版本', sourceMissing: '请先添加调研来源，再创建产品能力。',
    historicalSource: '历史来源', onlyEligible: '批准需使用当前已核验的能力和有效来源证据。',
    LOW: '低', MEDIUM: '中', HIGH: '高', CRITICAL: '关键',
    ACTIVE: '有效', RETIRED: '停用', UNVERIFIED: '未核验', VERIFIED: '已核验',
    STANDARD: '标准', CONFIGURATION: '配置', INTEGRATION: '集成', CUSTOMIZATION: '定制',
    UNSUPPORTED: '不支持', UNKNOWN: '未知', APPROVED: '已批准', REJECTED: '已拒绝', DRAFT: '草稿',
    STALE: '已失效', MANUAL: '手动', RULE: '规则',
  },
}

export type FitGapText = (typeof fitGapText)[keyof typeof fitGapText]
