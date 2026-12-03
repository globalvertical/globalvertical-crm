import type { SVGProps } from 'react';

export type IconName =
  | 'dashboard'
  | 'users'
  | 'orders'
  | 'reminders'
  | 'chart'
  | 'settings'
  | 'search'
  | 'plus'
  | 'bell'
  | 'logout'
  | 'menu'
  | 'close'
  | 'chevronDown'
  | 'chevronRight'
  | 'chevronLeft'
  | 'download'
  | 'upload'
  | 'file'
  | 'image'
  | 'edit'
  | 'trash'
  | 'check'
  | 'clock'
  | 'alert'
  | 'ship'
  | 'truck'
  | 'package'
  | 'link'
  | 'history'
  | 'sparkles'
  | 'filter'
  | 'refresh'
  | 'arrowRight'
  | 'external'
  | 'calendar'
  | 'phone'
  | 'mail'
  | 'lock'
  | 'user'
  | 'eye'
  | 'copy'
  | 'backup'
  | 'pin'
  | 'cloud';

const PATHS: Record<IconName, string> = {
  dashboard: 'M3 10.5 12 3l9 7.5M5 9.5V21h14V9.5',
  users: 'M16 21v-1.5a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4V21M9.5 11.5a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM21 21v-1.5a4 4 0 0 0-3-3.87M16.5 3.6a4 4 0 0 1 0 7.8',
  orders: 'M8 3h8l4 4v14H4V3h4Zm8 0v5h4M8 12h8M8 16h5',
  reminders: 'M12 3a6 6 0 0 0-6 6c0 4-1.5 5-1.5 5h15S18 13 18 9a6 6 0 0 0-6-6ZM10 20a2 2 0 0 0 4 0',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1-1.55 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.55-1 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34h.09a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87v.09a1.7 1.7 0 0 0 1.55 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.55 1Z',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4',
  plus: 'M12 5v14M5 12h14',
  bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 8-3 8h18s-3-1-3-8M10.3 21a2 2 0 0 0 3.4 0',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  menu: 'M4 6h16M4 12h16M4 18h16',
  close: 'M6 6l12 12M18 6 6 18',
  chevronDown: 'm6 9 6 6 6-6',
  chevronRight: 'm9 6 6 6-6 6',
  chevronLeft: 'm15 6-6 6 6 6',
  download: 'M12 3v12m0 0 4-4m-4 4-4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2',
  upload: 'M12 21V9m0 0 4 4m-4-4-4 4M4 7V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2',
  file: 'M14 3v5h5M7 3h7l5 5v13H7V3ZM10 13h7M10 17h7',
  image: 'M4 5h16v14H4V5Zm3 9 3.5-3.5L15 15m1-12v4h4M8 9.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z',
  edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4L16.5 3.5Z',
  trash: 'M3 6h18M8 6V4h8v2m-9 0 1 14h8l1-14M10 11v6M14 11v6',
  check: 'm4 12 5 5L20 6',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5l3 2',
  alert: 'M12 3 2 21h20L12 3Zm0 6v6m0 3v.5',
  ship: 'M3 18c2 1.5 4 1.5 6 0s4-1.5 6 0 4 1.5 6 0M5 14V8h10v6M15 14l5-2-2-4M9 8V5h4v3',
  truck: 'M3 6h11v10H3V6Zm11 4h4l3 3v3h-7V10ZM7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm10 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  package: 'm12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Zm0 0v18M4 7.5 12 12l8-4.5',
  link: 'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1.5 1.5M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1.5-1.5',
  history: 'M3 12a9 9 0 1 0 3-6.7M3 4v5h5M12 8v5l4 2',
  sparkles: 'm12 3 1.8 4.9L19 9.7l-4.4 3.2L15.6 18 12 15.2 8.4 18l1-5.1L5 9.7l5.2-1.8L12 3Z',
  filter: 'M3 5h18l-7 8v6l-4 2v-8L3 5Z',
  refresh: 'M21 12a9 9 0 1 1-3-6.7M21 3v6h-6',
  arrowRight: 'M5 12h14m0 0-6-6m6 6-6 6',
  external: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  calendar: 'M4 6h16v15H4V6Zm0 4h16M8 3v5M16 3v5',
  phone: 'M6 3h3l2 5-2.5 1.5a12 12 0 0 0 6 6L16 13l5 2v3a2 2 0 0 1-2.2 2A17 17 0 0 1 4 5.2 2 2 0 0 1 6 3Z',
  mail: 'M3 6h18v12H3V6Zm0 0 9 7 9-7',
  lock: 'M6 11h12v10H6V11Zm3 0V8a3 3 0 0 1 6 0v3',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-8 9a8 8 0 0 1 16 0',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  copy: 'M9 9h11v11H9V9ZM4 15V4h11',
  backup: 'M12 3v12m0 0 4-4m-4 4-4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2',
  pin: 'M12 22s7-6.2 7-12A7 7 0 0 0 5 10c0 5.8 7 12 7 12Zm0-9a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  cloud: 'M7 18h10a4 4 0 0 0 .6-8A6 6 0 0 0 6 9.5 4.2 4.2 0 0 0 7 18Z'
};

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'name'> {
  name: IconName;
  size?: number;
}

export function Icon({ name, size = 18, className, ...rest }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      {...rest}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}

export default Icon;
