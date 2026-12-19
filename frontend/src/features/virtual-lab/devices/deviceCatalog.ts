import type { DeviceCategory, LabDeviceData } from '../../../types/api'

export interface DeviceTemplate {
  deviceType: string
  label: string
  category: DeviceCategory
  defaultIpPrefix: string
  description: string
  interfaceName: string
  linkSpeed: string
  serverRole?: string
  firewallPolicy?: 'allow' | 'deny'
  routingMode?: string
  idsEngine?: string
}

export const DEVICE_CATALOG: DeviceTemplate[] = [
  // Network Infrastructure
  {
    deviceType: 'router',
    label: 'Router',
    category: 'infrastructure',
    defaultIpPrefix: '10.0.0.1',
    description: 'Layer 3 packet forwarding & static routing',
    interfaceName: 'gi0/0',
    linkSpeed: '1 Gbps',
    routingMode: 'Static / Shortest-Path',
  },
  {
    deviceType: 'l2_switch',
    label: 'Layer 2 Switch',
    category: 'infrastructure',
    defaultIpPrefix: '10.0.0.2',
    description: 'VLAN-aware Ethernet switching',
    interfaceName: 'fa0/1',
    linkSpeed: '1 Gbps',
  },
  {
    deviceType: 'l3_switch',
    label: 'Layer 3 Switch',
    category: 'infrastructure',
    defaultIpPrefix: '10.0.0.3',
    description: 'Inter-VLAN routing switch',
    interfaceName: 'gi1/0/1',
    linkSpeed: '10 Gbps',
    routingMode: 'Inter-VLAN SVI',
  },
  {
    deviceType: 'firewall',
    label: 'Firewall',
    category: 'infrastructure',
    defaultIpPrefix: '10.0.0.254',
    description: 'Simulated perimeter allow/deny policy enforcer',
    interfaceName: 'eth0',
    linkSpeed: '10 Gbps',
    firewallPolicy: 'allow',
  },
  {
    deviceType: 'wap',
    label: 'Wireless AP',
    category: 'infrastructure',
    defaultIpPrefix: '10.0.0.50',
    description: 'Wireless LAN access bridge',
    interfaceName: 'wlan0',
    linkSpeed: '1 Gbps',
  },
  {
    deviceType: 'gateway',
    label: 'Gateway',
    category: 'infrastructure',
    defaultIpPrefix: '10.0.1.1',
    description: 'External/WAN edge gateway',
    interfaceName: 'wan0',
    linkSpeed: '10 Gbps',
    routingMode: 'Default Gateway',
  },

  // End Devices
  {
    deviceType: 'desktop_pc',
    label: 'Desktop PC',
    category: 'end_device',
    defaultIpPrefix: '10.0.0.10',
    description: 'Workstation endpoint',
    interfaceName: 'eth0',
    linkSpeed: '1 Gbps',
  },
  {
    deviceType: 'laptop',
    label: 'Laptop',
    category: 'end_device',
    defaultIpPrefix: '10.0.0.11',
    description: 'Mobile client endpoint',
    interfaceName: 'wlan0',
    linkSpeed: '1 Gbps',
  },
  {
    deviceType: 'server',
    label: 'Server',
    category: 'end_device',
    defaultIpPrefix: '10.0.0.20',
    description: 'General application server',
    interfaceName: 'eth0',
    linkSpeed: '10 Gbps',
    serverRole: 'Application',
  },
  {
    deviceType: 'web_server',
    label: 'Web Server',
    category: 'end_device',
    defaultIpPrefix: '10.0.0.21',
    description: 'HTTP/HTTPS target service',
    interfaceName: 'eth0',
    linkSpeed: '10 Gbps',
    serverRole: 'HTTP/HTTPS',
  },
  {
    deviceType: 'dns_server',
    label: 'DNS Server',
    category: 'end_device',
    defaultIpPrefix: '10.0.0.53',
    description: 'Domain name resolution service',
    interfaceName: 'eth0',
    linkSpeed: '1 Gbps',
    serverRole: 'DNS (UDP/53)',
  },
  {
    deviceType: 'db_server',
    label: 'Database Server',
    category: 'end_device',
    defaultIpPrefix: '10.0.0.30',
    description: 'Backend relational/analytical store',
    interfaceName: 'eth0',
    linkSpeed: '10 Gbps',
    serverRole: 'Database',
  },
  {
    deviceType: 'client_device',
    label: 'Client Device',
    category: 'end_device',
    defaultIpPrefix: '10.0.0.12',
    description: 'Generic network client',
    interfaceName: 'eth0',
    linkSpeed: '100 Mbps',
  },

  // Security Devices
  {
    deviceType: 'ids_sensor',
    label: 'IDS Sensor',
    category: 'security',
    defaultIpPrefix: '10.0.0.200',
    description: 'Passive anomaly & intrusion monitoring sensor',
    interfaceName: 'mon0',
    linkSpeed: '10 Gbps',
    idsEngine: 'ANOVEX ML Engine',
  },
  {
    deviceType: 'ips_sensor',
    label: 'IPS Sensor',
    category: 'security',
    defaultIpPrefix: '10.0.0.201',
    description: 'Inline simulated prevention sensor',
    interfaceName: 'eth0',
    linkSpeed: '10 Gbps',
    idsEngine: 'ANOVEX ML Engine',
  },
  {
    deviceType: 'net_monitor',
    label: 'Monitoring Sensor',
    category: 'security',
    defaultIpPrefix: '10.0.0.202',
    description: 'Flow telemetry collector',
    interfaceName: 'tap0',
    linkSpeed: '10 Gbps',
    idsEngine: 'Flow Telemetry',
  },
  {
    deviceType: 'sec_gateway',
    label: 'Security Gateway',
    category: 'security',
    defaultIpPrefix: '10.0.0.250',
    description: 'Zero-trust inspection gateway',
    interfaceName: 'eth0',
    linkSpeed: '10 Gbps',
    firewallPolicy: 'allow',
  },

  // Simulation Nodes
  {
    deviceType: 'traffic_gen',
    label: 'Traffic Generator',
    category: 'simulation',
    defaultIpPrefix: '10.0.99.10',
    description: 'Synthetic benign flow generator (in-app only)',
    interfaceName: 'sim0',
    linkSpeed: '10 Gbps',
  },
  {
    deviceType: 'attacker_node',
    label: 'Synthetic Attacker Node',
    category: 'simulation',
    defaultIpPrefix: '10.0.99.99',
    description: 'Generates synthetic DDoS flow patterns in-app only (never external)',
    interfaceName: 'sim0',
    linkSpeed: '10 Gbps',
  },
  {
    deviceType: 'custom_node',
    label: 'Custom Network Node',
    category: 'simulation',
    defaultIpPrefix: '10.0.0.150',
    description: 'Configurable virtual network node',
    interfaceName: 'eth0',
    linkSpeed: '1 Gbps',
  },
]

export function makeDeviceData(template: DeviceTemplate, index: number): LabDeviceData {
  const octets = template.defaultIpPrefix.split('.')
  const lastOctet = Math.min(254, (Number(octets[3]) || 10) + (index % 40))
  const ip = `${octets[0]}.${octets[1]}.${octets[2]}.${lastOctet}`
  const hex = (index + 16).toString(16).padStart(2, '0').toUpperCase()
  return {
    name: `${template.label} ${index}`,
    deviceType: template.deviceType,
    category: template.category,
    description: template.description,
    enabled: true,
    ip,
    mac: `02:00:0A:00:${hex}:${(index * 7 % 250).toString(16).padStart(2, '0').toUpperCase()}`,
    subnet: '255.255.255.0 (/24)',
    gateway: '10.0.0.1',
    dns: '10.0.0.53',
    vlan: '10',
    interfaceName: template.interfaceName,
    linkSpeed: template.linkSpeed,
    routingMode: template.routingMode,
    firewallPolicy: template.firewallPolicy,
    serverRole: template.serverRole,
    idsEngine: template.idsEngine,
    alertStatus: 'normal',
  }
}
