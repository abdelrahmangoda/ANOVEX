"""Virtual Network Lab topology CRUD & Simulation Center API routes."""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any

from fastapi import APIRouter, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel, Field

from sentinel.services.analyzer import get_analysis_service
from sentinel.services.sim_center import SCENARIO_PROFILES, SimulationCenterManager
from sentinel.services.topologies import (
    TopologyStore,
    TopologyValidationError,
    validate_topology_graph,
)

router = APIRouter(prefix="/api/v1", tags=["Virtual Lab & Simulation Center"])

_PROJECT_ROOT = Path(__file__).resolve().parents[3]
_DB_PATH = Path(
    os.getenv("SENTINEL_DB_PATH", str(_PROJECT_ROOT / "backend" / "data" / "sentinel_history.db"))
)

_topo_store: TopologyStore | None = None
_sim_manager: SimulationCenterManager | None = None


def get_topology_store() -> TopologyStore:
    global _topo_store
    if _topo_store is None:
        _topo_store = TopologyStore(_DB_PATH)
    return _topo_store


def get_sim_manager() -> SimulationCenterManager:
    global _sim_manager
    if _sim_manager is None:
        _sim_manager = SimulationCenterManager(get_analysis_service(), get_topology_store())
    return _sim_manager


class TopologyPayload(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: str = Field(default="", max_length=500)
    nodes: list[dict[str, Any]] = Field(default_factory=list)
    edges: list[dict[str, Any]] = Field(default_factory=list)


class SimulationStartRequest(BaseModel):
    scenario: str = Field(
        default="udp_flood",
        pattern="^(normal|udp_flood|syn_flood|http_flood|dns_amplification|custom_anomaly)$",
    )
    mode: str = Field(default="live", pattern="^(live|batch)$")
    flow_count: int = Field(default=60, ge=5, le=2000)
    rate_per_sec: int = Field(default=20, ge=5, le=200)
    intensity: float = Field(default=1.0, ge=0.2, le=5.0)
    seed: int = Field(default=42, ge=0, le=999999)
    topology_id: str | None = None
    source_device_id: str | None = None
    destination_device_id: str | None = None


@router.get("/topologies")
def list_topologies() -> dict[str, Any]:
    return {"items": get_topology_store().list_all()}


@router.post("/topologies")
def create_topology(payload: TopologyPayload) -> dict[str, Any]:
    try:
        return get_topology_store().save(
            name=payload.name,
            description=payload.description,
            nodes=payload.nodes,
            edges=payload.edges,
        )
    except TopologyValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.get("/topologies/{topology_id}")
def get_topology(topology_id: str) -> dict[str, Any]:
    topo = get_topology_store().get(topology_id)
    if topo is None:
        raise HTTPException(status_code=404, detail="Topology not found.")
    return topo


@router.put("/topologies/{topology_id}")
def update_topology(topology_id: str, payload: TopologyPayload) -> dict[str, Any]:
    store = get_topology_store()
    if store.get(topology_id) is None:
        raise HTTPException(status_code=404, detail="Topology not found.")
    try:
        return store.save(
            topology_id=topology_id,
            name=payload.name,
            description=payload.description,
            nodes=payload.nodes,
            edges=payload.edges,
        )
    except TopologyValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.delete("/topologies/{topology_id}")
def delete_topology(topology_id: str) -> dict[str, bool]:
    deleted = get_topology_store().delete(topology_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Topology not found.")
    return {"deleted": True}


@router.post("/topologies/import")
def import_topology(payload: TopologyPayload) -> dict[str, Any]:
    validation = validate_topology_graph(payload.nodes, payload.edges)
    if not validation["valid"]:
        raise HTTPException(status_code=422, detail="; ".join(validation["errors"]))
    return get_topology_store().save(
        name=payload.name,
        description=payload.description,
        nodes=payload.nodes,
        edges=payload.edges,
    )


@router.get("/topologies/{topology_id}/export")
def export_topology(topology_id: str) -> Response:
    topo = get_topology_store().get(topology_id)
    if topo is None:
        raise HTTPException(status_code=404, detail="Topology not found.")
    return Response(
        content=json.dumps(topo, indent=2),
        media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="{topology_id}.json"'},
    )


@router.get("/simulation/scenarios")
def list_scenarios() -> dict[str, Any]:
    return {
        "scenarios": [
            {"id": key, "label": val["label"], "protocol": val["protocol"]}
            for key, val in SCENARIO_PROFILES.items()
        ]
    }


@router.post("/simulation/start")
def start_simulation(req: SimulationStartRequest) -> dict[str, Any]:
    try:
        return get_sim_manager().start_simulation(req.model_dump())
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/simulation/{sim_id}/pause")
def pause_simulation(sim_id: str) -> dict[str, Any]:
    res = get_sim_manager().pause(sim_id)
    if res is None:
        raise HTTPException(status_code=404, detail="Simulation session not found.")
    return res


@router.post("/simulation/{sim_id}/resume")
def resume_simulation(sim_id: str) -> dict[str, Any]:
    res = get_sim_manager().resume(sim_id)
    if res is None:
        raise HTTPException(status_code=404, detail="Simulation session not found.")
    return res


@router.post("/simulation/{sim_id}/stop")
def stop_simulation(sim_id: str) -> dict[str, Any]:
    res = get_sim_manager().stop(sim_id)
    if res is None:
        raise HTTPException(status_code=404, detail="Simulation session not found.")
    return res


@router.get("/simulation/history")
def simulation_history() -> dict[str, Any]:
    return {"items": get_sim_manager().list_history()}


@router.get("/simulation/{sim_id}/status")
def simulation_status(sim_id: str) -> dict[str, Any]:
    res = get_sim_manager().get_status(sim_id)
    if res is None:
        raise HTTPException(status_code=404, detail="Simulation session not found.")
    return res


@router.get("/simulation/{sim_id}/results")
def simulation_results(sim_id: str) -> dict[str, Any]:
    res = get_sim_manager().get_results(sim_id)
    if res is None:
        raise HTTPException(status_code=404, detail="Simulation session not found.")
    return res
