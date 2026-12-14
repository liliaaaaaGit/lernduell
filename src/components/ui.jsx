import { useEffect } from 'react';

export const Avatar = ({ p, friend, lg }) => (
  <div className={`avatar${friend ? ' friend' : ''}${lg ? ' lg' : ''}`}>{p?.emoji || '📚'}</div>
);

export const Sheet = ({ onClose, children }) => {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);
  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="grab" />
        {children}
      </div>
    </div>
  );
};

export const Modal = ({ children, onClose }) => (
  <div className="overlay center-modal" onClick={onClose}>
    <div className="modal" onClick={(e) => e.stopPropagation()}>{children}</div>
  </div>
);

export const Ring = ({ progress, color = 'url(#ringGrad)', small, children }) => {
  const r = 46, c = 2 * Math.PI * r;
  return (
    <div className={`ring-wrap${small ? ' sm' : ''}`}>
      <svg viewBox="0 0 100 100">
        <defs>
          <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#43c6bd" />
            <stop offset="100%" stopColor="#6aa6ea" />
          </linearGradient>
        </defs>
        <circle cx="50" cy="50" r={r + 2.5} fill="white" />
        <circle cx="50" cy="50" r={r} fill="none" stroke="#e5f0f7" strokeWidth="5" />
        <circle cx="50" cy="50" r={r} fill="none" stroke={color} strokeWidth="5" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, Math.max(0, progress)))}
          style={{ transition: 'stroke-dashoffset 1s linear' }} />
      </svg>
      <div className="ring-center">{children}</div>
    </div>
  );
};

// Maskottchen: kleine Lern-Wolke mit Uhr
export const Mascot = ({ size = 120, mood = 'happy' }) => (
  <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden="true">
    <defs>
      <linearGradient id="mg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#bfe9f5" />
        <stop offset="100%" stopColor="#8fd6d0" />
      </linearGradient>
    </defs>
    <ellipse cx="60" cy="108" rx="30" ry="5" fill="#1d3450" opacity=".08" />
    <path d="M30 86c-13 0-21-9-21-20 0-10 7-18 17-19 2-15 15-26 31-26 14 0 26 9 30 22 12 0 22 10 22 22 0 12-10 21-22 21z"
      fill="url(#mg)" stroke="#1d3450" strokeWidth="3.5" strokeLinejoin="round" />
    <circle cx="47" cy="60" r="5.5" fill="#1d3450" />
    <circle cx="75" cy="60" r="5.5" fill="#1d3450" />
    <circle cx="49" cy="58" r="1.8" fill="white" />
    <circle cx="77" cy="58" r="1.8" fill="white" />
    <circle cx="40" cy="70" r="4.5" fill="#f7b7c2" opacity=".7" />
    <circle cx="83" cy="70" r="4.5" fill="#f7b7c2" opacity=".7" />
    {mood === 'happy'
      ? <path d="M53 69c4 6 12 6 16 0" fill="none" stroke="#1d3450" strokeWidth="3.5" strokeLinecap="round" />
      : <path d="M54 72h14" stroke="#1d3450" strokeWidth="3.5" strokeLinecap="round" />}
    <g transform="translate(86 22)">
      <circle r="13" fill="white" stroke="#1d3450" strokeWidth="3" />
      <path d="M0 -7V0l5 3" fill="none" stroke="#1d3450" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  </svg>
);

const I = (d) => (p) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" {...p}>{d}</svg>
);
export const Icons = {
  timer: I(<><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2.5 2.5M9.5 2.5h5" /></>),
  bolt: I(<path d="M13 2 4 14h7l-1 8 9-12h-7z" />),
  chart: I(<><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>),
  user: I(<><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></>),
  plus: I(<path d="M12 5v14M5 12h14" />),
  left: I(<path d="m15 18-6-6 6-6" />),
  right: I(<path d="m9 18 6-6-6-6" />),
  bell: I(<><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10 21a2 2 0 0 0 4 0" /></>),
  share: I(<><path d="M12 3v13M7 8l5-5 5 5" /><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" /></>),
};
