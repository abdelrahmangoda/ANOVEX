import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Activity, AlertTriangle, ArrowRight, CheckCircle2, Cpu, ShieldCheck } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { StatCard } from '../components/StatCard'
import { api } from '../services/api'
import type { ModelStatusResponse, OverviewResponse } from '../types/api'

export function OverviewPage() {
  const [overview, setOverview] = useState<OverviewResponse | null>(null)
  const [modelStatus, setModelStatus] = useState<ModelStatusResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const [ov, ms] = await Promise.all([api.overview(), api.modelStatus()])
        if (active) {
          setOverview(ov)
          setModelStatus(ms)
          setError(null)
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load overview')
      } finally {
        if (active) setLoading(false)
      }
    }
    load()
    return () => {
      active = false
    }
  }, [])

  if (loading) {
    return <div className="text-sm text-slate-400">Loading ANOVEX overview...</div>
  }

  if (error) {
    return (
      <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-300">
        Backend connection error: {error}. Ensure the FastAPI server is running on port 8000.
      </div>
    )
  }

  const totalFlows = overview?.total_flows ?? 0
  const normalFlows = overview?.normal_flows ?? 0
  const anomalousFlows = overview?.anomalous_flows ?? 0
  const anomalyRatePct = ((overview?.anomaly_rate ?? 0) * 100).toFixed(2)

  const pieData = [
    { name: 'Normal', value: normalFlows, color: '#10B981' },
    { name: 'Anomalous', value: anomalousFlows, color: '#EF4444' },
  ].filter((d) => d.value > 0)

  const recentChartData = (overview?.recent_analyses ?? [])
    .slice()
    .reverse()
    .map((s) => ({
      id: s.analysis_id.slice(0, 8),
      Normal: s.normal_count,
      Anomalous: s.anomalous_count,
    }))

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Overview Dashboard</h1>
          <p className="mt-1 text-sm text-slate-400">
            Real-time telemetry from completed ML traffic analyses and model status.
          </p>
        </div>
        <Link
          to="/traffic-analyzer"
          className="inline-flex items-center gap-2 rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-sky-400"
        >
          Analyze Traffic <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Analyzed Flows"
          value={totalFlows.toLocaleString()}
          subtitle={`Across ${overview?.total_sessions ?? 0} session(s)`}
          icon={<Activity className="h-5 w-5" />}
          tone="accent"
        />
        <StatCard
          title="Normal Flows"
          value={normalFlows.toLocaleString()}
          subtitle="Within benign baseline"
          icon={<CheckCircle2 className="h-5 w-5 text-emerald-400" />}
          tone="success"
        />
        <StatCard
          title="Anomalous Flows"
          value={anomalousFlows.toLocaleString()}
          subtitle="Flagged by Isolation Forest"
          icon={<AlertTriangle className="h-5 w-5 text-rose-400" />}
          tone="danger"
        />
        <StatCard
          title="Anomaly Detection Rate"
          value={`${anomalyRatePct}%`}
          subtitle={modelStatus?.ready ? 'ML models loaded' : 'Models not loaded'}
          icon={<Cpu className="h-5 w-5 text-sky-400" />}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-800 bg-[#0B1221] p-5 lg:col-span-2">
          <h2 className="text-base font-semibold text-slate-100">Recent Analysis Sessions</h2>
          <p className="mb-4 text-xs text-slate-400">Normal vs anomalous flows per session</p>
          {recentChartData.length === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center rounded-lg border border-dashed border-slate-800 text-sm text-slate-400">
              <p>No analyses recorded yet.</p>
              <Link to="/traffic-analyzer" className="mt-2 text-sky-400 hover:underline">
                Run your first manual or CSV analysis
              </Link>
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={recentChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                  <XAxis dataKey="id" stroke="#94A3B8" fontSize={12} />
                  <YAxis stroke="#94A3B8" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0B1221',
                      borderColor: '#1E293B',
                      color: '#F1F5F9',
                    }}
                  />
                  <Bar dataKey="Normal" stackId="a" fill="#10B981" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="Anomalous" stackId="a" fill="#EF4444" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0B1221] p-5">
          <h2 className="text-base font-semibold text-slate-100">Traffic Distribution</h2>
          <p className="mb-4 text-xs text-slate-400">Cumulative Normal vs Anomalous</p>
          {pieData.length === 0 ? (
            <div className="flex h-64 items-center justify-center text-sm text-slate-500">
              No flow data yet
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={4}
                  >
                    {pieData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0B1221',
                      borderColor: '#1E293B',
                      color: '#F1F5F9',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-[#0B1221] p-5">
          <h2 className="mb-3 text-base font-semibold text-slate-100">Latest Anomaly Alerts</h2>
          <div className="space-y-2.5">
            {(overview?.recent_analyses ?? []).filter((s) => s.anomalous_count > 0).slice(0, 5)
              .length === 0 ? (
              <p className="text-sm text-slate-400">No anomalous sessions recorded yet.</p>
            ) : (
              (overview?.recent_analyses ?? [])
                .filter((s) => s.anomalous_count > 0)
                .slice(0, 5)
                .map((s) => (
                  <div
                    key={s.analysis_id}
                    className="flex items-center justify-between rounded-lg border border-rose-500/20 bg-rose-500/5 px-3.5 py-2.5 text-sm"
                  >
                    <div>
                      <p className="font-medium text-slate-200">{s.source_name}</p>
                      <p className="text-xs text-slate-400">
                        {new Date(s.created_at).toLocaleString()} · {s.schema_mode} schema
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="font-mono text-sm font-semibold text-rose-400">
                        {s.anomalous_count} / {s.total_records}
                      </span>
                      <p className="text-xs text-slate-400">anomalous</p>
                    </div>
                  </div>
                ))
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0B1221] p-5">
          <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-slate-100">
            <ShieldCheck className="h-5 w-5 text-sky-400" /> Active Model Status
          </h2>
          <div className="space-y-3 text-sm">
            <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#111A2E] px-3.5 py-2.5">
              <span className="text-slate-300">Full CSV Model (77F)</span>
              <span className="font-mono text-xs text-sky-400">
                {modelStatus?.full_model.loaded
                  ? `${modelStatus.full_model.name} (${modelStatus.full_model.feature_count} features)`
                  : 'Not Loaded'}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#111A2E] px-3.5 py-2.5">
              <span className="text-slate-300">Manual Entry Model (14F)</span>
              <span className="font-mono text-xs text-sky-400">
                {modelStatus?.manual_model.loaded
                  ? `${modelStatus.manual_model.name} (${modelStatus.manual_model.feature_count} features)`
                  : 'Not Loaded'}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#111A2E] px-3.5 py-2.5">
              <span className="text-slate-300">Stage-2 Attack Classifier</span>
              <span className="font-mono text-xs text-emerald-400">
                {modelStatus?.attack_classifier_loaded ? 'RandomForest Ready' : 'Unavailable'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
