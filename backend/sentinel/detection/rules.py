from collections import Counter

from sentinel.core.models import Detection, SimPacket


class RuleBasedDetector:
    """Two-stage baseline: benign/attack, then a coarse attack-family label."""

    def __init__(self, packet_rate_threshold: int = 80, window_ms: float = 1000.0) -> None:
        if packet_rate_threshold < 1 or window_ms <= 0:
            raise ValueError("threshold and window must be positive")
        self.packet_rate_threshold = packet_rate_threshold
        self.window_ms = window_ms

    def analyze(self, packets: list[SimPacket]) -> dict[str, Detection]:
        by_source: dict[str, list[SimPacket]] = {}
        for packet in packets:
            by_source.setdefault(str(packet.source_ip), []).append(packet)

        detections: dict[str, Detection] = {}
        for source, source_packets in by_source.items():
            ordered = sorted(source_packets, key=lambda packet: packet.timestamp_ms)
            peak = self._peak_rate(ordered)
            if peak < self.packet_rate_threshold:
                detections[source] = Detection(False, None, 0.99, "Traffic rate below threshold")
                continue
            protocols = Counter(packet.protocol.value for packet in ordered)
            if protocols["UDP"] / len(ordered) >= 0.8:
                family = "UDP_FLOOD"
            elif protocols["ICMP"] / len(ordered) >= 0.8:
                family = "ICMP_FLOOD"
            else:
                family = "SYN_FLOOD" if protocols["TCP"] else "UNKNOWN_DDOS"
            confidence = min(0.99, 0.65 + peak / (self.packet_rate_threshold * 10))
            detections[source] = Detection(
                True, family, confidence, f"Peak rate {peak:.0f} packets/window"
            )
        return detections

    def _peak_rate(self, packets: list[SimPacket]) -> float:
        left = 0
        peak = 0
        for right, packet in enumerate(packets):
            while packets[left].timestamp_ms < packet.timestamp_ms - self.window_ms:
                left += 1
            peak = max(peak, right - left + 1)
        return peak
