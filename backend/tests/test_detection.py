from sentinel.detection.rules import RuleBasedDetector
from sentinel.simulation.scenarios import make_benign_traffic, make_udp_flood


def test_detects_udp_flood_in_two_stages() -> None:
    detections = RuleBasedDetector(packet_rate_threshold=80).analyze(make_udp_flood(120))
    result = detections["10.0.0.99"]
    assert result.is_attack is True
    assert result.attack_type == "UDP_FLOOD"
    assert 0 <= result.confidence <= 1
    assert result.method == "rule"


def test_benign_traffic_is_not_flagged() -> None:
    detections = RuleBasedDetector().analyze(make_benign_traffic(10))
    assert detections["10.0.0.10"].is_attack is False
