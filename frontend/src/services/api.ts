import type {
  AnalysisResponse,
  AnalysisSessionSummary,
  ManualFlowPayload,
  ModelMetricsResponse,
  ModelStatusResponse,
  OverviewResponse,
  SavedTopology,
  SimulationResultsResponse,
  SimulationStartPayload,
  SimulationStatusResponse,
} from '../types/api'

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? ''

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${url}`, init)
  if (!res.ok) {
    let detail = `Request failed (${res.status})`
    try {
      const errBody = await res.json()
      if (typeof errBody?.detail === 'string') {
        detail = errBody.detail
      } else if (Array.isArray(errBody?.detail)) {
        detail = errBody.detail.map((d: { msg?: string }) => d.msg ?? 'Validation error').join('; ')
      }
    } catch {
      // ignore JSON parse failure
    }
    throw new Error(detail)
  }
  return res.json() as Promise<T>
}

export const api = {
  health: () => requestJson<{ status: string; service: string }>('/health'),
  modelStatus: () => requestJson<ModelStatusResponse>('/api/v1/models/status'),
  modelMetrics: () => requestJson<ModelMetricsResponse>('/api/v1/models/metrics'),
  overview: () => requestJson<OverviewResponse>('/api/v1/analytics/overview'),
  distribution: () =>
    requestJson<{
      attack_family_distribution: { family: string; count: number }[]
      dataset_eda: ModelMetricsResponse['eda']
    }>('/api/v1/analytics/distribution'),
  listAnalyses: (limit = 50) =>
    requestJson<{ items: AnalysisSessionSummary[] }>(`/api/v1/analysis?limit=${limit}`),
  getAnalysis: (id: string) => requestJson<AnalysisResponse>(`/api/v1/analysis/${id}`),
  analyzeManual: (payload: ManualFlowPayload) =>
    requestJson<AnalysisResponse>('/api/v1/analyze/manual', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  analyzeCsv: (file: File, thresholdOverride?: number | null) => {
    const form = new FormData()
    form.append('file', file)
    if (thresholdOverride !== undefined && thresholdOverride !== null) {
      form.append('threshold_override', String(thresholdOverride))
    }
    return requestJson<AnalysisResponse>('/api/v1/analyze/csv', {
      method: 'POST',
      body: form,
    })
  },
  exportUrl: (id: string, format: 'pdf' | 'csv') =>
    `${API_BASE}/api/v1/analysis/${id}/export?format=${format}`,

  // Virtual Network Lab Topologies
  listTopologies: () => requestJson<{ items: SavedTopology[] }>('/api/v1/topologies'),
  getTopology: (id: string) => requestJson<SavedTopology>(`/api/v1/topologies/${id}`),
  createTopology: (payload: {
    name: string
    description: string
    nodes: unknown[]
    edges: unknown[]
  }) =>
    requestJson<SavedTopology>('/api/v1/topologies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  updateTopology: (
    id: string,
    payload: { name: string; description: string; nodes: unknown[]; edges: unknown[] },
  ) =>
    requestJson<SavedTopology>(`/api/v1/topologies/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  deleteTopology: (id: string) =>
    requestJson<{ deleted: boolean }>(`/api/v1/topologies/${id}`, { method: 'DELETE' }),
  importTopology: (payload: {
    name: string
    description: string
    nodes: unknown[]
    edges: unknown[]
  }) =>
    requestJson<SavedTopology>('/api/v1/topologies/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  topologyExportUrl: (id: string) => `${API_BASE}/api/v1/topologies/${id}/export`,

  // Simulation Center
  startSimulation: (payload: SimulationStartPayload) =>
    requestJson<SimulationStatusResponse>('/api/v1/simulation/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  pauseSimulation: (id: string) =>
    requestJson<SimulationStatusResponse>(`/api/v1/simulation/${id}/pause`, { method: 'POST' }),
  resumeSimulation: (id: string) =>
    requestJson<SimulationStatusResponse>(`/api/v1/simulation/${id}/resume`, { method: 'POST' }),
  stopSimulation: (id: string) =>
    requestJson<SimulationStatusResponse>(`/api/v1/simulation/${id}/stop`, { method: 'POST' }),
  simulationStatus: (id: string) =>
    requestJson<SimulationStatusResponse>(`/api/v1/simulation/${id}/status`),
  simulationResults: (id: string) =>
    requestJson<SimulationResultsResponse>(`/api/v1/simulation/${id}/results`),
  simulationHistory: () =>
    requestJson<{ items: SimulationStatusResponse[] }>('/api/v1/simulation/history'),
}
