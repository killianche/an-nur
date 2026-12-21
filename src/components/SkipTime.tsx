export function SkipTime({ forward = false, size = 25 }: { forward?: boolean; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" fill="none">
    <path d="M16 5a12 12 0 1 1-9 4 M16 1.6 11.5 5 16 8.4"
      transform={forward ? 'translate(32 0) scale(-1 1)' : undefined}
      stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
    <text x="16" y="21.5" textAnchor="middle" fontSize="12" fontWeight="700" fill="currentColor">10</text>
  </svg>;
}
