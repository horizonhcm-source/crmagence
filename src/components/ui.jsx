import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { STATUS } from '../lib/constants.js';

const P = {
  today: 'M12 3v2M12 19v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M3 12h2M19 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  calendar: 'M8 3v3M16 3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z',
  list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  board: 'M4 4h5v16H4zM10.5 4h5v10h-5zM17 4h3v7h-3z',
  folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  users: 'M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM21 19v-1a4 4 0 0 0-3-3.9M16 3.1a3.5 3.5 0 0 1 0 6.8',
  briefcase: 'M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M4 7h16a1 1 0 0 1 1 1v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a1 1 0 0 1 1-1zM3 12h18',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  star: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z',
  chart: 'M4 20h16M7 16v-5M12 16V7M17 16v-8',
  wallet: 'M4 7a2 2 0 0 1 2-2h12v4M4 7v11a2 2 0 0 0 2 2h14V9H6a2 2 0 0 1-2-2zM16 14.5h.01',
  note: 'M6 3h9l4 4v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM14 3v5h5M9 13h6M9 17h4',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  plus: 'M12 5v14M5 12h14',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  left: 'M15 18l-6-6 6-6', right: 'M9 18l6-6-6-6', down: 'M6 9l6 6 6-6',
  x: 'M6 6l12 12M18 6L6 18',
  undo: 'M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13M9 7V4h6v3',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  external: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  drive: 'M8.5 4h7l5 8.5-3.5 6h-10L3.5 12.5zM8.5 4L12 10M15.5 4l-7 12.5M20.5 12.5h-10',
  logout: 'M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10',
  eye: 'M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  menu: 'M4 6h16M4 12h16M4 18h16',
  copy: 'M9 9h10v11H9zM5 15V4h10',
  send: 'M21 3L10 14M21 3l-7 18-4-7-7-4z',
  flag: 'M5 21V4M5 4h11l-2 4 2 4H5',
  message: 'M5 5h14a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-8l-5 4v-4H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z',
  history: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 8v4l3 2',
  repeat: 'M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4',
  download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  lock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3',
  grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
};
export function Icon({ name, size = 18, stroke = 1.8, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      <path d={P[name] || ''} />
    </svg>
  );
}

export function Avatar({ p, size }) {
  if (!p) return null;
  return <span className={'avatar' + (size === 'lg' ? ' lg' : '')} style={{ '--c': p.color }} title={p.full_name}>{p.initials || (p.full_name || '?').slice(0, 2).toUpperCase()}</span>;
}
export function Avatars({ people, max = 4 }) {
  const shown = people.filter(Boolean).slice(0, max);
  const extra = people.filter(Boolean).length - shown.length;
  return <span className="avatars">{shown.map((p) => <Avatar key={p.id} p={p} />)}{extra > 0 && <span className="avatar" style={{ '--c': '#7A8194' }}>+{extra}</span>}</span>;
}

export function StatusCheck({ status, onToggle, label = 'Changer le statut' }) {
  const cls = status === 'done' ? 'check done' : status === 'doing' ? 'check doing' : 'check';
  return (
    <button type="button" className={cls} aria-label={label} title={STATUS[status]?.label}
      onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); onToggle(); }}>
      {status === 'done' && <Icon name="check" size={11} stroke={3} />}
    </button>
  );
}

export function StatusPill({ status }) {
  const tone = { done: 'ok', doing: 'info', waiting: 'warn', blocked: 'danger', review: 'accent', cancelled: '' }[status] || '';
  return <span className={'pill ' + tone}>{STATUS[status]?.label || status}</span>;
}

export function Modal({ title, onClose, children, footer, width }) {
  useEscape(onClose);
  return (
    <div className="modal-wrap" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} style={width ? { width: `min(${width}px, 100%)` } : null}>
        <div className="modal-head"><h2 className="grow">{title}</h2><button className="btn ghost icon" onClick={onClose} aria-label="Fermer"><Icon name="x" /></button></div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function useEscape(fn) {
  const ref = useRef(fn); ref.current = fn;
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') ref.current?.(); };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  }, []);
}

export function Toggle({ checked, onChange, label }) {
  return <label className="toggle"><input type="checkbox" checked={!!checked} onChange={(e) => onChange(e.target.checked)} />{label}</label>;
}

export function Swatches({ value, onChange, colors }) {
  return <div className="swatches">{colors.map((c) => <button type="button" key={c} className={'swatch' + (c === value ? ' on' : '')} style={{ background: c }} aria-label={`Couleur ${c}`} onClick={() => onChange(c)} />)}</div>;
}

/** Champ texte qui s'enregistre à la sortie du champ (ou après une pause), sans déranger la saisie. */
export function LazyInput({ value, onCommit, multiline, className, ...rest }) {
  const [v, setV] = useState(value ?? '');
  const last = useRef(value ?? '');
  useEffect(() => { if ((value ?? '') !== last.current) { setV(value ?? ''); last.current = value ?? ''; } }, [value]);
  const commit = () => { if (v !== last.current) { last.current = v; onCommit(v); } };
  const Tag = multiline ? 'textarea' : 'input';
  return <Tag className={className || (multiline ? 'textarea' : 'input')} value={v} onChange={(e) => setV(e.target.value)} onBlur={commit}
    onKeyDown={(e) => { if (!multiline && e.key === 'Enter') { e.currentTarget.blur(); } if (e.key === 'Escape') { setV(last.current); } }} {...rest} />;
}

export function Empty({ children, icon }) {
  return <div className="empty">{icon && <div style={{ marginBottom: 6 }}><Icon name={icon} size={22} /></div>}{children}</div>;
}

export function Bar({ pct, accent }) { return <div className={'bar' + (accent ? ' accent' : '')}><i style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} /></div>; }

export function DriveLink({ url, label = 'Drive', title }) {
  if (!url) return null;
  const pv = previewUrl(url);
  if (!pv) return <a className="btn sm" href={url} target="_blank" rel="noreferrer"><Icon name="drive" size={15} />{label}</a>;
  return (
    <span className="row" style={{ gap: 4 }}>
      <button type="button" className="btn sm" onClick={() => openPreview(url, title || label)} title="Voir sans quitter le CRM"><Icon name="eye" size={15} />{label}</button>
      <a className="btn sm ghost icon" href={url} target="_blank" rel="noreferrer" aria-label="Ouvrir dans Drive" title="Ouvrir dans Drive"><Icon name="external" size={14} /></a>
    </span>
  );
}

// ---------- routeur à base de hash (#/planning, #/projects/xyz) ----------
const subHash = (cb) => { window.addEventListener('hashchange', cb); return () => window.removeEventListener('hashchange', cb); };
export function useRoute() {
  const h = useSyncExternalStore(subHash, () => window.location.hash);
  const parts = h.replace(/^#\/?/, '').split('?')[0].split('/').filter(Boolean);
  return parts;
}
export const go = (path) => { window.location.hash = '#/' + path.replace(/^\//, ''); };

// ---------- marque Horizon ----------
import horizonInverse from '../assets/brand/Horizon-horizon-inverse.svg';
import signatureCouleur from '../assets/brand/Horizon-signature-couleur.svg';
import signatureInverse from '../assets/brand/Horizon-signature-inverse.svg';
const LOGOS = { 'horizon-inverse': horizonInverse, 'signature-couleur': signatureCouleur, 'signature-inverse': signatureInverse };
export function Logo({ variant = 'signature-couleur', className = '', style }) {
  return <img className={'logo ' + className} src={LOGOS[variant]} alt="Horizon, Communication et Marketing" style={style} />;
}

// ---------- aperçu des fichiers Drive sans quitter le CRM ----------
/** Transforme un lien Drive / Docs en adresse d'aperçu intégrable (ou null si ce n'est pas possible). */
export function previewUrl(url) {
  if (!url) return null;
  let m;
  try {
    const u = new URL(url);
    const h = u.hostname;
    if (/\.(png|jpe?g|gif|webp|avif|svg)$/i.test(u.pathname)) return { kind: 'image', src: url };
    if (h === 'drive.google.com') {
      if ((m = u.pathname.match(/\/file\/d\/([\w-]+)/))) return { kind: 'frame', src: `https://drive.google.com/file/d/${m[1]}/preview` };
      if ((m = u.pathname.match(/\/folders\/([\w-]+)/))) return { kind: 'frame', src: `https://drive.google.com/embeddedfolderview?id=${m[1]}#grid` };
      const id = u.searchParams.get('id'); if (id) return { kind: 'frame', src: `https://drive.google.com/file/d/${id}/preview` };
    }
    if (h === 'docs.google.com' && (m = u.pathname.match(/^\/(document|spreadsheets|presentation|forms)\/d\/([\w-]+)/))) {
      return { kind: 'frame', src: `https://docs.google.com/${m[1]}/d/${m[2]}/${m[1] === 'presentation' ? 'embed' : 'preview'}` };
    }
  } catch { return null; }
  return null;
}

let openPreviewFn = null;
export const openPreview = (url, title) => openPreviewFn?.({ url, title });
/** Fenêtre d'aperçu (une seule pour toute l'app). */
export function FilePreviewHost() {
  const [p, setP] = useState(null);
  useEffect(() => { openPreviewFn = setP; return () => { openPreviewFn = null; }; }, []);
  useEscape(() => setP(null));
  if (!p) return null;
  const pv = previewUrl(p.url);
  return (
    <div className="modal-wrap" onMouseDown={(e) => { if (e.target === e.currentTarget) setP(null); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={'Aperçu : ' + (p.title || 'fichier')} style={{ width: 'min(1100px, 100%)', overflow: 'hidden' }}>
        <div className="fp-head"><Icon name="eye" size={16} /><b className="grow ellipsis">{p.title || 'Aperçu'}</b>
          <a className="btn sm" href={p.url} target="_blank" rel="noreferrer"><Icon name="external" size={14} />Ouvrir dans Drive</a>
          <button className="btn ghost icon sm" onClick={() => setP(null)} aria-label="Fermer"><Icon name="x" /></button></div>
        {pv?.kind === 'image'
          ? <div style={{ background: '#0B1535', display: 'grid', placeItems: 'center', maxHeight: '80vh', overflow: 'auto' }}><img src={pv.src} alt={p.title || ''} style={{ maxWidth: '100%', maxHeight: '80vh' }} /></div>
          : <iframe className="preview-frame" src={pv?.src} title={p.title || 'Aperçu'} allow="autoplay; fullscreen" />}
        <div className="small muted" style={{ padding: '8px 14px' }}>Le fichier reste sur Google Drive : l'aperçu s'affiche si ce compte Google y a accès (ou si le fichier est partagé « toute personne ayant le lien »).</div>
      </div>
    </div>
  );
}

/** Aperçu intégré dans une fiche (PDF, image, dossier Drive), avec bouton pour agrandir. */
export function InlinePreview({ url, title, height = 260 }) {
  const pv = previewUrl(url);
  if (!pv) return null;
  return (
    <div className="inline-preview" style={{ height }}>
      {pv.kind === 'image' ? <img src={pv.src} alt={title || ''} /> : <iframe src={pv.src} title={title || 'Aperçu'} loading="lazy" />}
      <button type="button" className="btn sm" onClick={() => openPreview(url, title)}><Icon name="eye" size={14} />Agrandir</button>
    </div>
  );
}
