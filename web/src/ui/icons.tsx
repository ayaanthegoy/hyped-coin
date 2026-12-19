/** Icons (16 px, stroke = currentColor). Decorative by default (aria-hidden); pass a `title` to give one a name. */
import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { title?: string };
function Svg({ title, children, ...p }: P & { children: React.ReactNode }) {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"
      aria-hidden={title ? undefined : true} role={title ? 'img' : undefined} focusable="false" {...p}>
      {title && <title>{title}</title>}
      {children}
    </svg>
  );
}
export const IconWarning = (p: P) => <Svg {...p}><path d="M8 2.2 14.5 13.5h-13z" /><path d="M8 6.5v3.2M8 11.6v.1" /></Svg>;
export const IconFlag = (p: P) => <Svg {...p}><path d="M3.5 14V2.5M3.5 3h8l-1.6 2.75L11.5 8.5h-8" /></Svg>;
export const IconCheck = (p: P) => <Svg {...p}><path d="m3 8.5 3.2 3L13 4.5" /></Svg>;
export const IconClose = (p: P) => <Svg {...p}><path d="m4 4 8 8M12 4l-8 8" /></Svg>;
export const IconLock = (p: P) => <Svg {...p}><rect x="3" y="7" width="10" height="7" rx="1.5" /><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" /></Svg>;
export const IconSun = (p: P) => <Svg {...p}><circle cx="8" cy="8" r="3" /><path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1" /></Svg>;
export const IconMoon = (p: P) => <Svg {...p}><path d="M13 9.5A5.5 5.5 0 0 1 6.5 3a5.5 5.5 0 1 0 6.5 6.5z" /></Svg>;
export const IconMonitor = (p: P) => <Svg {...p}><rect x="2" y="2.5" width="12" height="8.5" rx="1.5" /><path d="M5.5 14h5M8 11v3" /></Svg>;
export const IconChevronDown = (p: P) => <Svg {...p}><path d="m4 6 4 4 4-4" /></Svg>;
export const IconInfo = (p: P) => <Svg {...p}><circle cx="8" cy="8" r="6.2" /><path d="M8 7.2V11M8 5v.1" /></Svg>;
export const IconStar = (p: P) => <Svg {...p}><path d="m8 2 1.8 3.8 4.2.5-3.1 2.9.8 4.1L8 11.3l-3.7 2 .8-4.1L2 6.3l4.2-.5z" /></Svg>;
export const IconCopy = (p: P) => <Svg {...p}><rect x="5.5" y="5.5" width="8" height="8" rx="1.5" /><path d="M10.5 3.5V3A1.5 1.5 0 0 0 9 1.5H4A1.5 1.5 0 0 0 2.5 3v5A1.5 1.5 0 0 0 4 9.5h.5" /></Svg>;
export const IconExternal = (p: P) => <Svg {...p}><path d="M9.5 2.5h4v4M13.5 2.5 7.5 8.5M11.5 9.5v3a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1h3" /></Svg>;
