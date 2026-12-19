import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  Download,
  FileSpreadsheet,
  Play,
  Sliders,
  Upload,
} from 'lucide-react'
import { StatusBadge } from '../components/StatusBadge'
import { api } from '../services/api'
import { useSentinelStore } from '../stores/useSentinelStore'
import type { AnalysisResponse, ManualFlowPayload } from '../types/api'

// Real flow samples extracted directly from cicddos2019_dataset.csv
const CLASS_PRESETS: {
  id: string
  label: string
  isAttack: boolean
  payload: ManualFlowPayload
}[] = [
  {
    id: 'Benign',
    label: 'Benign (Normal)',
    isAttack: false,
    payload: {
      protocol: 17,
      flow_duration: 20659,
      total_fwd_packets: 2,
      total_backward_packets: 2,
      fwd_packets_length_total: 182,
      bwd_packets_length_total: 310,
      flow_bytes_s: 23815.29,
      flow_packets_s: 193.62,
      flow_iat_mean: 6886.33,
      flow_iat_std: 11923.15,
      packet_length_mean: 116.6,
      packet_length_std: 35.05,
      syn_flag_count: 0,
      ack_flag_count: 0,
    },
  },
  {
    id: 'UDP',
    label: 'UDP Flood',
    isAttack: true,
    payload: {
      protocol: 17,
      flow_duration: 49,
      total_fwd_packets: 2,
      total_backward_packets: 0,
      fwd_packets_length_total: 968,
      bwd_packets_length_total: 0,
      flow_bytes_s: 19755102,
      flow_packets_s: 40816.33,
      flow_iat_mean: 49,
      flow_iat_std: 0,
      packet_length_mean: 484,
      packet_length_std: 0,
      syn_flag_count: 0,
      ack_flag_count: 0,
    },
  },
  {
    id: 'Syn',
    label: 'Syn Flood',
    isAttack: true,
    payload: {
      protocol: 17,
      flow_duration: 3,
      total_fwd_packets: 2,
      total_backward_packets: 0,
      fwd_packets_length_total: 884,
      bwd_packets_length_total: 0,
      flow_bytes_s: 294666660,
      flow_packets_s: 666666.7,
      flow_iat_mean: 3,
      flow_iat_std: 0,
      packet_length_mean: 442,
      packet_length_std: 0,
      syn_flag_count: 0,
      ack_flag_count: 0,
    },
  },
  {
    id: 'DrDoS_NTP',
    label: 'DrDoS_NTP',
    isAttack: true,
    payload: {
      protocol: 17,
      flow_duration: 4179,
      total_fwd_packets: 200,
      total_backward_packets: 0,
      fwd_packets_length_total: 88000,
      bwd_packets_length_total: 0,
      flow_bytes_s: 21057670,
      flow_packets_s: 47858.34,
      flow_iat_mean: 21,
      flow_iat_std: 40.53,
      packet_length_mean: 440,
      packet_length_std: 0,
      syn_flag_count: 0,
      ack_flag_count: 0,
    },
  },
  {
    id: 'DrDoS_DNS',
    label: 'DrDoS_DNS',
    isAttack: true,
    payload: {
      protocol: 17,
      flow_duration: 25505,
      total_fwd_packets: 200,
      total_backward_packets: 0,
      fwd_packets_length_total: 88000,
      bwd_packets_length_total: 0,
      flow_bytes_s: 3450303.8,
      flow_packets_s: 7841.6,
      flow_iat_mean: 128.17,
      flow_iat_std: 141.18,
      packet_length_mean: 440,
      packet_length_std: 0,
      syn_flag_count: 0,
      ack_flag_count: 0,
    },
  },
  {
    id: 'TFTP',
    label: 'TFTP',
    isAttack: true,
    payload: {
      protocol: 17,
      flow_duration: 62,
      total_fwd_packets: 2,
      total_backward_packets: 0,
      fwd_packets_length_total: 1032,
      bwd_packets_length_total: 0,
      flow_bytes_s: 16645161,
      flow_packets_s: 32258.06,
      flow_iat_mean: 62,
      flow_iat_std: 0,
      packet_length_mean: 516,
      packet_length_std: 0,
      syn_flag_count: 0,
      ack_flag_count: 0,
    },
  },
]

const DEFAULT_NORMAL_FLOW: ManualFlowPayload = CLASS_PRESETS[0].payload

const FIELD_META: {
  key: keyof Omit<ManualFlowPayload, 'threshold_override'>
  label: string
  unit: string
  step?: string
}[] = [
  { key: 'protocol', label: 'Protocol (6=TCP, 17=UDP, 1=ICMP)', unit: 'code' },
  { key: 'flow_duration', label: 'Flow Duration', unit: 'µs', step: 'any' },
  { key: 'total_fwd_packets', label: 'Total Forward Packets', unit: 'pkts' },
  { key: 'total_backward_packets', label: 'Total Backward Packets', unit: 'pkts' },
  { key: 'fwd_packets_length_total', label: 'Total Length of Forward Packets', unit: 'bytes', step: 'any' },
  { key: 'bwd_packets_length_total', label: 'Total Length of Backward Packets', unit: 'bytes', step: 'any' },
  { key: 'flow_bytes_s', label: 'Flow Bytes/s', unit: 'B/s', step: 'any' },
  { key: 'flow_packets_s', label: 'Flow Packets/s', unit: 'pkt/s', step: 'any' },
  { key: 'flow_iat_mean', label: 'Flow IAT Mean', unit: 'µs', step: 'any' },
  { key: 'flow_iat_std', label: 'Flow IAT Std', unit: 'µs', step: 'any' },
  { key: 'packet_length_mean', label: 'Packet Length Mean', unit: 'bytes', step: 'any' },
  { key: 'packet_length_std', label: 'Packet Length Std', unit: 'bytes', step: 'any' },
  { key: 'syn_flag_count', label: 'SYN Flag Count', unit: 'count' },
  { key: 'ack_flag_count', label: 'ACK Flag Count', unit: 'count' },
]

export function AnalyzerPage() {
  const [mode, setMode] = useState<'manual' | 'csv'>('manual')
  const [form, setForm] = useState<ManualFlowPayload>(DEFAULT_NORMAL_FLOW)
  const [activePreset, setActivePreset] = useState<string | null>('Benign')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [csvPreview, setCsvPreview] = useState<string[][]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const { activeAnalysis, setActiveAnalysis, thresholdOverride } = useSentinelStore()

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    try {
      const res = await api.analyzeManual({
        ...form,
        threshold_override: thresholdOverride,
      })
      setActiveAnalysis(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Manual analysis failed')
    } finally {
      setLoading(false)
    }
  }

  const handleFilePick = async (file: File | null) => {
    setSelectedFile(file)
    setError(null)
    setCsvPreview([])
    if (!file) return
    if (!file.name.toLowerCase().endsWith('.csv')) {
      setError('Please select a valid .csv file.')
      return
    }
    try {
      const slice = await file.slice(0, 16 * 1024).text()
      const lines = slice
        .split(/\r?\n/)
        .filter((l) => l.trim().length > 0)
        .slice(0, 6)
        .map((line) => line.split(',').slice(0, 8))
      setCsvPreview(lines)
    } catch {
      // preview optional
    }
  }

  const handleCsvSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedFile) {
      setError('Select a CSV file before starting analysis.')
      return
    }
    setLoading(true)
    setError(null)
    try {
      const res = await api.analyzeCsv(selectedFile, thresholdOverride)
      setActiveAnalysis(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'CSV analysis failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Traffic Analyzer</h1>
          <p className="mt-1 text-sm text-slate-400">
            Analyze manual 14-feature flow entries or upload CIC-DDoS2019 CSV datasets.
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-slate-800 bg-[#0B1221] p-1">
          <button
            type="button"
            onClick={() => setMode('manual')}
            className={`flex items-center gap-2 rounded-md px-3.5 py-1.5 text-sm font-medium transition ${
              mode === 'manual' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Sliders className="h-4 w-4" /> Manual Analysis
          </button>
          <button
            type="button"
            onClick={() => setMode('csv')}
            className={`flex items-center gap-2 rounded-md px-3.5 py-1.5 text-sm font-medium transition ${
              mode === 'csv' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            <FileSpreadsheet className="h-4 w-4" /> CSV Upload
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {mode === 'manual' ? (
        <form
          onSubmit={handleManualSubmit}
          className="rounded-xl border border-slate-800 bg-[#0B1221] p-6"
        >
          <div className="mb-4 space-y-3">
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                Manual Network Flow Features (14-Feature Anomaly Detector)
              </h2>
              <p className="text-xs text-slate-400">
                Select a real CIC-DDoS2019 class tab below to load an authentic sample, or edit any
                feature manually.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {CLASS_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setForm(preset.payload)
                    setActivePreset(preset.id)
                  }}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                    activePreset === preset.id
                      ? preset.isAttack
                        ? 'border-rose-500/60 bg-rose-500/15 text-rose-200'
                        : 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200'
                      : 'border-slate-700 bg-[#111A2E] text-slate-300 hover:border-sky-500/50'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FIELD_META.map(({ key, label, unit, step }) => (
              <label key={key} className="block space-y-1">
                <span className="flex items-center justify-between text-xs font-medium text-slate-300">
                  <span>{label}</span>
                  <span className="font-mono text-[11px] text-slate-500">{unit}</span>
                </span>
                <input
                  type="number"
                  min={0}
                  step={step ?? '1'}
                  required
                  value={form[key]}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      [key]: Number(e.target.value),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-800 bg-[#060B14] px-3 py-2 font-mono text-sm text-slate-100 outline-none focus:border-sky-500"
                />
              </label>
            ))}
          </div>

          <div className="mt-6 flex items-center justify-end gap-3">
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-lg bg-sky-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
            >
              <Play className="h-4 w-4" />
              {loading ? 'Analyzing Flow...' : 'Analyze Flow'}
            </button>
          </div>
        </form>
      ) : (
        <form
          onSubmit={handleCsvSubmit}
          className="rounded-xl border border-slate-800 bg-[#0B1221] p-6"
        >
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-100">CSV Flow Dataset Upload</h2>
            <p className="text-xs text-slate-400">
              Supports full CIC-DDoS2019 (77-feature) or manual (14-feature) CSV files up to 50 MB.
            </p>
          </div>

          <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-700 bg-[#060B14]/70 p-8 text-center transition hover:border-sky-500/60">
            <Upload className="h-8 w-8 text-sky-400" />
            <p className="mt-3 text-sm font-medium text-slate-200">
              {selectedFile ? selectedFile.name : 'Click to select a .csv network flow file'}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              {selectedFile
                ? `${(selectedFile.size / 1024).toFixed(1)} KB`
                : 'Target columns (Label / Class) are automatically excluded from inference.'}
            </p>
            <input
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => handleFilePick(e.target.files?.[0] ?? null)}
            />
          </label>

          {csvPreview.length > 0 && (
            <div className="mt-5 overflow-x-auto rounded-lg border border-slate-800">
              <p className="border-b border-slate-800 bg-[#111A2E] px-3 py-2 text-xs font-semibold text-slate-300">
                CSV Preview (first 5 rows, up to 8 columns)
              </p>
              <table className="w-full text-left font-mono text-xs">
                <tbody>
                  {csvPreview.map((row, idx) => (
                    <tr
                      key={idx}
                      className={
                        idx === 0
                          ? 'border-b border-slate-800 bg-[#111A2E]/60 text-sky-300'
                          : 'border-b border-slate-800/50 text-slate-300'
                      }
                    >
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="whitespace-nowrap px-3 py-1.5">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="mt-6 flex items-center justify-end gap-3">
            <button
              type="submit"
              disabled={loading || !selectedFile}
              className="inline-flex items-center gap-2 rounded-lg bg-sky-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
            >
              <Play className="h-4 w-4" />
              {loading ? 'Processing CSV...' : 'Run ML Anomaly Detection'}
            </button>
          </div>
        </form>
      )}

      {activeAnalysis && (
        <AnalysisResultPanel analysis={activeAnalysis} expectedPreset={activePreset} />
      )}
    </div>
  )
}

function AnalysisResultPanel({
  analysis,
  expectedPreset,
}: {
  analysis: AnalysisResponse
  expectedPreset: string | null
}) {
  const first = analysis.records[0]
  return (
    <div className="space-y-4 rounded-xl border border-sky-500/30 bg-[#0B1221] p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h3 className="text-lg font-semibold text-slate-100">Analysis Result</h3>
            <span className="rounded bg-[#111A2E] px-2 py-0.5 font-mono text-xs text-sky-400">
              {analysis.analysis_id}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Model: {analysis.model_name} (v{analysis.model_version}) · Threshold:{' '}
            {analysis.decision_threshold} · {new Date(analysis.created_at).toLocaleString()}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={api.exportUrl(analysis.analysis_id, 'pdf')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#111A2E] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-sky-500"
          >
            <Download className="h-3.5 w-3.5" /> Export PDF
          </a>
          <a
            href={api.exportUrl(analysis.analysis_id, 'csv')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#111A2E] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-sky-500"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </a>
          <Link
            to="/anomalies"
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500/20 px-3 py-1.5 text-xs font-medium text-sky-300 hover:bg-sky-500/30"
          >
            Inspect Flows
          </Link>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <div className="rounded-lg border border-slate-800 bg-[#060B14] p-3">
          <p className="text-xs text-slate-400">Total Flows</p>
          <p className="mt-1 font-mono text-xl font-semibold text-slate-100">
            {analysis.total_records.toLocaleString()}
          </p>
        </div>
        <div className="rounded-lg border border-slate-800 bg-[#060B14] p-3">
          <p className="text-xs text-slate-400">Normal</p>
          <p className="mt-1 font-mono text-xl font-semibold text-emerald-400">
            {analysis.normal_count.toLocaleString()}
          </p>
        </div>
        <div className="rounded-lg border border-slate-800 bg-[#060B14] p-3">
          <p className="text-xs text-slate-400">Anomalous</p>
          <p className="mt-1 font-mono text-xl font-semibold text-rose-400">
            {analysis.anomalous_count.toLocaleString()}
          </p>
        </div>
        <div className="rounded-lg border border-slate-800 bg-[#060B14] p-3">
          <p className="text-xs text-slate-400">Anomaly Rate</p>
          <p className="mt-1 font-mono text-xl font-semibold text-sky-400">
            {(analysis.anomaly_rate * 100).toFixed(2)}%
          </p>
        </div>
      </div>

      {analysis.total_records === 1 && first && (
        <div className="rounded-lg border border-slate-800 bg-[#060B14] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <StatusBadge isAnomaly={first.is_anomaly} />
              <span className="font-mono text-sm text-slate-200">
                Anomaly Score: <strong>{first.anomaly_score.toFixed(4)}</strong> (Threshold:{' '}
                {first.decision_threshold})
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {expectedPreset && analysis.input_type === 'manual' && (
                <span className="rounded-md border border-slate-700 bg-[#111A2E] px-2.5 py-1 text-xs text-slate-300">
                  Selected Sample: <strong className="text-slate-100">{expectedPreset}</strong>
                </span>
              )}
              <span
                className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                  first.is_anomaly
                    ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                    : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                }`}
              >
                Predicted Class:{' '}
                {first.is_anomaly
                  ? `${first.attack_family ?? 'Unknown Anomaly — Attack Type Not Determined'}${
                      first.classifier_confidence !== null
                        ? ` (${(first.classifier_confidence * 100).toFixed(1)}% Stage-2 conf.)`
                        : ''
                    }`
                  : 'Benign (Normal)'}
              </span>
            </div>
          </div>
          {first.explanations.length > 0 && (
            <div className="mt-3 space-y-1.5 border-t border-slate-800 pt-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Feature-Level Observations (Deviations from Benign Baseline)
              </p>
              {first.explanations.map((exp) => (
                <p key={exp.feature} className="text-xs text-slate-300">
                  • {exp.observation}
                </p>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
