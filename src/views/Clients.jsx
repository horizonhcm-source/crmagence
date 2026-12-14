import { useState } from 'react';
import { useStore } from '../lib/store.js';
import { idx, projectProgress, isOpen } from '../lib/select.js';
import { PALETTE, PROJECT_STATUS } from '../lib/constants.js';
import { Icon, Modal, Swatches, Bar, Empty, DriveLink, Avatar, go } from '../components/ui.jsx';
import { ProjectModal } from './Projects.jsx';
import CreateAccount, { AccountActions } from '../components/CreateAccount.jsx';
import { displayLogin } from '../lib/store.js';
import * as A from '../lib/actions.js';

export default function Clients() {
  const me = useStore((s) => s.me);
  const data = useStore((s) => s.data);
  const i = idx(data);
  const [edit, setEdit] = useState(null);
  const [showArchived, setShowArchived] = useState(false);
  const list = i.clients.filter((c) => showArchived || c.status !== 'archived').sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div className="page-inner">
      <div className="page-head">
        <div className="grow"><h1>Clients</h1><p>{list.length} clients · chaque client peut avoir un ou plusieurs accès au portail.</p></div>
        <button className="btn ghost sm" onClick={() => setShowArchived(!showArchived)}>{showArchived ? 'Masquer' : 'Afficher'} les archivés</button>
        <button className="btn primary" onClick={() => setEdit({ isNew: true, row: { name: '', color: PALETTE[(i.clients.length * 3) % PALETTE.length] } })}><Icon name="plus" size={16} />Nouveau client</button>
      </div>
      {list.length === 0 && <Empty icon="briefcase">Aucun client pour l'instant.</Empty>}
      <div className="cards">
        {list.map((c) => {
          const projects = i.projects.filter((p) => p.client_id === c.id);
          const active = projects.filter((p) => p.status === 'active');
          const openTasks = projects.reduce((a, p) => a + (i.tpByProject.get(p.id) || []).map((r) => i.task.get(r.task_id)).filter((t) => t && !t.deleted_at && isOpen(t)).length, 0);
          const waiting = projects.reduce((a, p) => a + (i.delivByProject.get(p.id) || []).filter((d) => d.status === 'sent').length, 0);
          const accounts = data.profiles.filter((p) => p.role === 'client' && p.client_id === c.id);
          return (
            <a key={c.id} href={'#/clients/' + c.id} className="card proj-card" style={{ '--c': c.color }}>
              <div className="row"><span className="avatar lg" style={{ '--c': c.color }}>{c.name.slice(0, 2).toUpperCase()}</span><div className="grow"><b style={{ fontSize: 16 }}>{c.name}</b><div className="small muted">{c.contact_name || 'Pas de contact'}{c.status !== 'active' ? ' · ' + (c.status === 'paused' ? 'en pause' : 'archivé') : ''}</div></div></div>
              <div className="row small wrap" style={{ gap: 6 }}><span className="pill">{active.length} projets actifs</span><span className="pill">{openTasks} tâches ouvertes</span>{waiting > 0 && <span className="pill info">{waiting} à valider</span>}<span className="pill">{accounts.length} accès portail</span></div>
            </a>
          );
        })}
      </div>
      {edit && <ClientModal {...edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

export function ClientModal({ row, isNew, onClose }) {
  const [f, setF] = useState({ contact_name: '', contact_email: '', drive_url: '', notes: '', status: 'active', ...row });
  const set = (k, v) => setF((o) => ({ ...o, [k]: v }));
  const save = () => { if (!f.name.trim()) return; const id = A.saveClient({ ...f, name: f.name.trim() }, isNew); onClose(); if (isNew) go('clients/' + id); };
  return (
    <Modal title={isNew ? 'Nouveau client' : 'Modifier le client'} onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Annuler</button><button className="btn primary" disabled={!f.name.trim()} onClick={save}>{isNew ? 'Créer' : 'Enregistrer'}</button></>}>
      <div className="field"><label htmlFor="cn">Nom</label><input id="cn" autoFocus className="input" value={f.name} onChange={(e) => set('name', e.target.value)} /></div>
      <div className="field"><span className="label">Couleur</span><Swatches value={f.color} onChange={(c) => set('color', c)} colors={PALETTE} /></div>
      <div className="grid2">
        <div className="field"><label htmlFor="cc">Contact principal</label><input id="cc" className="input" value={f.contact_name} onChange={(e) => set('contact_name', e.target.value)} /></div>
        <div className="field"><label htmlFor="ce">Email du contact</label><input id="ce" type="email" className="input" value={f.contact_email} onChange={(e) => set('contact_email', e.target.value)} /></div>
      </div>
      <div className="field"><label htmlFor="cd">Dossier Google Drive du client</label><input id="cd" className="input" placeholder="https://drive.google.com/…" value={f.drive_url} onChange={(e) => set('drive_url', e.target.value)} /></div>
      <div className="field"><label htmlFor="cs">Statut</label><select id="cs" className="select" value={f.status} onChange={(e) => set('status', e.target.value)}><option value="active">Actif</option><option value="paused">En pause</option><option value="archived">Archivé</option></select></div>
      <div className="field"><label htmlFor="cno">Notes internes (jamais visibles par le client)</label><textarea id="cno" className="textarea" rows={3} value={f.notes} onChange={(e) => set('notes', e.target.value)} /></div>
    </Modal>
  );
}

export function ClientDetail({ id }) {
  const me = useStore((s) => s.me);
  const data = useStore((s) => s.data);
  const mode = useStore((s) => s.mode);
  const i = idx(data);
  const c = i.client.get(id);
  const [edit, setEdit] = useState(false);
  const [newProject, setNewProject] = useState(false);
  if (!c || c.deleted_at) return <div className="page-inner"><Empty>Client introuvable. <a href="#/clients">Retour</a></Empty></div>;
  const projects = i.projects.filter((p) => p.client_id === c.id);
  const accounts = data.profiles.filter((p) => p.role === 'client' && p.client_id === c.id);
  return (
    <div className="page-inner">
      <a href="#/clients" className="btn sm ghost" style={{ marginBottom: 8 }}><Icon name="left" size={15} />Clients</a>
      <div className="page-head">
        <span className="avatar lg" style={{ '--c': c.color, width: 48, height: 48, fontSize: 16 }}>{c.name.slice(0, 2).toUpperCase()}</span>
        <div className="grow"><h1>{c.name}</h1><p>{c.contact_name}{c.contact_email ? ' · ' + c.contact_email : ''}</p></div>
        <DriveLink url={c.drive_url} label="Dossier Drive" />
        <a className="btn" href={'#/portal-preview/' + c.id}><Icon name="eye" size={16} />Voir son portail</a>
        <button className="btn" onClick={() => setEdit(true)}>Modifier</button>
      </div>
      {c.notes && <div className="card card-pad" style={{ marginBottom: 16, background: 'var(--warn-soft)', borderColor: '#F3E3B5' }}><span className="label">Notes internes</span><div style={{ whiteSpace: 'pre-wrap' }}>{c.notes}</div></div>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(360px, 100%), 1fr))', gap: 16, alignItems: 'start' }}>
        <section className="card card-pad col">
          <div className="row"><h2 className="grow">Projets</h2><button className="btn sm" onClick={() => setNewProject(true)}><Icon name="plus" size={14} />Projet</button></div>
          {projects.length === 0 && <div className="muted">Aucun projet.</div>}
          {projects.map((p) => { const pr = projectProgress(i, p.id); return (
            <a key={p.id} href={'#/projects/' + p.id} className="card card-pad col" style={{ textDecoration: 'none', color: 'inherit', gap: 6 }}>
              <div className="row"><b className="grow">{p.name}</b><span className="pill">{PROJECT_STATUS[p.status].label}</span>{!p.client_visible && <span className="pill"><Icon name="lock" size={11} />caché au client</span>}</div>
              <Bar pct={pr.pct} /><span className="small muted">{pr.pct} % · {pr.done}/{pr.total} tâches</span>
            </a>); })}
        </section>
        <section className="card card-pad col">
          <h2>Accès au portail</h2>
          <p className="small muted" style={{ margin: 0 }}>Chaque accès voit uniquement les projets visibles de {c.name}, les tâches en cours, les réalisations à valider et celles validées.</p>
          {accounts.length === 0 && <div className="muted">Aucun accès pour l'instant.</div>}
          {accounts.map((a) => <div key={a.id} className="row"><Avatar p={a} /><div className="grow"><b>{a.full_name}</b><div className="small muted">identifiant : {displayLogin(a)}</div></div>{!a.active && <span className="pill">désactivé</span>}<AccountActions p={a} /></div>)}
          <div style={{ borderTop: '1px solid var(--line)', paddingTop: 10 }}><h3 style={{ marginBottom: 6 }}>Créer un accès</h3><CreateAccount clientId={c.id} defaultName={c.name} /></div>
        </section>
      </div>
      {edit && <ClientModal row={c} onClose={() => setEdit(false)} />}
      {newProject && <ProjectModal i={i} me={me} isNew row={{ name: '', space: 'agency', client_id: c.id }} onClose={() => setNewProject(false)} />}
      <div style={{ marginTop: 30 }}><button className="btn sm ghost danger" onClick={() => { A.trashClient(c.id); go('clients'); }}><Icon name="trash" size={14} />Mettre le client à la corbeille</button></div>
    </div>
  );
}
