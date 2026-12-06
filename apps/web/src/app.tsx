import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import { ArrowRight, Building2, FolderOpen, LayoutGrid, Moon, Sun } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from '@/components/ui/sidebar'
import { createProject, listProjects, projectPath, type Project } from './api'
import brandIcon from './assets/retailforge-icon.svg'
import { discoveryText } from './assessment-data'
import { fitGapText } from './fit-gap-data'
import { valueText } from './value-data'
import { CustomersPage } from './customers'
import { upsertRecord } from './directory'
import { currentLocale, translations, type Locale, type Messages } from './i18n'
import { readPreference, writePreference } from './preferences'
import { ProjectDetailPage, projectSections } from './project-detail'
import { ProjectsPage } from './projects'
import { readErrorKey, type ReadErrorKey } from './request-errors'
import { UnsavedChangesProvider, useUnsavedChanges } from './unsaved-changes'
import { WriteRecoveryNotice } from './write-recovery'

function readPathname() {
  return window.location.pathname.replace(/\/$/, '') || '/'
}

function historyPosition(state: unknown): number | undefined {
  if (state && typeof state === 'object' && 'workbenchPosition' in state && typeof state.workbenchPosition === 'number') {
    return state.workbenchPosition
  }
}

const pages = [
  { path: '/', label: 'overview', Icon: LayoutGrid },
  { path: '/customers', label: 'customers', Icon: Building2 },
  { path: '/projects', label: 'projects', Icon: FolderOpen },
] as const

interface NavigationProps {
  pathname: string
  messages: Messages
  onNavigate: (event: MouseEvent<HTMLAnchorElement>) => void
}

function Navigation({ pathname, messages, onNavigate }: NavigationProps) {
  const { setOpenMobile, state, isMobile } = useSidebar()
  const collapsed = !isMobile && state === 'collapsed'

  return (
    <Sidebar
      collapsible="icon"
      mobileTitle={messages.mobileSidebar}
      mobileDescription={messages.mobileSidebarDescription}
    >
      <nav id="workspace-navigation" aria-label={messages.mainNavigation} className="flex min-h-0 flex-1 flex-col">
        <SidebarHeader className="brand">
          <img src={brandIcon} className="brand-mark" alt="" width="32" height="32" />
          {!collapsed && (
            <div className="brand-lockup">
              <span className="brand-name">{messages.product}</span>
              <span className="brand-edition">{messages.edition}</span>
            </div>
          )}
        </SidebarHeader>
        <SidebarContent className="px-2">
          <SidebarMenu>
            {pages.map(({ path, label, Icon }) => (
              <SidebarMenuItem key={path}>
                <SidebarMenuButton asChild isActive={pathname === path || pathname.startsWith(`${path}/`)} tooltip={messages[label]}>
                  <a
                    href={path}
                    aria-label={messages[label]}
                    aria-current={pathname === path ? 'page' : undefined}
                    onClick={(event) => {
                      onNavigate(event)
                      if (event.defaultPrevented) setOpenMobile(false)
                    }}
                  >
                    <Icon aria-hidden="true" />
                    <span>{messages[label]}</span>
                  </a>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarContent>
      </nav>
    </Sidebar>
  )
}

interface ToolbarProps {
  projects: Project[]
  selectedId: string
  onSelect: (id: string) => void
  locale: Locale
  onLocale: (locale: Locale) => void
  dark: boolean
  onTheme: () => void
  messages: Messages
}

function Toolbar({ projects, selectedId, onSelect, locale, onLocale, dark, onTheme, messages }: ToolbarProps) {
  const { isMobile, open, openMobile } = useSidebar()

  return (
    <header className="topbar">
      <SidebarTrigger
        className="toolbar-icon"
        variant="outline"
        aria-label={messages.sidebar}
        aria-controls={isMobile && !openMobile ? undefined : 'workspace-navigation'}
        aria-expanded={isMobile ? openMobile : open}
      />
      <div className="project-switcher">
        <label htmlFor="active-project">{messages.activeProject}</label>
        <select
          id="active-project"
          value={selectedId}
          disabled={!projects.length}
          onChange={(event) => onSelect(event.target.value)}
        >
          <option value="">{messages.noProjectSelected}</option>
          {projects.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select>
      </div>
      <div className="toolbar-preferences">
        <label className="sr-only" htmlFor="locale-picker">{messages.language}</label>
        <select id="locale-picker" value={locale} onChange={(event) => {
          onLocale(event.target.value === 'zh-CN' ? 'zh-CN' : 'en-US')
        }}>
          <option value="en-US" lang="en-US">English</option>
          <option value="zh-CN" lang="zh-CN">简体中文</option>
        </select>
        <Button
          size="icon"
          variant="outline"
          className="toolbar-icon"
          aria-label={messages.darkMode}
          aria-pressed={dark}
          onClick={onTheme}
        >
          {dark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
        </Button>
      </div>
    </header>
  )
}

interface OverviewProps {
  active: Project | undefined
  messages: Messages
  onNavigate: NavigationProps['onNavigate']
}

function Overview({ active, messages, onNavigate }: OverviewProps) {
  return (
    <>
      <div className="page-heading overview-heading">
        <h1>{messages.overviewTitle}</h1>
        <p className="overview-tagline">{messages.tagline}</p>
        <p>{messages.overviewIntro}</p>
      </div>
      <section className="surface overview-panel" aria-labelledby="overview-projects">
        <div className="overview-icon"><FolderOpen aria-hidden="true" /></div>
        <div>
          <h2 id="overview-projects">{active ? messages.activeProject : messages.projects}</h2>
          <p>{active?.name ?? messages.overviewEmpty}</p>
          <Button asChild variant="outline">
            <a href="/projects" onClick={onNavigate}>{messages.openProjects}<ArrowRight aria-hidden="true" /></a>
          </Button>
        </div>
      </section>
    </>
  )
}

export function App() {
  const [pathname, setPathname] = useState(readPathname)
  const position = useRef(historyPosition(window.history.state) ?? 0)
  const guard = useUnsavedChanges()
  const { shouldGuardHistory, request: requestNavigation } = guard
  const [locale, setLocale] = useState(currentLocale)
  const [dark, setDark] = useState(readPreference('theme') === 'dark')
  const [sidebarOpen, setSidebarOpen] = useState(readPreference('sidebar') !== 'closed')
  const [selectedId, setSelectedId] = useState(readPreference('project'))
  const [projects, setProjects] = useState<Project[]>([])
  const [load, setLoad] = useState<'loading' | 'ready' | ReadErrorKey>('loading')
  const [request, setRequest] = useState(0)
  const messages = translations[locale]
  const activeProjects = projects.filter(({ status }) => status === 'ACTIVE')
  const active = activeProjects.find((project) => project.id === selectedId)
  const projectRoute = /^\/projects\/([a-zA-Z0-9_-]+)(?:\/([a-z-]+))?$/.exec(pathname)
  const projectSection = projectSections.find((item) => item === projectRoute?.[2])
  const viewedProjectId = projectRoute?.[2] && !projectSection ? undefined : projectRoute?.[1]
  const toolbarProject = viewedProjectId ? activeProjects.find((project) => project.id === viewedProjectId) : active
  const currentPage = pages.find((page) => page.path === pathname)
  const sectionText = {
    ...discoveryText[locale], ...fitGapText[locale], ...valueText[locale], traceability: messages.traceability,
    knowledge: messages.knowledge, processes: messages.processes, solutions: messages.solutions,
  }
  const title = projectSection ? sectionText[projectSection] : viewedProjectId ? messages.projects : currentPage ? messages[currentPage.label] : messages.pageNotFound

  useLayoutEffect(() => {
    window.history.replaceState({ ...window.history.state, workbenchPosition: position.current }, '')
    let rollback: { from: number, to: number } | undefined
    let approved: number | undefined
    const onHistory = (event: PopStateEvent) => {
      const target = historyPosition(event.state)
      if (target === undefined) return
      if (rollback && target === rollback.from) {
        const { from, to } = rollback
        rollback = undefined
        requestNavigation(() => {
          approved = to
          window.history.go(to - from)
        })
        return
      }
      if (target === approved || !shouldGuardHistory()) {
        const focusDestination = target === approved
        approved = undefined
        position.current = target
        setPathname(readPathname())
        if (focusDestination) requestAnimationFrame(() => document.getElementById('content')?.focus())
        return
      }
      if (target !== position.current) {
        rollback ??= { from: position.current, to: target }
        window.history.go(rollback.from - target)
      }
    }
    window.addEventListener('popstate', onHistory)
    return () => window.removeEventListener('popstate', onHistory)
  }, [shouldGuardHistory, requestNavigation])

  useEffect(() => {
    const controller = new AbortController()
    listProjects(controller.signal, true).then(
      (result) => {
        if (controller.signal.aborted) return
        setProjects((current) => current.reduce(upsertRecord<Project>, result))
        setLoad('ready')
      },
      (error: unknown) => {
        if (!controller.signal.aborted) setLoad(readErrorKey(error))
      },
    )
    return () => controller.abort()
  }, [request])

  useLayoutEffect(() => {
    document.documentElement.lang = locale
    writePreference('locale', locale)
  }, [locale])

  useEffect(() => {
    document.title = `${title} | ${messages.product} — ${messages.edition}`
  }, [messages.product, messages.edition, title])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    writePreference('theme', dark ? 'dark' : 'light')
  }, [dark])

  useEffect(() => writePreference('project', selectedId), [selectedId])

  function navigateTo(path: string) {
    if (path !== pathname) {
      const nextPosition = position.current + 1
      window.history.pushState({ workbenchPosition: nextPosition }, '', path)
      position.current = nextPosition
      setPathname(path)
    }
    requestAnimationFrame(() => document.getElementById('content')?.focus())
  }

  function navigate(event: MouseEvent<HTMLAnchorElement>, after?: () => void) {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    const path = event.currentTarget.pathname
    const commitNavigation = () => {
      navigateTo(path)
      after?.()
    }
    if (path === pathname) commitNavigation()
    else requestNavigation(commitNavigation)
  }

  async function addProject(name: string, creationId: string, reconcile: boolean) {
    const project = await createProject(name, creationId, reconcile)
    setProjects((current) => upsertRecord(current, project))
    setSelectedId(project.id)
  }

  function updateProject(project: Project) {
    setProjects((current) => upsertRecord(current, project))
    if (project.status === 'ARCHIVED') setSelectedId((current) => current === project.id ? '' : current)
  }

  return (
    <UnsavedChangesProvider guard={guard} locale={locale} setLocale={setLocale} messages={messages}>
      <a href="#content" className="skip-link" onClick={(event) => {
        event.preventDefault()
        document.getElementById('content')?.focus()
      }}>{messages.skip}</a>
      <SidebarProvider open={sidebarOpen} onOpenChange={(open) => {
        writePreference('sidebar', open ? 'open' : 'closed')
        setSidebarOpen(open)
      }}>
        <Navigation pathname={pathname} messages={messages} onNavigate={navigate} />
        <SidebarInset className="workspace">
          <Toolbar
            projects={activeProjects}
            selectedId={toolbarProject?.id ?? ''}
            onSelect={(id) => {
              if (id === (toolbarProject?.id ?? '')) return
              if (!viewedProjectId) {
                setSelectedId(id)
                return
              }
              requestNavigation(() => {
                setSelectedId(id)
                navigateTo(id ? `${projectPath(id)}${projectSection ? `/${projectSection}` : ''}` : '/projects')
              })
            }}
            locale={locale}
            onLocale={setLocale}
            dark={dark}
            onTheme={() => setDark((value) => !value)}
            messages={messages}
          />
          <main id="content" tabIndex={-1} className="workspace-content">
            <WriteRecoveryNotice messages={messages} />
            {pathname === '/' && <Overview active={active} messages={messages} onNavigate={navigate} />}
            {pathname === '/customers' && <CustomersPage messages={messages} />}
            {pathname === '/projects' && (
              <ProjectsPage
                projects={projects}
                selectedId={active?.id ?? ''}
                onSelect={setSelectedId}
                onOpen={(event, id) => {
                  navigate(event, () => {
                    if (activeProjects.some((project) => project.id === id)) setSelectedId(id)
                  })
                }}
                onCreate={addProject}
                load={load}
                onRetry={() => {
                  setLoad('loading')
                  setRequest((value) => value + 1)
                }}
                locale={locale}
                messages={messages}
              />
            )}
            {viewedProjectId && <ProjectDetailPage key={viewedProjectId} id={viewedProjectId} section={projectSection} locale={locale} messages={messages} onChange={updateProject} onNavigate={navigate} />}
            {!currentPage && !viewedProjectId && (
              <div className="page-heading">
                <h1>{messages.pageNotFound}</h1>
                <Button asChild variant="outline"><a href="/" onClick={navigate}>{messages.overview}</a></Button>
              </div>
            )}
          </main>
        </SidebarInset>
      </SidebarProvider>
    </UnsavedChangesProvider>
  )
}
