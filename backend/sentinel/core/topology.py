from __future__ import annotations

from collections import defaultdict, deque
from ipaddress import IPv4Address

from sentinel.core.models import Device, DeviceType, Link


class Topology:
    """In-memory topology graph with deterministic breadth-first path lookup."""

    def __init__(self) -> None:
        self.devices: dict[str, Device] = {}
        self.links: list[Link] = []

    def add_device(self, device: Device) -> None:
        if device.id in self.devices:
            raise ValueError(f"duplicate device id: {device.id}")
        if any(existing.ip == device.ip for existing in self.devices.values()):
            raise ValueError(f"duplicate IP address: {device.ip}")
        self.devices[device.id] = device

    def add_link(self, link: Link) -> None:
        if link.source not in self.devices or link.target not in self.devices:
            raise ValueError("both link endpoints must exist")
        if link.source == link.target:
            raise ValueError("self-links are not allowed")
        self.links.append(link)

    def path(self, source_id: str, target_id: str) -> list[str] | None:
        if source_id not in self.devices or target_id not in self.devices:
            return None
        graph: dict[str, list[str]] = defaultdict(list)
        for link in self.links:
            if link.is_up:
                graph[link.source].append(link.target)
                graph[link.target].append(link.source)
        queue = deque([(source_id, [source_id])])
        visited = {source_id}
        while queue:
            current, route = queue.popleft()
            if current == target_id:
                return route
            for neighbor in sorted(graph[current]):
                if neighbor not in visited and self.devices[neighbor].is_online:
                    visited.add(neighbor)
                    queue.append((neighbor, [*route, neighbor]))
        return None

    @classmethod
    def demo(cls) -> Topology:
        topology = cls()
        topology.add_device(Device("pc-1", "Client PC", DeviceType.PC, IPv4Address("10.0.0.10")))
        topology.add_device(
            Device("router-1", "Core Router", DeviceType.ROUTER, IPv4Address("10.0.0.1"))
        )
        topology.add_device(
            Device("server-1", "Web Server", DeviceType.SERVER, IPv4Address("10.0.0.20"))
        )
        topology.add_link(Link("pc-1", "router-1", 1000, 0.5))
        topology.add_link(Link("router-1", "server-1", 1000, 0.5))
        return topology
