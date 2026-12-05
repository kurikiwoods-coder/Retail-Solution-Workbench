export interface KnowledgeDocument {
  id: string
  status: 'ACTIVE' | 'ARCHIVED'
  revision: number
  current_revision: DocumentRevision | null
}

export interface DocumentRevision {
  id: string
  source_id: string
  revision: number
  title: string
  file_name: string
  format: 'TXT' | 'MD' | 'DOCX'
  sha256: string
  byte_size: number
  chunk_count: number
  provider_eligible: boolean
  created_at: string
}

export interface KnowledgeCitation {
  chunk_id: string
  source_id: string
  source_revision_id: string
  source_revision: number
  title: string
  locator: string
  text: string
  sha256: string
  provider_eligible: boolean
}

export type ExtractionTask = 'REQUIREMENT' | 'FIT_GAP'
export type ReviewDecision = 'APPROVED' | 'EDITED' | 'REJECTED'

export interface Provider {
  kind: 'FIXTURE' | 'OLLAMA' | null
  enabled: boolean
}

export interface ExtractionRun {
  id: string
  task: ExtractionTask
  query: string
  status: 'COMPLETED' | 'DISABLED' | 'ABSTAINED' | 'FAILED'
  reason: 'no_provider' | 'no_evidence' | 'timeout' | 'malformed' | 'unsupported' | 'input_changed' | 'unavailable' | null
  created_at: string
}

export interface Candidate {
  id: string
  task: ExtractionTask
  statement: string
  status: ReviewDecision | 'PENDING' | 'STALE'
  stale: boolean
  requirement_id: string | null
  requirement_revision: number | null
  capability_id: string | null
  capability_revision: number | null
  citation: KnowledgeCitation
  review: {
    decision: ReviewDecision
    reviewer: string
    rationale: string
    statement: string
    result_id: string | null
    created_at: string
  } | null
}

const english = {
  documents: 'Documents',
  upload: 'Upload document',
  revise: 'Upload new revision',
  archive: 'Archive document',
  documentTitle: 'Document title',
  documentFile: 'Document file',
  formats: 'Use a UTF-8 TXT or Markdown file, or a Word DOCX file. Maximum size is 2 MiB.',
  invalidFile: 'Choose a nonempty TXT, MD, or DOCX file up to 2 MiB.',
  authorize: 'Allow this revision to be used by an opted-in model provider',
  localOnly: 'Local only',
  eligible: 'Provider eligible',
  revision: 'Revision',
  file: 'File',
  chunks: 'Indexed chunks',
  versionHistory: 'Document history',
  noDocuments: 'No documents in this project.',
  externalRevision: 'The current source revision was created in Discovery. Search a previous upload from document history.',
  search: 'Search document text',
  query: 'Search terms',
  find: 'Search',
  currentSearch: 'Search covers current revisions of active project documents.',
  pinnedSearch: 'Searching this revision',
  searchRevision: 'Search this revision',
  searchCurrent: 'Search current documents',
  noResults: 'No matching citations.',
  saveEvidence: 'Save as evidence',
  savedEvidence: 'Saved as evidence',
  extracted: 'Candidate extraction',
  providerConsent: 'Allow this request to send eligible citations to the configured provider',
  providerSearch: 'Extraction search terms',
  providerRun: 'Extract candidates',
  manual: 'Capture a requirement manually',
  providerDisabled: 'The model provider is unavailable. Local search and manual capture are available.',
  pendingExtraction: 'Extracting candidates…',
  extractionError: 'Extraction failed. Try again or capture the requirement manually.',
  providerHistory: 'Extraction runs',
  noRuns: 'No extraction runs yet.',
  candidateQueue: 'Candidate review',
  noCandidates: 'No candidates to review.',
  citations: 'Citations',
  approve: 'Approve candidate',
  edit: 'Edit and approve candidate',
  reject: 'Reject candidate',
  reviewer: 'Reviewer',
  reason: 'Review reason',
  history: 'Review history',
  unsupported: 'No cited support found. Review the evidence or record the requirement manually.',
  stale: 'Citation revisions changed. Extract a fresh candidate to approve it.',
  task: 'Extraction task',
  chooseRequirement: 'Choose a requirement',
  chooseCategory: 'Choose a category',
  provider: 'Configured provider',
  result: 'Review result',
  FIXTURE: 'Deterministic fixture',
  OLLAMA: 'Local Ollama',
  REQUIREMENT: 'Requirement extraction',
  FIT_GAP: 'Fit-Gap assistance',
  COMPLETED: 'Extraction complete',
  FAILED: 'Extraction failed',
  DISABLED: 'Provider disabled',
  ABSTAINED: 'No candidate produced',
  APPROVED: 'Approved',
  EDITED: 'Edited and approved',
  REJECTED: 'Rejected',
  PENDING: 'Pending review',
  STALE: 'Stale',
  no_provider: 'No provider is configured.',
  no_evidence: 'No eligible evidence matched.',
  timeout: 'The provider timed out.',
  malformed: 'The provider returned an invalid response.',
  input_changed: 'The required revisions changed during extraction.',
  unavailable: 'The provider could not be reached.',
}

type KnowledgeText = Record<keyof typeof english, string>
export type { KnowledgeText }

export const knowledgeText: Record<'en-US' | 'zh-CN', KnowledgeText> = {
  'en-US': english,
  'zh-CN': {
    documents: '文档',
    upload: '上传文档',
    revise: '上传新版本',
    archive: '归档文档',
    documentTitle: '文档标题',
    documentFile: '文档文件',
    formats: '支持 UTF-8 编码的 TXT、Markdown 及 Word DOCX 文件。最大 2 MiB。',
    invalidFile: '请选择不超过 2 MiB 的非空 TXT、MD 或 DOCX 文件。',
    authorize: '允许在明确选择启用后将此版本用于模型服务',
    localOnly: '仅限本地',
    eligible: '允许模型使用',
    revision: '版本',
    file: '文件',
    chunks: '已索引片段',
    versionHistory: '文档历史',
    noDocuments: '此项目暂无文档。',
    externalRevision: '当前来源版本是在调研中创建的。可在文档历史中检索先前上传的版本。',
    search: '检索文档文本',
    query: '搜索词',
    find: '搜索',
    currentSearch: '检索范围为本项目有效文档的当前版本。',
    pinnedSearch: '正在检索此版本',
    searchRevision: '检索此版本',
    searchCurrent: '检索当前文档',
    noResults: '没有匹配的引用。',
    saveEvidence: '保存为证据',
    savedEvidence: '已保存为证据',
    extracted: '候选提取',
    providerConsent: '允许本次请求将已授权的引用发送给已配置的模型服务',
    providerSearch: '提取搜索词',
    providerRun: '提取候选项',
    manual: '手动录入需求',
    providerDisabled: '模型服务不可用，仍可本地检索和手动录入。',
    pendingExtraction: '正在提取候选项…',
    extractionError: '提取失败。请重试或手动录入需求。',
    providerHistory: '提取记录',
    noRuns: '暂无提取记录。',
    candidateQueue: '候选项审核',
    noCandidates: '暂无待审核候选项。',
    citations: '引用',
    approve: '批准候选项',
    edit: '编辑并批准候选项',
    reject: '拒绝候选项',
    reviewer: '审核人',
    reason: '审核原因',
    history: '审核历史',
    unsupported: '未找到支持此主张的引用。请核查证据或手动录入需求。',
    stale: '引用的版本已变更。请重新提取候选项后再批准。',
    task: '提取类型',
    chooseRequirement: '请选择需求',
    chooseCategory: '请选择类别',
    provider: '已配置的模型服务',
    result: '审核结果',
    FIXTURE: '确定性测试服务',
    OLLAMA: '本地 Ollama',
    REQUIREMENT: '提取需求',
    FIT_GAP: '辅助适配差距分析',
    COMPLETED: '提取完成',
    FAILED: '提取失败',
    DISABLED: '模型服务未启用',
    ABSTAINED: '未生成候选项',
    APPROVED: '已批准',
    EDITED: '已编辑并批准',
    REJECTED: '已拒绝',
    PENDING: '待审核',
    STALE: '已失效',
    no_provider: '尚未配置模型服务。',
    no_evidence: '没有匹配的已授权证据。',
    timeout: '模型服务响应超时。',
    malformed: '模型服务返回了无效响应。',
    input_changed: '提取期间相关版本已变更。',
    unavailable: '无法连接模型服务。',
  },
}
