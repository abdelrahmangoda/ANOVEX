from __future__ import annotations

from dataclasses import dataclass, field
from enum import StrEnum
from ipaddress import IPv4Address
from typing import Literal


class DeviceType(StrEnum):
    PC = "pc"
    ROUTER = "router"
    SWITCH = "switch"
    SERVER = "server"


class Protocol(StrEnum):
    TCP = "TCP"
    UDP = "UDP"
    ICMP = "ICMP"


@dataclass(slots=True)
class Device:
    id: str
    name: str
    kind: DeviceType
    ip: IPv4Address
    is_online: bool = True


@dataclass(slots=True)
class Link:
    source: str
    target: str
    bandwidth_mbps: float = 100.0
    latency_ms: float = 1.0
    is_up: bool = True

    def __post_init__(self) -> None:
        if self.bandwidth_mbps <= 0:
            raise ValueError("bandwidth_mbps must be positive")
        if self.latency_ms < 0:
            raise ValueError("latency_ms cannot be negative")


@dataclass(slots=True)
class SimPacket:
    packet_id: int
    source_ip: IPv4Address
    destination_ip: IPv4Address
    protocol: Protocol
    size_bytes: int
    timestamp_ms: float
    source_device_id: str
    destination_device_id: str
    attack_label: str = "BENIGN"

    def __post_init__(self) -> None:
        if self.size_bytes <= 0:
            raise ValueError("size_bytes must be positive")
        if self.timestamp_ms < 0:
            raise ValueError("timestamp_ms cannot be negative")


@dataclass(slots=True)
class SimulationResult:
    delivered: list[SimPacket] = field(default_factory=list)
    dropped: list[tuple[SimPacket, str]] = field(default_factory=list)
    elapsed_ms: float = 0.0


@dataclass(slots=True)
class Detection:
    is_attack: bool
    attack_type: str | None
    confidence: float
    reason: str
    method: Literal["rule", "ml"] = "rule"
