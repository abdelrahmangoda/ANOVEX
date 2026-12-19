import { AnovexLogo } from '../components/AnovexLogo'

export function AboutPage() {
  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-800 bg-[#0B1221] p-6">
        <AnovexLogo showTagline />
        <p className="mt-4 max-w-3xl text-sm leading-relaxed text-slate-300">
          ANOVEX is an AI-powered Network Anomaly Intelligence and Virtual Network Lab platform
          specialized in detecting anomalous network traffic associated with DDoS attacks. Trained
          on the CIC-DDoS2019 dataset using normal-only unsupervised learning, ANOVEX separates
          genuine anomaly detection (Stage 1) from optional supervised attack-family classification
          (Stage 2).
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-[#0B1221] p-5">
          <h2 className="text-base font-semibold text-slate-100">Core Capabilities</h2>
          <ul className="mt-3 space-y-2 text-xs text-slate-300">
            <li>• Interactive Virtual Network Lab powered by React Flow (`@xyflow/react`)</li>
            <li>• Software-level Simulation Center (Live &amp; Batch modes across 6 scenarios)</li>
            <li>• 14-feature Manual Flow Analyzer &amp; 77-feature CIC-DDoS2019 CSV Upload</li>
            <li>• 3-Model Benchmark Comparison (Mahalanobis, Isolation Forest, PCA Autoencoder)</li>
            <li>• Explainable AI feature deviation observations &amp; PDF/CSV report exports</li>
          </ul>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0B1221] p-5">
          <h2 className="text-base font-semibold text-slate-100">Safety &amp; Scientific Boundaries</h2>
          <ul className="mt-3 space-y-2 text-xs text-slate-300">
            <li>• Never sends real attack traffic or modifies OS network/firewall settings.</li>
            <li>• Target columns (`Label`, `Class`) are strictly excluded from model inputs.</li>
            <li>• Anomaly scores measure deviation from benign traffic, not calibrated probabilities.</li>
            <li>• Unclassified anomalies report &ldquo;Unknown Anomaly — Attack Type Not Determined&rdquo;.</li>
          </ul>
        </div>
      </div>
    </div>
  )
}
