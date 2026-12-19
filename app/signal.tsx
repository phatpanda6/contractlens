// Two families of lines diverge, then meet again. Decorative, not check data.
export function Signal() {
  return (
    <svg className="signal" viewBox="0 0 460 98" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="trace">
          <stop stopColor="#5046e5" stopOpacity="0" />
          <stop offset=".35" stopColor="#6754ed" />
          <stop offset=".69" stopColor="#403bea" />
          <stop offset="1" stopColor="#3576fe" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g stroke="url(#trace)" strokeWidth=".9">
        {Array.from({ length: 21 }, (_, i) => (
          <path
            key={i}
            d={`M0 ${44 + i} C106 ${100 - i * 4},140 ${-70 + i * 6},230 ${46 + i}
              S340 ${-20 + i * 8},460 ${46 - i}`}
          />
        ))}
      </g>
    </svg>
  );
}
