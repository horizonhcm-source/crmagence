import { useStore } from '../lib/store.js';
import { idx, visibleTasks, peopleOf, blocksOf, taskColor, projectIdsOf, projectLabel, isOverdue, isOpen } from '../lib/select.js';
import { addDays, fmtDayLong, fmtTime, isoWeekStart, startOfWeek, today, ymd } from '../lib/dates.js';
import { Icon, LazyInput, StatusCheck, Empty, go } from '../components/ui.jsx';
import { TaskRow } from './Planning.jsx';
import { DELIV } from '../lib/constants.js';
import * as A from '../lib/actions.js';

export default function Today() {
  const me = useStore((s) => s.me);
  const data = useStore((s) => s.data);
  const i = idx(data);
  const mine = visibleTasks(i, me).filter((t) => peopleOf(i, t.id).includes(me.id));
  const tk = ymd(today()); const now = new Date();
  const agenda = i.blocks.filter((b) => ymd(new Date(b.starts_at)) === tk && mine.some((t) => t.id === b.task_id)).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const overdue = mine.filter(isOverdue);
  const unplanned = mine.filter((t) => isOpen(t) && !blocksOf(i, t.id).length && !isOverdue(t)).slice(0, 8);
  const ws = startOfWeek(today()); const we = addDays(ws, 7);
  const weekBlocks = i.blocks.filter((b) => { const s = new Date(b.starts_at); return s >= ws && s < we && mine.some((t) => t.id === b.task_id); });
  const weekHours = weekBlocks.reduce((a, b) => a + (new Date(b.ends_at) - new Date(b.starts_at)) / 3600000, 0);
  const doneWeek = mine.filter((t) => t.status === 'done' && t.done_at && new Date(t.done_at) >= ws).length;
  const isAdmin = me.role === 'admin';
  const toSend = i.deliverables.filter((d) => ['draft', 'internal_review'].includes(d.status));
  const changes = i.deliverables.filter((d) => d.status === 'changes');
  const waiting = i.deliverables.filter((d) => d.status === 'sent');
  const note = data.week_notes.find((n) => n.profile_id === me.id && n.week_start === isoWeekStart(today()));
  const hour = now.getHours();
  const hello = hour < 12 ? 'Bonjour' : hour < 18 ? 'Bon après-midi' : 'Bonsoir';

  return (
    <div className="page-inner">
      <div className="page-head">
        <div className="grow">
          <div className="muted">{fmtDayLong(today()).replace(/^./, (c) => c.toUpperCase())}</div>
          <h1 className="greet">{hello} {me.full_name.split(' ')[0]}</h1>
        </div>
        <a className="btn" href="#/planning"><Icon name="calendar" size={16} />Ouvrir le planning</a>
      </div>
      <div className="stats" style={{ marginBottom: 18 }}>
        <div className="card stat"><div className="l">Aujourd'hui</div><div className="v">{agenda.length}</div><div className="small muted">créneaux</div></div>
        <div className="card stat"><div className="l">Cette semaine</div><div className="v">{Math.round(weekHours * 10) / 10} h</div><div className="small muted">planifiées sur {me.capacity_hours || 40} h</div></div>
        <div className="card stat"><div className="l">Terminées cette semaine</div><div className="v">{doneWeek}</div></div>
        <div className="card stat"><div className="l">En retard</div><div className="v" style={{ color: overdue.length ? 'var(--danger)' : undefined }}>{overdue.length}</div></div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(420px, 100%), 1fr))', gap: 16, alignItems: 'start' }}>
        <section className="card card-pad">
          <div className="row" style={{ marginBottom: 6 }}><h2 className="grow">Mon agenda du jour</h2><span className="small muted">{agenda.length} créneaux</span></div>
          {agenda.length === 0 && <Empty icon="today">Rien de planifié aujourd'hui. Glisse des tâches sur le planning.</Empty>}
          <div className="timeline">
            {agenda.map((b) => {
              const t = i.task.get(b.task_id); const s = new Date(b.starts_at); const e = new Date(b.ends_at);
              const live = s <= now && now < e; const past = e <= now;
              return (
                <div key={b.id} className="tl-item" style={{ '--c': taskColor(i, t.id), opacity: past && t.status !== 'done' ? 0.75 : 1 }}>
                  <div className="tl-time">{fmtTime(s)}–{fmtTime(e)}{live && <div><span className="pill accent">Maintenant</span></div>}</div>
                  <StatusCheck status={t.status} onToggle={() => A.cycleStatus(t.id)} />
                  <div className="grow">
                    <button className="t" style={{ border: 0, background: 'none', padding: 0, fontWeight: 650, textAlign: 'left', textDecoration: t.status === 'done' ? 'line-through' : 'none' }} onClick={() => A.openPanel('task', t.id)}>{t.title}</button>
                    <div className="small muted row" style={{ gap: 6 }}><span className="dot" />{projectIdsOf(i, t.id).map((p) => projectLabel(i, p)).join(' + ') || 'Sans projet'}{t.space === 'personal' && ' · perso'}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
        <div className="col" style={{ gap: 16 }}>
          {isAdmin && (toSend.length + changes.length + waiting.length > 0) && (
            <section className="card card-pad col">
              <div className="row"><h2 className="grow">Réalisations</h2><a href="#/deliverables" className="btn sm ghost">Tout voir</a></div>
              {[['À envoyer au client', toSend, 'accent'], ['Modifications demandées', changes, 'danger'], ['En attente du client', waiting, 'info']].map(([l, list, tone]) => list.length > 0 && (
                <div key={l} className="col" style={{ gap: 4 }}>
                  <div className="row small"><span className={'pill ' + tone}>{list.length}</span><b>{l}</b></div>
                  {list.slice(0, 3).map((d) => <button key={d.id} className="btn sm ghost" style={{ justifyContent: 'flex-start', whiteSpace: 'normal', height: 'auto', minHeight: 30, padding: '5px 10px', textAlign: 'left', display: 'block' }} onClick={() => A.openPanel('deliverable', d.id)}>{d.title}<span className="muted small"> · {projectLabel(i, d.project_id)} · {DELIV[d.status].label}</span></button>)}
                </div>
              ))}
            </section>
          )}
          {overdue.length > 0 && <section className="card" style={{ overflow: 'hidden' }}><div style={{ padding: '12px 14px' }}><h2 style={{ color: 'var(--danger)' }}>En retard</h2></div>{overdue.map((t) => <TaskRow key={t.id} i={i} t={t} />)}</section>}
          <section className="card" style={{ overflow: 'hidden' }}>
            <div className="row" style={{ padding: '12px 14px' }}><h2 className="grow">À planifier</h2><a className="btn sm ghost" href="#/planning">Planifier</a></div>
            {unplanned.length === 0 ? <div style={{ padding: '0 14px 14px' }} className="small muted">Tout est planifié.</div> : unplanned.map((t) => <TaskRow key={t.id} i={i} t={t} />)}
          </section>
          <section className="card card-pad col">
            <label className="label" htmlFor="wnote"><Icon name="note" size={14} /> Note de la semaine</label>
            <LazyInput id="wnote" multiline rows={4} value={note?.body || ''} placeholder="Priorités, rappels…" onCommit={(v) => A.saveWeekNote(isoWeekStart(today()), v)} />
            <span className="small muted">Enregistrée automatiquement, visible par toi seul.</span>
          </section>
        </div>
      </div>
    </div>
  );
}
