import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { SimulationCenterPage } from './features/simulation-center/SimulationCenterPage'
import { VirtualLabPage } from './features/virtual-lab/VirtualLabPage'
import { DashboardLayout } from './layouts/DashboardLayout'
import { AboutPage } from './pages/AboutPage'
import { AnalyzerPage } from './pages/AnalyzerPage'
import { AnomalyDetectionPage } from './pages/AnomalyDetectionPage'
import { AttackInsightsPage } from './pages/AttackInsightsPage'
import { HistoryPage } from './pages/HistoryPage'
import { ModelPerformancePage } from './pages/ModelPerformancePage'
import { OverviewPage } from './pages/OverviewPage'
import { SettingsPage } from './pages/SettingsPage'
import { VisualAnalyticsPage } from './pages/VisualAnalyticsPage'

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<DashboardLayout />}>
          <Route path="/" element={<OverviewPage />} />
          <Route path="/virtual-lab" element={<VirtualLabPage />} />
          <Route path="/simulation-center" element={<SimulationCenterPage />} />
          <Route path="/traffic-analyzer" element={<AnalyzerPage />} />
          <Route path="/analyze" element={<Navigate to="/traffic-analyzer" replace />} />
          <Route path="/anomalies" element={<AnomalyDetectionPage />} />
          <Route path="/attacks" element={<AttackInsightsPage />} />
          <Route path="/analytics" element={<VisualAnalyticsPage />} />
          <Route path="/performance" element={<ModelPerformancePage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/about" element={<AboutPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

export default App
