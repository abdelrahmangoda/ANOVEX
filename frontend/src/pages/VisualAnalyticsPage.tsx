import { useEffect, useState } from 'react'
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
import { api } from '../services/api'
import { useSentinelStore } from '../stores/useSentinelStore'
import type { ModelMetricsResponse } from '../types/api'

const COLORS = ['#38BDF8', '#10B981', '#F59E0B', '#EF4444', '#A855F7', '#EC4899']

export function VisualAnalyticsPage() {
  const { activeAnalysis } = useSentinelStore()
  const [eda, setEda] = useState<ModelMetricsResponse['eda'] | null>(null)

  useEffect(() => {
    api
      .distribution()
      .then((res) => setEda(res.dataset_eda))
      .catch(() => setEda(null))
  }, [])

  const protoData = activeAnalysis
    ? Object.entries(activeAnalysis.protocol_counts).map(([protocol, count]) => ({
        protocol,
        count,
      }))
    : (eda?.protocol_distribution ?? []).map((p) => ({
        protocol: p.protocol,
        count: p.count,
      }))

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-100">Visual Analytics</h1>
        <p className="mt-1 text-sm text-slate-400">
          Protocol distributions, anomaly score histograms, and CIC-DDoS2019 Benign vs Attack
          feature profiles.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-[#0B1221] p-5">
          <h2 className="text-base font-semibold text-slate-100">
            Protocol Distribution {activeAnalysis ? '(Active Session)' : '(CIC-DDoS2019 Dataset)'}
          </h2>
          <div className="mt-4 h-64">
            {protoData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-500">
                No protocol data available
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={protoData}
                    dataKey="count"
                    nameKey="protocol"
                    outerRadius={90}
                    label={({ protocol }) => protocol}
                  >
                    {protoData.map((_, idx) => (
                      <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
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
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0B1221] p-5">
          <h2 className="text-base font-semibold text-slate-100">
            CIC-DDoS2019 Label Distribution (Top 10)
          </h2>
          <div className="mt-4 h-64">
            {!eda?.label_distribution?.length ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-500">
                Dataset EDA report not loaded yet
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={eda.label_distribution.slice(0, 10)}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                  <XAxis dataKey="label" stroke="#94A3B8" fontSize={11} angle={-20} textAnchor="end" height={55} />
                  <YAxis stroke="#94A3B8" fontSize={11} />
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
            )}
          </div>
        </div>
      </div>

      {eda?.feature_comparison && eda.feature_comparison.length > 0 && (
        <div className="rounded-xl border border-slate-800 bg-[#0B1221] p-5">
          <h2 className="mb-3 text-base font-semibold text-slate-100">
            Benign vs Attack Feature Medians (CIC-DDoS2019 EDA)
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 bg-[#111A2E] text-slate-400">
                <tr>
                  <th className="px-3 py-2">Feature</th>
                  <th className="px-3 py-2">Benign Median</th>
                  <th className="px-3 py-2">Attack Median</th>
                  <th className="px-3 py-2">Benign Mean</th>
                  <th className="px-3 py-2">Attack Mean</th>
                </tr>
              </thead>
              <tbody>
                {eda.feature_comparison.map((row) => (
                  <tr key={row.feature} className="border-b border-slate-800/50">
                    <td className="px-3 py-2 font-medium text-slate-200">{row.feature}</td>
                    <td className="px-3 py-2 font-mono text-emerald-400">
                      {row.benign_median.toLocaleString()}
                    </td>
                    <td className="px-3 py-2 font-mono text-rose-400">
                      {row.attack_median.toLocaleString()}
                    </td>
                    <td className="px-3 py-2 font-mono text-slate-400">
                      {row.benign_mean.toLocaleString()}
                    </td>
                    <td className="px-3 py-2 font-mono text-slate-400">
                      {row.attack_mean.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
