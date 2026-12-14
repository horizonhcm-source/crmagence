import { useMemo, useState } from 'react';
import { useStore } from '../lib/store.js';
import { idx, peopleOf, projectIdsOf, projectLabel, clientOfProject, isOverdue, isOpen, visibleTasks, visibleProjects } from '../lib/select.js';
import { STATUS } from '../lib/constants.js';
import { addDays, addMonths, startOfWeek, startOfMonth, today, ymd, parseYmd, fmtDateShort, fmtDur } from '../lib/dates.js';
import { Icon, Avatar, StatusPill, Empty } from '../components/ui.jsx';
import * as A from '../lib/actions.js';

const PERIODS = [
  { id: 'week', label: 'Cette semaine' }, { id: 'lastweek', label: 'Semaine dernière' },
  { id: 'month', label: 'Ce mois' }, { id: 'lastmonth', label: 'Mois dernier' }, { id: 'custom', label: 'Période libre' },
];
function range(p, from, to) {
  const t = today();
  if (p === 'week') return [startOfWeek(t), addDays(startOfWeek(t), 7)];
  if (p === 'lastweek') return [addDays(startOfWeek(t), -7), startOfWeek(t)];
  if (p === 'month') return [startOfMonth(t), addMonths(startOfMonth(t), 1)];
  if (p === 'lastmonth') return [addMonths(startOfMonth(t), -1), startOfMonth(t)];
  return [parseYmd(from), addDays(parseYmd(to), 1)];
}

/** Compte rendu : ce qui a été fait, planifié et livré sur une période, filtrable par personne, client ou projet. */
export default function Reports() {
  const me = useStore((s) => s.me);
  const data = useStore((s) => s.data);
  const i = idx(data);
  const isAdmin = me.role === 'admin';
  const [period, setPeriod] = useState('week');
  const [from, setFrom] = useState(ymd(addDays(today(), -30)));
  const [to, setTo] = useState(ymd(today()));
  const [person, setPerson] = useState(isAdmin ? 'all' : me.id);
  const [client, setClient] = useState('all');
  const [project, setProject] = useState('all');
  const [space, setSpace] = useState('agency');
  const [s, e] = range(period, from, to);

  const r = useMemo(() => {
    const inScope = (t) => {
      if (person !== 'all' && !peopleOf(i, t.id).includes(person)) return false;
      const pids = projectIdsOf(i, t.id);
      if (project !== 'all' && !pids.includes(project)) return false;
      if (client !== 'all' && !pids.some((p) => i.project.get(p)?.client_id === client)) return false;
      return true;
    };
    const tasks = visibleTasks(i, me, isAdmin ? space : 'agency').filter(inScope);
    const inP = (iso) => iso && new Date(iso) >= s && new Date(iso) < e;
    const done = tasks.filter((t) => t.status === 'done' && inP(t.done_at || t.updated_at));
    const planned = new Map();
    let plannedMin = 0;
    tasks.forEach((t) => (i.blocksByTask.get(t.id) || []).forEach((b) => {
      if (!inP(b.starts_at)) return;
      const m = (new Date(b.ends_at) - new Date(b.starts_at)) / 60000;
      plannedMin += m;
      planned.set(t.id, (planned.get(t.id) || 0) + m);
    }));
    const touched = tasks.filter((t) => planned.has(t.id) || done.includes(t) || (t.due_date && inP(parseYmd(t.due_date).toISOString())));
    const open = tasks.filter(isOpen);
    const overdue = open.filter(isOverdue);
    const dueInP = tasks.filter((t) => t.due_date && inP(parseYmd(t.due_date).toISOString()));
    const onTime = dueInP.filter((t) => t.status === 'done' && (!t.done_at || ymd(new Date(t.done_at)) <= t.due_date)).length;
    const pidOk = (pid) => (project === 'all' || pid === project) && (client === 'all' || i.project.get(pid)?.client_id === client) && (isAdmin || i.project.get(pid)?.space === 'agency');
    const delivs = i.deliverables.filter((d) => pidOk(d.project_id));
    const approved = delivs.filter((d) => d.status === 'approved' && inP(d.approved_at));
    const waiting = delivs.filter((d) => d.status === 'sent');
    const delays = approved.filter((d) => d.sent_at).map((d) => (new Date(d.approved_at) - new Date(d.sent_at)) / 86400000);
    const avgDelay = delays.length ? delays.reduce((a, b) => a + b, 0) / delays.length : null;

    const byPerson = i.staff.map((p) => {
      const mine = tasks.filter((t) => peopleOf(i, t.id).includes(p.id));
      const mins = mine.reduce((a, t) => a + (planned.get(t.id) || 0), 0);
      return { p, done: done.filter((t) => peopleOf(i, t.id).includes(p.id)).length, mins, cap: (p.capacity_hours || 40) * 60 * Math.max(1, Math.round((e - s) / (7 * 86400000))) };
    }).filter((x) => person === 'all' || x.p.id === person);
    const byClient = new Map();
    tasks.forEach((t) => {
      const m = planned.get(t.id) || 0; if (!m) return;
      const pid = projectIdsOf(i, t.id)[0];
      const c = pid ? clientOfProject(i, pid) : null;
      const key = c ? c.id : (t.space === 'personal' ? '_perso' : '_interne');
      const label = c ? c.name : (t.space === 'personal' ? 'Perso' : 'Interne / sans client');
      const color = c ? c.color : '#7A8194';
      const o = byClient.get(key) || { label, color, mins: 0 }; o.mins += m; byClient.set(key, o);
    });
    return { tasks, done, plannedMin, touched, open, overdue, dueInP, onTime, approved, waiting, avgDelay, byPerson, byClient: [...byClient.values()].sort((a, b) => b.mins - a.mins), planned };
  }, [data, me, period, from, to, person, client, project, space]);

  const exportCsv = () => {
    const rows = [['Tâche', 'Statut', 'Projets', 'Personnes', 'Échéance', 'Temps planifié (h)', 'Terminée le']];
    r.touched.forEach((t) => rows.push([t.title, STATUS[t.status]?.label, projectIdsOf(i, t.id).map((p) => projectLabel(i, p)).join(' + '),
      peopleOf(i, t.id).map((p) => i.profile.get(p)?.full_name).join(', '), t.due_date || '', ((r.planned.get(t.id) || 0) / 60).toFixed(2).replace('.', ','), t.done_at ? ymd(new Date(t.done_at)) : '']));
    const csv = '﻿' + rows.map((row) => row.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(';')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `compte-rendu-${ymd(s)}.csv`; a.click();
  };

  const maxP = Math.max(1, ...r.byPerson.map((x) => Math.max(x.mins, x.cap)));
  const maxC = Math.max(1, ...r.byClient.map((x) => x.mins));
  const rate = r.dueInP.length ? Math.round((r.onTime / r.dueInP.length) * 100) : null;
  const projects = visibleProjects(i, me).filter((p) => client === 'all' || p.client_id === client);

  return (
    <div className="page-inner">
      <div className="page-head">
        <div className="grow"><h1>Compte rendu</h1><p>Du {fmtDateShort(s)} au {fmtDateShort(addDays(e, -1))}{person !== 'all' ? ' · ' + i.profile.get(person)?.full_name : ''}</p></div>
        <button className="btn" onClick={() => window.print()}><Icon name="download" size={16} />Imprimer / PDF</button>
        <button className="btn" onClick={exportCsv}><Icon name="download" size={16} />Export CSV</button>
      </div>
      <div className="row wrap no-print" style={{ gap: 8, marginBottom: 16 }}>
        <div className="seg">{PERIODS.map((p) => <button key={p.id} className={period === p.id ? 'on' : ''} onClick={() => setPeriod(p.id)}>{p.label}</button>)}</div>
        {period === 'custom' && <><input type="date" className="input sm" value={from} onChange={(ev) => setFrom(ev.target.value)} aria-label="Du" /><input type="date" className="input sm" value={to} onChange={(ev) => setTo(ev.target.value)} aria-label="Au" /></>}
        {isAdmin && <select className="select sm" value={person} onChange={(ev) => setPerson(ev.target.value)} aria-label="Personne"><option value="all">Toute l'équipe</option>{i.staff.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}</select>}
        <select className="select sm" value={client} onChange={(ev) => { setClient(ev.target.value); setProject('all'); }} aria-label="Client"><option value="all">Tous les clients</option>{i.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <select className="select sm" value={project} onChange={(ev) => setProject(ev.target.value)} aria-label="Projet"><option value="all">Tous les projets</option>{projects.map((p) => <option key={p.id} value={p.id}>{projectLabel(i, p.id)}</option>)}</select>
        {isAdmin && <div className="seg">{[['agency', 'Agence'], ['personal', 'Perso'], ['all', 'Tout']].map(([k, l]) => <button key={k} className={space === k ? 'on' : ''} onClick={() => setSpace(k)}>{l}</button>)}</div>}
      </div>

      <div className="stats" style={{ marginBottom: 16 }}>
        <Stat v={r.done.length} l="Tâches terminées" tone="ok" />
        <Stat v={fmtDur(Math.round(r.plannedMin))} l="Temps planifié" />
        <Stat v={r.open.length} l="Tâches ouvertes" />
        <Stat v={r.overdue.length} l="En retard aujourd'hui" tone={r.overdue.length ? 'danger' : ''} />
        <Stat v={rate === null ? '–' : rate + ' %'} l="Échéances tenues" />
        <Stat v={r.approved.length} l="Réalisations validées" tone="ok" />
        <Stat v={r.waiting.length} l="En attente du client" tone={r.waiting.length ? 'info' : ''} />
        <Stat v={r.avgDelay === null ? '–' : r.avgDelay.toFixed(1).replace('.', ',') + ' j'} l="Délai moyen de validation" />
      </div>

      <div className="grid2" style={{ marginBottom: 16, alignItems: 'start' }}>
        <div className="card card-pad">
          <h3 style={{ marginBottom: 12 }}>Charge par personne</h3>
          <div className="chart-bars">
            {r.byPerson.map(({ p, mins, cap, done }) => (
              <div key={p.id} className="hbar">
                <span className="row ellipsis" style={{ gap: 6 }}><Avatar p={p} />{p.full_name}</span>
                <span className="track" title={`Capacité ${fmtDur(cap)}`}><i style={{ width: `${(mins / maxP) * 100}%`, background: mins > cap ? 'var(--danger)' : p.color }} /></span>
                <span className="small tnum" style={{ textAlign: 'right' }}>{fmtDur(Math.round(mins))}<br /><span className="muted">{done} finies</span></span>
              </div>
            ))}
          </div>
        </div>
        <div className="card card-pad">
          <h3 style={{ marginBottom: 12 }}>Temps par client</h3>
          {r.byClient.length === 0 && <div className="small muted">Aucun créneau sur la période.</div>}
          <div className="chart-bars">
            {r.byClient.map((c) => (
              <div key={c.label} className="hbar">
                <span className="ellipsis">{c.label}</span>
                <span className="track"><i style={{ width: `${(c.mins / maxC) * 100}%`, background: c.color }} /></span>
                <span className="small tnum" style={{ textAlign: 'right' }}>{fmtDur(Math.round(c.mins))}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-pad row"><h3 className="grow">Détail ({r.touched.length} tâches touchées sur la période)</h3></div>
        {r.touched.length === 0 ? <Empty icon="chart">Rien sur cette période avec ces filtres.</Empty> : (
          <div className="scroll-x">
            <table className="table">
              <thead><tr><th>Tâche</th><th>Statut</th><th>Projet</th><th>Personnes</th><th>Échéance</th><th style={{ textAlign: 'right' }}>Planifié</th></tr></thead>
              <tbody>
                {r.touched.sort((a, b) => (a.status === 'done') - (b.status === 'done') || (a.due_date || '9').localeCompare(b.due_date || '9')).map((t) => (
                  <tr key={t.id} onClick={() => A.openPanel('task', t.id)} style={{ cursor: 'pointer' }}>
                    <td style={{ fontWeight: 600 }}>{t.title}</td>
                    <td><StatusPill status={t.status} /></td>
                    <td className="small">{projectIdsOf(i, t.id).map((p) => projectLabel(i, p)).join(' + ') || <span className="muted">–</span>}</td>
                    <td><span className="avatars">{peopleOf(i, t.id).map((p) => <Avatar key={p} p={i.profile.get(p)} />)}</span></td>
                    <td className={'small' + (isOverdue(t) ? ' danger-text' : '')}>{t.due_date ? fmtDateShort(t.due_date) : '–'}</td>
                    <td className="small tnum" style={{ textAlign: 'right' }}>{r.planned.get(t.id) ? fmtDur(Math.round(r.planned.get(t.id))) : '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function Stat({ v, l, tone }) {
  return <div className={'card stat' + (tone ? ' ' + tone : '')}><div className="v">{v}</div><div className="l">{l}</div></div>;
}
