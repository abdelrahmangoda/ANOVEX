from ipaddress import IPv4Address

import pytest

from sentinel.core.models import Device, DeviceType, Link
from sentinel.core.topology import Topology


def test_demo_topology_has_route() -> None:
    topology = Topology.demo()
    assert topology.path("pc-1", "server-1") == ["pc-1", "router-1", "server-1"]


def test_duplicate_ip_is_rejected() -> None:
    topology = Topology()
    topology.add_device(Device("a", "A", DeviceType.PC, IPv4Address("10.0.0.1")))
    with pytest.raises(ValueError, match="duplicate IP"):
        topology.add_device(Device("b", "B", DeviceType.PC, IPv4Address("10.0.0.1")))


def test_link_requires_existing_endpoints() -> None:
    with pytest.raises(ValueError, match="endpoints"):
        Topology().add_link(Link("missing-a", "missing-b"))
