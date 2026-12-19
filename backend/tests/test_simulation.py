from ipaddress import IPv4Address

from sentinel.core.topology import Topology
from sentinel.prevention.firewall import SimulatedFirewall
from sentinel.simulation.engine import PacketSimulationEngine
from sentinel.simulation.scenarios import make_benign_traffic, make_udp_flood


def test_packets_deliver_over_valid_path() -> None:
    result = PacketSimulationEngine(Topology.demo()).run(make_benign_traffic(5))
    assert len(result.delivered) == 5
    assert not result.dropped


def test_firewall_blocks_source_inside_simulation() -> None:
    firewall = SimulatedFirewall()
    firewall.block(IPv4Address("10.0.0.99"))
    result = PacketSimulationEngine(Topology.demo(), firewall).run(make_udp_flood(4))
    assert not result.delivered
    assert len(result.dropped) == 4
    assert {reason for _, reason in result.dropped} == {"FIREWALL_BLOCK"}
