import type { ReactNode } from 'react';

/**
 * Stroke icons in place of emoji glyphs, which the site copy rules rule out
 * (and which read as generated: design pass, 2026-12-06). One style for all:
 * 24-unit box, 2px round stroke in the text colour.
 */
export type IconName =
  | 'pin' | 'phone' | 'mail' | 'route' | 'bookmark' | 'check' | 'print' | 'arrow'
  | 'alert' | 'lock' | 'doc' | 'chat' | 'pencil';

const ICON_PATHS: Record<IconName, ReactNode> = {
  pin: (<><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></>),
  phone: <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />,
  mail: (<><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></>),
  route: <path d="M3 11l18-8-8 18-2-8z" />,
  bookmark: <path d="M6 3h12v18l-6-4-6 4z" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  print: (<><path d="M6 9V3h12v6" /><rect x="3" y="9" width="18" height="8" rx="2" /><path d="M6 14h12v7H6z" /></>),
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  alert: (<><path d="M12 3.5L2.5 20h19z" /><path d="M12 10v4.5M12 17.2v.1" /></>),
  lock: (<><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>),
  doc: (<><path d="M14 3H6v18h12V7z" /><path d="M14 3v4h4M9 12h6M9 16h6" /></>),
  chat: <path d="M20 15a2 2 0 0 1-2 2H8l-4 4V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2z" />,
  pencil: (<><path d="M4 20l1-4L16 5l3 3L8 19z" /><path d="M14 7l3 3" /></>),
};

export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  return (
    <svg className="ico-svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICON_PATHS[name]}
    </svg>
  );
}
