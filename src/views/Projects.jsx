import { useState } from 'react';
import { useStore } from '../lib/store.js';
import { idx, visibleProjects, projectProgress, projectIdsOf, peopleOf, isOpen, blocksOf } from '../lib/select.js';
import { PROJECT_STATUSES, PROJECT_STATUS, DELIV, PALETTE } from '../lib/constants.js';
import { fmtDateShort, fmtDay, fmtTime } from '../lib/dates.js';
import { Icon, Avatar, Avatars, Bar, Modal, Toggle, Empty, DriveLink, LazyInput, Swatches, go } from '../components/ui.jsx';
import { TaskRow } from './Planning.jsx';
import { Comments } from '../components/Comments.jsx';
import { DeliverableRow, NewDeliverable } from './Deliverables.jsx';
import * as A from '../lib/actions.js';

export default function Projects() {
  const me = useStore((s) => s.me);
  const data = useStore((s) => s.data);
  const i = idx(data);
  const [space, setSpace] = useState('agency');
  const [status, setStatus] = useState('active');
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState(null);
  const isAdmin = me.role === 'admin';
  const list = visibleProjects(i, me).filter((p) => (space === 'all' || p.space === space) && (status === 'all' || p.status === status) && (!q || (p.name + ' ' + (i.client.get(p.client_id)?.name || '')).toLowerCase().includes(q.toLowerCase())));
  const groups = new Map();
  list.forEach((p) => { const g = p.space === 'personal' ? 'Perso' : (i.client.get(p.client_id)?.name || 'Sans client'); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(p); });
  return (
    <div className="page-inner">
      <div className="page-head">
        <div className="grow"><h1>Projets</h1><p>{list.length} projets · une tâche peut appartenir à plusieurs projets.</p></div>
        <button className="btn primary" onClick={() => setEdit({ isNew: true, row: { name: '', space: space === 'personal' ? 'personal' : 'agency', client_id: null } })}><Icon name="plus" size={16} />Nouveau projet</button>
      </div>
      <div className="row wrap" style={{ marginBottom: 16 }}>
        {isAdmin && <div className="seg">{[['agency', 'Agence'], ['personal', 'Perso'], ['all', 'Tout']].map(([k, l]) => <button key={k} className={space === k ? 'on' : ''} onClick={() => setSpace(k)}>{l}</button>)}</div>}
        <div className="seg">{[['active', 'En cours'], ['paused', 'En pause'], ['done', 'Terminés'], ['all', 'Tous']].map(([k, l]) => <button key={k} className={status === k ? 'on' : ''} onClick={() => setStatus(k)}>{l}</button>)}</div>
        <input className="input" style={{ maxWidth: 260 }} placeholder="Rechercher un projet ou un client" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Rechercher" />
      </div>
      {list.length === 0 && <Empty icon="folder">Aucun projet ici.</Empty>}
      {[...groups.entries()].sort((a, b) => (a[0] === 'Perso') - (b[0] === 'Perso') || a[0].localeCompare(b[0])).map(([g, ps]) => (
        <section key={g} style={{ marginBottom: 22 }}>
          <div className="row" style={{ marginBottom: 8 }}>
            {g === 'Perso' ? <Icon name="lock" size={15} /> : <span className="dot" style={{ '--c': i.client.get(ps[0].client_id)?.color }} />}
            <h2>{g}</h2>
            {ps[0].client_id && isAdmin && <a className="btn sm ghost" href={'#/clients/' + ps[0].client_id}>Fiche client</a>}
          </div>
          <div className="cards">{ps.map((p) => <ProjectCard key={p.id} i={i} p={p} />)}</div>
        </section>
      ))}
      {edit && <ProjectModal i={i} me={me} {...edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function ProjectCard({ i, p }) {
  const pr = projectProgress(i, p.id);
  const c = i.client.get(p.client_id);
  const members = (i.pmByProject.get(p.id) || []).map((m) => i.profile.get(m.profile_id));
  const open = (i.tpByProject.get(p.id) || []).map((r) => i.task.get(r.task_id)).filter((t) => t && !t.deleted_at && isOpen(t)).length;
  const waiting = (i.delivByProject.get(p.id) || []).filter((d) => d.status === 'sent').length;
  return (
    <a href={'#/projects/' + p.id} className="card proj-card" style={{ '--c': p.color || c?.color || '#7A8194' }}>
      <div className="row"><span className="dot" /><b className="grow ellipsis" style={{ fontSize: 15 }}>{p.name}</b>{p.status !== 'active' && <span className="pill">{PROJECT_STATUS[p.status].label}</span>}</div>
      <Bar pct={pr.pct} />
      <div className="row small muted"><span>{pr.pct} % · {pr.done}/{pr.total} tâches</span><span className="spacer" />{open > 0 && <span>{open} ouvertes</span>}</div>
      <div className="row small"><Avatars people={members} />{waiting > 0 && <span className="pill info">{waiting} chez le client</span>}<span className="spacer" />{p.end_date && <span className="muted">Fin {fmtDateShort(p.end_date)}</span>}</div>
    </a>
  );
}

export function ProjectModal({ i, me, row, isNew, onClose }) {
  const [f, setF] = useState({ ...row });
  const set = (k, v) => setF((o) => ({ ...o, [k]: v }));
  const save = () => { if (!f.name.trim()) return; const id = A.saveProject({ ...f, name: f.name.trim(), client_id: f.space === 'personal' ? null : f.client_id || null }, isNew); onClose(); if (isNew) go('projects/' + id); };
  return (
    <Modal title={isNew ? 'Nouveau projet' : 'Modifier le projet'} onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Annuler</button><button className="btn primary" onClick={save} disabled={!f.name.trim()}>{isNew ? 'Créer' : 'Enregistrer'}</button></>}>
      <div className="field"><label htmlFor="pn">Nom du projet</label><input id="pn" autoFocus className="input" value={f.name} onChange={(e) => set('name', e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} /></div>
      {me.role === 'admin' && <div className="field"><span className="label">Espace</span><div className="seg" style={{ alignSelf: 'flex-start' }}><button className={f.space === 'agency' ? 'on' : ''} onClick={() => set('space', 'agency')}>Agence</button><button className={f.space === 'personal' ? 'on' : ''} onClick={() => set('space', 'personal')}>Perso (privé)</button></div></div>}
      {f.space === 'agency' && <div className="field"><label htmlFor="pc">Client</label><select id="pc" className="select" value={f.client_id || ''} onChange={(e) => set('client_id', e.target.value || null)}><option value="">Sans client (interne)</option>{i.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>}
      <div className="grid2">
        <div className="field"><label htmlFor="ps">Début</label><input id="ps" type="date" className="input" value={f.start_date || ''} onChange={(e) => set('start_date', e.target.value || null)} /></div>
        <div className="field"><label htmlFor="pe">Fin prévue</label><input id="pe" type="date" className="input" value={f.end_date || ''} onChange={(e) => set('end_date', e.target.value || null)} /></div>
      </div>
      <div className="field"><label htmlFor="pd">Dossier Google Drive</label><input id="pd" className="input" placeholder="https://drive.google.com/…" value={f.drive_url || ''} onChange={(e) => set('drive_url', e.target.value)} /></div>
      <div className="field"><label htmlFor="pdesc">Description</label><textarea id="pdesc" className="textarea" rows={3} value={f.description || ''} onChange={(e) => set('description', e.target.value)} /></div>
      <div className="field"><span className="label">Couleur (sinon celle du client)</span><Swatches value={f.color} onChange={(c) => set('color', c === f.color ? '' : c)} colors={PALETTE} /></div>
    </Modal>
  );
}

export function ProjectDetail({ id }) {
  const me = useStore((s) => s.me);
  const data = useStore((s) => s.data);
  const i = idx(data);
  const p = i.project.get(id);
  const [tab, setTab] = useState('tasks');
  const [edit, setEdit] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDeliv, setNewDeliv] = useState(false);
  if (!p || p.deleted_at || (p.space === 'personal' && me.role !== 'admin')) return <div className="page-inner"><Empty>Projet introuvable. <a href="#/projects">Retour aux projets</a></Empty></div>;
  const c = i.client.get(p.client_id);
  const isAdmin = me.role === 'admin';
  const canEdit = isAdmin || (p.space === 'agency' && (i.pmByProject.get(p.id) || []).some((m) => m.profile_id === me.id));
  const tasks = (i.tpByProject.get(p.id) || []).map((r) => i.task.get(r.task_id)).filter((t) => t && !t.deleted_at);
  const open = tasks.filter(isOpen).sort((a, b) => (a.due_date || '9').localeCompare(b.due_date || '9'));
  const done = tasks.filter((t) => t.status === 'done').sort((a, b) => (b.done_at || '').localeCompare(a.done_at || ''));
  const delivs = (i.delivByProject.get(p.id) || []).slice().sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const pr = projectProgress(i, p.id);
  const members = (i.pmByProject.get(p.id) || []).map((m) => m.profile_id);
  const upcoming = tasks.flatMap((t) => blocksOf(i, t.id).filter((b) => new Date(b.ends_at) > new Date()).map((b) => ({ b, t }))).sort((a, b) => a.b.starts_at.localeCompare(b.b.starts_at)).slice(0, 12);
  const add = () => { if (!newTitle.trim()) return; A.createTask({ title: newTitle.trim(), space: p.space, projectIds: [p.id], people: [me.id], label: 'Tâche ajoutée au projet' }); setNewTitle(''); };
  const color = p.color || c?.color || '#7A8194';
  return (
    <div className="page-inner">
      <a href="#/projects" className="btn sm ghost" style={{ marginBottom: 8 }}><Icon name="left" size={15} />Projets</a>
      <div className="card card-pad" style={{ marginBottom: 16, background: `linear-gradient(180deg, color-mix(in srgb, ${color} 10%, #fff), #fff 70%)` }}>
        <div className="row wrap" style={{ alignItems: 'flex-start' }}>
          <div className="grow">
            <div className="row small muted">{c ? <><span className="dot" style={{ '--c': c.color }} />{isAdmin ? <a href={'#/clients/' + c.id}>{c.name}</a> : c.name}</> : p.space === 'personal' ? <><Icon name="lock" size={12} />Projet perso, visible par toi seul</> : 'Projet interne'}</div>
            <h1 style={{ marginTop: 4 }}>{p.name}</h1>
            {p.description && <p className="muted" style={{ margin: '6px 0 0', maxWidth: 720 }}>{p.description}</p>}
          </div>
          <div className="row wrap">
            <DriveLink url={p.drive_url} label="Dossier Drive" />
            {isAdmin && p.client_id && p.space === 'agency' && <a className="btn sm" href={'#/portal-preview/' + p.client_id}><Icon name="eye" size={15} />Voir comme le client</a>}
            {canEdit && <button className="btn sm" onClick={() => setEdit(true)}>Modifier</button>}
          </div>
        </div>
        <div className="row wrap" style={{ marginTop: 14, gap: 18 }}>
          <div style={{ minWidth: 220, flex: '1 1 220px' }}><div className="row small"><b>{pr.pct} %</b><span className="muted">{pr.done} sur {pr.total} tâches terminées</span></div><Bar pct={pr.pct} accent /></div>
          <div className="field"><span className="label">Statut</span>
            <select className="select" disabled={!canEdit} value={p.status} onChange={(e) => A.saveProject({ id: p.id, status: e.target.value })}>{PROJECT_STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></div>
          <div className="field"><span className="label">Dates</span><div className="small">{p.start_date ? fmtDateShort(p.start_date) : '—'} → {p.end_date ? fmtDateShort(p.end_date) : '—'}</div></div>
          {p.space === 'agency' && isAdmin && <div className="col" style={{ gap: 6 }}>
            <Toggle checked={p.client_visible} onChange={(v) => A.saveProject({ id: p.id, client_visible: v })} label="Visible dans le portail client" />
            <Toggle checked={p.client_approval} onChange={(v) => A.saveProject({ id: p.id, client_approval: v })} label="Le client valide les réalisations" />
          </div>}
        </div>
        {p.space === 'agency' && (
          <div className="row wrap" style={{ marginTop: 12, gap: 6 }}>
            <span className="label">Équipe :</span>
            {i.staff.map((s) => {
              const on = members.includes(s.id);
              if (!isAdmin && !on) return null;
              return <button key={s.id} className={'btn sm' + (on ? ' primary' : '')} disabled={!isAdmin} onClick={() => A.toggleProjectMember(p.id, s.id)}><Avatar p={s} />{s.full_name.split(' ')[0]}</button>;
            })}
          </div>
        )}
      </div>
      <div className="tabs" role="tablist">
        {[['tasks', `Tâches (${open.length})`], ['deliverables', `Réalisations (${delivs.length})`], ['planning', 'À venir'], ['discussion', 'Discussion']].map(([k, l]) => (p.space === 'personal' && (k === 'deliverables' || k === 'discussion')) ? null : <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      {tab === 'tasks' && (
        <div className="col" style={{ gap: 12 }}>
          {canEdit && <div className="row"><input className="input" placeholder="Ajouter une tâche à ce projet, puis Entrée" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} aria-label="Nouvelle tâche" /><button className="btn primary" onClick={add}>Ajouter</button></div>}
          <section className="card" style={{ overflow: 'hidden' }}>
            {open.length === 0 && <div className="card-pad muted">Aucune tâche ouverte.</div>}
            {open.map((t) => <TaskRow key={t.id} i={i} t={t} hideProject={projectIdsOf(i, t.id).length < 2} />)}
          </section>
          {done.length > 0 && <details><summary className="btn ghost sm" style={{ display: 'inline-flex' }}>Terminées ({done.length})</summary><section className="card" style={{ overflow: 'hidden', marginTop: 8 }}>{done.map((t) => <TaskRow key={t.id} i={i} t={t} hideProject />)}</section></details>}
        </div>
      )}
      {tab === 'deliverables' && (
        <div className="col" style={{ gap: 12 }}>
          <div className="row"><span className="muted grow">Brouillon → envoyée au client → validée, ou modifications demandées. Chaque version est gardée.</span><button className="btn primary" onClick={() => setNewDeliv(true)}><Icon name="plus" size={16} />Nouvelle réalisation</button></div>
          <section className="card" style={{ overflow: 'hidden' }}>
            {delivs.length === 0 && <div className="card-pad muted">Aucune réalisation pour ce projet.</div>}
            {delivs.map((d) => <DeliverableRow key={d.id} i={i} d={d} me={me} />)}
          </section>
          {newDeliv && <NewDeliverable i={i} projectId={p.id} onClose={() => setNewDeliv(false)} />}
        </div>
      )}
      {tab === 'planning' && (
        <section className="card card-pad">
          {upcoming.length === 0 && <div className="muted">Aucun créneau à venir.</div>}
          <div className="timeline">{upcoming.map(({ b, t }) => (
            <div key={b.id} className="tl-item"><div className="tl-time" style={{ width: 150 }}>{fmtDay(new Date(b.starts_at))} · {fmtTime(new Date(b.starts_at))}</div>
              <div className="grow"><button style={{ border: 0, background: 'none', padding: 0, fontWeight: 600 }} onClick={() => A.openPanel('task', t.id)}>{t.title}</button></div>
              <Avatars people={peopleOf(i, t.id).map((x) => i.profile.get(x))} /></div>))}</div>
        </section>
      )}
      {tab === 'discussion' && <section className="card card-pad" style={{ maxWidth: 760 }}><Comments target_type="project" target_id={p.id} title="Discussion du projet (les messages « visible par le client » apparaissent dans son portail)" /></section>}
      {edit && <ProjectModal i={i} me={me} row={p} onClose={() => setEdit(false)} />}
      {isAdmin && <div style={{ marginTop: 30 }}><button className="btn sm ghost danger" onClick={() => { A.trashProject(p.id); go('projects'); }}><Icon name="trash" size={14} />Mettre le projet à la corbeille</button></div>}
    </div>
  );
}
