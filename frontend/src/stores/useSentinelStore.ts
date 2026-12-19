import { create } from 'zustand'
import type { AnalysisResponse } from '../types/api'

interface SentinelState {
  activeAnalysis: AnalysisResponse | null
  thresholdOverride: number | null
  setActiveAnalysis: (analysis: AnalysisResponse | null) => void
  setThresholdOverride: (val: number | null) => void
}

export const useSentinelStore = create<SentinelState>((set) => ({
  activeAnalysis: null,
  thresholdOverride: null,
  setActiveAnalysis: (activeAnalysis) => set({ activeAnalysis }),
  setThresholdOverride: (thresholdOverride) => set({ thresholdOverride }),
}))
