import { useEffect, useState } from 'react'
import { Download, Pause, Play, RotateCcw, Square } from 'lucide-react'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { StatusBadge } from '../../components/StatusBadge'
import { api } from '../../services/api'
import { useToastStore } from '../../stores/useToastStore'
import type {
  SavedTopology,
  SimulationResultsResponse,
  SimulationStartPayload,
  SimulationStatusResponse,
} from '../../types/api'

export function SimulationCenterPage() {
  const toast = useToastStore((s) => s.push)
  const [topologies, setTopologies] = useState<SavedTopology[]>([])
  const [history, setHistory] = useState<SimulationStatusResponse[]>([])

  const [config, setConfig] = useState<SimulationStartPayload>({
    scenario: 'udp_flood',
    mode: 'live',
    flow_count: 80,
    rate_per_sec: 20,
    intensity: 1.0,
    seed: 42,
    topology_id: null,
    source_device_id: null,
    destination_device_id: null,
  })

  const [activeSim, setActiveSim] = useState<SimulationStatusResponse | null>(null)
  const [results, setResults] = useState<SimulationResultsResponse | null>(null)

  const refreshHistory = () => {
    api
      .simulationHistory()
      .then((res) => setHistory(res.items))
      .catch(() => {})
  }

  useEffect(() => {
    api
      .listTopologies()
      .then((res) => setTopologies(res.items))
      .catch(() => {})
    refreshHistory()
  }, [])

  // Poll live simulation status
  useEffect(() => {
    if (!activeSim || (activeSim.state !== 'running' && activeSim.state !== 'paused')) return
    const id = window.setInterval(async () => {
      try {
        const st = await api.simulationStatus(activeSim.simulation_id)
        setActiveSim(st)
        if (st.state === 'completed' || st.state === 'stopped' || st.state === 'error') {
          const full = await api.simulationResults(st.simulation_id)
          setResults(full)
          refreshHistory()
          window.clearInterval(id)
        }
      } catch {
        window.clearInterval(id)
      }
    }, 500)
    return () => window.clearInterval(id)
  }, [activeSim])

  const selectedTopo = topologies.find((t) => t.topology_id === config.topology_id) ?? null

  const handleStart = async () => {
    try {
      setResults(null)
      const st = await api.startSimulation(config)
      setActiveSim(st)
      if (st.state === 'completed') {
        const full = await api.simulationResults(st.simulation_id)
        setResults(full)
        refreshHistory()
      }
      toast('info', `Started ${config.mode} simulation (${st.simulation_id}).`)
    } catch (err) {
      toast('error', err instanceof Error ? err.message : 'Failed to start simulation')
    }
  }

  const handlePause = async () => {
    if (!activeSim) return
    setActiveSim(await api.pauseSimulation(activeSim.simulation_id))
  }

  const handleResume = async () => {
    if (!activeSim) return
    setActiveSim(await api.resumeSimulation(activeSim.simulation_id))
  }

  const handleStop = async () => {
    if (!activeSim) return
    const st = await api.stopSimulation(activeSim.simulation_id)
    setActiveSim(st)
    const full = await api.simulationResults(st.simulation_id)
    setResults(full)
    refreshHistory()
  }

  const handleReset = () => {
    setActiveSim(null)
    setResults(null)
  }

  const progressPct = activeSim
    ? Math.round((activeSim.processed_flows / Math.max(activeSim.total_flows, 1)) * 100)
    : 0

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-100">Simulation Center</h1>
        <p className="mt-1 text-sm text-slate-400">
          Generate synthetic traffic profiles and evaluate them live or in batch through the ANOVEX
          AI inference engine.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Configuration Panel */}
        <div className="space-y-4 rounded-xl border border-slate-800 bg-[#0B1221] p-5">
          <h2 className="text-base font-semibold text-slate-100">Simulation Configuration</h2>

          <label className="block space-y-1 text-xs">
            <span className="text-slate-400">Traffic Scenario</span>
            <select
              value={config.scenario}
              onChange={(e) =>
                setConfig((c) => ({
                  ...c,
                  scenario: e.target.value as SimulationStartPayload['scenario'],
                }))
              }
              className="w-full rounded-lg border border-slate-800 bg-[#060B14] px-3 py-2 text-slate-100"
            >
              <option value="normal">Normal Traffic</option>
              <option value="udp_flood">UDP Flood Pattern</option>
              <option value="syn_flood">TCP SYN Flood Pattern</option>
              <option value="http_flood">HTTP Flood Pattern</option>
              <option value="dns_amplification">DNS Amplification Pattern</option>
              <option value="custom_anomaly">Custom Anomaly</option>
            </select>
          </label>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="block space-y-1">
              <span className="text-slate-400">Mode</span>
              <select
                value={config.mode}
                onChange={(e) =>
                  setConfig((c) => ({ ...c, mode: e.target.value as 'live' | 'batch' }))
                }
                className="w-full rounded-lg border border-slate-800 bg-[#060B14] px-3 py-2 text-slate-100"
              >
                <option value="live">Live Stream</option>
                <option value="batch">Batch</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-slate-400">Flow Count</span>
              <input
                type="number"
                min={5}
                max={2000}
                value={config.flow_count}
                onChange={(e) => setConfig((c) => ({ ...c, flow_count: Number(e.target.value) }))}
                className="w-full rounded-lg border border-slate-800 bg-[#060B14] px-3 py-2 font-mono text-slate-100"
              />
            </label>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs">
            <label className="block space-y-1">
              <span className="text-slate-400">Rate/s</span>
              <input
                type="number"
                min={5}
                max={200}
                value={config.rate_per_sec}
                onChange={(e) =>
                  setConfig((c) => ({ ...c, rate_per_sec: Number(e.target.value) }))
                }
                className="w-full rounded-lg border border-slate-800 bg-[#060B14] px-2.5 py-1.5 font-mono text-slate-100"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-400">Intensity</span>
              <input
                type="number"
                step="0.1"
                min={0.2}
                max={5}
                value={config.intensity}
                onChange={(e) => setConfig((c) => ({ ...c, intensity: Number(e.target.value) }))}
                className="w-full rounded-lg border border-slate-800 bg-[#060B14] px-2.5 py-1.5 font-mono text-slate-100"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-400">Seed</span>
              <input
                type="number"
                min={0}
                value={config.seed}
                onChange={(e) => setConfig((c) => ({ ...c, seed: Number(e.target.value) }))}
                className="w-full rounded-lg border border-slate-800 bg-[#060B14] px-2.5 py-1.5 font-mono text-slate-100"
              />
            </label>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="text-slate-400">Virtual Lab Topology (Optional)</span>
            <select
              value={config.topology_id ?? ''}
              onChange={(e) => {
                const tid = e.target.value || null
                const t = topologies.find((item) => item.topology_id === tid)
                setConfig((c) => ({
                  ...c,
                  topology_id: tid,
                  source_device_id: t?.nodes[0]?.id ?? null,
                  destination_device_id: t?.nodes[t.nodes.length - 1]?.id ?? null,
                }))
              }}
              className="w-full rounded-lg border border-slate-800 bg-[#060B14] px-3 py-2 text-slate-100"
            >
              <option value="">Standalone (No Topology)</option>
              {topologies.map((t) => (
                <option key={t.topology_id} value={t.topology_id}>
                  {t.name} ({t.device_count} devices)
                </option>
              ))}
            </select>
          </label>

          {selectedTopo && (
            <div className="grid grid-cols-2 gap-2 text-xs">
              <label className="block space-y-1">
                <span className="text-slate-400">Source Device</span>
                <select
                  value={config.source_device_id ?? ''}
                  onChange={(e) =>
                    setConfig((c) => ({ ...c, source_device_id: e.target.value || null }))
                  }
                  className="w-full rounded-lg border border-slate-800 bg-[#060B14] px-2 py-1.5 text-slate-100"
                >
                  {selectedTopo.nodes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.data.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-slate-400">Destination Device</span>
                <select
                  value={config.destination_device_id ?? ''}
                  onChange={(e) =>
                    setConfig((c) => ({ ...c, destination_device_id: e.target.value || null }))
                  }
                  className="w-full rounded-lg border border-slate-800 bg-[#060B14] px-2 py-1.5 text-slate-100"
                >
                  {selectedTopo.nodes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.data.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}

          <div className="flex flex-wrap gap-2 pt-2">
            <button
              type="button"
              onClick={handleStart}
              disabled={activeSim?.state === 'running'}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-sky-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" /> Start
            </button>
            {activeSim?.state === 'running' && (
              <button
                type="button"
                onClick={handlePause}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-xs text-amber-300"
              >
                <Pause className="h-3.5 w-3.5" /> Pause
              </button>
            )}
            {activeSim?.state === 'paused' && (
              <button
                type="button"
                onClick={handleResume}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs text-emerald-300"
              >
                <Play className="h-3.5 w-3.5" /> Resume
              </button>
            )}
            {(activeSim?.state === 'running' || activeSim?.state === 'paused') && (
              <button
                type="button"
                onClick={handleStop}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-300"
              >
                <Square className="h-3.5 w-3.5" /> Stop
              </button>
            )}
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#111A2E] px-3 py-2 text-xs text-slate-300"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </button>
          </div>
        </div>

        {/* Live Monitor */}
        <div className="space-y-4 rounded-xl border border-slate-800 bg-[#0B1221] p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-100">Live Simulation Monitor</h2>
              <p className="text-xs text-slate-400">
                {activeSim
                  ? `${activeSim.simulation_id} · State: ${activeSim.state.toUpperCase()} · Elapsed: ${activeSim.elapsed_seconds}s`
                  : 'Configure and start a simulation to stream real ML predictions.'}
              </p>
            </div>
            {activeSim?.analysis_id && (
              <div className="flex gap-2">
                <a
                  href={api.exportUrl(activeSim.analysis_id, 'pdf')}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#111A2E] px-2.5 py-1.5 text-xs text-slate-200 hover:border-sky-500"
                >
                  <Download className="h-3.5 w-3.5" /> PDF
                </a>
                <a
                  href={api.exportUrl(activeSim.analysis_id, 'csv')}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#111A2E] px-2.5 py-1.5 text-xs text-slate-200 hover:border-sky-500"
                >
                  <Download className="h-3.5 w-3.5" /> CSV
                </a>
              </div>
            )}
          </div>

          {activeSim && (
            <>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-sky-500 transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-slate-800 bg-[#060B14] p-3">
                  <p className="text-[11px] text-slate-400">Processed</p>
                  <p className="font-mono text-lg font-bold text-slate-100">
                    {activeSim.processed_flows} / {activeSim.total_flows}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#060B14] p-3">
                  <p className="text-[11px] text-slate-400">Normal</p>
                  <p className="font-mono text-lg font-bold text-emerald-400">
                    {activeSim.normal_count}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#060B14] p-3">
                  <p className="text-[11px] text-slate-400">Anomalous</p>
                  <p className="font-mono text-lg font-bold text-rose-400">
                    {activeSim.anomalous_count}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#060B14] p-3">
                  <p className="text-[11px] text-slate-400">Avg / Max Score</p>
                  <p className="font-mono text-lg font-bold text-sky-400">
                    {activeSim.avg_anomaly_score} / {activeSim.max_anomaly_score}
                  </p>
                </div>
              </div>

              {activeSim.path.length > 0 && (
                <div className="rounded-lg border border-slate-800 bg-[#060B14] px-3 py-2 text-xs text-slate-300">
                  <span className="text-slate-400">Routed Path: </span>
                  <span className="font-mono text-sky-300">{activeSim.path.join(' → ')}</span>
                </div>
              )}

              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={activeSim.timeline}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                    <XAxis dataKey="step" stroke="#94A3B8" fontSize={11} />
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
                      dataKey="avg_score"
                      name="Avg Anomaly Score"
                      stroke="#38BDF8"
                      strokeWidth={2}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </>
          )}

          {results && results.records.length > 0 && (
            <div className="max-h-56 overflow-auto rounded-lg border border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-[#111A2E] text-slate-400">
                  <tr>
                    <th className="px-3 py-2">Flow</th>
                    <th className="px-3 py-2">Prediction</th>
                    <th className="px-3 py-2">Score</th>
                    <th className="px-3 py-2">Stage-2 Family</th>
                    <th className="px-3 py-2">Pkts/s</th>
                  </tr>
                </thead>
                <tbody>
                  {results.records.slice(0, 50).map((r) => (
                    <tr key={r.row_index} className="border-b border-slate-800/50">
                      <td className="px-3 py-1.5 font-mono text-slate-300">#{r.row_index}</td>
                      <td className="px-3 py-1.5">
                        <StatusBadge isAnomaly={r.is_anomaly} />
                      </td>
                      <td className="px-3 py-1.5 font-mono text-slate-100">
                        {r.anomaly_score.toFixed(4)}
                      </td>
                      <td className="px-3 py-1.5 text-slate-300">{r.attack_family ?? '—'}</td>
                      <td className="px-3 py-1.5 font-mono text-slate-400">
                        {r.flow_packets_s?.toLocaleString() ?? '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {history.length > 0 && (
        <div className="rounded-xl border border-slate-800 bg-[#0B1221] p-5">
          <h2 className="mb-3 text-base font-semibold text-slate-100">Recent Simulation Runs</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 bg-[#111A2E] text-slate-400">
                <tr>
                  <th className="px-3 py-2">Sim ID</th>
                  <th className="px-3 py-2">Scenario</th>
                  <th className="px-3 py-2">Mode</th>
                  <th className="px-3 py-2">State</th>
                  <th className="px-3 py-2">Flows</th>
                  <th className="px-3 py-2">Anomalies</th>
                  <th className="px-3 py-2">Avg Score</th>
                </tr>
              </thead>
              <tbody>
                {history.slice(0, 10).map((h) => (
                  <tr key={h.simulation_id} className="border-b border-slate-800/50">
                    <td className="px-3 py-2 font-mono text-sky-400">{h.simulation_id}</td>
                    <td className="px-3 py-2 text-slate-200">{h.scenario}</td>
                    <td className="px-3 py-2 uppercase text-slate-400">{h.mode}</td>
                    <td className="px-3 py-2 uppercase text-slate-300">{h.state}</td>
                    <td className="px-3 py-2 font-mono text-slate-200">{h.processed_flows}</td>
                    <td className="px-3 py-2 font-mono text-rose-400">{h.anomalous_count}</td>
                    <td className="px-3 py-2 font-mono text-slate-300">{h.avg_anomaly_score}</td>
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
