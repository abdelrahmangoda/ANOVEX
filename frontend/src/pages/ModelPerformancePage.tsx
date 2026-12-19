import { useEffect, useState } from 'react'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { StatCard } from '../components/StatCard'
import { api } from '../services/api'
import type { ModelMetricsResponse } from '../types/api'
import { Activity, CheckCircle2, Gauge, ShieldAlert } from 'lucide-react'

export function ModelPerformancePage() {
  const [data, setData] = useState<ModelMetricsResponse | null>(null)
  const [branch, setBranch] = useState<'full_isolation_forest' | 'manual_isolation_forest'>(
    'full_isolation_forest',
  )
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api
      .modelMetrics()
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Metrics unavailable'))
  }, [])

  if (error) {
    return (
      <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-5 text-sm text-amber-300">
        {error}. Run the training pipeline (`ai/src/training/train.py`) to generate held-out
        evaluation metrics.
      </div>
    )
  }

  if (!data) {
    return <div className="text-sm text-slate-400">Loading model evaluation metrics...</div>
  }

  const evalData = data.evaluation
  const selected = evalData.models[branch]
  const tm = selected.test_metrics
  const cm = tm.confusion_matrix
  const comparisonRows =
    branch === 'full_isolation_forest'
      ? evalData.model_comparison?.full_schema ?? []
      : evalData.model_comparison?.manual_schema ?? []

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Model Performance</h1>
          <p className="mt-1 text-sm text-slate-400">
            Held-out CIC-DDoS2019 test evaluation — Active model:{' '}
            <span className="font-mono text-sky-400">{selected.model_name}</span> (normal-only
            training + calibrated threshold).
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-slate-800 bg-[#0B1221] p-1">
          <button
            type="button"
            onClick={() => setBranch('full_isolation_forest')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium ${
              branch === 'full_isolation_forest'
                ? 'bg-sky-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Full Schema (77F)
          </button>
          <button
            type="button"
            onClick={() => setBranch('manual_isolation_forest')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium ${
              branch === 'manual_isolation_forest'
                ? 'bg-sky-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Manual Schema (14F)
          </button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Precision"
          value={(tm.precision * 100).toFixed(2) + '%'}
          subtitle={`ROC-AUC: ${tm.roc_auc}`}
          icon={<CheckCircle2 className="h-5 w-5 text-emerald-400" />}
          tone="success"
        />
        <StatCard
          title="Recall (TPR)"
          value={(tm.recall * 100).toFixed(2) + '%'}
          subtitle={`PR-AUC: ${tm.pr_auc}`}
          icon={<Activity className="h-5 w-5 text-sky-400" />}
          tone="accent"
        />
        <StatCard
          title="F1-Score"
          value={(tm.f1_score * 100).toFixed(2) + '%'}
          subtitle={`Accuracy: ${(tm.accuracy * 100).toFixed(2)}%`}
          icon={<Gauge className="h-5 w-5 text-sky-400" />}
        />
        <StatCard
          title="False Positive Rate"
          value={(tm.false_positive_rate * 100).toFixed(2) + '%'}
          subtitle={`Benign misclassified: ${cm.fp}`}
          icon={<ShieldAlert className="h-5 w-5 text-amber-400" />}
          tone="warning"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-800 bg-[#0B1221] p-5">
          <h2 className="text-base font-semibold text-slate-100">Confusion Matrix</h2>
          <p className="mb-4 text-xs text-slate-400">Held-out test set ({tm.support.benign + tm.support.attack} flows)</p>
          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4">
              <p className="text-xs text-emerald-300">True Negative (Benign)</p>
              <p className="mt-1 font-mono text-2xl font-bold text-emerald-400">
                {cm.tn.toLocaleString()}
              </p>
            </div>
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4">
              <p className="text-xs text-amber-300">False Positive</p>
              <p className="mt-1 font-mono text-2xl font-bold text-amber-400">
                {cm.fp.toLocaleString()}
              </p>
            </div>
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-4">
              <p className="text-xs text-rose-300">False Negative</p>
              <p className="mt-1 font-mono text-2xl font-bold text-rose-400">
                {cm.fn.toLocaleString()}
              </p>
            </div>
            <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 p-4">
              <p className="text-xs text-sky-300">True Positive (Attack)</p>
              <p className="mt-1 font-mono text-2xl font-bold text-sky-400">
                {cm.tp.toLocaleString()}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0B1221] p-5">
          <h2 className="text-base font-semibold text-slate-100">ROC Curve</h2>
          <p className="mb-3 text-xs text-slate-400">AUC = {tm.roc_auc}</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={tm.roc_curve}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="fpr" stroke="#94A3B8" fontSize={11} />
                <YAxis stroke="#94A3B8" fontSize={11} domain={[0, 1]} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0B1221',
                    borderColor: '#1E293B',
                    color: '#F1F5F9',
                  }}
                />
                <Line type="monotone" dataKey="tpr" stroke="#38BDF8" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0B1221] p-5">
          <h2 className="text-base font-semibold text-slate-100">Precision-Recall Curve</h2>
          <p className="mb-3 text-xs text-slate-400">PR-AUC = {tm.pr_auc}</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={tm.pr_curve}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="recall" stroke="#94A3B8" fontSize={11} />
                <YAxis stroke="#94A3B8" fontSize={11} domain={[0, 1]} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0B1221',
                    borderColor: '#1E293B',
                    color: '#F1F5F9',
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="precision"
                  stroke="#10B981"
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {comparisonRows.length > 0 && (
        <div className="rounded-xl border border-slate-800 bg-[#0B1221] p-5">
          <h2 className="mb-3 text-base font-semibold text-slate-100">
            3-Model Comparison (Normal-Only Training on Held-Out Test Set)
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 bg-[#111A2E] text-slate-400">
                <tr>
                  <th className="px-3 py-2">Model</th>
                  <th className="px-3 py-2">Precision</th>
                  <th className="px-3 py-2">Recall</th>
                  <th className="px-3 py-2">F1-Score</th>
                  <th className="px-3 py-2">FPR</th>
                  <th className="px-3 py-2">ROC-AUC</th>
                  <th className="px-3 py-2">PR-AUC</th>
                  <th className="px-3 py-2">Time (s)</th>
                </tr>
              </thead>
              <tbody>
                {comparisonRows.map((row, idx) => (
                  <tr key={row.model_name} className="border-b border-slate-800/50">
                    <td className="px-3 py-2 font-medium text-slate-200">
                      {row.model_name}{' '}
                      {idx === 0 && (
                        <span className="ml-1.5 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] text-emerald-300">
                          BEST F1
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 font-mono text-slate-300">
                      {(row.precision * 100).toFixed(2)}%
                    </td>
                    <td className="px-3 py-2 font-mono text-slate-300">
                      {(row.recall * 100).toFixed(2)}%
                    </td>
                    <td className="px-3 py-2 font-mono font-semibold text-sky-400">
                      {(row.f1_score * 100).toFixed(2)}%
                    </td>
                    <td className="px-3 py-2 font-mono text-amber-400">
                      {(row.false_positive_rate * 100).toFixed(2)}%
                    </td>
                    <td className="px-3 py-2 font-mono text-slate-300">{row.roc_auc}</td>
                    <td className="px-3 py-2 font-mono text-slate-300">{row.pr_auc}</td>
                    <td className="px-3 py-2 font-mono text-slate-400">
                      {row.training_time_seconds}s
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-slate-800 bg-[#0B1221] p-5">
        <h2 className="mb-3 text-base font-semibold text-slate-100">
          Detection Rate per CIC-DDoS2019 Label ({selected.model_name})
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 bg-[#111A2E] text-slate-400">
              <tr>
                <th className="px-3 py-2">Label</th>
                <th className="px-3 py-2">Role</th>
                <th className="px-3 py-2">Test Samples</th>
                <th className="px-3 py-2">Flagged as Anomaly</th>
                <th className="px-3 py-2">Flag Rate</th>
              </tr>
            </thead>
            <tbody>
              {selected.per_family_detection.map((row) => (
                <tr key={row.label} className="border-b border-slate-800/50">
                  <td className="px-3 py-2 font-medium text-slate-200">{row.label}</td>
                  <td className="px-3 py-2 text-slate-400">
                    {row.is_benign ? 'Benign (FPR target)' : 'Attack (Recall target)'}
                  </td>
                  <td className="px-3 py-2 font-mono text-slate-300">
                    {row.total_samples.toLocaleString()}
                  </td>
                  <td className="px-3 py-2 font-mono text-slate-300">
                    {row.flagged_as_anomaly.toLocaleString()}
                  </td>
                  <td
                    className={`px-3 py-2 font-mono font-semibold ${
                      row.is_benign ? 'text-amber-400' : 'text-emerald-400'
                    }`}
                  >
                    {(row.detection_rate * 100).toFixed(2)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
