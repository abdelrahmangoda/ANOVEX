from ipaddress import IPv4Address


class SimulatedFirewall:
    """Blocklist enforced only by the in-process simulator; never touches host networking."""

    def __init__(self) -> None:
        self.blocked_sources: set[IPv4Address] = set()

    def block(self, address: IPv4Address) -> None:
        self.blocked_sources.add(address)

    def unblock(self, address: IPv4Address) -> None:
        self.blocked_sources.discard(address)

    def allows(self, source: IPv4Address) -> bool:
        return source not in self.blocked_sources
