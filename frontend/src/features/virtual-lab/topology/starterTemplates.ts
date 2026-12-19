import type { LabEdge, LabNode } from '../../../types/api'
import { DEVICE_CATALOG, makeDeviceData } from '../devices/deviceCatalog'

export interface TopologyTemplate {
  id: string
  name: string
  description: string
  nodes: LabNode[]
  edges: LabEdge[]
}

function nodeFrom(
  id: string,
  deviceType: string,
  x: number,
  y: number,
  idx: number,
  overrides?: Partial<LabNode['data']>,
): LabNode {
  const tmpl = DEVICE_CATALOG.find((d) => d.deviceType === deviceType) ?? DEVICE_CATALOG[0]
  return {
    id,
    type: 'anovexDevice',
    position: { x, y },
    data: { ...makeDeviceData(tmpl, idx), ...overrides },
  }
}

function linkFrom(id: string, source: string, target: string, speed = '1 Gbps'): LabEdge {
  return {
    id,
    source,
    target,
    label: speed,
    data: { status: 'active', speed },
  }
}

export const STARTER_TEMPLATES: TopologyTemplate[] = [
  {
    id: 'basic-lan',
    name: 'Basic LAN',
    description: 'Two endpoints connected through a Layer 2 switch.',
    nodes: [
      nodeFrom('pc-1', 'desktop_pc', 80, 120, 1, { name: 'Client PC 1', ip: '10.0.0.10' }),
      nodeFrom('sw-1', 'l2_switch', 320, 120, 2, { name: 'Access Switch', ip: '10.0.0.2' }),
      nodeFrom('pc-2', 'laptop', 560, 120, 3, { name: 'Admin Laptop', ip: '10.0.0.11' }),
    ],
    edges: [linkFrom('e1', 'pc-1', 'sw-1'), linkFrom('e2', 'sw-1', 'pc-2')],
  },
  {
    id: 'client-server',
    name: 'Client-Server Network',
    description: 'Client PC routed through core switch and router to a Web Server.',
    nodes: [
      nodeFrom('client-1', 'desktop_pc', 60, 140, 1, { name: 'Client PC', ip: '10.0.0.10' }),
      nodeFrom('sw-1', 'l2_switch', 260, 140, 2, { name: 'LAN Switch', ip: '10.0.0.2' }),
      nodeFrom('rtr-1', 'router', 460, 140, 3, { name: 'Core Router', ip: '10.0.0.1' }),
      nodeFrom('srv-1', 'web_server', 660, 140, 4, { name: 'Web Server', ip: '10.0.1.20' }),
    ],
    edges: [
      linkFrom('e1', 'client-1', 'sw-1'),
      linkFrom('e2', 'sw-1', 'rtr-1', '10 Gbps'),
      linkFrom('e3', 'rtr-1', 'srv-1', '10 Gbps'),
    ],
  },
  {
    id: 'multi-subnet',
    name: 'Multi-Subnet Network',
    description: 'Two LAN subnets interconnected via a Layer 3 Switch and Core Router.',
    nodes: [
      nodeFrom('pc-a', 'desktop_pc', 60, 60, 1, { name: 'Subnet A PC', ip: '10.0.1.10', vlan: '10' }),
      nodeFrom('pc-b', 'laptop', 60, 220, 2, { name: 'Subnet B Laptop', ip: '10.0.2.10', vlan: '20' }),
      nodeFrom('l3-1', 'l3_switch', 300, 140, 3, { name: 'L3 Dist Switch', ip: '10.0.0.3' }),
      nodeFrom('rtr-1', 'router', 520, 140, 4, { name: 'Core Router', ip: '10.0.0.1' }),
      nodeFrom('db-1', 'db_server', 740, 140, 5, { name: 'Database Server', ip: '10.0.10.30' }),
    ],
    edges: [
      linkFrom('e1', 'pc-a', 'l3-1'),
      linkFrom('e2', 'pc-b', 'l3-1'),
      linkFrom('e3', 'l3-1', 'rtr-1', '10 Gbps'),
      linkFrom('e4', 'rtr-1', 'db-1', '10 Gbps'),
    ],
  },
  {
    id: 'network-firewall',
    name: 'Network with Firewall',
    description: 'Client and Synthetic Attacker traversing a perimeter Firewall to Web Server.',
    nodes: [
      nodeFrom('atk-1', 'attacker_node', 60, 60, 1, { name: 'Synthetic Attacker', ip: '10.0.99.99' }),
      nodeFrom('pc-1', 'desktop_pc', 60, 220, 2, { name: 'Client PC', ip: '10.0.0.10' }),
      nodeFrom('rtr-1', 'router', 280, 140, 3, { name: 'Edge Router', ip: '10.0.0.1' }),
      nodeFrom('fw-1', 'firewall', 490, 140, 4, { name: 'Perimeter Firewall', ip: '10.0.0.254' }),
      nodeFrom('web-1', 'web_server', 700, 140, 5, { name: 'Web Server', ip: '10.0.1.21' }),
    ],
    edges: [
      linkFrom('e1', 'atk-1', 'rtr-1', '10 Gbps'),
      linkFrom('e2', 'pc-1', 'rtr-1'),
      linkFrom('e3', 'rtr-1', 'fw-1', '10 Gbps'),
      linkFrom('e4', 'fw-1', 'web-1', '10 Gbps'),
    ],
  },
  {
    id: 'network-ids',
    name: 'Network with IDS Sensor',
    description: 'Traffic monitored by an inline ANOVEX IDS Sensor.',
    nodes: [
      nodeFrom('gen-1', 'traffic_gen', 60, 140, 1, { name: 'Traffic Generator', ip: '10.0.99.10' }),
      nodeFrom('sw-1', 'l2_switch', 270, 140, 2, { name: 'Core Switch', ip: '10.0.0.2' }),
      nodeFrom('ids-1', 'ids_sensor', 480, 140, 3, { name: 'ANOVEX IDS Sensor', ip: '10.0.0.200' }),
      nodeFrom('srv-1', 'server', 700, 140, 4, { name: 'Target Server', ip: '10.0.0.20' }),
    ],
    edges: [
      linkFrom('e1', 'gen-1', 'sw-1', '10 Gbps'),
      linkFrom('e2', 'sw-1', 'ids-1', '10 Gbps'),
      linkFrom('e3', 'ids-1', 'srv-1', '10 Gbps'),
    ],
  },
  {
    id: 'sec-monitoring-lab',
    name: 'Security Monitoring Lab',
    description: 'Full SOC testbed with Synthetic Attacker, Client, Switch, Router, Firewall, IDS & Servers.',
    nodes: [
      nodeFrom('atk-1', 'attacker_node', 40, 60, 1, { name: 'Synthetic Attacker', ip: '10.0.99.99' }),
      nodeFrom('pc-1', 'desktop_pc', 40, 230, 2, { name: 'Corporate PC', ip: '10.0.0.10' }),
      nodeFrom('sw-1', 'l2_switch', 240, 145, 3, { name: 'Access Switch', ip: '10.0.0.2' }),
      nodeFrom('rtr-1', 'router', 420, 145, 4, { name: 'Core Router', ip: '10.0.0.1' }),
      nodeFrom('fw-1', 'firewall', 600, 145, 5, { name: 'Firewall', ip: '10.0.0.254' }),
      nodeFrom('ids-1', 'ids_sensor', 600, 280, 6, { name: 'IDS Sensor', ip: '10.0.0.200' }),
      nodeFrom('web-1', 'web_server', 790, 90, 7, { name: 'Web Server', ip: '10.0.1.21' }),
      nodeFrom('dns-1', 'dns_server', 790, 210, 8, { name: 'DNS Server', ip: '10.0.1.53' }),
    ],
    edges: [
      linkFrom('e1', 'atk-1', 'sw-1', '10 Gbps'),
      linkFrom('e2', 'pc-1', 'sw-1'),
      linkFrom('e3', 'sw-1', 'rtr-1', '10 Gbps'),
      linkFrom('e4', 'rtr-1', 'fw-1', '10 Gbps'),
      linkFrom('e5', 'fw-1', 'ids-1', '10 Gbps'),
      linkFrom('e6', 'fw-1', 'web-1', '10 Gbps'),
      linkFrom('e7', 'fw-1', 'dns-1'),
    ],
  },
]
