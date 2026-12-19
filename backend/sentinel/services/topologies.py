"""SQLite persistence and validation for Virtual Network Lab topologies."""

from __future__ import annotations

import json
import sqlite3
import uuid
from collections import defaultdict, deque
from datetime import UTC, datetime
from pathlib import Path
from typing import Any


class TopologyValidationError(ValueError):
    """Raised when a topology fails structural or network validation."""


def validate_topology_graph(
    nodes: list[dict[str, Any]],
    edges: list[dict[str, Any]],
) -> dict[str, Any]:
    """Validate nodes, links, IPs, and connectivity for a virtual network topology."""
    errors: list[str] = []
    warnings: list[str] = []
    node_ids: set[str] = set()
    ips: dict[str, str] = {}

    for node in nodes:
        nid = str(node.get("id", "")).strip()
        if not nid:
            errors.append("Every device must have a non-empty id.")
            continue
        if nid in node_ids:
            errors.append(f"Duplicate device id: {nid}")
        node_ids.add(nid)

        data = node.get("data") or {}
        ip = str(data.get("ip", "")).strip()
        if ip:
            if ip in ips:
                warnings.append(f"Duplicate IP {ip} on {data.get('name', nid)} and {ips[ip]}.")
            ips[ip] = str(data.get("name", nid))

    for edge in edges:
        src = str(edge.get("source", ""))
        tgt = str(edge.get("target", ""))
        if src not in node_ids or tgt not in node_ids:
            errors.append(f"Link references missing endpoint: {src} -> {tgt}")
        if src == tgt:
            errors.append(f"Self-link is not allowed on device {src}")

    if not nodes:
        warnings.append("Topology has no devices.")
    elif not edges and len(nodes) > 1:
        warnings.append("Topology has multiple devices with no links.")

    return {
        "valid": len(errors) == 0,
        "errors": errors,
        "warnings": warnings,
        "device_count": len(nodes),
        "link_count": len(edges),
    }


def find_topology_path(
    nodes: list[dict[str, Any]],
    edges: list[dict[str, Any]],
    source_id: str,
    target_id: str,
) -> list[str] | None:
    """Find shortest path across enabled devices and active links."""
    enabled = {
        str(n["id"]): bool((n.get("data") or {}).get("enabled", True))
        for n in nodes
    }
    if not enabled.get(source_id, False) or not enabled.get(target_id, False):
        return None

    adj: dict[str, list[str]] = defaultdict(list)
    for edge in edges:
        edata = edge.get("data") or {}
        if edata.get("status", "active") == "disabled":
            continue
        s = str(edge["source"])
        t = str(edge["target"])
        adj[s].append(t)
        adj[t].append(s)

    queue = deque([(source_id, [source_id])])
    visited = {source_id}
    while queue:
        curr, path = queue.popleft()
        if curr == target_id:
            return path
        for nxt in sorted(adj[curr]):
            if nxt not in visited and enabled.get(nxt, False):
                visited.add(nxt)
                queue.append((nxt, [*path, nxt]))
    return None


class TopologyStore:
    """SQLite store for Virtual Network Lab topologies."""

    def __init__(self, db_path: str | Path) -> None:
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_db()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_db(self) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS topologies (
                    topology_id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    description TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    nodes_json TEXT NOT NULL,
                    edges_json TEXT NOT NULL
                )
                """
            )

    def save(
        self,
        *,
        name: str,
        description: str,
        nodes: list[dict[str, Any]],
        edges: list[dict[str, Any]],
        topology_id: str | None = None,
    ) -> dict[str, Any]:
        validation = validate_topology_graph(nodes, edges)
        if not validation["valid"]:
            raise TopologyValidationError("; ".join(validation["errors"]))

        tid = topology_id or f"topo-{uuid.uuid4().hex[:8]}"
        now = datetime.now(UTC).isoformat()
        existing = self.get(tid)
        created_at = existing["created_at"] if existing else now

        with self._connect() as conn:
            conn.execute(
                """
                INSERT OR REPLACE INTO topologies (
                    topology_id, name, description, created_at, updated_at, nodes_json, edges_json
                ) VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (tid, name, description, created_at, now, json.dumps(nodes), json.dumps(edges)),
            )
        return self.get(tid)  # type: ignore[return-value]

    def list_all(self) -> list[dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM topologies ORDER BY updated_at DESC"
            ).fetchall()
        results: list[dict[str, Any]] = []
        for row in rows:
            nodes = json.loads(row["nodes_json"])
            edges = json.loads(row["edges_json"])
            results.append(
                {
                    "topology_id": row["topology_id"],
                    "name": row["name"],
                    "description": row["description"],
                    "created_at": row["created_at"],
                    "updated_at": row["updated_at"],
                    "device_count": len(nodes),
                    "link_count": len(edges),
                    "nodes": nodes,
                    "edges": edges,
                }
            )
        return results

    def get(self, topology_id: str) -> dict[str, Any] | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM topologies WHERE topology_id = ?", (topology_id,)
            ).fetchone()
        if row is None:
            return None
        nodes = json.loads(row["nodes_json"])
        edges = json.loads(row["edges_json"])
        return {
            "topology_id": row["topology_id"],
            "name": row["name"],
            "description": row["description"],
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
            "device_count": len(nodes),
            "link_count": len(edges),
            "nodes": nodes,
            "edges": edges,
        }

    def delete(self, topology_id: str) -> bool:
        with self._connect() as conn:
            cur = conn.execute("DELETE FROM topologies WHERE topology_id = ?", (topology_id,))
        return cur.rowcount > 0
