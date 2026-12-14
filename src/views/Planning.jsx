import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../lib/store.js';
import { idx, visibleTasks, peopleOf, projectIdsOf, blocksOf, taskColor, projectLabel, layoutDay, isOverdue, isOpen, canEditTask } from '../lib/select.js';
import { addDays, addMonths, atMinutes, DAYS_SHORT, fmtMin, fmtTime, fmtDay, fmtDateShort, minutesOf, monthLabel, MONTHS_SHORT, parseYmd, sameDay, startOfMonth, startOfWeek, today, weekday, ymd, relDay } from '../lib/dates.js';
import { beginDrag, beginResize, beginSelect, useDrag, useResize } from '../lib/drag.jsx';
import * as A from '../lib/actions.js';
import { Avatars, Icon, StatusCheck, StatusPill, Empty, useEscape } from '../components/ui.jsx';
import { STATUSES, PRIORITY } from '../lib/constants.js';

const HOUR = 56; const H0 = 6; const H1 = 23;
const PREF_KEY = 'crm-agence.planning';
const loadPrefs = () => { try { return JSON.parse(localStorage.getItem(PREF_KEY)) || {}; } catch { return {}; } };
const savePrefs = (p) => { try { localStorage.setItem(PREF_KEY, JSON.stringify(p)); } catch { /* stockage indisponible */ } };

export function usePlanPrefs() {
  const [p, setP] = useState(() => ({ mode: window.innerWidth < 760 ? 'day' : 'week', person: 'me', space: 'all', weekend: true, anchor: ymd(today()), ...loadPrefs() }));
  const set = (patch) => setP((old) => { const n = { ...old, ...patch }; savePrefs(n); return n; });
  return [p, set];
}

export default function Planning({ initialMode }) {
  const me = useStore((s) => s.me);
  const data = useStore((s) => s.data);
  const sel = useStore((s) => s.panel);
  const i = idx(data);
  const [prefs, setPrefs] = usePlanPrefs();
  const mode = initialMode && !prefs._touched ? initialMode : prefs.mode;
  const anchor = parseYmd(prefs.anchor);
  const [quick, setQuick] = useState(null);

  const personIds = prefs.person === 'all' ? i.staff.map((p) => p.id) : [prefs.person === 'me' ? me.id : prefs.person];
  const matches = (t) => prefs.person === 'all' || peopleOf(i, t.id).some((p) => personIds.includes(p));
  const scope = visibleTasks(i, me, me.role === 'admin' ? prefs.space : 'agency').filter(matches);
  const scopeIds = new Set(scope.map((t) => t.id));

  const setMode = (m) => setPrefs({ mode: m, _touched: true });
  const shift = (dir) => {
    const d = mode === 'day' ? addDays(anchor, dir) : mode === 'month' ? addMonths(anchor, dir) : addDays(anchor, 7 * dir);
    setPrefs({ anchor: ymd(d) });
  };
  useEffect(() => {
    const h = (e) => {
      if (e.target.closest('input, textarea, select, [contenteditable]') || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'ArrowLeft') shift(-1); else if (e.key === 'ArrowRight') shift(1);
      else if (e.key === 't') setPrefs({ anchor: ymd(today()) });
      else if (e.key === 'd') setMode('day'); else if (e.key === 'w') setMode('week'); else if (e.key === 'm') setMode('month');
      else if (e.key === 'k') setMode('board'); else if (e.key === 'l') setMode('list');
    };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  });

  const title = mode === 'day' ? fmtDay(anchor) + ' ' + anchor.getFullYear()
    : mode === 'month' ? monthLabel(anchor)
      : mode === 'week' ? weekLabel(anchor, prefs.weekend) : mode === 'board' ? 'Tableau des tâches' : 'Liste des tâches';

  // ---- déposer : un seul endroit qui comprend toutes les cibles ----
  const onDrop = (target, pl) => {
    const t = i.task.get(pl.taskId); if (!t) return;
    if (!canEditTask(i, me, t)) { A.openPanel('task', t.id); return; }
    if (target.type === 'timecol') {
      const start = atMinutes(parseYmd(target.date), target.min);
      const end = new Date(start.getTime() + (pl.dur || 60) * 60000);
      const person = target.person || null;
      const clash = clashWith(i, scopeIds, pl.blockId, pl.taskId, start, end);
      const label = `${fmtDay(start)}, ${fmtTime(start)}` + (clash ? ` · en parallèle de « ${clash} »` : '');
      if (pl.kind === 'block') {
        if (person && pl.fromPerson && person !== pl.fromPerson) A.reassign(t.id, pl.fromPerson, person, [A.blockMoveOp(pl.blockId, start, end)], `${label} · confiée à ${i.profile.get(person)?.full_name}`);
        else A.moveBlock(pl.blockId, start, end, label);
      } else A.scheduleTask(t.id, start, end, person, 'Planifiée ' + label);
    } else if (target.type === 'unplanned') {
      if (pl.kind === 'block') A.removeBlock(pl.blockId, 'Remise dans « À planifier »');
    } else if (target.type === 'done') {
      A.setStatus(t.id, 'done');
    } else if (target.type === 'monthday') {
      const day = parseYmd(target.date);
      if (pl.kind === 'block') {
        const b = i.blocks.find((x) => x.id === pl.blockId); if (!b) return;
        const s = new Date(b.starts_at); const e = new Date(b.ends_at);
        const ns = atMinutes(day, minutesOf(s)); const ne = new Date(ns.getTime() + (e - s));
        A.moveBlock(b.id, ns, ne, `Déplacée au ${fmtDay(ns)}`);
      } else if (pl.kind === 'due') A.updateTask(t.id, { due_date: target.date }, `Échéance : ${fmtDay(day)}`);
      else A.scheduleTask(t.id, atMinutes(day, 9 * 60), atMinutes(day, 9 * 60 + (pl.dur || 60)), null, `Planifiée le ${fmtDay(day)} à 9:00`);
    } else if (target.type === 'status') {
      A.setStatus(t.id, target.status);
    }
  };

  return (
    <div className="plan">
      {['day', 'week', 'month'].includes(mode) && <Rail i={i} me={me} scope={scope} prefs={prefs} onDrop={onDrop} />}
      <div className="cal">
        <div className="topbar" style={{ borderBottom: '1px solid var(--line)' }}>
          <div className="seg" role="tablist" aria-label="Vue">
            {[['day', 'Jour'], ['week', 'Semaine'], ['month', 'Mois'], ['board', 'Tableau'], ['list', 'Liste']].map(([m, l]) => (
              <button key={m} role="tab" aria-selected={mode === m} className={mode === m ? 'on' : ''} onClick={() => setMode(m)}>{l}</button>
            ))}
          </div>
          {['day', 'week', 'month'].includes(mode) && (
            <div className="row">
              <button className="btn sm icon" onClick={() => shift(-1)} aria-label="Précédent"><Icon name="left" /></button>
              <button className="btn sm" onClick={() => setPrefs({ anchor: ymd(today()) })}>Aujourd'hui</button>
              <button className="btn sm icon" onClick={() => shift(1)} aria-label="Suivant"><Icon name="right" /></button>
            </div>
          )}
          <h2>{title.charAt(0).toUpperCase() + title.slice(1)}</h2>
          <div className="spacer" />
          <select className="select" style={{ width: 'auto' }} value={prefs.person} onChange={(e) => setPrefs({ person: e.target.value })} aria-label="Planning de">
            <option value="me">Mon planning</option>
            <option value="all">Toute l'équipe</option>
            {i.staff.filter((p) => p.id !== me.id).map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
          </select>
          {me.role === 'admin' && (
            <div className="seg" aria-label="Espace">
              {[['all', 'Tout'], ['agency', 'Agence'], ['personal', 'Perso']].map(([s, l]) => <button key={s} className={prefs.space === s ? 'on' : ''} onClick={() => setPrefs({ space: s })}>{l}</button>)}
            </div>
          )}
          {mode === 'week' && <button className="btn sm ghost" onClick={() => setPrefs({ weekend: !prefs.weekend })}>{prefs.weekend ? 'Masquer le week-end' : 'Afficher le week-end'}</button>}
        </div>
        {mode === 'week' && <TimeGrid i={i} me={me} scope={scope} sel={sel} cols={weekCols(anchor, prefs.weekend)} personIds={personIds} onDrop={onDrop} setQuick={setQuick} prefs={prefs} />}
        {mode === 'day' && <TimeGrid i={i} me={me} scope={scope} sel={sel} cols={dayCols(i, anchor, prefs)} personIds={personIds} onDrop={onDrop} setQuick={setQuick} prefs={prefs} wide />}
        {mode === 'month' && <MonthView i={i} me={me} scope={scope} anchor={anchor} onDrop={onDrop} setQuick={setQuick} goDay={(d) => setPrefs({ anchor: ymd(d), mode: 'day', _touched: true })} />}
        {mode === 'board' && <BoardView i={i} me={me} scope={scope} onDrop={onDrop} />}
        {mode === 'list' && <ListView i={i} me={me} scope={scope} prefs={prefs} />}
      </div>
      {quick && <QuickCreate i={i} me={me} q={quick} prefs={prefs} onClose={() => setQuick(null)} />}
    </div>
  );
}

function weekLabel(anchor, weekend) {
  const a = startOfWeek(anchor); const b = addDays(a, weekend ? 6 : 4);
  return a.getMonth() === b.getMonth() ? `${a.getDate()} – ${b.getDate()} ${MONTHS_SHORT[b.getMonth()]} ${b.getFullYear()}` : `${a.getDate()} ${MONTHS_SHORT[a.getMonth()]} – ${b.getDate()} ${MONTHS_SHORT[b.getMonth()]} ${b.getFullYear()}`;
}
const weekCols = (anchor, weekend) => Array.from({ length: weekend ? 7 : 5 }, (_, k) => { const d = addDays(startOfWeek(anchor), k); return { key: ymd(d), date: d, person: null }; });
function dayCols(i, anchor, prefs) {
  if (prefs.person !== 'all') return [{ key: ymd(anchor), date: anchor, person: null }];
  return i.staff.map((p) => ({ key: p.id, date: anchor, person: p.id, label: p.full_name, profile: p }));
}

function clashWith(i, scopeIds, blockId, taskId, start, end) {
  const ppl = peopleOf(i, taskId);
  const other = i.blocks.find((b) => b.id !== blockId && b.task_id !== taskId && new Date(b.starts_at) < end && start < new Date(b.ends_at) && peopleOf(i, b.task_id).some((p) => ppl.includes(p)));
  return other ? i.task.get(other.task_id)?.title : null;
}

// ---------------------------------------------------------------------------
function TimeGrid({ i, me, scope, sel, cols, personIds, onDrop, setQuick, wide }) {
  const bodyRef = useRef(null);
  const headRef = useRef(null);
  const drag = useDrag();
  const rs = useResize();
  const [selRange, setSelRange] = useState(null);
  const [nowMin, setNowMin] = useState(() => minutesOf(new Date()));
  useEffect(() => { const t = setInterval(() => setNowMin(minutesOf(new Date())), 60000); return () => clearInterval(t); }, []);
  useEffect(() => { if (bodyRef.current) bodyRef.current.scrollTop = Math.max(0, (Math.min(nowMin / 60, 17) - H0 - 1.5) * HOUR); }, []); // eslint-disable-line

  const scopeIds = useMemo(() => new Set(scope.map((t) => t.id)), [scope]);
  const colEvents = (col) => {
    const key = ymd(col.date);
    const items = [];
    i.blocks.forEach((b) => {
      if (!scopeIds.has(b.task_id)) return;
      const s = new Date(b.starts_at); if (ymd(s) !== key) return;
      if (col.person && !peopleOf(i, b.task_id).includes(col.person)) return;
      const e = new Date(b.ends_at);
      const endMin = ymd(e) === key ? minutesOf(e) : 24 * 60;
      items.push({ id: b.id, order: b.moved_at || b.created_at, block: b, task: i.task.get(b.task_id), start: minutesOf(s), end: rs && rs.blockId === b.id ? rs.endMin : Math.max(endMin, minutesOf(s) + 15) });
    });
    return items;
  };
  const dues = (col) => scope.filter((t) => t.due_date === ymd(col.date) && isOpen(t) && !blocksOf(i, t.id).some((b) => ymd(new Date(b.starts_at)) === ymd(col.date)) && (!col.person || peopleOf(i, t.id).includes(col.person)));

  const startCardDrag = (e, ev, col) => {
    beginDrag(e, { kind: 'block', blockId: ev.id, taskId: ev.task.id, dur: ev.end - ev.start, fromPerson: col.person || null }, {
      label: ev.task.title, keepOffset: true, onClick: () => A.openPanel('task', ev.task.id), onDrop,
    });
  };
  const todayKey = ymd(today());
  // Un jour qui a plusieurs tâches en parallèle s'élargit : les cartes restent lisibles, côte à côte, sans se chevaucher.
  const colData = cols.map((col) => {
    const evs = colEvents(col); const lay = layoutDay(evs);
    let lanes = 1; lay.forEach((o) => { lanes = Math.max(lanes, o.cols); });
    return { evs, lay, grow: cols.length > 1 ? Math.min(3, 1 + 0.65 * (lanes - 1)) : 1 };
  });
  const totalGrow = colData.reduce((a, c) => a + c.grow, 0);
  return (
    <>
      <div className="cal-head" ref={headRef}>
        <div className="cal-head-in" style={{ minWidth: wide ? 0 : Math.round(totalGrow * 120) + 54 }}>
        <div className="gutter" />
        {cols.map((col, k) => {
          const ds = dues(col);
          return (
            <div key={col.key} className={'cal-day-h' + (ymd(col.date) === todayKey && !col.person ? ' today' : '')} style={{ flex: `${colData[k].grow} 1 0` }}>
              {col.person ? (
                <div className="row"><span className="avatar" style={{ '--c': col.profile.color }}>{col.profile.initials}</span><b className="ellipsis">{col.label}</b></div>
              ) : (
                <>
                  <div className="dn">{DAYS_SHORT[weekday(col.date)]}</div>
                  <div className="dd"><span>{col.date.getDate()}</span></div>
                </>
              )}
              {ds.length > 0 && (
                <div className="dues">
                  {ds.slice(0, 3).map((t) => (
                    <div key={t.id} className="due-chip" style={{ '--c': taskColor(i, t.id) }} title={'Échéance : ' + t.title}
                      onPointerDown={(e) => beginDrag(e, { kind: 'task', taskId: t.id, dur: t.estimate_min || 60 }, { label: t.title, onClick: () => A.openPanel('task', t.id), onDrop })}>
                      <Icon name="flag" size={10} /> {t.title}
                    </div>
                  ))}
                  {ds.length > 3 && <span className="small muted">+{ds.length - 3} échéances</span>}
                </div>
              )}
            </div>
          );
        })}
        </div>
      </div>
      <div className="cal-body" ref={bodyRef} data-autoscroll onScroll={(e) => { if (headRef.current) headRef.current.scrollLeft = e.currentTarget.scrollLeft; }}>
        <div className="cal-grid" style={{ height: (H1 - H0) * HOUR, minWidth: wide ? 0 : Math.round(totalGrow * 120) + 54 }}>
          <div className="hours">{Array.from({ length: H1 - H0 }, (_, k) => <div key={k}>{k === 0 ? '' : `${H0 + k}:00`}</div>)}</div>
          {cols.map((col, k) => {
            const { evs, lay, grow } = colData[k];
            const isToday = ymd(col.date) === todayKey;
            const tgt = drag?.moved && drag.target?.type === 'timecol' && drag.target.date === ymd(col.date) && (drag.target.person || null) === (col.person || null) ? drag.target : null;
            return (
              <div key={col.key} className={'daycol' + (weekday(col.date) > 4 && !col.person ? ' weekend' : '') + (isToday ? ' today' : '')} style={{ flex: `${grow} 1 0` }}
                data-drop="timecol" data-date={ymd(col.date)} data-person={col.person || ''} data-hourh={HOUR} data-h0={H0}
                onPointerDown={(e) => {
                  if (e.target !== e.currentTarget) return;
                  beginSelect(e, {
                    hourH: HOUR, h0: H0,
                    onChange: (r) => setSelRange({ key: col.key, ...r }),
                    onDone: ({ a, b }) => { setSelRange(null); setQuick({ date: ymd(col.date), a, b, person: col.person, x: e.clientX, y: e.clientY }); },
                  });
                }}>
                {evs.map((ev) => {
                  const L = lay.get(ev.id); const w = 100 / L.cols;
                  const top = ((ev.start - H0 * 60) / 60) * HOUR; const h = Math.max(((ev.end - ev.start) / 60) * HOUR - 2, 18);
                  const t = ev.task; const ppl = peopleOf(i, t.id).map((p) => i.profile.get(p));
                  const pids = projectIdsOf(i, t.id);
                  const compact = h < 40;
                  const dragging = drag?.moved && drag.payload.blockId === ev.id;
                  return (
                    <div key={ev.id} className={'evt' + (t.status === 'done' ? ' done' : '') + (t.space === 'personal' ? ' personal' : '') + (sel?.type === 'task' && sel.id === t.id ? ' sel' : '')}
                      style={{ '--c': taskColor(i, t.id), top, height: h, left: `calc(${L.col * w}% + 2px)`, width: `calc(${(L.span || 1) * w}% - 4px)`, opacity: dragging ? 0.35 : 1, flexDirection: compact ? 'row' : 'column', alignItems: compact ? 'center' : 'stretch' }}
                      onPointerDown={(e) => startCardDrag(e, ev, col)}
                      title={`${t.title} · ${fmtMin(ev.start)}–${fmtMin(ev.end)}`}>
                      <div className="evt-top">
                        <StatusCheck status={t.status} onToggle={() => A.cycleStatus(t.id)} />
                        <div className="evt-title" style={compact ? { WebkitLineClamp: 1 } : null}>{t.title}</div>
                      </div>
                      {!compact && <div className="evt-meta">{fmtMin(ev.start)}–{fmtMin(ev.end)}{ppl.length > 1 || col.person == null ? ' · ' + ppl.filter(Boolean).map((p) => p.initials).join(' ') : ''}</div>}
                      {h > 64 && pids.length > 0 && <div className="evt-meta">{pids.map((p) => projectLabel(i, p)).join(' + ')}</div>}
                      {canEditTask(i, me, t) && <div className="evt-resize" onPointerDown={(e) => beginResize(e, { blockId: ev.id, startMin: ev.start, endMin: ev.end, hourH: HOUR, onDone: (endMin) => {
                        const s = new Date(ev.block.starts_at); A.moveBlock(ev.id, s, atMinutes(col.date, endMin), `Durée : ${fmtMin(ev.start)}–${fmtMin(endMin)}`);
                      } })} />}
                    </div>
                  );
                })}
                {tgt && (
                  <div className="evt preview" style={{ '--c': 'var(--accent)', top: ((tgt.min - H0 * 60) / 60) * HOUR, height: ((drag.payload.dur || 60) / 60) * HOUR - 2, left: 2, right: 2 }}>
                    <div className="evt-title">{drag.label}</div>
                    <div className="evt-meta">{fmtMin(tgt.min)}–{fmtMin(tgt.min + (drag.payload.dur || 60))}</div>
                  </div>
                )}
                {selRange && selRange.key === col.key && (
                  <div className="select-box" style={{ top: ((selRange.a - H0 * 60) / 60) * HOUR, height: ((selRange.b - selRange.a) / 60) * HOUR }}>{fmtMin(selRange.a)}–{fmtMin(selRange.b)}</div>
                )}
                {isToday && nowMin >= H0 * 60 && nowMin <= H1 * 60 && <div className="nowline" style={{ top: ((nowMin - H0 * 60) / 60) * HOUR }} />}
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
function Rail({ i, me, scope, prefs, onDrop }) {
  const [title, setTitle] = useState('');
  const list = scope.filter((t) => isOpen(t) && blocksOf(i, t.id).length === 0)
    .sort((a, b) => (isOverdue(b) - isOverdue(a)) || ((a.due_date || '9999').localeCompare(b.due_date || '9999')) || (prio(b) - prio(a)));
  const add = () => {
    if (!title.trim()) return;
    const person = prefs.person === 'all' || prefs.person === 'me' ? me.id : prefs.person;
    A.createTask({ title: title.trim(), space: prefs.space === 'personal' ? 'personal' : 'agency', people: [person], label: 'Ajoutée à « À planifier »' });
    setTitle('');
  };
  return (
    <aside className="rail">
      <div style={{ padding: 12, borderBottom: '1px solid var(--line)' }}>
        <label className="label" htmlFor="rail-add">Nouvelle tâche</label>
        <div className="row" style={{ marginTop: 6 }}>
          <input id="rail-add" className="input" placeholder="Titre puis Entrée" value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
        </div>
      </div>
      <div className="rail-body" data-drop="unplanned" data-autoscroll>
        <div className="row"><span className="label">À planifier</span><span className="pill">{list.length}</span></div>
        {list.length === 0 && <div className="small muted">Tout est planifié. Glisse un créneau ici pour lui retirer son horaire.</div>}
        {list.map((t) => (
          <div key={t.id} className="rail-card" style={{ '--c': taskColor(i, t.id) }}
            onPointerDown={(e) => beginDrag(e, { kind: 'task', taskId: t.id, dur: t.estimate_min || 60 }, { label: t.title, onClick: () => A.openPanel('task', t.id), onDrop })}>
            <span className="dot" style={{ marginTop: 6 }} />
            <div className="grow">
              <div style={{ fontWeight: 600, lineHeight: 1.3 }}>{t.title}</div>
              <div className="small muted ellipsis">{projectIdsOf(i, t.id).map((p) => projectLabel(i, p)).join(' + ') || 'Sans projet'}</div>
              <div className="row small" style={{ marginTop: 4, gap: 6 }}>
                {t.due_date && <span className={'pill ' + (isOverdue(t) ? 'danger' : '')}><Icon name="flag" size={11} />{relDay(t.due_date)}</span>}
                {t.priority !== 'normal' && <span className={'pill ' + (t.priority === 'urgent' ? 'danger' : 'warn')}>{PRIORITY[t.priority].label}</span>}
                {t.space === 'personal' && <span className="pill"><Icon name="lock" size={11} />Perso</span>}
              </div>
            </div>
          </div>
        ))}
        <div className="small muted" style={{ marginTop: 4 }}>Glisse une carte sur la grille pour la planifier. Glisse sur une autre tâche pour les mettre en parallèle.</div>
      </div>
      <div style={{ padding: 12, borderTop: '1px solid var(--line)' }}>
        <div className="dropzone" data-drop="done"><Icon name="check" size={16} /> Déposer ici = terminée</div>
      </div>
    </aside>
  );
}
const prio = (t) => ({ urgent: 2, high: 1 }[t.priority] || 0);

// ---------------------------------------------------------------------------
function MonthView({ i, me, scope, anchor, onDrop, setQuick, goDay }) {
  const first = startOfWeek(startOfMonth(anchor));
  const days = Array.from({ length: 42 }, (_, k) => addDays(first, k));
  const scopeIds = new Set(scope.map((t) => t.id));
  const byDay = new Map();
  i.blocks.forEach((b) => { if (!scopeIds.has(b.task_id)) return; const k = ymd(new Date(b.starts_at)); if (!byDay.has(k)) byDay.set(k, []); byDay.get(k).push({ kind: 'block', b, t: i.task.get(b.task_id), at: b.starts_at }); });
  scope.forEach((t) => { if (!t.due_date || !isOpen(t)) return; const k = t.due_date; const has = (byDay.get(k) || []).some((x) => x.t.id === t.id); if (has) return; if (!byDay.has(k)) byDay.set(k, []); byDay.get(k).push({ kind: 'due', t, at: k + 'T99' }); });
  return (
    <div className="cal-body" style={{ padding: '0 16px 16px', background: 'var(--bg)' }} data-autoscroll>
      <div className="month-h">{DAYS_SHORT.map((d) => <div key={d}>{d}</div>)}</div>
      <div className="month">
        {days.map((d) => {
          const k = ymd(d); const items = (byDay.get(k) || []).sort((a, b) => a.at.localeCompare(b.at));
          const out = d.getMonth() !== anchor.getMonth();
          return (
            <div key={k} className={'mday' + (out ? ' out' : '') + (sameDay(d, today()) ? ' today' : '')} data-drop="monthday" data-date={k}
              onDoubleClick={(e) => { if (e.target === e.currentTarget) setQuick({ date: k, a: 9 * 60, b: 10 * 60, x: e.clientX, y: e.clientY }); }}>
              <button className="mnum" onClick={() => goDay(d)} aria-label={`Voir le ${fmtDay(d)}`}>{d.getDate()}</button>
              {items.slice(0, 4).map((it) => (
                <div key={it.kind + (it.b?.id || it.t.id)} className={'mchip' + (it.kind === 'due' ? ' due' : '') + (it.t.status === 'done' ? ' done' : '')} style={{ '--c': taskColor(i, it.t.id) }}
                  onPointerDown={(e) => beginDrag(e, it.kind === 'block' ? { kind: 'block', blockId: it.b.id, taskId: it.t.id } : { kind: 'due', taskId: it.t.id }, { label: it.t.title, onClick: () => A.openPanel('task', it.t.id), onDrop })}>
                  {it.kind === 'block' ? <b>{fmtTime(new Date(it.b.starts_at))}</b> : <Icon name="flag" size={10} />}
                  <span className="ellipsis">{it.t.title}</span>
                </div>
              ))}
              {items.length > 4 && <button className="mmore" onClick={() => goDay(d)}>+{items.length - 4} autres</button>}
            </div>
          );
        })}
      </div>
      <p className="small muted">Glisse une tâche sur un autre jour (l'heure est conservée). Double-clic sur un jour pour créer une tâche.</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
function BoardView({ i, me, scope, onDrop }) {
  const cols = STATUSES.filter((s) => s.id !== 'cancelled');
  const recent = Date.now() - 14 * 86400000;
  return (
    <div className="cal-body" style={{ padding: 16, background: 'var(--bg)' }} data-autoscroll>
      <div className="board">
        {cols.map((c) => {
          const items = scope.filter((t) => t.status === c.id && (c.id !== 'done' || new Date(t.done_at || t.updated_at).getTime() > recent))
            .sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999'));
          return (
            <div key={c.id} className="board-col" data-drop="status" data-status={c.id}>
              <h3><StatusPill status={c.id} /><span className="muted">{items.length}</span></h3>
              {items.map((t) => <TaskCard key={t.id} i={i} t={t} onDrop={onDrop} />)}
              {items.length === 0 && <div className="small muted" style={{ padding: 6 }}>Glisse une tâche ici.</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function TaskCard({ i, t, onDrop }) {
  const ppl = peopleOf(i, t.id).map((p) => i.profile.get(p));
  const next = blocksOf(i, t.id).find((b) => new Date(b.ends_at) > new Date());
  return (
    <div className="tcard" style={{ '--c': taskColor(i, t.id) }}
      onPointerDown={(e) => beginDrag(e, { kind: 'task', taskId: t.id, dur: t.estimate_min || 60 }, { label: t.title, onClick: () => A.openPanel('task', t.id), onDrop })}>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <StatusCheck status={t.status} onToggle={() => A.cycleStatus(t.id)} />
        <div className="tcard-title grow">{t.title}</div>
        {t.priority !== 'normal' && <span className={'pill ' + (t.priority === 'urgent' ? 'danger' : 'warn')}>{PRIORITY[t.priority].label}</span>}
      </div>
      <div className="row small muted" style={{ gap: 6 }}><span className="dot" />{projectIdsOf(i, t.id).map((p) => projectLabel(i, p)).join(' + ') || 'Sans projet'}</div>
      <div className="row small">
        <Avatars people={ppl} />
        <span className="spacer" />
        {next && <span className="muted">{fmtDay(new Date(next.starts_at))} {fmtTime(new Date(next.starts_at))}</span>}
        {t.due_date && <span className={'pill ' + (isOverdue(t) ? 'danger' : '')}><Icon name="flag" size={11} />{relDay(t.due_date)}</span>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
export function ListView({ i, me, scope }) {
  const [showDone, setShowDone] = useState(false);
  const tk = ymd(today()); const weekEnd = ymd(addDays(startOfWeek(today()), 6));
  const nextSlot = (t) => blocksOf(i, t.id).map((b) => ymd(new Date(b.starts_at))).find((d) => d >= tk);
  const when = (t) => { const d = [t.due_date, nextSlot(t)].filter(Boolean).sort()[0]; return d; };
  const groups = [
    ['En retard', (t) => isOverdue(t)],
    ["Aujourd'hui", (t) => !isOverdue(t) && when(t) === tk],
    ['Cette semaine', (t) => !isOverdue(t) && when(t) > tk && when(t) <= weekEnd],
    ['Plus tard', (t) => !isOverdue(t) && when(t) > weekEnd],
    ['Sans date', (t) => !when(t)],
  ];
  const open = scope.filter(isOpen);
  const done = scope.filter((t) => t.status === 'done').sort((a, b) => (b.done_at || '').localeCompare(a.done_at || '')).slice(0, 30);
  return (
    <div className="cal-body" style={{ padding: 16, background: 'var(--bg)' }}>
      <div style={{ maxWidth: 980, margin: '0 auto' }} className="col">
        {groups.map(([label, fn]) => {
          const items = open.filter(fn).sort((a, b) => (when(a) || '9').localeCompare(when(b) || '9'));
          if (!items.length) return null;
          return (
            <section key={label} className="card" style={{ overflow: 'hidden' }}>
              <div className="row" style={{ padding: '10px 12px', borderBottom: '1px solid var(--line)' }}><h3>{label}</h3><span className="pill">{items.length}</span></div>
              {items.map((t) => <TaskRow key={t.id} i={i} t={t} />)}
            </section>
          );
        })}
        {open.length === 0 && <Empty icon="check">Aucune tâche ouverte. Bravo.</Empty>}
        <button className="btn ghost" onClick={() => setShowDone(!showDone)} style={{ alignSelf: 'flex-start' }}>{showDone ? 'Masquer' : 'Afficher'} les tâches terminées ({done.length})</button>
        {showDone && <section className="card" style={{ overflow: 'hidden' }}>{done.map((t) => <TaskRow key={t.id} i={i} t={t} />)}</section>}
      </div>
    </div>
  );
}

export function TaskRow({ i, t, hideProject }) {
  const ppl = peopleOf(i, t.id).map((p) => i.profile.get(p));
  const next = blocksOf(i, t.id).find((b) => new Date(b.ends_at) > new Date());
  return (
    <div className={'trow' + (t.status === 'done' ? ' done' : '')} style={{ '--c': taskColor(i, t.id) }}>
      <StatusCheck status={t.status} onToggle={() => A.cycleStatus(t.id)} />
      <div className="grow">
        <button className="t" onClick={() => A.openPanel('task', t.id)}>{t.title}</button>
        {!hideProject && <div className="small muted row" style={{ gap: 6 }}><span className="dot" />{projectIdsOf(i, t.id).map((p) => projectLabel(i, p)).join(' + ') || 'Sans projet'}{t.space === 'personal' && <> · <Icon name="lock" size={11} /> perso</>}</div>}
      </div>
      {t.status !== 'todo' && t.status !== 'done' && <StatusPill status={t.status} />}
      {next && <span className="small muted" style={{ whiteSpace: 'nowrap' }}>{fmtDay(new Date(next.starts_at))} · {fmtTime(new Date(next.starts_at))}</span>}
      {t.due_date && <span className={'pill ' + (isOverdue(t) ? 'danger' : '')}><Icon name="flag" size={11} />{fmtDateShort(t.due_date)}</span>}
      <Avatars people={ppl} max={3} />
    </div>
  );
}

// ---------------------------------------------------------------------------
function QuickCreate({ i, me, q, prefs, onClose }) {
  const [title, setTitle] = useState('');
  const [project, setProject] = useState('');
  const [space, setSpace] = useState(prefs.space === 'personal' ? 'personal' : 'agency');
  useEscape(onClose);
  const projects = i.projects.filter((p) => p.status === 'active' && (me.role === 'admin' || p.space === 'agency'));
  const day = parseYmd(q.date);
  const person = q.person || (prefs.person === 'all' || prefs.person === 'me' ? me.id : prefs.person);
  const create = (open) => {
    const p = project ? i.project.get(project) : null;
    const id = A.createTask({ title: title.trim() || 'Nouvelle tâche', space: p ? p.space : space, projectIds: project ? [project] : [], people: [person], start: atMinutes(day, q.a), end: atMinutes(day, q.b), label: `Tâche créée · ${fmtDay(day)} ${fmtMin(q.a)}` });
    onClose(); if (open) A.openPanel('task', id);
  };
  const left = Math.min(Math.max(12, q.x - 160), window.innerWidth - 332);
  const top = Math.min(q.y + 10, window.innerHeight - 300);
  return (
    <>
      <div style={{ position: 'fixed', inset: 0, zIndex: 79 }} onPointerDown={onClose} />
      <div className="popover" style={{ left, top }} role="dialog" aria-label="Nouvelle tâche">
        <div className="small muted"><Icon name="clock" size={13} /> {fmtDay(day)} · {fmtMin(q.a)}–{fmtMin(q.b)}{q.person ? ' · ' + i.profile.get(q.person)?.full_name : ''}</div>
        <input autoFocus className="input" placeholder="Titre de la tâche" value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && create(false)} aria-label="Titre" />
        <select className="select" value={project} onChange={(e) => setProject(e.target.value)} aria-label="Projet">
          <option value="">Sans projet</option>
          {groupProjects(i, projects).map(([g, ps]) => <optgroup key={g} label={g}>{ps.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>)}
        </select>
        {me.role === 'admin' && !project && (
          <div className="seg" style={{ alignSelf: 'flex-start' }}>
            <button className={space === 'agency' ? 'on' : ''} onClick={() => setSpace('agency')}>Agence</button>
            <button className={space === 'personal' ? 'on' : ''} onClick={() => setSpace('personal')}>Perso</button>
          </div>
        )}
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button className="btn sm ghost" onClick={() => create(true)}>Plus d'options</button>
          <button className="btn sm primary" onClick={() => create(false)}>Créer</button>
        </div>
      </div>
    </>
  );
}

export function groupProjects(i, projects) {
  const m = new Map();
  projects.forEach((p) => { const g = p.space === 'personal' ? 'Perso' : (i.client.get(p.client_id)?.name || 'Sans client'); if (!m.has(g)) m.set(g, []); m.get(g).push(p); });
  return [...m.entries()].sort((a, b) => (a[0] === 'Perso') - (b[0] === 'Perso') || a[0].localeCompare(b[0]));
}
