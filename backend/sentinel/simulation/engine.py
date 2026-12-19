from sentinel.core.models import SimPacket, SimulationResult
from sentinel.core.topology import Topology
from sentinel.prevention.firewall import SimulatedFirewall


class PacketSimulationEngine:
    """Deterministic packet-level simulation; packets are data objects, not OS packets."""

    def __init__(self, topology: Topology, firewall: SimulatedFirewall | None = None) -> None:
        self.topology = topology
        self.firewall = firewall or SimulatedFirewall()

    def run(self, packets: list[SimPacket]) -> SimulationResult:
        result = SimulationResult()
        for packet in sorted(packets, key=lambda item: (item.timestamp_ms, item.packet_id)):
            if not self.firewall.allows(packet.source_ip):
                result.dropped.append((packet, "FIREWALL_BLOCK"))
                continue
            route = self.topology.path(packet.source_device_id, packet.destination_device_id)
            if route is None:
                result.dropped.append((packet, "NO_ROUTE"))
                continue
            result.delivered.append(packet)
            route_latency = sum(
                link.latency_ms
                for link in self.topology.links
                if link.is_up and link.source in route and link.target in route
            )
            result.elapsed_ms = max(result.elapsed_ms, packet.timestamp_ms + route_latency)
        return result
