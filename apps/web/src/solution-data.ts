import type { Locale } from './i18n'

export const processKinds = ['AS_IS', 'TO_BE'] as const
export type ProcessKind = typeof processKinds[number]
export type ProcessStatus = 'CURRENT' | 'SUPERSEDED' | 'STALE'
export interface RevisionPin { id: string; revision: number }
export interface Step {
  id: string
  label: string
  evidence_ids: string[]
  requirements: { requirement_id: string; revision: number }[]
}
export interface Transition { source: string; target: string; label: string }
export interface ProcessRevision {
  kind: ProcessKind
  revision: number
  title: string
  nodes: Step[]
  edges: Transition[]
  sha256: string
  diagram_sha256: string
  created_at: string
  status: ProcessStatus
}

export const proposalSections = ['scope', 'exclusions', 'risks', 'dependencies', 'assumptions', 'roadmap', 'acceptance_criteria'] as const
export interface ProposalOption {
  title: string
  description: string
  selected: boolean
  capabilities: RevisionPin[]
  requirements: RevisionPin[]
  evidence_ids: string[]
}
export interface ProposalDraft extends Record<typeof proposalSections[number], string> {
  title: string
  as_is_revision: number
  to_be_revision: number
  options: ProposalOption[]
}
export interface Proposal {
  id: string
  version: number
  status: 'DRAFT' | 'APPROVED' | 'STALE'
  approved_child_version: number | null
  stale: boolean
  title: string
  as_is_revision: number
  to_be_revision: number
  created_at: string
  reviewer: string | null
  rationale: string | null
  files: { format: 'DOCX' | 'HTML' | 'AS_IS_SVG' | 'TO_BE_SVG'; sha256: string; byte_count: number }[]
}

const english = {
  AS_IS: 'AS-IS', TO_BE: 'TO-BE', CURRENT: 'Current', SUPERSEDED: 'Superseded', STALE: 'Stale',
  APPROVED: 'Approved', DRAFT: 'Draft', title: 'Title', revision: 'Revision', editor: 'Process editor',
  newProcess: 'Create process', revise: 'Revise process', save: 'Save process revision',
  guide: 'Name the steps, then connect them in the direction of the work.',
  steps: 'Steps', step: 'Step', stepName: 'Step name', addStep: 'Add step', removeStep: 'Remove step',
  transitions: 'Transitions', transition: 'Transition', addTransition: 'Add transition', removeTransition: 'Remove transition',
  from: 'From step', to: 'To step', chooseStep: 'Choose a step', transitionLabel: 'Transition label',
  requirements: 'Requirements', evidence: 'Evidence', capabilities: 'Capabilities', history: 'Revision history',
  preview: 'Process diagram', downloadDiagram: 'Download SVG', noProcess: 'No process revision saved.',
  unavailable: 'Unavailable reference', missingLinks: 'Choose two different steps for each transition.',
  proposals: 'Proposal versions', createProposal: 'Create proposal draft', approve: 'Approve proposal',
  approvedAsVersion: 'Approved as version',
  version: 'Version', noProposals: 'No proposals yet.', prerequisites: 'Save current AS-IS and TO-BE revisions to create a proposal.',
  proposalGuide: 'Select one option to recommend. Pin the requirements, capabilities and evidence that support it.',
  selected: 'Selected option', option: 'Solution option', optionTitle: 'Option title', description: 'Description',
  addOption: 'Add option', removeOption: 'Remove option', review: 'Approval record', reviewer: 'Reviewer', rationale: 'Approval rationale',
  files: 'Files', size: 'Bytes', DOCX: 'Download DOCX', HTML: 'Download HTML',
  AS_IS_SVG: 'Download AS-IS SVG', TO_BE_SVG: 'Download TO-BE SVG',
  scope: 'Scope', exclusions: 'Exclusions', risks: 'Risks', dependencies: 'Dependencies',
  assumptions: 'Assumptions', roadmap: 'Delivery roadmap', acceptance_criteria: 'Acceptance criteria',
  outline: 'Proposal details', noReferences: 'No linked records', diagramAlt: 'Process flow diagram',
  needReview: 'Selected capabilities need a current approved Fit-Gap decision for a linked requirement.',
}

export type SolutionText = Record<keyof typeof english, string>
export const solutionText: Record<Locale, SolutionText> = {
  'en-US': english,
  'zh-CN': {
    AS_IS: '现状流程', TO_BE: '目标流程', CURRENT: '当前', SUPERSEDED: '已被替代', STALE: '已失效',
    APPROVED: '已批准', DRAFT: '草稿', title: '标题', revision: '版本', editor: '流程编辑器',
    newProcess: '创建流程', revise: '修订流程', save: '保存流程版本',
    guide: '为每个步骤命名，再按工作顺序连接步骤。',
    steps: '步骤', step: '步骤', stepName: '步骤名称', addStep: '添加步骤', removeStep: '移除步骤',
    transitions: '流转', transition: '流转', addTransition: '添加流转', removeTransition: '移除流转',
    from: '起点步骤', to: '目标步骤', chooseStep: '请选择步骤', transitionLabel: '流转标签',
    requirements: '需求', evidence: '证据', capabilities: '产品能力', history: '版本历史',
    preview: '流程图', downloadDiagram: '下载 SVG', noProcess: '暂无已保存的流程版本。',
    unavailable: '引用不可用', missingLinks: '每条流转请选择两个不同的步骤。',
    proposals: '提案版本', createProposal: '创建提案草稿', approve: '批准提案',
    approvedAsVersion: '已批准为版本',
    version: '版本', noProposals: '暂无提案。', prerequisites: '保存当前现状和目标流程版本后即可创建提案。',
    proposalGuide: '选择一个推荐方案，关联其依赖的需求、产品能力和证据。',
    selected: '推荐方案', option: '解决方案选项', optionTitle: '方案名称', description: '说明',
    addOption: '添加方案', removeOption: '移除方案', review: '审批记录', reviewer: '审核人', rationale: '审批依据',
    files: '文件', size: '字节', DOCX: '下载 DOCX', HTML: '下载 HTML',
    AS_IS_SVG: '下载现状流程 SVG', TO_BE_SVG: '下载目标流程 SVG',
    scope: '范围', exclusions: '排除项', risks: '风险', dependencies: '依赖',
    assumptions: '假设', roadmap: '交付路线图', acceptance_criteria: '验收标准',
    outline: '提案详情', noReferences: '暂无关联记录', diagramAlt: '流程图',
    needReview: '推荐方案中的产品能力须关联具有当前已批准适配差距评审的需求。',
  },
}

export function processPath(base: string, kind: ProcessKind) {
  return base + '/processes/' + kind + '/revisions'
}
