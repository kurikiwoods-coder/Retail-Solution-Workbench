import type { Project } from './api'

export interface TraceNode {
  id: string
  uid: string
  revision: number
  title: string
  status: Project['status']
  scope: 'IN_SCOPE' | 'OUT_OF_SCOPE'
  provenance_status: 'CURRENT' | 'STALE'
}

export const traceRelations = ['DEPENDS_ON', 'REFINES'] as const

export interface TraceEdge {
  id: string
  source_requirement_id: string
  source_revision: number
  target_requirement_id: string
  target_revision: number
  relation: typeof traceRelations[number]
  status: 'ACTIVE' | 'STALE'
  created_at: string
}

export interface TraceGraph {
  nodes: TraceNode[]
  edges: TraceEdge[]
}

export interface TraceImpact {
  requirement_id: string
  revision: number
  impacted: (TraceNode & { distance: number })[]
}

export interface TraceExport {
  id: string
  version: number
  format_version: string
  sha256: string
  created_at: string
}

export const traceText = {
  'en-US': {
    graph: 'Requirement graph',
    graphDirections: 'Arrows point from the source requirement to its dependency or the requirement it refines.',
    noRequirements: 'Add requirements to start a trace graph.',
    noLinks: 'No trace links yet.',
    newLink: 'New trace link',
    createLink: 'Create trace link',
    pinHelp: 'Select two requirements to pin their current revisions. Links keep these pins as requirements and evidence change.',
    sourceRequirement: 'Source requirement',
    targetRequirement: 'Target requirement',
    chooseRequirement: 'Select a requirement',
    relation: 'Relationship',
    DEPENDS_ON: 'Depends on',
    REFINES: 'Refines',
    revision: 'Revision',
    CURRENT: 'Current',
    STALE: 'Stale',
    ACTIVE: 'Active',
    ARCHIVED: 'Archived',
    IN_SCOPE: 'In scope',
    OUT_OF_SCOPE: 'Out of scope',
    impact: 'Change impact',
    changedRequirement: 'Changed requirement',
    impactHint: 'Choose a requirement to see which requirements depend on it, including paths through stale links.',
    noImpact: 'No other requirements depend on this requirement.',
    shortestPath: 'On a shortest impact path',
    hopDistance: 'Distance in links',
    snapshots: 'SDoc exports',
    createSnapshot: 'Create SDoc snapshot',
    snapshotHelp: 'Save a versioned snapshot of the current graph. Each saved version stays available for download.',
    noSnapshots: 'No SDoc snapshots yet.',
    snapshotVersion: 'Snapshot version',
    formatVersion: 'Format version',
    download: 'Download SDoc',
    refresh: 'Refresh graph',
  },
  'zh-CN': {
    graph: '需求关系图',
    graphDirections: '箭头从起点需求指向它依赖的需求或它细化的需求。',
    noRequirements: '添加需求后即可构建追溯关系图。',
    noLinks: '暂无追溯关系。',
    newLink: '新建追溯关系',
    createLink: '创建追溯关系',
    pinHelp: '选择两个需求以固定其当前版本。后续修订需求或更新证据时，关系仍保留原有版本。',
    sourceRequirement: '起点需求',
    targetRequirement: '目标需求',
    chooseRequirement: '请选择需求',
    relation: '关系类型',
    DEPENDS_ON: '依赖',
    REFINES: '细化',
    revision: '版本',
    CURRENT: '当前',
    STALE: '已失效',
    ACTIVE: '有效',
    ARCHIVED: '已归档',
    IN_SCOPE: '范围内',
    OUT_OF_SCOPE: '范围外',
    impact: '变更影响',
    changedRequirement: '发生变更的需求',
    impactHint: '选择一个需求，查看直接或间接依赖它的需求。影响路径包含已失效的关系。',
    noImpact: '没有其他需求依赖此需求。',
    shortestPath: '位于最短影响路径上',
    hopDistance: '关系距离',
    snapshots: 'SDoc 导出',
    createSnapshot: '创建 SDoc 快照',
    snapshotHelp: '保存当前需求关系图的版本快照。已保存的版本可随时下载。',
    noSnapshots: '暂无 SDoc 快照。',
    snapshotVersion: '快照版本',
    formatVersion: '格式版本',
    download: '下载 SDoc',
    refresh: '刷新关系图',
  },
}

export type TraceText = (typeof traceText)[keyof typeof traceText]
