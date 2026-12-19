interface AnovexLogoProps {
  collapsed?: boolean
  showTagline?: boolean
}

export function AnovexLogo({ collapsed = false, showTagline = false }: AnovexLogoProps) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-sky-500/35 bg-[#0F172A]">
        <svg
          viewBox="0 0 32 32"
          className="h-5 w-5"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <polygon
            points="16,3 27,9.5 27,22.5 16,29 5,22.5 5,9.5"
            stroke="#38BDF8"
            strokeWidth="2"
          />
          <polyline
            points="8,17 12.5,17 14.8,10.5 18.2,21.5 20.5,16 24,16"
            stroke="#22D3EE"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      {!collapsed && (
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-bold tracking-[0.14em] text-slate-100">ANOVEX</span>
            <span className="rounded bg-sky-500/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-sky-400">
              v1.0
            </span>
          </div>
          <p className="truncate text-[10px] font-medium uppercase tracking-[0.12em] text-sky-400">
            Network Anomaly Intelligence
          </p>
          {showTagline && (
            <p className="text-[11px] text-slate-400">Understand Traffic. Detect Anomalies.</p>
          )}
        </div>
      )}
    </div>
  )
}
