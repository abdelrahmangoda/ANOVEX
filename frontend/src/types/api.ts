export interface FeatureExplanation {
  feature: string
  value: number
  normal_median: number
  deviation_score: number
  direction: 'above' | 'below' | string
  observation: string
}

export interface FlowAnalysisRecord {
  row_index: number
  prediction: 'Normal' | 'Anomaly' | string
  is_anomaly: boolean
  anomaly_score: number
  raw_score: number
  decision_threshold: number
  attack_family: string | null
  classifier_confidence: number | null
  protocol: number | null
  flow_bytes_s: number | null
  flow_packets_s: number | null
  flow_duration: number | null
  explanations: FeatureExplanation[]
}

export interface ScoreBucket {
  bucket: string
  min: number
  max: number
  count: number
}

export interface AnalysisResponse {
  analysis_id: string
  created_at: string
  input_type: 'manual' | 'csv' | string
  source_name: string
  model_name: string
  model_version: string
  schema_mode: 'full' | 'manual' | string
  detection_method: string
  decision_threshold: number
  total_records: number
  normal_count: number
  anomalous_count: number
  anomaly_rate: number
  attack_family_counts: Record<string, number>
  protocol_counts: Record<string, number>
  score_histogram: ScoreBucket[]
  preview_rows: Record<string, unknown>[]
  records: FlowAnalysisRecord[]
}

export interface AnalysisSessionSummary {
  analysis_id: string
  created_at: string
  input_type: string
  source_name: string
  model_name: string
  model_version: string
  schema_mode: string
  decision_threshold: number
  total_records: number
  normal_count: number
  anomalous_count: number
  anomaly_rate: number
  attack_family_counts: Record<string, number>
}

export interface ModelBranchStatus {
  loaded: boolean
  name: string | null
  version: string | null
  feature_count: number
  normalized_threshold: number
}

export interface ModelStatusResponse {
  ready: boolean
  full_model: ModelBranchStatus
  manual_model: ModelBranchStatus
  attack_classifier_loaded: boolean
  dataset: Record<string, unknown>
}

export interface OverviewResponse {
  total_sessions: number
  total_flows: number
  normal_flows: number
  anomalous_flows: number
  anomaly_rate: number
  recent_analyses: AnalysisSessionSummary[]
  model_ready: boolean
  model_version: string | null
}

export interface ManualFeatureSpec {
  name: string
  label: string
  description: string
  type: 'int' | 'float'
  min: number
  max: number
  default: number
  unit: string
}

export interface ManualFlowPayload {
  protocol: number
  flow_duration: number
  total_fwd_packets: number
  total_backward_packets: number
  fwd_packets_length_total: number
  bwd_packets_length_total: number
  flow_bytes_s: number
  flow_packets_s: number
  flow_iat_mean: number
  flow_iat_std: number
  packet_length_mean: number
  packet_length_std: number
  syn_flag_count: number
  ack_flag_count: number
  threshold_override?: number | null
}

export interface BinaryMetrics {
  accuracy: number
  precision: number
  recall: number
  f1_score: number
  false_positive_rate: number
  roc_auc: number
  pr_auc: number
  confusion_matrix: {
    tn: number
    fp: number
    fn: number
    tp: number
    matrix: number[][]
  }
  roc_curve: { fpr: number; tpr: number }[]
  pr_curve: { recall: number; precision: number }[]
  support: { benign: number; attack: number }
}

export interface ModelEvalBranch {
  model_name: string
  model_version: string
  schema_mode: string
  algorithm: string
  training_samples_benign_only: number
  training_time_seconds: number
  calibrated_raw_threshold: number
  normalized_threshold: number
  preprocessing: {
    feature_count: number
    feature_names: string[]
    dropped_zero_variance: string[]
    scaler: string
    imputer: string
  }
  validation_metrics: BinaryMetrics
  test_metrics: BinaryMetrics
  per_family_detection: {
    label: string
    is_benign: boolean
    total_samples: number
    flagged_as_anomaly: number
    detection_rate: number
  }[]
  top_features: { feature: string; importance: number }[]
}

export interface ModelMetricsResponse {
  evaluation: {
    model_version: string
    dataset: {
      name: string
      doi: string
      raw_rows: number
      deduplicated_rows: number
      benign_deduplicated: number
      attack_deduplicated: number
      split_strategy: string
      splits: Record<string, number>
    }
    models: {
      full_isolation_forest: ModelEvalBranch
      manual_isolation_forest: ModelEvalBranch
    }
    model_comparison?: {
      full_schema: {
        model_name: string
        precision: number
        recall: number
        f1_score: number
        false_positive_rate: number
        roc_auc: number
        pr_auc: number
        training_time_seconds: number
      }[]
      manual_schema: {
        model_name: string
        precision: number
        recall: number
        f1_score: number
        false_positive_rate: number
        roc_auc: number
        pr_auc: number
        training_time_seconds: number
      }[]
    }
    attack_classifiers: {
      full_random_forest: {
        accuracy: number
        macro_f1: number
        weighted_f1: number
        algorithm: string
        per_class: {
          attack_family: string
          precision: number
          recall: number
          f1_score: number
          support: number
        }[]
      }
      manual_random_forest: {
        accuracy: number
        macro_f1: number
        weighted_f1: number
        algorithm: string
        per_class: {
          attack_family: string
          precision: number
          recall: number
          f1_score: number
          support: number
        }[]
      }
    }
  }
  eda: {
    dataset_name: string
    dataset_doi: string
    quality: Record<string, number>
    class_distribution: { class: string; count: number }[]
    label_distribution: { label: string; count: number }[]
    protocol_distribution: { protocol: string; code: number; count: number }[]
    feature_comparison: {
      feature: string
      benign_median: number
      benign_mean: number
      attack_median: number
      attack_mean: number
    }[]
  }
}

export type DeviceCategory = 'infrastructure' | 'end_device' | 'security' | 'simulation'

export interface LabDeviceData extends Record<string, unknown> {
  name: string
  deviceType: string
  category: DeviceCategory
  description: string
  enabled: boolean
  ip: string
  mac: string
  subnet: string
  gateway: string
  dns: string
  vlan: string
  interfaceName: string
  linkSpeed: string
  // Device-specific optional properties
  routingMode?: string
  firewallPolicy?: 'allow' | 'deny'
  serverRole?: string
  idsEngine?: string
  alertStatus?: 'normal' | 'warning' | 'anomaly'
}

export interface LabNode {
  id: string
  type: string
  position: { x: number; y: number }
  data: LabDeviceData
}

export interface LabEdge {
  id: string
  source: string
  target: string
  sourceHandle?: string | null
  targetHandle?: string | null
  label?: string
  data?: {
    status: 'active' | 'disabled' | 'anomaly'
    speed: string
    sourceInterface?: string
    targetInterface?: string
  }
}

export interface SavedTopology {
  topology_id: string
  name: string
  description: string
  created_at: string
  updated_at: string
  device_count: number
  link_count: number
  nodes: LabNode[]
  edges: LabEdge[]
}

export interface SimulationStartPayload {
  scenario:
    | 'normal'
    | 'udp_flood'
    | 'syn_flood'
    | 'http_flood'
    | 'dns_amplification'
    | 'custom_anomaly'
  mode: 'live' | 'batch'
  flow_count: number
  rate_per_sec: number
  intensity: number
  seed: number
  topology_id?: string | null
  source_device_id?: string | null
  destination_device_id?: string | null
}

export interface SimulationTimelinePoint {
  step: number
  processed: number
  avg_score: number
  anomalies: number
  normal: number
}

export interface SimulationStatusResponse {
  simulation_id: string
  created_at: string
  scenario: string
  mode: 'live' | 'batch' | string
  state: 'running' | 'paused' | 'stopped' | 'completed' | 'error' | string
  total_flows: number
  processed_flows: number
  normal_count: number
  anomalous_count: number
  avg_anomaly_score: number
  max_anomaly_score: number
  elapsed_seconds: number
  topology_id: string | null
  source_device_id: string | null
  destination_device_id: string | null
  path: string[]
  model_version: string | null
  analysis_id: string | null
  timeline: SimulationTimelinePoint[]
  sample_features?: Record<string, number>
  sample_explanations?: FeatureExplanation[]
  sample_attack_family?: string | null
  error: string | null
}

export interface SimulationResultsResponse extends SimulationStatusResponse {
  records: FlowAnalysisRecord[]
}
