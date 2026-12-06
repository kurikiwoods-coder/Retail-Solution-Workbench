import { useEffect, useState, type MouseEvent } from 'react'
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
import retailforgeIcon from './assets/retailforge-icon.svg'
import { discoveryText } from './assessment-data'
import { brand, productName } from './brand'
import { fitGapText } from './fit-gap-data'
import { valueText } from './value-data'
import { CustomersPage } from './customers'
import { upsertRecord } from './directory'
import { translations, type Locale, type Messages } from './i18n'
import { readPreference, writePreference } from './preferences'
import { ProjectDetailPage, projectSections } from './project-detail'
import { ProjectsPage } from './projects'

const pages = [
  { path: '/', label: 'overview', Icon: LayoutGrid },
  { path: '/customers', label: 'customers', Icon: Building2 },
  { path: '/projects', label: 'projects', Icon: FolderOpen },
] as const

interface NavigationProps {
  pathname: string
  locale: Locale
  messages: Messages
  onNavigate: (event: MouseEvent<HTMLAnchorElement>) => void
}

function Navigation({ pathname, locale, messages, onNavigate }: NavigationProps) {
  const { setOpenMobile, state, isMobile } = useSidebar()
  const collapsed = !isMobile && state === 'collapsed'

  return (
    <Sidebar
      collapsible="icon"
      mobileTitle={messages.mobileSidebar}
      mobileDescription={messages.mobileSidebarDescription}
    >
      <SidebarHeader className="brand">
        <img className="brand-mark" src={retailforgeIcon} alt="" width="32" height="32" />
        {!collapsed && (
          <div className="brand-lockup">
            <span className="brand-name">{productName}</span>
            <span className="brand-edition">{brand[locale].edition}</span>
          </div>
        )}
      </SidebarHeader>
      <SidebarContent className="px-2">
        <nav id="workspace-navigation" aria-label={messages.mainNavigation}>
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
        </nav>
      </SidebarContent>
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
  locale: Locale
  messages: Messages
  onNavigate: NavigationProps['onNavigate']
}

function Overview({ active, locale, messages, onNavigate }: OverviewProps) {
  return (
    <>
      <div className="page-heading overview-heading">
        <h1>{messages.overviewTitle}</h1>
        <p>{messages.overviewIntro}</p>
        <p className="brand-tagline">{brand[locale].tagline}</p>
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
  const [pathname, setPathname] = useState(window.location.pathname.replace(/\/$/, '') || '/')
  const [locale, setLocale] = useState<Locale>(readPreference('locale') === 'zh-CN' ? 'zh-CN' : 'en-US')
  const [dark, setDark] = useState(readPreference('theme') === 'dark')
  const [sidebarOpen, setSidebarOpen] = useState(readPreference('sidebar') !== 'closed')
  const [selectedId, setSelectedId] = useState(readPreference('project'))
  const [projects, setProjects] = useState<Project[]>([])
  const [load, setLoad] = useState<'loading' | 'ready' | 'failed'>('loading')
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

  useEffect(() => {
    const onHistory = () => setPathname(window.location.pathname.replace(/\/$/, '') || '/')
    window.addEventListener('popstate', onHistory)
    return () => window.removeEventListener('popstate', onHistory)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    listProjects(controller.signal, true).then(
      (result) => {
        if (controller.signal.aborted) return
        setProjects((current) => current.reduce(upsertRecord<Project>, result))
        setLoad('ready')
      },
      () => {
        if (!controller.signal.aborted) setLoad('failed')
      },
    )
    return () => controller.abort()
  }, [request])

  useEffect(() => {
    document.documentElement.lang = locale
    document.title = `${title} | ${productName} — ${brand[locale].edition}`
    writePreference('locale', locale)
  }, [locale, title])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    writePreference('theme', dark ? 'dark' : 'light')
  }, [dark])

  useEffect(() => writePreference('project', selectedId), [selectedId])

  function navigateTo(path: string) {
    if (path !== pathname) {
      window.history.pushState(null, '', path)
      setPathname(path)
    }
    requestAnimationFrame(() => document.getElementById('content')?.focus())
  }

  function navigate(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    navigateTo(event.currentTarget.pathname)
  }

  function chooseProject(id: string) {
    setSelectedId(id)
  }

  async function addProject(name: string) {
    const project = await createProject(name)
    setProjects((current) => upsertRecord(current, project))
    chooseProject(project.id)
  }

  function updateProject(project: Project) {
    setProjects((current) => upsertRecord(current, project))
    if (project.status === 'ARCHIVED') setSelectedId((current) => current === project.id ? '' : current)
  }

  return (
    <>
      <a href="#content" className="skip-link">{messages.skip}</a>
      <SidebarProvider open={sidebarOpen} onOpenChange={(open) => {
        writePreference('sidebar', open ? 'open' : 'closed')
        setSidebarOpen(open)
      }}>
        <Navigation pathname={pathname} locale={locale} messages={messages} onNavigate={navigate} />
        <SidebarInset className="workspace">
          <Toolbar
            projects={activeProjects}
            selectedId={toolbarProject?.id ?? ''}
            onSelect={(id) => {
              chooseProject(id)
              if (viewedProjectId) navigateTo(id ? `${projectPath(id)}${projectSection ? `/${projectSection}` : ''}` : '/projects')
            }}
            locale={locale}
            onLocale={setLocale}
            dark={dark}
            onTheme={() => setDark((value) => !value)}
            messages={messages}
          />
          <main id="content" tabIndex={-1} className="workspace-content">
            {pathname === '/' && <Overview active={active} locale={locale} messages={messages} onNavigate={navigate} />}
            {pathname === '/customers' && <CustomersPage messages={messages} />}
            {pathname === '/projects' && (
              <ProjectsPage
                projects={projects}
                selectedId={active?.id ?? ''}
                onSelect={chooseProject}
                onOpen={(event, id) => {
                  navigate(event)
                  if (event.defaultPrevented && activeProjects.some((project) => project.id === id)) chooseProject(id)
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
    </>
  )
}
