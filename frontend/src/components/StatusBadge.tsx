interface StatusBadgeProps {
  isAnomaly: boolean
  label?: string
}

export function StatusBadge({ isAnomaly, label }: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
        isAnomaly
          ? 'border border-rose-500/40 bg-rose-500/15 text-rose-300'
          : 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${isAnomaly ? 'bg-rose-400' : 'bg-emerald-400'}`}
      />
      {label ?? (isAnomaly ? 'Anomaly' : 'Normal')}
    </span>
  )
}
