import React from 'react'

interface StatCardProps {
  title: string
  value: string | number
  subtitle?: string
  icon: React.ReactNode
  tone?: 'default' | 'success' | 'warning' | 'danger' | 'accent'
}

const toneClasses: Record<NonNullable<StatCardProps['tone']>, string> = {
  default: 'border-slate-800 bg-[#0B1221]',
  accent: 'border-sky-500/30 bg-[#0B1221]',
  success: 'border-emerald-500/30 bg-[#0B1221]',
  warning: 'border-amber-500/30 bg-[#0B1221]',
  danger: 'border-rose-500/30 bg-[#0B1221]',
}

export function StatCard({ title, value, subtitle, icon, tone = 'default' }: StatCardProps) {
  return (
    <div className={`rounded-xl border p-4 transition-colors ${toneClasses[tone]}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">{title}</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-100">{value}</p>
          {subtitle && <p className="mt-1 text-xs text-slate-400">{subtitle}</p>}
        </div>
        <div className="rounded-lg border border-slate-800 bg-[#111A2E] p-2.5 text-sky-400">
          {icon}
        </div>
      </div>
    </div>
  )
}
