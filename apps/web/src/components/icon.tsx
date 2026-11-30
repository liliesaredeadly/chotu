import type { CSSProperties } from 'react';

const paths = {
  home: 'm3 10 9-7 9 7 M5 9v12h14V9 M9 21v-7h6v7',
  mic: 'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0z M5 10v2a7 7 0 0 0 14 0v-2 M12 19v3 M8 22h8',
  reports: 'M5 3h10l4 4v14H5z M14 3v5h5 M8 17v-3 M12 17v-6 M16 17v-4',
  profile: 'M20 21v-2a6 6 0 0 0-6-6h-4a6 6 0 0 0-6 6v2 M16 6a4 4 0 1 1-8 0a4 4 0 0 1 8 0',
  bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21h4',
  arrowUp: 'M12 19V5 m-6 6 6-6 6 6',
  arrowDown: 'M12 5v14 m-6-6 6 6 6-6',
  calendar: 'M4 5h16v16H4z M8 3v4 M16 3v4 M4 10h16 M8 14h2 M14 14h2 M8 17h2',
  phone: 'M8 3H4v4c0 7 6 13 13 13h4v-4l-5-2-2 2a14 14 0 0 1-6-6l2-2z',
  whatsapp:
    'M21 11.5a9 9 0 0 1-13.5 7.8L3 21l1.7-4.5A9 9 0 1 1 21 11.5 M8 7l2 3-1 1a9 9 0 0 0 4 4l1-1 3 2c-1 3-4 2-6 0s-5-5-3-9',
  filter: 'M4 6h16 M7 12h10 M10 18h4',
  overview: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  customers:
    'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M16 3a4 4 0 0 1 0 8 M22 21v-2a4 4 0 0 0-3-3.87 M13 7a4 4 0 1 1-8 0a4 4 0 0 1 8 0',
  book: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H21 M6.5 3H21v19H6.5A2.5 2.5 0 0 1 4 19.5v-14A2.5 2.5 0 0 1 6.5 3 M9 7h7 M9 11h5',
  settings:
    'M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8 M9 3h6l1 3 3 1 2 5-2 5-3 1-1 3H9l-1-3-3-1-2-5 2-5 3-1z',
  plus: 'M12 5v14 M5 12h14',
  chevron: 'm9 5 7 7-7 7',
  check: 'm5 12 4 4L19 6',
  shield: 'M12 3 3 7v6c0 5 9 9 9 9s9-4 9-9V7z m-4 9 3 3 5-6',
  search: 'M21 21l-5-5 M18 10.5a7.5 7.5 0 1 1-15 0a7.5 7.5 0 0 1 15 0',
  close: 'm6 6 12 12 M6 18 18 6',
  refresh: 'M20 7v5h-5 M4 17v-5h5 M6 6a8 8 0 0 1 14 6 M4 12a8 8 0 0 0 14 6',
  wallet: 'M20 8V5H5a2 2 0 0 0 0 4h16v11H5a2 2 0 0 1-2-2V7 M17 13h4v4h-4z',
  globe: 'M21 12a9 9 0 1 1-18 0a9 9 0 0 1 18 0 M3 12h18 M12 3c5 5 5 13 0 18-5-5-5-13 0-18',
  help: 'M21 12a9 9 0 1 1-18 0a9 9 0 0 1 18 0 M9 9a3 3 0 0 1 6 0c0 2-3 2-3 4 M12 16v.1',
  logout: 'M9 3H4v18h5 M9 12h12 m-4-4 4 4-4 4',
  connection: 'M2 8a16 16 0 0 1 20 0 M5 12a11 11 0 0 1 14 0 M8.5 15.5a5.5 5.5 0 0 1 7 0 M12 19h.01',
} as const;
export type IconName = keyof typeof paths;
export function Icon({
  name,
  size = 20,
  style,
}: {
  name: IconName;
  size?: number;
  style?: CSSProperties;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={style}
    >
      <path d={paths[name]} />
    </svg>
  );
}

export function BrandMark({ large = false }: { large?: boolean }) {
  return (
    <svg
      width={large ? 96 : 40}
      height={large ? 96 : 40}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
    >
      <rect x="6" y="5" width="35" height="39" rx="10" fill="currentColor" />
      <path d="M15 6v36" stroke="var(--accent)" strokeWidth="3" />
      <path d="M23 18h10M23 25h7" stroke="white" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}
