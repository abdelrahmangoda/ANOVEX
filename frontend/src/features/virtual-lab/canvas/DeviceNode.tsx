import { Handle, Position, type NodeProps } from '@xyflow/react'
import {
  Activity,
  Cpu,
  Database,
  Flame,
  Globe,
  HardDrive,
  Laptop,
  Monitor,
  Network,
  Radio,
  Router,
  Server,
  ShieldAlert,
  Wifi,
  Zap,
} from 'lucide-react'
import type { LabDeviceData } from '../../../types/api'

function DeviceIcon({ deviceType }: { deviceType: string }) {
  const cls = 'h-5 w-5'
  switch (deviceType) {
    case 'router':
      return <Router className={cls} />
    case 'l2_switch':
    case 'l3_switch':
      return <Network className={cls} />
    case 'firewall':
    case 'sec_gateway':
      return <Flame className={cls} />
    case 'wap':
      return <Wifi className={cls} />
    case 'gateway':
      return <Globe className={cls} />
    case 'laptop':
      return <Laptop className={cls} />
    case 'web_server':
      return <Globe className={cls} />
    case 'dns_server':
      return <HardDrive className={cls} />
    case 'db_server':
      return <Database className={cls} />
    case 'server':
      return <Server className={cls} />
    case 'ids_sensor':
    case 'ips_sensor':
      return <ShieldAlert className={cls} />
    case 'net_monitor':
      return <Activity className={cls} />
    case 'traffic_gen':
      return <Radio className={cls} />
    case 'attacker_node':
      return <Zap className={cls} />
    case 'custom_node':
      return <Cpu className={cls} />
    default:
      return <Monitor className={cls} />
  }
}

const categoryColors: Record<string, string> = {
  infrastructure: 'text-sky-400 border-sky-500/35 bg-sky-500/10',
  end_device: 'text-emerald-400 border-emerald-500/35 bg-emerald-500/10',
  security: 'text-amber-400 border-amber-500/35 bg-amber-500/10',
  simulation: 'text-rose-400 border-rose-500/35 bg-rose-500/10',
}

export function DeviceNode({ data, selected }: NodeProps) {
  const dev = data as LabDeviceData
  const isDisabled = !dev.enabled
  const isAnomaly = dev.alertStatus === 'anomaly'

  return (
    <div
      className={`min-w-[164px] rounded-lg border bg-[#0B1221] px-3 py-2.5 shadow-md transition-all ${
        isDisabled
          ? 'border-slate-800 opacity-50'
          : isAnomaly
            ? 'border-rose-500 shadow-rose-500/20'
            : selected
              ? 'border-sky-400 ring-1 ring-sky-400/50'
              : 'border-slate-700/80 hover:border-slate-500'
      }`}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!h-2.5 !w-2.5 !border-2 !border-[#0B1221] !bg-sky-400"
      />
      <Handle
        type="source"
        position={Position.Right}
        className="!h-2.5 !w-2.5 !border-2 !border-[#0B1221] !bg-cyan-400"
      />

      <div className="flex items-center gap-2.5">
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md border ${
            categoryColors[dev.category] ?? categoryColors.infrastructure
          }`}
        >
          <DeviceIcon deviceType={dev.deviceType} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold text-slate-100">{dev.name}</p>
          <p className="truncate font-mono text-[10px] text-slate-400">{dev.ip}</p>
          <div className="mt-0.5 flex items-center gap-1.5">
            <span className="font-mono text-[9px] text-slate-500">{dev.interfaceName}</span>
            {isAnomaly && (
              <span className="rounded bg-rose-500/20 px-1 font-mono text-[9px] font-bold text-rose-300">
                ANOMALY
              </span>
            )}
            {isDisabled && (
              <span className="rounded bg-slate-800 px-1 font-mono text-[9px] text-slate-400">
                OFF
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
