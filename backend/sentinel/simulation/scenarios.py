from ipaddress import IPv4Address

from sentinel.core.models import Protocol, SimPacket


def make_udp_flood(count: int = 120, *, start_ms: float = 0.0) -> list[SimPacket]:
    if count < 1:
        raise ValueError("count must be at least 1")
    source = IPv4Address("10.0.0.99")
    destination = IPv4Address("10.0.0.20")
    return [
        SimPacket(
            i,
            source,
            destination,
            Protocol.UDP,
            512,
            start_ms + i * 2,
            "pc-1",
            "server-1",
            "UDP_FLOOD",
        )
        for i in range(count)
    ]


def make_benign_traffic(count: int = 10) -> list[SimPacket]:
    if count < 1:
        raise ValueError("count must be at least 1")
    return [
        SimPacket(
            i,
            IPv4Address("10.0.0.10"),
            IPv4Address("10.0.0.20"),
            Protocol.TCP,
            900,
            i * 100,
            "pc-1",
            "server-1",
        )
        for i in range(count)
    ]
