type LogoProps = {
  size?: number
}

export function Logo({ size = 28 }: LogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="16" cy="16" r="14" fill="var(--ocean)" />
      <path
        d="M9 10.5c2.6-1.6 5.3-1.2 6.7.6 1.3 1.6.4 3.4-1.4 3.9-1.6.4-2.2 1.8-1.3 3.2.9 1.4.2 3.2-1.6 3.6-1.6.3-3.2-.9-4-2.8A10.5 10.5 0 0 1 9 10.5Z"
        fill="var(--land)"
      />
      <path
        d="M19.5 17.2c1.5-.7 3.4-.4 4.6.8a10.4 10.4 0 0 1-4.4 6.6c-1.3-.5-2-1.7-1.8-3.1.1-1-.3-1.7-.9-2.3-.6-.7-.2-1.6 2.5-2Z"
        fill="var(--match)"
      />
      <circle cx="16" cy="16" r="14" fill="none" stroke="var(--ink)" strokeOpacity="0.15" />
    </svg>
  )
}
