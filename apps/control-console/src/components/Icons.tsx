import type { JSX } from "react";

const ICON_PATHS: Record<string, string> = {
  overview: "M3 3h7v7H3z M14 3h7v7h-7z M14 14h7v7h-7z M3 14h7v7H3z",
  tenants:
    "M3 21h18 M5 21V7l7-4 7 4v14 M9 10h.01 M15 10h.01 M9 14h.01 M15 14h.01 M10 21v-4h4v4",
  subscriptions: "M3 7h18 M5 7V5h14v2 M5 7v12h14V7 M8 11h4 M8 15h8",
  organizations:
    "M3 21h18 M5 21V5h14v16 M9 9h2 M13 9h2 M9 13h2 M13 13h2 M10 21v-4h4v4",
  operators:
    "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2 M9 7a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M23 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75",
  audit: "M4 4h16v16H4z M8 8h8 M8 12h8 M8 16h5",
  health: "M3 12h4l3-8 4 16 3-8h4",
  support: "M4 5h16v12H8l-4 4z M8 9h8 M8 13h5",
  search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z M21 21l-4.35-4.35",
  plus: "M12 5v14 M5 12h14",
  chevron: "m9 18 6-6-6-6",
  close: "M18 6 6 18 M6 6l12 12",
  shield:
    "M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z M9 12l2 2 4-4",
  clock: "M12 8v4l3 2 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0",
  arrow: "M5 12h14 M13 6l6 6-6 6",
  refresh:
    "M21 12a9 9 0 1 1-2.64-6.36 M21 3v6h-6",
  lock: "M7 11V7a5 5 0 0 1 10 0v4 M5 11h14v10H5z",
  login: "M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4 M10 17l5-5-5-5 M15 12H3",
  logout: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4 M16 17l5-5-5-5 M21 12H9",
  warning: "M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z M12 9v4 M12 17h.01",
  error: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M15 9l-6 6 M9 9l6 6",
  check: "M20 6 9 17l-5-5",
};

export function Icon({
  name,
  className,
}: {
  readonly name: string;
  readonly className?: string;
}): JSX.Element {
  return (
    <svg
      aria-hidden="true"
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={ICON_PATHS[name] ?? ICON_PATHS.overview} />
    </svg>
  );
}
