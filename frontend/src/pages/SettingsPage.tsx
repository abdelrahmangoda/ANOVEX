import { useEffect, useState } from 'react'
import { RotateCcw, Settings } from 'lucide-react'
import { api } from '../services/api'
import { useSentinelStore } from '../stores/useSentinelStore'
import type { ModelStatusResponse } from '../types/api'

export function SettingsPage() {
  const [status, setStatus] = useState<ModelStatusResponse | null>(null)
  const { thresholdOverride, setThresholdOverride } = useSentinelStore()

  useEffect(() => {
    api
      .modelStatus()
      .then(setStatus)
      .catch(() => setStatus(null))
  }, [])

  const effective = thresholdOverride ?? 0.5

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-100">
          <Settings className="h-6 w-6 text-sky-400" /> Settings &amp; Model Configuration
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Inspect model artifacts, preprocessing configuration, and runtime decision threshold.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-[#0B1221] p-5">
          <h2 className="text-base font-semibold text-slate-100">
            Decision Threshold Configuration
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Default calibrated threshold is 0.50 (derived from validation F1/FPR optimization).
            Adjusting this overrides the normalized cutoff for new analyses without altering
            preprocessing.
          </p>

          <div className="mt-5 space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-300">Active Normalized Threshold</span>
              <span className="font-mono font-semibold text-sky-400">{effective.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0.1}
              max={0.9}
              step={0.05}
              value={effective}
              onChange={(e) => setThresholdOverride(Number(e.target.value))}
              className="w-full accent-sky-500"
            />
            <div className="flex justify-between text-xs text-slate-500">
              <span>0.10 (More Sensitive)</span>
              <span>0.50 (Calibrated)</span>
              <span>0.90 (Stricter)</span>
            </div>
            <button
              type="button"
              onClick={() => setThresholdOverride(null)}
              className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#111A2E] px-3 py-1.5 text-xs text-slate-200 hover:border-sky-500"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset to Calibrated Default (0.50)
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0B1221] p-5">
          <h2 className="text-base font-semibold text-slate-100">Model &amp; Dataset Metadata</h2>
          {!status ? (
            <p className="mt-3 text-sm text-slate-400">Unable to reach backend model status.</p>
          ) : (
            <dl className="mt-4 space-y-2.5 text-xs">
              <div className="flex justify-between border-b border-slate-800/60 pb-2">
                <dt className="text-slate-400">Full CSV Model</dt>
                <dd className="font-mono text-slate-200">
                  {status.full_model.name ?? 'Not Loaded'} ({status.full_model.feature_count}{' '}
                  features)
                </dd>
              </div>
              <div className="flex justify-between border-b border-slate-800/60 pb-2">
                <dt className="text-slate-400">Manual Entry Model</dt>
                <dd className="font-mono text-slate-200">
                  {status.manual_model.name ?? 'Not Loaded'} ({status.manual_model.feature_count}{' '}
                  features)
                </dd>
              </div>
              <div className="flex justify-between border-b border-slate-800/60 pb-2">
                <dt className="text-slate-400">Model Version</dt>
                <dd className="font-mono text-slate-200">
                  {status.full_model.version ?? '—'}
                </dd>
              </div>
              <div className="flex justify-between border-b border-slate-800/60 pb-2">
                <dt className="text-slate-400">Dataset</dt>
                <dd className="font-mono text-slate-200">
                  CIC-DDoS2019 (DOI: 10.17632/ssnc74xm6r.1)
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-400">Preprocessing</dt>
                <dd className="font-mono text-slate-200">Median Imputer + RobustScaler</dd>
              </div>
            </dl>
          )}
        </div>
      </div>
    </div>
  )
}
