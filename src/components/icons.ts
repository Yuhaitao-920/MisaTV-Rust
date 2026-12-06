const wrap = (path: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;

export const icons = {
  home: wrap('<path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.5V21h13V9.5"/><path d="M9.5 21v-6h5v6"/>'),
  search: wrap('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  live: wrap('<rect x="3" y="6" width="18" height="13" rx="2"/><path d="m8 3 4 3 4-3"/><path d="M10 10.5v3l3-1.5z"/>'),
  library: wrap('<rect x="3" y="4" width="6" height="16" rx="1.5"/><rect x="10.5" y="4" width="4" height="16" rx="1.5"/><path d="m17 6 4 1-3 12-3-1z"/>'),
  widgets: wrap('<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><path d="M17.5 14v7M14 17.5h7"/>'),
  settings: wrap('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6V21h-4v-.1A1.7 1.7 0 0 0 9 19.3a1.7 1.7 0 0 0-1.9.3l-.1.1-2.8-2.8.1-.1A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.6-1H3v-4h.1A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.3-1.9l-.1-.1 2.8-2.8.1.1A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.6V3h4v.1A1.7 1.7 0 0 0 15 4.6a1.7 1.7 0 0 0 1.9-.3l.1-.1 2.8 2.8-.1.1A1.7 1.7 0 0 0 19.3 9a1.7 1.7 0 0 0 1.6 1H21v4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  back: wrap('<path d="m15 5-7 7 7 7"/>'),
  share: wrap('<path d="M12 15V3"/><path d="m8 7 4-4 4 4"/><path d="M5 12v8h14v-8"/>'),
  heart: wrap('<path d="M20.8 5.6a5 5 0 0 0-7.1 0L12 7.3l-1.7-1.7a5 5 0 0 0-7.1 7.1L12 21l8.8-8.3a5 5 0 0 0 0-7.1z"/>'),
  play: wrap('<path d="m8 5 11 7-11 7z" fill="currentColor" stroke="none"/>'),
  pause: wrap('<path d="M8 5v14M16 5v14" stroke-width="3"/>'),
  plus: wrap('<path d="M12 5v14M5 12h14"/>'),
  filter: wrap('<path d="M4 6h16M7 12h10M10 18h4"/>'),
  chevron: wrap('<path d="m9 5 7 7-7 7"/>'),
} as const;

export type IconName = keyof typeof icons;
