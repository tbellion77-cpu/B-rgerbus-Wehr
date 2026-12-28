type P = { className?: string };
const base = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
const I = (d: React.ReactNode) => {
  const C = (p: P) => (
    <svg {...base} {...p}>
      {d}
    </svg>
  );
  return C;
};
export const IBus = I(<><rect x="4" y="3" width="16" height="15" rx="3" /><path d="M4 11h16M8 18v2.5M16 18v2.5M7.5 14.5h.01M16.5 14.5h.01" /></>);
export const IPhone = I(<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />);
export const IClock = I(<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>);
export const IPlay = I(<path d="M7 4v16l13-8z" fill="currentColor" />);
export const IPause = I(<path d="M8 4v16M16 4v16" strokeWidth="3" />);
export const IPin = I(<><path d="M12 21s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12Z" /><circle cx="12" cy="9" r="2.5" /></>);
export const ISun = I(<><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4" /></>);
export const IMoon = I(<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" />);
export const ISearch = I(<><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></>);
export const IChevron = I(<path d="m9 5 7 7-7 7" />);
export const IHistory = I(<><path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.5" /><path d="M3.5 4v4.5H8M12 8v4l3 2" /></>);
export const ITafel = I(<><rect x="4" y="4" width="16" height="16" rx="2.5" /><path d="M8 9h3M8 13h3M8 17h3M14 9h2.5M14 13h2.5M14 17h2.5" /></>);
export const IMap = I(<path d="m9 4-5.5 2.2v13.6L9 17.6l6 2.4 5.5-2.2V4.2L15 6.4 9 4Zm0 0v13.6M15 6.4V20" />);
export const ILinien = I(<><circle cx="6" cy="5" r="2" /><circle cx="6" cy="19" r="2" /><circle cx="18" cy="12" r="2" /><path d="M6 7v10M8 5h5a5 5 0 0 1 5 5" /></>);
export const IInfo = I(<><circle cx="12" cy="12" r="9" /><path d="M12 11v5.5M12 7.5h.01" /></>);
