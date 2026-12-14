import { useStore } from '../lib/store.js';
import { idx, projectLabel } from '../lib/select.js';
import { DELIV } from '../lib/constants.js';
import { fmtDateShort, fmtTime } from '../lib/dates.js';
import * as A from '../lib/actions.js';
import { Icon, LazyInput, useEscape, InlinePreview } from './ui.jsx';
import { delivActions, delivTone } from '../views/Deliverables.jsx';
import { Comments } from './Comments.jsx';

export default function DeliverablePanel({ id }) {
  const me = useStore((s) => s.me);
  const data = useStore((s) => s.data);
  const i = idx(data);
  const d = i.deliverable.get(id);
  useEscape(A.closePanel);
  if (!d || d.deleted_at) return null;
  const events = (i.eventsByDeliv.get(d.id) || []).slice().sort((a, b) => b.created_at.localeCompare(a.created_at));
  const task = d.task_id && i.task.get(d.task_id);
  const up = (patch, label) => A.saveDeliverable({ id: d.id, ...patch });
  const isAdmin = me.role === 'admin';
  return (
    <aside className="drawer" aria-label="Réalisation">
      <div className="drawer-head">
        <Icon name="star" />
        <span className="small muted grow ellipsis">{projectLabel(i, d.project_id)}</span>
        {isAdmin && <button className="btn sm ghost icon" aria-label="Mettre à la corbeille" title="Mettre à la corbeille" onClick={() => { A.trashDeliverable(d.id); A.closePanel(); }}><Icon name="trash" size={16} /></button>}
        <button className="btn sm ghost icon" onClick={A.closePanel} aria-label="Fermer"><Icon name="x" /></button>
      </div>
      <div className="drawer-body">
        <LazyInput className="title-input" value={d.title} onCommit={(v) => up({ title: v || 'Sans titre' })} aria-label="Titre" />
        <div className="row wrap"><span className={'pill ' + delivTone[d.status]}>{DELIV[d.status].label}</span><span className="pill dark">Version {d.version}</span>
          {d.sent_at && <span className="small muted">envoyée le {fmtDateShort(d.sent_at)}</span>}</div>
        {d.status === 'changes' && d.approval_note && <div className="card card-pad" style={{ background: 'var(--danger-soft)', borderColor: '#F5C9C9' }}><b>Demande du client</b><div>« {d.approval_note} »</div></div>}
        <div className="row wrap" style={{ gap: 6 }}>{delivActions(d, me).map(([l, kind, fn]) => <button key={l} className={'btn ' + kind} onClick={fn}>{l}</button>)}</div>
        <div className="field"><label htmlFor="dpd">Lien Google Drive du fichier</label>
          <div className="row"><LazyInput id="dpd" value={d.drive_url} placeholder="https://drive.google.com/…" onCommit={(v) => up({ drive_url: v.trim() })} />{d.drive_url && <a className="btn icon" href={d.drive_url} target="_blank" rel="noreferrer" aria-label="Ouvrir"><Icon name="external" size={16} /></a>}</div>
          {d.drive_url && <InlinePreview url={d.drive_url} title={d.title} height={240} />}
          <span className="small muted">Le fichier reste sur Drive (aucun stockage dans le CRM). Partage-le en « toute personne disposant du lien » ou avec l'email du client pour qu'il le voie dans son portail.</span></div>
        <div className="field"><label htmlFor="dpdesc">Description pour le client</label><LazyInput id="dpdesc" multiline rows={3} value={d.description} onCommit={(v) => up({ description: v })} /></div>
        {task && <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => A.openPanel('task', task.id)}><Icon name="check" size={14} />Tâche liée : {task.title}</button>}
        <div className="col" style={{ gap: 6 }}>
          <span className="label"><Icon name="history" size={13} /> Historique</span>
          {events.length === 0 && <span className="small muted">Pas encore d'historique.</span>}
          {events.map((e) => (
            <div key={e.id} className="row small" style={{ alignItems: 'flex-start' }}>
              <span className="muted" style={{ width: 92, flex: 'none' }}>{fmtDateShort(e.created_at)} {fmtTime(new Date(e.created_at))}</span>
              <div className="grow"><b>{DELIV[e.to_status]?.label}</b> · v{e.version}{i.profile.get(e.actor_id) ? ` · ${i.profile.get(e.actor_id).full_name}` : ''}{e.comment && <div className="muted">« {e.comment} »</div>}</div>
            </div>
          ))}
        </div>
        <Comments target_type="deliverable" target_id={d.id} title="Échanges sur cette réalisation" />
      </div>
    </aside>
  );
}
