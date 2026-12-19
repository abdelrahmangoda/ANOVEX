import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Download, Eye, History } from 'lucide-react'
import { api } from '../services/api'
import { useSentinelStore } from '../stores/useSentinelStore'
import type { AnalysisSessionSummary } from '../types/api'

export function HistoryPage() {
  const [items, setItems] = useState<AnalysisSessionSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const { setActiveAnalysis } = useSentinelStore()
  const navigate = useNavigate()

  useEffect(() => {
    api
      .listAnalyses(100)
      .then((res) => setItems(res.items))
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load history'))
      .finally(() => setLoading(false))
  }, [])

  const handleOpen = async (id: string) => {
    try {
      const full = await api.getAnalysis(id)
      setActiveAnalysis(full)
      navigate('/anomalies')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to open session')
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-100">
          <History className="h-6 w-6 text-sky-400" /> Analysis History
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Persistent SQLite archive of all manual and CSV traffic analyses with PDF/CSV export.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-300">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#0B1221]">
        {loading ? (
          <div className="p-6 text-sm text-slate-400">Loading analysis sessions...</div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">
            No saved analysis sessions yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 bg-[#111A2E] text-slate-400">
                <tr>
                  <th className="px-4 py-3">Analysis ID</th>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Input</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Records</th>
                  <th className="px-4 py-3">Anomalies</th>
                  <th className="px-4 py-3">Model</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.analysis_id} className="border-b border-slate-800/60 hover:bg-slate-800/30">
                    <td className="px-4 py-3 font-mono text-sky-400">{item.analysis_id}</td>
                    <td className="px-4 py-3 text-slate-300">
                      {new Date(item.created_at).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 uppercase text-slate-300">{item.input_type}</td>
                    <td className="px-4 py-3 text-slate-200">{item.source_name}</td>
                    <td className="px-4 py-3 font-mono text-slate-200">
                      {item.total_records.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-rose-400">
                      {item.anomalous_count.toLocaleString()} ({(item.anomaly_rate * 100).toFixed(1)}
                      %)
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-400">
                      v{item.model_version} ({item.schema_mode})
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleOpen(item.analysis_id)}
                          className="inline-flex items-center gap-1 rounded border border-slate-700 bg-[#111A2E] px-2.5 py-1 text-slate-200 hover:border-sky-500"
                        >
                          <Eye className="h-3.5 w-3.5" /> Inspect
                        </button>
                        <a
                          href={api.exportUrl(item.analysis_id, 'pdf')}
                          className="inline-flex items-center gap-1 rounded border border-slate-700 bg-[#111A2E] px-2.5 py-1 text-slate-200 hover:border-sky-500"
                        >
                          <Download className="h-3.5 w-3.5" /> PDF
                        </a>
                        <a
                          href={api.exportUrl(item.analysis_id, 'csv')}
                          className="inline-flex items-center gap-1 rounded border border-slate-700 bg-[#111A2E] px-2.5 py-1 text-slate-200 hover:border-sky-500"
                        >
                          <Download className="h-3.5 w-3.5" /> CSV
                        </a>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
