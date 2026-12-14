import { useState } from 'react';
import { useStore, signOut } from '../lib/store.js';
import { idx, blocksOf } from '../lib/select.js';
import { DELIV } from '../lib/constants.js';
import { Icon, Avatar, Bar, Empty, DriveLink, Modal, InlinePreview, Logo, go } from '../components/ui.jsx';
import { Comments } from '../components/Comments.jsx';
import { fmtDateShort, fmtDateFull, relDay, fmtDay, fmtTime } from '../lib/dates.js';
import * as A from '../lib/actions.js';

const CLIENT_STATUS = { todo: 'Prévu', doing: 'En cours', waiting: 'En attente', blocked: 'En pause', review: 'En relecture', done: 'Terminé' };

/** Portail client : ses projets, ce qui avance, ce qu'il doit valider et ce qui est livré. */
export default function Portal({ clientId, preview }) {
  const me = useStore((s) => s.me);
  const mode = useStore((s) => s.mode);
  const data = useStore((s) => s.data);
  const i = idx(data);
  const client = i.client.get(clientId);
  const projects = i.projects.filter((p) => p.client_id === clientId && p.space === 'agency' && p.client_visible !== false && p.status !== 'cancelled')
    .sort((a, b) => (a.status === 'done') - (b.status === 'done') || a.name.localeCompare(b.name));
  const [sel, setSel] = useState('all');
  const [review, setReview] = useState(null);
  const pids = new Set(sel === 'all' ? projects.map((p) => p.id) : [sel]);

  // Tâches visibles : la vue sécurisée portal_tasks en réel, calculée ici en démo / aperçu.
  const allTasks = (data.portal_tasks && mode !== 'demo' && !preview ? data.portal_tasks : i.tasks
    .filter((t) => t.space === 'agency' && t.client_visible && t.status !== 'cancelled')
    .map((t) => ({ ...t, project_ids: (i.tpByTask.get(t.id) || []).map((r) => r.project_id), next_slot: blocksOf(i, t.id).find((b) => new Date(b.starts_at) > new Date())?.starts_at || null })));
  const tasks = allTasks.filter((t) => (t.project_ids || []).some((p) => pids.has(p)));
  const progress = (pid) => { const ts = allTasks.filter((t) => (t.project_ids || []).includes(pid)); const done = ts.filter((t) => t.status === 'done').length; return { pct: ts.length ? Math.round((done / ts.length) * 100) : 0 }; };
  const ongoing = tasks.filter((t) => t.status !== 'done').sort((a, b) => (a.status === 'doing' ? -1 : 0) - (b.status === 'doing' ? -1 : 0) || (a.due_date || '9').localeCompare(b.due_date || '9'));
  const recentDone = tasks.filter((t) => t.status === 'done').sort((a, b) => (b.done_at || '').localeCompare(a.done_at || '')).slice(0, 8);
  const delivs = i.deliverables.filter((d) => pids.has(d.project_id) && ['sent', 'approved', 'changes'].includes(d.status));
  const toApprove = delivs.filter((d) => d.status === 'sent');
  const changes = delivs.filter((d) => d.status === 'changes');
  const approved = delivs.filter((d) => d.status === 'approved').sort((a, b) => (b.approved_at || '').localeCompare(a.approved_at || ''));
  const projName = (id) => i.project.get(id)?.name || '';

  if (!client) return <div className="login"><div className="login-card"><h2>Portail indisponible</h2><p className="muted">Ce compte n'est rattaché à aucun client pour l'instant. L'agence doit terminer la configuration.</p>{preview ? <button className="btn" onClick={() => history.back()}>Retour</button> : <button className="btn" onClick={signOut}>Se déconnecter</button>}</div></div>;

  return (
    <div className="portal" style={{ '--c': client.color }}>
      {preview && <div className="preview-bar"><Icon name="eye" size={16} />Aperçu : tu vois exactement ce que voit {client.name}. Les notes internes et les tâches perso n'y apparaissent jamais.<span className="spacer" /><button className="btn sm" onClick={() => go('clients/' + client.id)}><Icon name="left" size={14} />Revenir au CRM</button></div>}
      <header className="portal-top">
        <div className="inner">
          <Logo variant="horizon-inverse" />
          <div className="grow"><div style={{ fontWeight: 700 }}>Espace client · {client.name}</div><div className="small" style={{ color: 'var(--side-muted)' }}>Suivi de vos projets avec l'agence</div></div>
          {client.drive_url && <a className="btn sm" href={client.drive_url} target="_blank" rel="noreferrer"><Icon name="drive" size={15} />Vos fichiers</a>}
          {!preview && <><Avatar p={me} /><button className="btn sm ghost icon" style={{ color: 'var(--side-muted)' }} onClick={signOut} aria-label="Se déconnecter" title="Se déconnecter"><Icon name="logout" size={16} /></button></>}
        </div>
      </header>
      <div className="portal-hero">
        <h1 className="greet">Bonjour{me?.role === 'client' ? ' ' + (me.full_name || '').split(' ')[0] : ''} 👋</h1>
        <p className="muted">{toApprove.length ? `${toApprove.length} réalisation${toApprove.length > 1 ? 's attendent' : ' attend'} votre validation.` : 'Rien à valider pour le moment. Voici où en sont vos projets.'}</p>
      </div>
      <div className="portal-body">
        <div className="portal-projects">
          <button className={'pp' + (sel === 'all' ? ' on' : '')} onClick={() => setSel('all')}><b>Tous les projets</b><span className="small muted">{projects.length} projet{projects.length > 1 ? 's' : ''}</span></button>
          {projects.map((p) => { const pr = progress(p.id); return (
            <button key={p.id} className={'pp' + (sel === p.id ? ' on' : '')} onClick={() => setSel(p.id)}>
              <b className="ellipsis">{p.name}</b>
              <Bar pct={pr.pct} accent />
              <span className="small muted">{p.status === 'done' ? 'Terminé' : `${pr.pct} % · fin prévue ${p.end_date ? fmtDateShort(p.end_date) : '–'}`}</span>
            </button>
          ); })}
        </div>

        {(toApprove.length > 0 || changes.length > 0) && <section>
          <h2 className="sec">À valider</h2>
          <div className="cards">
            {toApprove.map((d) => (
              <div key={d.id} className="approve-card">
                <div className="row"><span className="pill info">Version {d.version}</span><span className="small muted">{projName(d.project_id)}</span><span className="spacer" /><span className="small muted">envoyée {d.sent_at ? relDay(d.sent_at.slice(0, 10)) : ''}</span></div>
                <b style={{ fontSize: 17 }}>{d.title}</b>
                {d.description && <div className="small" style={{ whiteSpace: 'pre-wrap' }}>{d.description}</div>}
                <InlinePreview url={d.drive_url} title={d.title} height={220} />
                <div className="row wrap" style={{ gap: 8 }}>
                  <DriveLink url={d.drive_url} label="Voir le fichier" title={d.title} />
                  <div className="row" style={{ marginLeft: 'auto', gap: 8 }}>
                    <button className="btn" onClick={() => setReview({ d, decision: 'changes' })}><Icon name="message" size={15} />Modifier</button>
                    <button className="btn ok" onClick={() => A.clientReview(d.id, 'approve')}><Icon name="check" size={15} />Valider</button>
                  </div>
                </div>
              </div>
            ))}
            {changes.map((d) => (
              <div key={d.id} className="approve-card muted-card">
                <div className="row"><span className="pill danger">Modification demandée</span><span className="small muted">{projName(d.project_id)}</span></div>
                <b>{d.title}</b>
                {d.approval_note && <div className="small">Votre demande : « {d.approval_note} »</div>}
                <div className="small muted">L'agence prépare une nouvelle version.</div>
              </div>
            ))}
          </div>
        </section>}

        <div className="grid2" style={{ alignItems: 'start' }}>
          <section>
            <h2 className="sec">En cours</h2>
            <div className="card">
              {ongoing.length === 0 && <Empty icon="check">Aucune tâche en cours.</Empty>}
              {ongoing.map((t) => (
                <div key={t.id} className="trow">
                  <span className={'check' + (t.status === 'doing' ? ' doing' : '')} aria-hidden="true" />
                  <div className="grow"><div style={{ fontWeight: 600 }}>{t.title}</div><div className="small muted">{(t.project_ids || []).filter((p) => pids.has(p)).map(projName).join(' + ')}</div></div>
                  <div className="col" style={{ alignItems: 'flex-end', gap: 2 }}>
                    <span className={'pill' + (t.status === 'doing' ? ' info' : '')}>{CLIENT_STATUS[t.status] || 'Prévu'}</span>
                    {t.next_slot ? <span className="small muted">{fmtDay(new Date(t.next_slot))} {fmtTime(new Date(t.next_slot))}</span> : t.due_date ? <span className="small muted">pour {fmtDateShort(t.due_date)}</span> : null}
                  </div>
                </div>
              ))}
            </div>
            {recentDone.length > 0 && <>
              <h3 className="sec small-sec">Terminé récemment</h3>
              <div className="card">{recentDone.map((t) => <div key={t.id} className="trow done"><span className="check done" aria-hidden="true"><Icon name="check" size={11} stroke={3} /></span><div className="grow t">{t.title}</div><span className="small muted">{t.done_at ? fmtDateShort(t.done_at) : ''}</span></div>)}</div>
            </>}
          </section>
          <section>
            <h2 className="sec">Réalisations validées</h2>
            <div className="card card-pad">
              {approved.length === 0 && <div className="small muted">Les réalisations que vous validez apparaîtront ici.</div>}
              {approved.map((d) => (
                <div key={d.id} className="tl-item">
                  <span className="tl-time">{d.approved_at ? fmtDateShort(d.approved_at) : ''}</span>
                  <div className="grow"><b>{d.title}</b><div className="small muted">{projName(d.project_id)} · version {d.version}</div></div>
                  <DriveLink url={d.drive_url} label="Fichier" title={d.title} />
                </div>
              ))}
            </div>
          </section>
        </div>

        {sel !== 'all' && <section className="card card-pad">
          <div className="row" style={{ marginBottom: 8 }}><h2 className="sec grow" style={{ margin: 0 }}>Échanges sur « {projName(sel)} »</h2><DriveLink url={i.project.get(sel)?.drive_url} label="Dossier du projet" /></div>
          <Comments target_type="project" target_id={sel} clientMode title="Messages avec l'agence" />
        </section>}
        {sel === 'all' && projects.length > 0 && <div className="small muted" style={{ textAlign: 'center' }}>Choisissez un projet ci-dessus pour écrire à l'agence.</div>}
        <footer className="small muted" style={{ textAlign: 'center' }}>Une question ? Répondez dans un projet, l'équipe est prévenue. · {fmtDateFull(new Date())}</footer>
      </div>
      {review && <ReviewModal d={review.d} onClose={() => setReview(null)} />}
    </div>
  );
}

function ReviewModal({ d, onClose }) {
  const [note, setNote] = useState('');
  return (
    <Modal title="Demander une modification" onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Annuler</button>
      <button className="btn primary" disabled={!note.trim()} onClick={() => { A.clientReview(d.id, 'changes', note.trim()); onClose(); }}><Icon name="send" size={15} />Envoyer à l'agence</button></>}>
      <p className="small muted" style={{ marginTop: 0 }}>« {d.title} », version {d.version}. Dites-nous ce qu'il faut changer : l'agence reçoit votre demande et prépare une nouvelle version.</p>
      <textarea className="textarea" rows={5} autoFocus value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex. agrandir le logo, changer la couleur du titre…" aria-label="Votre demande" />
    </Modal>
  );
}
