import { useEffect, useRef } from "react";
import { useEndpointActions } from "./endpoint-actions";

// Two families of lines diverge, then meet again. Decorative, not check data.
export function Signal() {
  const { pendingAction } = useEndpointActions();
  const pulse = useRef<SVGGElement>(null);
  useEffect(() => {
    if (pendingAction !== "run" || !pulse.current) return;
    const group = pulse.current;
    group.getAnimations().forEach((animation) => animation.cancel());
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Finish one sweep even if the local endpoint responds immediately.
    group.animate([{ strokeDashoffset: "90" }, { strokeDashoffset: "-510" }], {
      duration: 900,
      easing: "ease-in-out",
    });
  }, [pendingAction]);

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
      <g id="wave-lines" stroke="url(#trace)" strokeWidth=".9">
        {Array.from({ length: 21 }, (_, i) => (
          <path
            key={i}
            pathLength="500"
            d={`M0 ${44 + i} C106 ${100 - i * 4},140 ${-70 + i * 6},230 ${46 + i}
              S340 ${-20 + i * 8},460 ${46 - i}`}
          />
        ))}
      </g>
      <g
        ref={pulse}
        strokeDasharray="85 600"
        strokeDashoffset="90"
        opacity=".75"
      >
        <use href="#wave-lines" style={{ filter: "brightness(1.65)" }} />
      </g>
    </svg>
  );
}
