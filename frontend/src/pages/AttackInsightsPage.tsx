import { useEffect, useState } from 'react'
import { ShieldAlert } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { api } from '../services/api'
import { useSentinelStore } from '../stores/useSentinelStore'

export function AttackInsightsPage() {
  const { activeAnalysis } = useSentinelStore()
  const [globalDist, setGlobalDist] = useState<{ family: string; count: number }[]>([])

  useEffect(() => {
    api
      .distribution()
      .then((res) => setGlobalDist(res.attack_family_distribution))
      .catch(() => setGlobalDist([]))
  }, [])

  const sessionFamilies = activeAnalysis
    ? Object.entries(activeAnalysis.attack_family_counts).map(([family, count]) => ({
        family,
        count,
      }))
    : []

  const chartData = sessionFamilies.length > 0 ? sessionFamilies : globalDist

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-100">Attack Insights</h1>
        <p className="mt-1 text-sm text-slate-400">
          Two-stage pipeline: Stage 1 (Isolation Forest) detects anomalies; Stage 2 (Random Forest)
          classifies known CIC-DDoS2019 attack families only when confidence ≥ 50%.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-rose-500/30 bg-[#0B1221] p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-rose-400">
            Stage 1: Detected Anomaly
          </p>
          <p className="mt-1.5 text-sm text-slate-300">
            Traffic deviates from the normal-only Isolation Forest baseline (score &gt; threshold).
          </p>
        </div>
        <div className="rounded-xl border border-amber-500/30 bg-[#0B1221] p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
            Stage 2: Classified Attack
          </p>
          <p className="mt-1.5 text-sm text-slate-300">
            Assigned a CIC-DDoS2019 family (e.g., DrDoS_NTP, TFTP, Syn, UDP) when Random Forest
            confidence ≥ 0.50.
          </p>
        </div>
        <div className="rounded-xl border border-slate-700 bg-[#0B1221] p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Unknown Attack Type
          </p>
          <p className="mt-1.5 text-sm text-slate-300">
            When classifier confidence is low or unavailable, labeled{' '}
            <span className="font-mono text-xs text-sky-300">
              Unknown Anomaly — Attack Type Not Determined
            </span>
            .
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-[#0B1221] p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-100">
              <ShieldAlert className="h-5 w-5 text-amber-400" />
              {sessionFamilies.length > 0
                ? `Active Session Attack Families (${activeAnalysis?.analysis_id})`
                : 'Cumulative Analyzed Attack Families'}
            </h2>
            <p className="text-xs text-slate-400">
              Counts include only flows flagged as anomalous by Stage 1.
            </p>
          </div>
        </div>

        {chartData.length === 0 ? (
          <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-slate-800 text-sm text-slate-400">
            No classified attack anomalies recorded yet. Analyze a CSV or flood flow to populate.
          </div>
        ) : (
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} layout="vertical" margin={{ left: 30 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis type="number" stroke="#94A3B8" fontSize={12} />
                <YAxis type="category" dataKey="family" stroke="#94A3B8" fontSize={12} width={130} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0B1221',
                    borderColor: '#1E293B',
                    color: '#F1F5F9',
                  }}
                />
                <Bar dataKey="count" fill="#F59E0B" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  )
}
