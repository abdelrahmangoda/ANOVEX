import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpDown, Filter, Info } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { StatusBadge } from '../components/StatusBadge'
import { useSentinelStore } from '../stores/useSentinelStore'
import type { FlowAnalysisRecord } from '../types/api'

export function AnomalyDetectionPage() {
  const { activeAnalysis } = useSentinelStore()
  const [filterMode, setFilterMode] = useState<'all' | 'anomaly' | 'normal'>('anomaly')
  const [sortDesc, setSortDesc] = useState(true)
  const [selectedFlow, setSelectedFlow] = useState<FlowAnalysisRecord | null>(null)

  const filteredRecords = useMemo(() => {
    if (!activeAnalysis) return []
    const base = activeAnalysis.records.filter((r) => {
      if (filterMode === 'anomaly') return r.is_anomaly
      if (filterMode === 'normal') return !r.is_anomaly
      return true
    })
    return base
      .slice()
      .sort((a, b) => (sortDesc ? b.anomaly_score - a.anomaly_score : a.anomaly_score - b.anomaly_score))
      .slice(0, 200)
  }, [activeAnalysis, filterMode, sortDesc])

  if (!activeAnalysis) {
    return (
      <div className="rounded-xl border border-slate-800 bg-[#0B1221] p-8 text-center">
        <h1 className="text-xl font-semibold text-slate-100">Anomaly Detection Inspector</h1>
        <p className="mt-2 text-sm text-slate-400">
          No active analysis session loaded. Run a manual/CSV analysis or open one from History.
        </p>
        <div className="mt-4 flex justify-center gap-3">
          <Link
            to="/traffic-analyzer"
            className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-sky-400"
          >
            Go to Traffic Analyzer
          </Link>
          <Link
            to="/history"
            className="rounded-lg border border-slate-700 bg-[#111A2E] px-4 py-2 text-sm text-slate-200"
          >
            Open History
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Anomaly Detection</h1>
          <p className="mt-1 text-sm text-slate-400">
            Session <span className="font-mono text-sky-400">{activeAnalysis.analysis_id}</span> ·
            Normalized Decision Threshold:{' '}
            <span className="font-mono text-slate-200">{activeAnalysis.decision_threshold}</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-slate-400" />
          {(['anomaly', 'all', 'normal'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setFilterMode(m)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition ${
                filterMode === m
                  ? 'bg-sky-500 text-slate-950'
                  : 'border border-slate-800 bg-[#0B1221] text-slate-300'
              }`}
            >
              {m}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setSortDesc((s) => !s)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0B1221] px-3 py-1.5 text-xs text-slate-300 hover:border-sky-500"
          >
            <ArrowUpDown className="h-3.5 w-3.5" /> Score {sortDesc ? 'Desc' : 'Asc'}
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-[#0B1221] p-5">
        <h2 className="text-base font-semibold text-slate-100">Anomaly Score Distribution</h2>
        <p className="mb-4 text-xs text-slate-400">
          Normalized Isolation Forest scores (0.0 = most normal, &gt; {activeAnalysis.decision_threshold} = anomaly)
        </p>
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={activeAnalysis.score_histogram}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
              <XAxis dataKey="bucket" stroke="#94A3B8" fontSize={12} />
              <YAxis stroke="#94A3B8" fontSize={12} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0B1221',
                  borderColor: '#1E293B',
                  color: '#F1F5F9',
                }}
              />
              <Bar dataKey="count" fill="#38BDF8" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#0B1221] lg:col-span-2">
          <div className="border-b border-slate-800 px-4 py-3 text-sm font-semibold text-slate-200">
            Flows Table (showing up to 200 matching rows)
          </div>
          <div className="max-h-[460px] overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-[#111A2E] text-slate-400">
                <tr>
                  <th className="px-3 py-2.5">Row</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Score</th>
                  <th className="px-3 py-2.5">Stage-2 Attack Family</th>
                  <th className="px-3 py-2.5">Flow Pkts/s</th>
                  <th className="px-3 py-2.5">Flow Bytes/s</th>
                </tr>
              </thead>
              <tbody>
                {filteredRecords.map((rec) => (
                  <tr
                    key={rec.row_index}
                    onClick={() => setSelectedFlow(rec)}
                    className={`cursor-pointer border-b border-slate-800/60 transition hover:bg-slate-800/40 ${
                      selectedFlow?.row_index === rec.row_index ? 'bg-sky-500/10' : ''
                    }`}
                  >
                    <td className="px-3 py-2 font-mono text-slate-300">#{rec.row_index}</td>
                    <td className="px-3 py-2">
                      <StatusBadge isAnomaly={rec.is_anomaly} />
                    </td>
                    <td className="px-3 py-2 font-mono font-semibold text-slate-100">
                      {rec.anomaly_score.toFixed(4)}
                    </td>
                    <td className="px-3 py-2 text-slate-300">
                      {rec.attack_family ?? (rec.is_anomaly ? 'Unknown Anomaly' : '—')}
                    </td>
                    <td className="px-3 py-2 font-mono text-slate-400">
                      {rec.flow_packets_s?.toLocaleString() ?? '—'}
                    </td>
                    <td className="px-3 py-2 font-mono text-slate-400">
                      {rec.flow_bytes_s?.toLocaleString() ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0B1221] p-5">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-100">
            <Info className="h-4 w-4 text-sky-400" /> Explainable AI Inspector
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Click any flow row to inspect feature-level deviations from benign traffic.
          </p>
          {!selectedFlow ? (
            <div className="mt-6 rounded-lg border border-dashed border-slate-800 p-6 text-center text-xs text-slate-500">
              Select a flow from the table.
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-sm text-slate-200">
                  Row #{selectedFlow.row_index}
                </span>
                <StatusBadge isAnomaly={selectedFlow.is_anomaly} />
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#060B14] p-3 text-xs">
                <p className="text-slate-400">
                  Normalized Score:{' '}
                  <span className="font-mono text-slate-100">
                    {selectedFlow.anomaly_score.toFixed(4)}
                  </span>
                </p>
                <p className="mt-1 text-slate-400">
                  Raw IF Score:{' '}
                  <span className="font-mono text-slate-300">{selectedFlow.raw_score}</span>
                </p>
                {selectedFlow.is_anomaly && (
                  <p className="mt-1 text-amber-300">
                    Stage-2 Family: {selectedFlow.attack_family}
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Top Unusual Features
                </p>
                {selectedFlow.explanations.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    No single feature exceeded 1.5x IQR deviation from benign medians.
                  </p>
                ) : (
                  selectedFlow.explanations.map((exp) => (
                    <div
                      key={exp.feature}
                      className="rounded-lg border border-slate-800 bg-[#111A2E] p-2.5 text-xs"
                    >
                      <p className="font-semibold text-sky-300">{exp.feature}</p>
                      <p className="mt-0.5 text-slate-300">{exp.observation}</p>
                    </div>
                  ))
                )}
              </div>
              <p className="text-[11px] italic text-slate-500">
                Note: Model explanations highlight statistical deviations from normal traffic and do
                not by themselves prove root attack causation.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
