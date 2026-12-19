from collections.abc import Iterable
from typing import Protocol

from sentinel.core.models import SimPacket


class TrafficSource(Protocol):
    """Adapter contract for simulated traffic now and authorized live telemetry later."""

    def read_packets(self) -> Iterable[SimPacket]: ...


class SimulatedTrafficSource:
    def __init__(self, packets: list[SimPacket]) -> None:
        self._packets = packets

    def read_packets(self) -> Iterable[SimPacket]:
        return iter(self._packets)
