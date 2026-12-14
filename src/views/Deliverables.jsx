import { useState } from 'react';
import { useStore } from '../lib/store.js';
import { idx, projectLabel, clientOfProject } from '../lib/select.js';
import { DELIV } from '../lib/constants.js';
import { fmtDateShort, relDay } from '../lib/dates.js';
import { beginDrag } from '../lib/drag.jsx';
import { Icon, Modal, Empty } from '../components/ui.jsx';
import * as A from '../lib/actions.js';

export const delivTone = { draft: '', internal_review: 'accent', sent: 'info', approved: 'ok', changes: 'danger' };

export function delivActions(d, me) {
  const isAdmin = me.role === 'admin';
  const a = [];
  if (d.status === 'draft') { if (isAdmin) a.push(['Envoyer au client', 'primary', () => A.setDeliverableStatus(d.id, 'sent')]); else a.push(['Soumettre à Adil', 'primary', () => A.setDeliverableStatus(d.id, 'internal_review')]); }
  if (d.status === 'internal_review' && isAdmin) { a.push(['Envoyer au client', 'primary', () => A.setDeliverableStatus(d.id, 'sent')]); a.push(['Renvoyer en brouillon', '', () => A.setDeliverableStatus(d.id, 'draft')]); }
  if (d.status === 'sent' && isAdmin) { a.push(['Validée pour le client', '', () => A.setDeliverableStatus(d.id, 'approved', { note: 'Validée par l’agence pour le client' })]); a.push(['Revenir en brouillon', 'ghost', () => A.setDeliverableStatus(d.id, 'draft')]); }
  if (d.status === 'changes') a.push([`Reprendre en v${d.version + 1}`, 'primary', () => A.setDeliverableStatus(d.id, 'draft', { newVersion: true })]);
  if (d.status === 'approved' && isAdmin) a.push([`Rouvrir en v${d.version + 1}`, 'ghost', () => A.setDeliverableStatus(d.id, 'draft', { newVersion: true })]);
  return a;
}

const COLS = [
  ['todo', 'À envoyer', ['draft', 'internal_review'], 'draft'],
  ['sent', 'Chez le client', ['sent'], 'sent'],
  ['changes', 'Modifications demandées', ['changes'], 'changes'],
  ['approved', 'Validées', ['approved'], 'approved'],
];

export default function Deliverables() {
  const me = useStore((s) => s.me);
  const data = useStore((s) => s.data);
  const i = idx(data);
  const [client, setClient] = useState('all');
  const [creating, setCreating] = useState(false);
  const list = i.deliverables.filter((d) => { const p = i.project.get(d.project_id); if (!p || p.deleted_at) return false; return client === 'all' || p.client_id === client; });
  const isAdmin = me.role === 'admin';
  const onDrop = (target, pl) => {
    if (target.type !== 'dstatus') return;
    const d = i.deliverable.get(pl.id); if (!d) return;
    const to = target.status;
    if (COLS.find((c) => c[3] === to)[2].includes(d.status)) return;
    if (!isAdmin && (to === 'sent' || to === 'approved')) { A.setDeliverableStatus(d.id, 'internal_review'); return; }
    if (to === 'draft' && d.status === 'changes') A.setDeliverableStatus(d.id, 'draft', { newVersion: true });
    else A.setDeliverableStatus(d.id, to === 'changes' ? 'changes' : to);
  };
  return (
    <div className="page-inner">
      <div className="page-head">
        <div className="grow"><h1>Réalisations</h1><p>Glisse une carte d'une colonne à l'autre, ou utilise ses boutons. Tout est annulable et chaque version reste dans l'historique.</p></div>
        <select className="select" style={{ width: 'auto' }} value={client} onChange={(e) => setClient(e.target.value)} aria-label="Filtrer par client">
          <option value="all">Tous les clients</option>{i.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <button className="btn primary" onClick={() => setCreating(true)}><Icon name="plus" size={16} />Nouvelle réalisation</button>
      </div>
      <div className="board" data-autoscroll>
        {COLS.map(([k, label, sts, to]) => {
          const items = list.filter((d) => sts.includes(d.status)).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
          return (
            <div key={k} className="board-col" data-drop="dstatus" data-status={to}>
              <h3>{label}<span className="muted">{items.length}</span></h3>
              {items.map((d) => <DeliverableCard key={d.id} i={i} d={d} me={me} onDrop={onDrop} />)}
              {items.length === 0 && <div className="small muted" style={{ padding: 6 }}>Rien ici.</div>}
            </div>
          );
        })}
      </div>
      {creating && <NewDeliverable i={i} onClose={() => setCreating(false)} />}
    </div>
  );
}

function DeliverableCard({ i, d, me, onDrop }) {
  const c = clientOfProject(i, d.project_id);
  const author = i.profile.get(d.created_by);
  return (
    <div className="tcard" style={{ '--c': c?.color || '#7A8194' }}
      onPointerDown={(e) => { if (e.target.closest('button')) return; beginDrag(e, { id: d.id }, { label: d.title, onClick: () => A.openPanel('deliverable', d.id), onDrop }); }}>
      <div className="row" style={{ alignItems: 'flex-start' }}><Icon name="star" size={16} /><div className="tcard-title grow">{d.title}</div><span className="pill">v{d.version}</span></div>
      <div className="small muted row" style={{ gap: 6 }}><span className="dot" />{projectLabel(i, d.project_id)}</div>
      <div className="row small wrap" style={{ gap: 6 }}>
        <span className={'pill ' + delivTone[d.status]}>{DELIV[d.status].label}</span>
        {d.status === 'internal_review' && author && <span className="muted">par {author.full_name.split(' ')[0]}</span>}
        {d.status === 'sent' && d.sent_at && <span className="muted">envoyée {relDay(d.sent_at)}</span>}
        {d.status === 'approved' && d.approved_at && <span className="muted">le {fmtDateShort(d.approved_at)}</span>}
      </div>
      {d.status === 'changes' && d.approval_note && <div className="small" style={{ background: 'var(--danger-soft)', padding: '6px 8px', borderRadius: 8 }}>« {d.approval_note} »</div>}
      <div className="row wrap" style={{ gap: 6 }}>{delivActions(d, me).map(([l, kind, fn]) => <button key={l} className={'btn sm ' + kind} onClick={fn}>{l}</button>)}</div>
    </div>
  );
}

export function DeliverableRow({ i, d, me }) {
  return (
    <div className="trow">
      <Icon name="star" size={16} />
      <div className="grow">
        <button className="t" onClick={() => A.openPanel('deliverable', d.id)}>{d.title} <span className="muted">· v{d.version}</span></button>
        {d.status === 'changes' && d.approval_note && <div className="small" style={{ color: 'var(--danger)' }}>« {d.approval_note} »</div>}
      </div>
      <span className={'pill ' + delivTone[d.status]}>{DELIV[d.status].label}</span>
      {delivActions(d, me).slice(0, 1).map(([l, kind, fn]) => <button key={l} className={'btn sm ' + kind} onClick={fn}>{l}</button>)}
    </div>
  );
}

export function NewDeliverable({ i, projectId, onClose }) {
  const me = useStore((s) => s.me);
  const [f, setF] = useState({ title: '', project_id: projectId || '', drive_url: '', description: '' });
  const projects = i.projects.filter((p) => p.space === 'agency' && p.status !== 'cancelled');
  const save = () => { if (!f.title.trim() || !f.project_id) return; const id = A.saveDeliverable({ ...f, title: f.title.trim() }, true); onClose(); A.openPanel('deliverable', id); };
  return (
    <Modal title="Nouvelle réalisation" onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Annuler</button><button className="btn primary" disabled={!f.title.trim() || !f.project_id} onClick={save}>Créer</button></>}>
      <div className="field"><label htmlFor="dt">Titre</label><input id="dt" autoFocus className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
      <div className="field"><label htmlFor="dp">Projet</label><select id="dp" className="select" value={f.project_id} onChange={(e) => setF({ ...f, project_id: e.target.value })}><option value="">Choisir…</option>{projects.map((p) => <option key={p.id} value={p.id}>{projectLabel(i, p.id)}</option>)}</select></div>
      <div className="field"><label htmlFor="dd">Lien Google Drive du fichier</label><input id="dd" className="input" placeholder="https://drive.google.com/…" value={f.drive_url} onChange={(e) => setF({ ...f, drive_url: e.target.value })} /></div>
      <div className="field"><label htmlFor="ddesc">Description pour le client</label><textarea id="ddesc" className="textarea" rows={3} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
      <p className="small muted" style={{ margin: 0 }}>{me.role === 'admin' ? 'Elle sera créée en brouillon : tu l’enverras au client en un clic.' : 'Elle sera soumise à Adil, qui l’enverra au client.'}</p>
    </Modal>
  );
}
