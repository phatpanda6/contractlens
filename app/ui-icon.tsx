import type { SVGProps } from "react";

type IconName =
  | "lens"
  | "copy"
  | "book"
  | "terminal"
  | "external"
  | "minus"
  | "plus"
  | "change"
  | "alert"
  | "play"
  | "retry"
  | "check"
  | "close"
  | "arrow"
  | "edit"
  | "code"
  | "compare"
  | "clock"
  | "info"
  | "github";

const paths: Record<Exclude<IconName, "lens">, string> = {
  copy: "M9 9h11v12H9zM15 6V3H4v12h2",
  book: "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
  terminal: "m4 6 6 6-6 6m9 0h7",
  external: "M6 18 18 6M7 6h11v11",
  minus: "M5 12h14",
  plus: "M5 12h14M12 5v14",
  change: "m7 4-4 4 4 4M3 8h15M17 12l4 4-4 4m4-4H6",
  alert: "M12 3 1.8 20.5h20.4L12 3Zm0 6.5v4m0 3.3v.1",
  play: "m8 5 11 7-11 7V5Z",
  retry: "M20 11a8 8 0 1 0-2.3 6.3M20 4v7h-7",
  check: "m5 12 4 4L19 6",
  close: "m6 6 12 12M6 18 18 6",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  edit: "m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15v5Z",
  code: "m8 7-5 5 5 5m8-10 5 5-5 5m-3-13-2 16",
  compare: "M4 7h16m-4-4 4 4-4 4m4 6H4m4-4-4 4 4 4",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4v5l3 2",
  info: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 8v6m0-10v1",
  github:
    "M9 19c-4 1-4-2-6-2m12 5v-4a3.5 3.5 0 0 0-1-2.5c3.3-.4 6-1.6 6-6A4.7 4.7 0 0 0 19 6c.3-1 .2-2-.1-3 0 0-1.1-.3-3.5 1.3a12 12 0 0 0-6.8 0C6.2 2.7 5.1 3 5.1 3c-.3 1-.4 2-.1 3a4.7 4.7 0 0 0-1 3.5c0 4.4 2.7 5.6 6 6A3.5 3.5 0 0 0 9 18v4",
};

export function UiIcon({
  name,
  ...props
}: SVGProps<SVGSVGElement> & { name: IconName }) {
  if (name === "lens") {
    return (
      <svg viewBox="0 0 36 36" fill="none" aria-hidden="true" {...props}>
        <path
          d="M18 3C10 3 6 11 2 18c4 7 8 15 16 15s12-8 16-15C30 11 26 3 18 3Z"
          fill="currentColor"
        />
        <path d="M18 8 9 18l9 10 9-10Z" fill="white" />
        <circle cx="18" cy="18" r="4.6" fill="currentColor" />
      </svg>
    );
  }
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d={paths[name]} />
    </svg>
  );
}
