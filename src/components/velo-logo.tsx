/**
 * Geometric Velo brand mark — crisp vector squircle used in header and auth surfaces.
 */
export function VeloLogo({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <defs>
        <linearGradient id="veloMarkGrad" x1="4" y1="2" x2="28" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#0052CC" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#veloMarkGrad)" />
      <rect
        x="0.5"
        y="0.5"
        width="31"
        height="31"
        rx="8.5"
        stroke="white"
        strokeOpacity="0.22"
      />
      <path
        d="M9.5 10.25L16 22.5L22.5 10.25"
        stroke="white"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="22.5" cy="10.25" r="1.75" fill="#93C5FD" />
    </svg>
  );
}
