from __future__ import annotations

import os
from ipaddress import IPv4Address

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from sentinel.api.lab import router as lab_router
from sentinel.api.v1 import router as v1_router
from sentinel.core.topology import Topology
from sentinel.detection.rules import RuleBasedDetector
from sentinel.prevention.firewall import SimulatedFirewall
from sentinel.simulation.engine import PacketSimulationEngine
from sentinel.simulation.scenarios import make_benign_traffic, make_udp_flood

app = FastAPI(
    title="ANOVEX API",
    description="ANOVEX — Network Anomaly Intelligence & Virtual Lab Platform",
    version="1.0.0",
)

cors_origins = [
    origin.strip()
    for origin in os.getenv(
        "SENTINEL_CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
    ).split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(v1_router)
app.include_router(lab_router)


class ScenarioRequest(BaseModel):
    scenario: str = Field(default="udp_flood", pattern="^(udp_flood|benign)$")
    packet_count: int = Field(default=120, ge=1, le=10000)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "sentinel-ai"}


@app.get("/topology")
def get_topology() -> dict[str, list[dict[str, str]]]:
    topology = Topology.demo()
    return {
        "devices": [
            {"id": d.id, "name": d.name, "type": d.kind.value, "ip": str(d.ip)}
            for d in topology.devices.values()
        ],
        "links": [{"source": link.source, "target": link.target} for link in topology.links],
    }


@app.post("/simulation/run")
def run_simulation(request: ScenarioRequest) -> dict[str, object]:
    topology = Topology.demo()
    packets = (
        make_udp_flood(request.packet_count)
        if request.scenario == "udp_flood"
        else make_benign_traffic(request.packet_count)
    )
    detector = RuleBasedDetector()
    detections = detector.analyze(packets)
    firewall = SimulatedFirewall()
    for source, detection in detections.items():
        if detection.is_attack:
            firewall.block(IPv4Address(source))
    result = PacketSimulationEngine(topology, firewall).run(packets)
    return {
        "scenario": request.scenario,
        "generated_packets": len(packets),
        "delivered_packets": len(result.delivered),
        "dropped_packets": len(result.dropped),
        "drop_reasons": {
            reason: sum(1 for _, why in result.dropped if why == reason)
            for _, reason in result.dropped
        },
        "detections": {
            source: {
                "is_attack": item.is_attack,
                "attack_type": item.attack_type,
                "confidence": item.confidence,
                "method": item.method,
                "reason": item.reason,
            }
            for source, item in detections.items()
        },
    }
