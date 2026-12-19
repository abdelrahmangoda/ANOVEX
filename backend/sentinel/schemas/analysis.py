"""Pydantic request and response schemas for Sentinel AI v1 APIs."""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


class ManualFlowRequest(BaseModel):
    """14-feature manual network flow input matching CIC-DDoS2019 manual schema."""

    protocol: int = Field(
        default=17, ge=0, le=255, description="IP protocol (6=TCP, 17=UDP, 1=ICMP)"
    )
    flow_duration: float = Field(
        default=216631.0, ge=0, description="Flow duration in microseconds"
    )
    total_fwd_packets: int = Field(default=6, ge=0, description="Total forward packets")
    total_backward_packets: int = Field(default=0, ge=0, description="Total backward packets")
    fwd_packets_length_total: float = Field(
        default=2088.0, ge=0, description="Forward packet bytes"
    )
    bwd_packets_length_total: float = Field(default=0.0, ge=0, description="Backward packet bytes")
    flow_bytes_s: float = Field(default=9638.51, ge=0, description="Flow bytes per second")
    flow_packets_s: float = Field(default=27.7, ge=0, description="Flow packets per second")
    flow_iat_mean: float = Field(default=43326.2, ge=0, description="Flow inter-arrival time mean")
    flow_iat_std: float = Field(default=59304.0, ge=0, description="Flow inter-arrival time std")
    packet_length_mean: float = Field(default=344.14, ge=0, description="Mean packet length")
    packet_length_std: float = Field(default=33.62, ge=0, description="Std dev of packet length")
    syn_flag_count: int = Field(default=0, ge=0, description="SYN flag count")
    ack_flag_count: int = Field(default=0, ge=0, description="ACK flag count")
    threshold_override: float | None = Field(
        default=None,
        ge=0.05,
        le=0.95,
        description="Optional normalized decision threshold override",
    )

    def to_feature_dict(self) -> dict[str, float | int]:
        return {
            "Protocol": self.protocol,
            "Flow Duration": self.flow_duration,
            "Total Fwd Packets": self.total_fwd_packets,
            "Total Backward Packets": self.total_backward_packets,
            "Fwd Packets Length Total": self.fwd_packets_length_total,
            "Bwd Packets Length Total": self.bwd_packets_length_total,
            "Flow Bytes/s": self.flow_bytes_s,
            "Flow Packets/s": self.flow_packets_s,
            "Flow IAT Mean": self.flow_iat_mean,
            "Flow IAT Std": self.flow_iat_std,
            "Packet Length Mean": self.packet_length_mean,
            "Packet Length Std": self.packet_length_std,
            "SYN Flag Count": self.syn_flag_count,
            "ACK Flag Count": self.ack_flag_count,
        }


class FeatureExplanation(BaseModel):
    feature: str
    value: float
    normal_median: float
    deviation_score: float
    direction: str
    observation: str


class FlowAnalysisRecord(BaseModel):
    row_index: int
    prediction: str
    is_anomaly: bool
    anomaly_score: float
    raw_score: float
    decision_threshold: float
    attack_family: str | None = None
    classifier_confidence: float | None = None
    protocol: int | None = None
    flow_bytes_s: float | None = None
    flow_packets_s: float | None = None
    flow_duration: float | None = None
    explanations: list[FeatureExplanation] = Field(default_factory=list)


class AnalysisResponse(BaseModel):
    analysis_id: str
    created_at: str
    input_type: str
    source_name: str
    model_name: str
    model_version: str
    schema_mode: str
    detection_method: str
    decision_threshold: float
    total_records: int
    normal_count: int
    anomalous_count: int
    anomaly_rate: float
    attack_family_counts: dict[str, int] = Field(default_factory=dict)
    protocol_counts: dict[str, int] = Field(default_factory=dict)
    score_histogram: list[dict[str, Any]] = Field(default_factory=list)
    preview_rows: list[dict[str, Any]] = Field(default_factory=list)
    records: list[FlowAnalysisRecord] = Field(default_factory=list)
