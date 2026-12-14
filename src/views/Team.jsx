import { useState } from 'react';
import { useStore } from '../lib/store.js';
import { idx, peopleOf, taskColor, projectIdsOf, projectLabel, canEditTask, isOverdue, isOpen } from '../lib/select.js';
import { addDays, startOfWeek, ymd, parseYmd, today, fmtDay, fmtTime, fmtDur, atMinutes, minutesOf, DAYS_SHORT, fmtDateShort } from '../lib/dates.js';
import { beginDrag } from '../lib/drag.jsx';
import { Icon, Avatar, Bar } from '../components/ui.jsx';
import * as A from '../lib/actions.js';

/** Charge de l'équipe : une ligne par personne, une colonne par jour. On glisse un créneau pour le déplacer ou le confier. */
export default function Team() {
  const me = useStore((s) => s.me);
  const data = useStore((s) => s.data);
  const i = idx(data);
  const [anchor, setAnchor] = useState(() => ymd(startOfWeek(today())));
  const [weekend, setWeekend] = useState(false);
  const start = parseYmd(anchor);
  const days = Array.from({ length: weekend ? 7 : 5 }, (_, k) => addDays(start, k));
  const end = addDays(start, 7);
  const isAdmin = me.role === 'admin';

  // Créneaux de la semaine, par personne et par jour (les tâches perso ne sont visibles que d'Adil)
  const cell = new Map();
  const load = new Map();
  i.blocks.forEach((b) => {
    const t = i.task.get(b.task_id); if (!t || t.deleted_at || t.status === 'cancelled') return;
    if (t.space === 'personal' && !isAdmin) return;
    const s = new Date(b.starts_at); const e = new Date(b.ends_at);
    if (s < start || s >= end) return;
    const who = b.profile_id ? [b.profile_id] : peopleOf(i, t.id);
    who.forEach((p) => {
      const k = p + '|' + ymd(s);
      if (!cell.has(k)) cell.set(k, []);
      cell.get(k).push({ b, t, s, e });
      load.set(p, (load.get(p) || 0) + (e - s) / 60000);
    });
  });
  cell.forEach((list) => list.sort((a, b) => a.s - b.s));

  const onDrop = (target, pl) => {
    if (target.type !== 'teamcell') return;
    const t = i.task.get(pl.taskId); if (!t) return;
    if (!canEditTask(i, me, t)) { A.openPanel('task', t.id); return; }
    const b = i.blocks.find((x) => x.id === pl.blockId); if (!b) return;
    const s = new Date(b.starts_at); const e = new Date(b.ends_at);
    const ns = atMinutes(parseYmd(target.date), minutesOf(s)); const ne = new Date(ns.getTime() + (e - s));
    const moveOp = A.blockMoveOp(b.id, ns, ne);
    const to = target.person;
    if (to !== pl.fromPerson) A.reassign(t.id, pl.fromPerson, to, [moveOp], `${fmtDay(ns)} · confiée à ${i.profile.get(to)?.full_name}`);
    else A.moveBlock(b.id, ns, ne, `Déplacée au ${fmtDay(ns)}`);
  };

  const unplanned = (pid) => i.tasks.filter((t) => isOpen(t) && (t.space === 'agency' || isAdmin) && peopleOf(i, t.id).includes(pid) && !(i.blocksByTask.get(t.id) || []).length);
  const cols = `200px repeat(${days.length}, minmax(130px, 1fr))`;
  const todayKey = ymd(today());

  return (
    <div className="page-inner wide">
      <div className="page-head">
        <div className="grow"><h1>Équipe</h1><p>Qui fait quoi cette semaine. Glisse un créneau vers une autre personne ou un autre jour : la tâche est déplacée et confiée en un geste.</p></div>
        <div className="seg">
          <button onClick={() => setAnchor(ymd(addDays(start, -7)))} aria-label="Semaine précédente"><Icon name="left" size={16} /></button>
          <button onClick={() => setAnchor(ymd(startOfWeek(today())))}>Cette semaine</button>
          <button onClick={() => setAnchor(ymd(addDays(start, 7)))} aria-label="Semaine suivante"><Icon name="right" size={16} /></button>
        </div>
        <button className={'btn sm' + (weekend ? ' on' : '')} onClick={() => setWeekend(!weekend)}>{weekend ? 'Sans' : 'Avec'} le week-end</button>
      </div>
      <div className="small muted" style={{ marginBottom: 10 }}>Semaine du {fmtDateShort(start)} au {fmtDateShort(addDays(start, 6))}</div>
      <div className="scroll-x">
        <div className="team" style={{ gridTemplateColumns: cols, minWidth: 200 + days.length * 130 }}>
          <div className="team-cell team-h" style={{ borderLeft: 0 }}>Personne</div>
          {days.map((d) => <div key={ymd(d)} className={'team-cell team-h' + (ymd(d) === todayKey ? ' today' : '')}>{DAYS_SHORT[(d.getDay() + 6) % 7]} {d.getDate()}</div>)}
          {i.staff.map((p) => {
            const hours = (load.get(p.id) || 0) / 60;
            const cap = p.capacity_hours || 40;
            const pct = Math.round((hours / cap) * 100);
            const un = unplanned(p.id);
            const late = un.filter(isOverdue).length;
            return [
              <div key={p.id} className="team-p">
                <div className="row"><Avatar p={p} /><b className="grow ellipsis">{p.full_name}</b></div>
                <Bar pct={pct} accent={pct > 100} />
                <div className="small muted">{fmtDur(Math.round(hours * 60))} planifiées sur {cap} h{pct > 100 ? ' · surchargé' : ''}</div>
                {un.length > 0 && <div className="small"><span className={'pill' + (late ? ' danger' : '')}>{un.length} à planifier{late ? ` · ${late} en retard` : ''}</span></div>}
              </div>,
              ...days.map((d) => {
                const k = p.id + '|' + ymd(d);
                const list = cell.get(k) || [];
                const mins = list.reduce((a, x) => a + (x.e - x.s) / 60000, 0);
                return (
                  <div key={k} className={'team-cell' + (ymd(d) === todayKey ? ' today' : '')} data-drop="teamcell" data-date={ymd(d)} data-person={p.id}>
                    {list.map(({ b, t, s, e }) => (
                      <div key={b.id + p.id} className={'mchip' + (t.status === 'done' ? ' done' : '') + (t.space === 'personal' ? ' perso' : '')} style={{ '--c': taskColor(i, t.id) }}
                        title={`${t.title} · ${projectIdsOf(i, t.id).map((x) => projectLabel(i, x)).join(' + ')}`}
                        onPointerDown={(ev) => beginDrag(ev, { kind: 'block', blockId: b.id, taskId: t.id, fromPerson: p.id }, { label: t.title, onClick: () => A.openPanel('task', t.id), onDrop })}>
                        <span className="tnum">{fmtTime(s)}</span> <span className="ellipsis">{t.title}</span>
                      </div>
                    ))}
                    {mins > 0 && <div className="small muted" style={{ marginTop: 'auto' }}>{fmtDur(Math.round(mins))}</div>}
                  </div>
                );
              }),
            ];
          })}
        </div>
      </div>
    </div>
  );
}
