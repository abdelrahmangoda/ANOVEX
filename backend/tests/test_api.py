from fastapi.testclient import TestClient

from sentinel.api.app import app

client = TestClient(app)


def test_health_endpoint() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_attack_scenario_detects_and_mitigates() -> None:
    response = client.post("/simulation/run", json={"scenario": "udp_flood", "packet_count": 120})
    assert response.status_code == 200
    data = response.json()
    assert data["generated_packets"] == 120
    assert data["dropped_packets"] == 120
    assert data["detections"]["10.0.0.99"]["attack_type"] == "UDP_FLOOD"


def test_benign_scenario_is_delivered() -> None:
    response = client.post("/simulation/run", json={"scenario": "benign", "packet_count": 10})
    assert response.status_code == 200
    data = response.json()
    assert data["delivered_packets"] == 10
    assert data["dropped_packets"] == 0
