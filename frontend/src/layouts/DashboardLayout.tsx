import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Gauge,
  History,
  LayoutDashboard,
  Menu,
  Network,
  PlayCircle,
  SearchCode,
  Settings,
  ShieldAlert,
  X,
} from 'lucide-react'
import { AnovexLogo } from '../components/AnovexLogo'
import { ToastContainer } from '../components/ToastContainer'
import { api } from '../services/api'

const primaryNav = [
  { to: '/', label: 'Overview', icon: LayoutDashboard },
  { to: '/virtual-lab', label: 'Virtual Network Lab', icon: Network },
  { to: '/simulation-center', label: 'Simulation Center', icon: PlayCircle },
  { to: '/traffic-analyzer', label: 'Traffic Analyzer', icon: SearchCode },
  { to: '/anomalies', label: 'Anomaly Detection', icon: AlertTriangle },
  { to: '/attacks', label: 'Attack Insights', icon: ShieldAlert },
  { to: '/analytics', label: 'Visual Analytics', icon: BarChart3 },
  { to: '/performance', label: 'Model Performance', icon: Gauge },
  { to: '/history', label: 'Analysis History', icon: History },
]

const secondaryNav = [
  { to: '/settings', label: 'Settings', icon: Settings },
  { to: '/about', label: 'Documentation / About', icon: BookOpen },
]

const routeTitles: Record<string, string> = {
  '/': 'Overview Dashboard',
  '/virtual-lab': 'Virtual Network Lab',
  '/simulation-center': 'Simulation Center',
  '/traffic-analyzer': 'Traffic Analyzer',
  '/anomalies': 'Anomaly Detection',
  '/attacks': 'Attack Insights',
  '/analytics': 'Visual Analytics',
  '/performance': 'Model Performance',
  '/history': 'Analysis History',
  '/settings': 'Settings',
  '/about': 'Documentation & Architecture',
}

export function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [backendOk, setBackendOk] = useState<boolean | null>(null)
  const [modelReady, setModelReady] = useState<boolean | null>(null)
  const [anomalyAlerts, setAnomalyAlerts] = useState(0)
  const location = useLocation()

  useEffect(() => {
    let active = true
    const check = async () => {
      try {
        await api.health()
        const [ms, ov] = await Promise.all([api.modelStatus(), api.overview()])
        if (active) {
          setBackendOk(true)
          setModelReady(ms.ready)
          setAnomalyAlerts(ov.anomalous_flows)
        }
      } catch {
        if (active) {
          setBackendOk(false)
          setModelReady(false)
        }
      }
    }
    check()
    const id = window.setInterval(check, 15000)
    return () => {
      active = false
      window.clearInterval(id)
    }
  }, [])

  const pageTitle = routeTitles[location.pathname] ?? 'ANOVEX Workspace'

  return (
    <div className="flex min-h-screen bg-[#060B14] text-slate-100">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex flex-col border-r border-slate-800/80 bg-[#0B1221] transition-all duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        } ${collapsed ? 'lg:w-[72px]' : 'w-64'}`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-800/80 px-4">
          <AnovexLogo collapsed={collapsed} />
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-800 lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="hidden rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200 lg:block"
            aria-label="Toggle sidebar"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 py-4">
          {primaryNav.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              title={collapsed ? label : undefined}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'border border-sky-500/30 bg-sky-500/15 text-sky-300'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              {!collapsed && <span className="truncate">{label}</span>}
            </NavLink>
          ))}

          <div className="my-3 border-t border-slate-800/80 pt-3">
            {secondaryNav.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                title={collapsed ? label : undefined}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? 'border border-sky-500/30 bg-sky-500/15 text-sky-300'
                      : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">{label}</span>}
              </NavLink>
            ))}
          </div>
        </nav>

        {!collapsed && (
          <div className="border-t border-slate-800/80 p-4 text-xs text-slate-400">
            <div className="flex items-center justify-between">
              <span>Backend API</span>
              <span
                className={`font-mono ${
                  backendOk === true
                    ? 'text-emerald-400'
                    : backendOk === false
                      ? 'text-rose-400'
                      : 'text-slate-400'
                }`}
              >
                {backendOk === true ? 'CONNECTED' : backendOk === false ? 'OFFLINE' : 'CHECKING'}
              </span>
            </div>
            <div className="mt-1.5 flex items-center justify-between">
              <span>AI Engine</span>
              <span
                className={`font-mono ${
                  modelReady === true
                    ? 'text-sky-400'
                    : modelReady === false
                      ? 'text-amber-400'
                      : 'text-slate-400'
                }`}
              >
                {modelReady === true ? 'READY' : modelReady === false ? 'UNAVAILABLE' : '...'}
              </span>
            </div>
          </div>
        )}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-800/80 bg-[#0B1221]/95 px-4 backdrop-blur lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-slate-800 p-2 text-slate-300 hover:bg-slate-800 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm">
              <span className="hidden font-semibold tracking-wider text-slate-400 sm:inline">
                ANOVEX
              </span>
              <span className="hidden text-slate-600 sm:inline">/</span>
              <span className="font-semibold text-slate-100">{pageTitle}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 text-xs">
            <div
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono ${
                backendOk === true
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  backendOk === true ? 'bg-emerald-400' : 'bg-rose-400'
                }`}
              />
              {backendOk === true ? 'API Connected' : 'API Offline'}
            </div>

            <div
              className={`hidden items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono sm:inline-flex ${
                modelReady === true
                  ? 'border-sky-500/30 bg-sky-500/10 text-sky-300'
                  : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
              }`}
            >
              <Activity className="h-3.5 w-3.5" />
              {modelReady === true ? 'ML Ready' : 'ML Unavailable'}
            </div>

            <NavLink
              to="/anomalies"
              className="relative rounded-lg border border-slate-800 bg-[#111A2E] p-2 text-slate-300 hover:border-sky-500/50"
              title="Detected anomalies"
            >
              <Bell className="h-4 w-4" />
              {anomalyAlerts > 0 && (
                <span className="absolute -right-1 -top-1 rounded-full bg-rose-500 px-1.5 py-0.2 font-mono text-[10px] font-bold text-white">
                  {anomalyAlerts > 99 ? '99+' : anomalyAlerts}
                </span>
              )}
            </NavLink>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6">
          <Outlet />
        </main>
      </div>

      <ToastContainer />
    </div>
  )
}
