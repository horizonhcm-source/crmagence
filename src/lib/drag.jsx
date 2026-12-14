import { useSyncExternalStore } from 'react';

// Glisser-déposer à la souris, au stylet ou au doigt (appui long), sans dépendance.
let cur = null; // { payload, x, y, moved, target, label, offsetY }
let resize = null; // { blockId, endMin }
const subs = new Set();
const emit = () => subs.forEach((f) => f());
const sub = (f) => { subs.add(f); return () => subs.delete(f); };
export const useDrag = () => useSyncExternalStore(sub, () => cur);
export const useResize = () => useSyncExternalStore(sub, () => resize);
let hotEl = null;
const setHot = (el) => { if (hotEl === el) return; hotEl?.classList.remove('drop-hot'); hotEl = el; if (el && el.dataset.drop !== 'timecol') el.classList.add('drop-hot'); };

export const SNAP = 15;
function readTarget(x, y, c) {
  const el = document.elementFromPoint(x, y)?.closest('[data-drop]');
  if (!el) return null;
  const t = { type: el.dataset.drop, ...el.dataset, el };
  if (t.type === 'timecol') {
    const r = el.getBoundingClientRect();
    const hourH = Number(el.dataset.hourh); const h0 = Number(el.dataset.h0);
    const top = y - r.top - (c.offsetY || 0);
    let min = h0 * 60 + Math.round(((top / hourH) * 60) / SNAP) * SNAP;
    const dur = c.payload.dur || 60;
    min = Math.max(0, Math.min(24 * 60 - dur, min));
    t.min = min;
  }
  return t;
}

/** Démarre un glisser. opts : { label, onClick, onDrop(target, payload), keepOffset } */
export function beginDrag(e, payload, opts = {}) {
  if (e.button !== undefined && e.button !== 0) return;
  const touch = e.pointerType === 'touch';
  const sx = e.clientX; const sy = e.clientY;
  const rect = e.currentTarget.getBoundingClientRect();
  let armed = !touch; let timer = null;
  const state = { payload, x: sx, y: sy, moved: false, target: null, label: opts.label, offsetY: opts.keepOffset ? sy - rect.top : 0 };
  if (touch) timer = setTimeout(() => { armed = true; navigator.vibrate?.(15); }, 320);
  const move = (ev) => {
    if (!armed) { if (Math.hypot(ev.clientX - sx, ev.clientY - sy) > 8) cleanup(); return; }
    if (!state.moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;
    if (!state.moved) document.body.classList.add('dragging');
    state.moved = true; state.x = ev.clientX; state.y = ev.clientY;
    state.target = readTarget(ev.clientX, ev.clientY, state);
    setHot(state.target?.el || null);
    cur = { ...state }; emit();
    autoScroll(ev);
  };
  const touchMove = (ev) => { if (state.moved) ev.preventDefault(); };
  const up = (ev) => {
    const was = { ...state };
    cleanup();
    if (!was.moved) { if (!touch || !armed || true) opts.onClick?.(ev); return; }
    if (was.target) opts.onDrop?.(was.target, payload);
  };
  const key = (ev) => { if (ev.key === 'Escape') cleanup(); };
  function cleanup() {
    clearTimeout(timer);
    window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', cleanup); window.removeEventListener('keydown', key);
    window.removeEventListener('touchmove', touchMove);
    document.body.classList.remove('dragging'); setHot(null); stopScroll();
    cur = null; emit();
  }
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', cleanup); window.addEventListener('keydown', key);
  window.addEventListener('touchmove', touchMove, { passive: false });
}

/** Redimensionner un créneau en tirant son bord bas. */
export function beginResize(e, { blockId, startMin, endMin, hourH, onDone }) {
  e.stopPropagation(); e.preventDefault();
  const sy = e.clientY;
  resize = { blockId, endMin }; emit();
  document.body.classList.add('dragging');
  const move = (ev) => {
    const delta = Math.round((((ev.clientY - sy) / hourH) * 60) / SNAP) * SNAP;
    resize = { blockId, endMin: Math.max(startMin + SNAP, Math.min(24 * 60, endMin + delta)) }; emit();
  };
  const up = () => {
    window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
    document.body.classList.remove('dragging');
    const r = resize; resize = null; emit();
    if (r && r.endMin !== endMin) onDone(r.endMin);
  };
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
}

/** Sélectionner une plage horaire vide pour créer une tâche (glisser vers le bas). */
export function beginSelect(e, { hourH, h0, onDone, onChange }) {
  if (e.button !== 0 && e.pointerType !== 'touch') return;
  const col = e.currentTarget; const r = col.getBoundingClientRect();
  const toMin = (y) => h0 * 60 + Math.floor((((y - r.top) / hourH) * 60) / SNAP) * SNAP;
  const a = toMin(e.clientY); let b = a + 60; let moved = false;
  const move = (ev) => { const m = toMin(ev.clientY) + SNAP; if (Math.abs(ev.clientY - e.clientY) > 6) moved = true; b = Math.max(a + SNAP, m); onChange?.({ a, b, moved }); };
  const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); onDone({ a, b: moved ? b : a + 60, rect: r }); };
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  onChange?.({ a, b, moved: false });
}

// Défilement automatique près des bords d'une zone qui défile.
let scrollRaf = null; let scrollEl = null; let scrollDy = 0; let scrollDx = 0;
function autoScroll(ev) {
  const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('[data-autoscroll]');
  if (!el) { stopScroll(); return; }
  const r = el.getBoundingClientRect(); const edge = 50;
  scrollDy = ev.clientY < r.top + edge ? -12 : ev.clientY > r.bottom - edge ? 12 : 0;
  scrollDx = ev.clientX < r.left + edge ? -12 : ev.clientX > r.right - edge ? 12 : 0;
  scrollEl = el;
  if ((scrollDy || scrollDx) && !scrollRaf) { const step = () => { if (!scrollEl) return; scrollEl.scrollTop += scrollDy; scrollEl.scrollLeft += scrollDx; scrollRaf = requestAnimationFrame(step); }; scrollRaf = requestAnimationFrame(step); }
  if (!scrollDy && !scrollDx) stopScroll();
}
function stopScroll() { if (scrollRaf) cancelAnimationFrame(scrollRaf); scrollRaf = null; scrollEl = null; }

export function DragGhost() {
  const d = useDrag();
  if (!d || !d.moved) return null;
  let label = d.label;
  if (d.target?.type === 'timecol' && d.target.min != null) {
    const m = d.target.min; label = `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')} · ${d.label}`;
  }
  return <div className="drag-ghost" style={{ left: d.x + 14, top: d.y + 12 }}>{label}</div>;
}
