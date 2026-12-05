import { useEffect, type ReactNode } from 'react'

const PATHS = {
  home: <path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z" />,
  cal: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
  plan: <path d="M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12" />,
  users: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a5.5 5.5 0 0 1 3.5 6" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  back: <path d="M15 5l-7 7 7 7" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  plus: <path d="M12 5v14M5 12h14" />,
  alert: <path d="M12 3.5 2.5 20h19zM12 10v4.5M12 17.5v.01" />,
  chev: <path d="M9 5l7 7-7 7" />,
  swap: <path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7" />,
}
export type IconName = keyof typeof PATHS

/** Linijske ikonice, iste na svakom telefonu (umesto emoji). */
export function Icon({ n, size = 20 }: { n: IconName; size?: number }) {
  return <svg className="ic" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">{PATHS[n]}</svg>
}

/** Prozor koji se otvara odozdo, tamo gde je palac. */
export function Sheet({ onClose, label, children }: { onClose: () => void; label: string; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="sheet-wrap" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={label} onClick={e => e.stopPropagation()}>
        <div className="grab" />
        {children}
      </div>
    </div>
  )
}

export const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') || '?'
