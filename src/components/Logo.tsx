/** DawaShield's shield with a capsule, in warm espresso and ochre. */
export function LogoMark({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <path d="M32 4 9 12.5v17.2C9 44.6 18.7 55.6 32 60c13.3-4.4 23-15.4 23-30.3V12.5L32 4Z" style={{ fill: "var(--espresso)" }} />
      <path d="M32 9.5 14 16.2v13.5c0 11.6 7.4 20.4 18 24.4 10.600-4 18-12.800 18-24.400V16.200Z" fill="none" style={{ stroke: "var(--ochre)" }} strokeOpacity=".55" strokeWidth="1.5" />
      <g transform="rotate(-40 32 32)">
        <rect x="19" y="25" width="26" height="14" rx="7" style={{ fill: "var(--surface)" }} />
        <path d="M32 25h6a7 7 0 0 1 0 14h-6Z" style={{ fill: "var(--ochre)" }} />
      </g>
    </svg>
  );
}
