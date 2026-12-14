import { useState } from 'react';
import { useStore } from '../lib/store.js';
import { idx, peopleOf, projectIdsOf, blocksOf, projectLabel, canEditTask, taskColor } from '../lib/select.js';
import { STATUSES, PRIORITIES, TASK_TYPES, RECURRENCES, DELIV } from '../lib/constants.js';
import { atMinutes, fmtDay, fmtTime, minutesOf, parseYmd, ymd, today, fmtDateShort } from '../lib/dates.js';
import * as A from '../lib/actions.js';
import { Icon, LazyInput, Toggle, Avatar, useEscape , DriveLink } from './ui.jsx';
import { groupProjects } from '../views/Planning.jsx';
import { Comments } from './Comments.jsx';

export default function TaskPanel({ id }) {
  const me = useStore((s) => s.me);
  const data = useStore((s) => s.data);
  const i = idx(data);
  const t = i.task.get(id);
  useEscape(A.closePanel);
  if (!t || t.deleted_at) return null;
  const edit = canEditTask(i, me, t);
  const pids = projectIdsOf(i, t.id);
  const ppl = peopleOf(i, t.id);
  const blocks = blocksOf(i, t.id);
  const otherProjects = i.projects.filter((p) => !pids.includes(p.id) && p.status !== 'cancelled' && (me.role === 'admin' || p.space === 'agency'));
  const delivs = i.deliverables.filter((d) => d.task_id === t.id);
  const up = (patch, label) => A.updateTask(t.id, patch, label);

  return (
    <aside className="drawer" aria-label="Détails de la tâche" style={{ '--c': taskColor(i, t.id) }}>
      <div className="drawer-head">
        <span className="dot" />
        <span className="small muted grow ellipsis">{pids.map((p) => projectLabel(i, p)).join(' + ') || 'Sans projet'}</span>
        {edit && <button className="btn sm ghost icon" title="Dupliquer" aria-label="Dupliquer" onClick={() => { const nid = A.duplicateTask(t.id); if (nid) A.openPanel('task', nid); }}><Icon name="copy" size={16} /></button>}
        {edit && <button className="btn sm ghost icon" title="Mettre à la corbeille" aria-label="Mettre à la corbeille" onClick={() => { A.trashTask(t.id); A.closePanel(); }}><Icon name="trash" size={16} /></button>}
        <button className="btn sm ghost icon" onClick={A.closePanel} aria-label="Fermer"><Icon name="x" /></button>
      </div>
      <div className="drawer-body">
        <div>
          <LazyInput className="title-input" value={t.title} onCommit={(v) => up({ title: v || 'Sans titre' }, 'Titre modifié')} aria-label="Titre" disabled={!edit} />
          {!edit && <div className="small muted"><Icon name="lock" size={12} /> Lecture seule : tu n'es pas sur ce projet.</div>}
        </div>

        <div className="field">
          <span className="label">Statut</span>
          <div className="row wrap" style={{ gap: 6 }}>
            {STATUSES.map((s) => <button key={s.id} disabled={!edit} className={'btn sm' + (t.status === s.id ? ' primary' : '')} onClick={() => A.setStatus(t.id, s.id)}>{s.label}</button>)}
          </div>
        </div>

        {t.status === 'done' && t.space === 'agency' && (
          <div className="card card-pad row wrap" style={{ background: 'var(--accent-soft)', borderColor: '#FBD9D8' }}>
            <Icon name="star" />
            <div className="grow"><b>Transformer en réalisation</b><div className="small muted">Elle apparaîtra dans « Réalisations », prête à envoyer au client.</div></div>
            <button className="btn sm accent" onClick={() => A.createDeliverableFromTask(t.id)}>Créer la réalisation</button>
          </div>
        )}
        {delivs.length > 0 && (
          <div className="col" style={{ gap: 6 }}>
            {delivs.map((d) => <button key={d.id} className="btn sm" style={{ justifyContent: 'flex-start' }} onClick={() => A.openPanel('deliverable', d.id)}><Icon name="star" size={14} />{d.title} · v{d.version} · {DELIV[d.status].label}</button>)}
          </div>
        )}

        <div className="field">
          <span className="label">Projets liés <span className="muted">(une tâche peut appartenir à plusieurs projets)</span></span>
          <div className="row wrap" style={{ gap: 6 }}>
            {pids.map((p) => (
              <span key={p} className="chip"><span className="dot" style={{ '--c': i.client.get(i.project.get(p)?.client_id)?.color || '#7A8194' }} />{projectLabel(i, p)}
                {edit && <button onClick={() => A.unlinkProject(t.id, p)} aria-label="Retirer ce projet"><Icon name="x" size={12} /></button>}</span>
            ))}
            {pids.length === 0 && <span className="small muted">Aucun projet</span>}
          </div>
          {edit && (
            <select className="select" value="" onChange={(e) => { if (e.target.value) { const p = i.project.get(e.target.value); A.linkProject(t.id, e.target.value); if (p && p.space !== t.space && pids.length === 0) A.updateTask(t.id, { space: p.space }, 'Espace ajusté au projet', { quiet: true }); } }} aria-label="Lier un projet">
              <option value="">+ Lier un projet…</option>
              {groupProjects(i, otherProjects).map(([g, ps]) => <optgroup key={g} label={g}>{ps.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>)}
            </select>
          )}
        </div>

        <div className="field">
          <span className="label">Personnes</span>
          <div className="row wrap" style={{ gap: 6 }}>
            {i.staff.map((p) => {
              const on = ppl.includes(p.id);
              return <button key={p.id} disabled={!edit} className={'btn sm' + (on ? ' primary' : '')} onClick={() => A.toggleAssignee(t.id, p.id)}><Avatar p={p} />{p.full_name.split(' ')[0]}</button>;
            })}
          </div>
        </div>

        <BlocksEditor t={t} blocks={blocks} edit={edit} />

        <div className="grid2">
          <div className="field"><label htmlFor="tp-due">Échéance</label>
            <input id="tp-due" type="date" className="input" disabled={!edit} value={t.due_date || ''} onChange={(e) => up({ due_date: e.target.value || null }, e.target.value ? `Échéance : ${fmtDateShort(e.target.value)}` : 'Échéance retirée')} />
          </div>
          <div className="field"><label htmlFor="tp-prio">Priorité</label>
            <select id="tp-prio" className="select" disabled={!edit} value={t.priority} onChange={(e) => up({ priority: e.target.value }, 'Priorité modifiée')}>{PRIORITIES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select>
          </div>
          <div className="field"><label htmlFor="tp-type">Type</label>
            <select id="tp-type" className="select" disabled={!edit} value={t.task_type} onChange={(e) => up({ task_type: e.target.value }, 'Type modifié')}>{TASK_TYPES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select>
          </div>
          <div className="field"><label htmlFor="tp-rec">Répétition</label>
            <select id="tp-rec" className="select" disabled={!edit} value={t.recurrence} onChange={(e) => up({ recurrence: e.target.value }, 'Répétition modifiée')}>{RECURRENCES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select>
          </div>
          <div className="field"><label htmlFor="tp-est">Estimation (min)</label>
            <LazyInput id="tp-est" type="number" min="0" step="15" disabled={!edit} value={t.estimate_min ?? ''} onCommit={(v) => up({ estimate_min: v ? Number(v) : null }, 'Estimation modifiée')} />
          </div>
          {me.role === 'admin' && (
            <div className="field"><span className="label">Espace</span>
              <div className="seg">
                <button className={t.space === 'agency' ? 'on' : ''} onClick={() => up({ space: 'agency' }, 'Tâche passée en agence')}>Agence</button>
                <button className={t.space === 'personal' ? 'on' : ''} onClick={() => up({ space: 'personal', client_visible: false }, 'Tâche passée en perso (privée)')}>Perso</button>
              </div>
            </div>
          )}
        </div>

        <div className="field">
          <label htmlFor="tp-drive">Lien Google Drive</label>
          <div className="row">
            <LazyInput id="tp-drive" disabled={!edit} value={t.drive_url} placeholder="https://drive.google.com/…" onCommit={(v) => up({ drive_url: v.trim() }, 'Lien Drive enregistré')} />
            {t.drive_url && <DriveLink url={t.drive_url} label="Voir" title={t.title} />}
          </div>
        </div>

        <div className="field">
          <label htmlFor="tp-desc">Notes</label>
          <LazyInput id="tp-desc" multiline rows={4} disabled={!edit} value={t.description} placeholder="Brief, contexte, liens…" onCommit={(v) => up({ description: v }, 'Notes enregistrées')} />
        </div>

        {t.space === 'agency' && <Toggle checked={t.client_visible} onChange={(v) => edit && up({ client_visible: v }, v ? 'Visible par le client' : 'Cachée au client')} label="Visible dans le portail client" />}

        {me.role !== 'client' && <Comments target_type="task" target_id={t.id} allowClient={false} />}
        <div className="small muted">Créée le {fmtDateShort(t.created_at)}{t.created_by && i.profile.get(t.created_by) ? ` par ${i.profile.get(t.created_by).full_name}` : ''}{t.done_at ? ` · terminée le ${fmtDateShort(t.done_at)}` : ''}</div>
      </div>
    </aside>
  );
}

function BlocksEditor({ t, blocks, edit }) {
  const [adding, setAdding] = useState(false);
  const [d, setD] = useState(ymd(today()));
  const [s, setS] = useState('09:00');
  const [e, setE] = useState('10:00');
  const toMin = (hm) => { const [h, m] = hm.split(':').map(Number); return h * 60 + m; };
  const add = () => {
    const day = parseYmd(d); const a = toMin(s); const b = Math.max(toMin(e), a + 15);
    A.addBlock(t.id, atMinutes(day, a), atMinutes(day, b), `Créneau ajouté : ${fmtDay(day)} ${s}`);
    setAdding(false);
  };
  const hm = (date) => `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  return (
    <div className="field">
      <span className="label">Créneaux du planning</span>
      {blocks.length === 0 && <div className="small muted">À planifier : glisse la tâche sur le planning ou ajoute un créneau.</div>}
      {blocks.map((b) => {
        const st = new Date(b.starts_at); const en = new Date(b.ends_at);
        return (
          <div key={b.id} className="row wrap" style={{ gap: 6 }}>
            <input type="date" className="input" style={{ width: 150 }} disabled={!edit} value={ymd(st)} aria-label="Jour"
              onChange={(ev) => { if (!ev.target.value) return; const day = parseYmd(ev.target.value); const ns = atMinutes(day, minutesOf(st)); A.moveBlock(b.id, ns, new Date(ns.getTime() + (en - st)), `Déplacée au ${fmtDay(ns)}`); }} />
            <input type="time" className="input" style={{ width: 104 }} step="900" disabled={!edit} value={hm(st)} aria-label="Début"
              onChange={(ev) => { if (!ev.target.value) return; const ns = atMinutes(st, toMin(ev.target.value)); A.moveBlock(b.id, ns, new Date(ns.getTime() + (en - st)), `Début : ${ev.target.value}`); }} />
            <span className="muted">→</span>
            <input type="time" className="input" style={{ width: 104 }} step="900" disabled={!edit} value={hm(en)} aria-label="Fin"
              onChange={(ev) => { if (!ev.target.value) return; const ne = atMinutes(st, toMin(ev.target.value)); if (ne > st) A.moveBlock(b.id, st, ne, `Fin : ${ev.target.value}`); }} />
            {edit && <button className="btn sm ghost icon" onClick={() => A.removeBlock(b.id)} aria-label="Retirer ce créneau"><Icon name="x" size={14} /></button>}
          </div>
        );
      })}
      {edit && !adding && <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => setAdding(true)}><Icon name="plus" size={14} />Ajouter un créneau</button>}
      {adding && (
        <div className="row wrap" style={{ gap: 6 }}>
          <input type="date" className="input" style={{ width: 150 }} value={d} onChange={(ev) => setD(ev.target.value)} aria-label="Jour du créneau" />
          <input type="time" className="input" style={{ width: 104 }} step="900" value={s} onChange={(ev) => setS(ev.target.value)} aria-label="Début du créneau" />
          <input type="time" className="input" style={{ width: 104 }} step="900" value={e} onChange={(ev) => setE(ev.target.value)} aria-label="Fin du créneau" />
          <button className="btn sm primary" onClick={add}>Ajouter</button>
          <button className="btn sm ghost" onClick={() => setAdding(false)}>Annuler</button>
        </div>
      )}
    </div>
  );
}
