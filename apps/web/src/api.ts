import { currentLocale, type Locale } from './i18n'

export interface DirectoryRecord {
  id: string
  name: string
  status: 'ACTIVE' | 'ARCHIVED'
  revision: number
  created_at: string
  updated_at: string
}

export interface ProjectDetails {
  name: string
  customer_id: string | null
  scope: string
  exclusions: string
  store_count: number | null
  systems: string
  assumptions: string
}

export interface Project extends DirectoryRecord, ProjectDetails {}

export interface StakeholderDetails {
  name: string
  role: string
  notes: string
}

export interface Stakeholder extends DirectoryRecord, StakeholderDetails {
  project_id: string
}

export class ApiError extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`)
  }
}

export const customersPath = '/customers'
export const projectsPath = '/projects'
export const projectPath = (id: string) => `${projectsPath}/${encodeURIComponent(id)}`
export const stakeholdersPath = (projectId: string) => `${projectPath(projectId)}/stakeholders`
export const recordPath = (collection: string, id: string) => `${collection}/${encodeURIComponent(id)}`

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const headers = new Headers(options?.headers)
  if (!headers.has('Accept-Language')) headers.set('Accept-Language', currentLocale())
  const response = await fetch(`/api/v1${path}`, { ...options, headers })
  if (!response.ok) throw new ApiError(response.status)
  return response.json()
}

export async function listRecords<T>(path: string, signal: AbortSignal, includeArchived?: boolean): Promise<T[]> {
  const records: T[] = []
  const limit = 100
  for (let offset = 0; ; offset += limit) {
    const params = new URLSearchParams({ limit: String(limit), offset: String(offset) })
    if (includeArchived !== undefined) params.set('include_archived', String(includeArchived))
    const page = await request<T[]>(`${path}?${params}`, { signal })
    records.push(...page)
    if (page.length < limit) return records
  }
}

export function getRecord<T>(path: string, signal: AbortSignal) {
  return request<T>(path, { signal })
}

export function writeRecord<T>(path: string, method: 'POST' | 'PATCH', body: object, locale?: Locale) {
  const headers = new Headers({ 'Content-Type': 'application/json' })
  if (locale) headers.set('Accept-Language', locale)
  return request<T>(path, {
    method,
    headers,
    body: JSON.stringify(body),
  })
}

export function listProjects(signal: AbortSignal, includeArchived = false) {
  return listRecords<Project>(projectsPath, signal, includeArchived)
}

export function createProject(name: string) {
  return writeRecord<Project>(projectsPath, 'POST', { name })
}

export const scenariosPath = (projectId: string) => `${projectPath(projectId)}/scenarios`
export const exportsPath = (projectId: string) => `${projectPath(projectId)}/exports`
