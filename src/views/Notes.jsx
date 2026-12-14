import { useState } from 'react';
import { useStore } from '../lib/store.js';
import { idx, projectLabel, visibleProjects } from '../lib/select.js';
import { Icon, Modal, Empty } from '../components/ui.jsx';
import { fmtDateShort } from '../lib/dates.js';
import * as A from '../lib/actions.js';

const norm = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Notes et liens (perso) : idées, ressources, liens Drive, rattachés ou non à un projet. */
export default function Notes() {
  const me = useStore((s) => s.me);
  const data = useStore((s) => s.data);
  const i = idx(data);
  const [q, setQ] = useState('');
  const [tag, setTag] = useState(null);
  const [edit, setEdit] = useState(null);
  const notes = data.notes_links.filter((n) => !n.deleted_at).sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''));
  const tags = [...new Set(notes.flatMap((n) => (n.tags || '').split(',').map((t) => t.trim()).filter(Boolean)))].sort();
  const list = notes.filter((n) => (!tag || (n.tags || '').split(',').map((t) => t.trim()).includes(tag))
    && (!q || norm(`${n.title} ${n.body} ${n.tags} ${n.url}`).includes(norm(q))));
  return (
    <div className="page-inner">
      <div className="page-head">
        <div className="grow"><h1><Icon name="lock" size={18} /> Notes et liens</h1><p>Ton carnet privé : idées, ressources, liens vers le Drive.</p></div>
        <button className="btn primary" onClick={() => setEdit({ isNew: true, row: { title: '', url: '', body: '', tags: tag || '', project_id: null } })}><Icon name="plus" size={16} />Nouvelle note</button>
      </div>
      <div className="row wrap" style={{ gap: 8, marginBottom: 14 }}>
        <div className="search"><Icon name="search" size={16} /><input className="input" placeholder="Chercher…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <button className={'chip' + (!tag ? ' on' : '')} onClick={() => setTag(null)}>Toutes</button>
        {tags.map((t) => <button key={t} className={'chip' + (tag === t ? ' on' : '')} onClick={() => setTag(tag === t ? null : t)}>#{t}</button>)}
      </div>
      {list.length === 0 && <Empty icon="note">{notes.length ? 'Aucune note ne correspond.' : 'Aucune note pour l’instant.'}</Empty>}
      <div className="cards">
        {list.map((n) => (
          <div key={n.id} className="card card-pad col note-card" style={{ gap: 8, cursor: 'pointer' }} onClick={() => setEdit({ row: n })}>
            <div className="row"><b className="grow">{n.title || 'Sans titre'}</b>{n.url && <a className="btn sm ghost icon" href={n.url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} aria-label="Ouvrir le lien"><Icon name="external" size={15} /></a>}</div>
            {n.body && <div className="small" style={{ whiteSpace: 'pre-wrap', display: '-webkit-box', WebkitLineClamp: 5, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{n.body}</div>}
            <div className="row wrap small muted" style={{ gap: 6, marginTop: 'auto' }}>
              {n.project_id && <span className="pill">{projectLabel(i, n.project_id)}</span>}
              {(n.tags || '').split(',').map((t) => t.trim()).filter(Boolean).map((t) => <span key={t}>#{t}</span>)}
              <span className="spacer" />{fmtDateShort(n.updated_at)}
            </div>
          </div>
        ))}
      </div>
      {edit && <NoteModal {...edit} projects={visibleProjects(i, me)} i={i} onClose={() => setEdit(null)} />}
    </div>
  );
}

function NoteModal({ row, isNew, projects, i, onClose }) {
  const [f, setF] = useState(row);
  const set = (k, v) => setF((o) => ({ ...o, [k]: v }));
  const save = () => { if (!f.title.trim() && !f.body.trim()) return; A.saveNote({ id: f.id, title: f.title.trim(), url: f.url, body: f.body, tags: f.tags, project_id: f.project_id || null }, isNew); onClose(); };
  return (
    <Modal title={isNew ? 'Nouvelle note' : 'Note'} onClose={onClose} footer={<>
      {!isNew && <button className="btn ghost danger" onClick={() => { A.trashNote(f.id); onClose(); }}><Icon name="trash" size={15} />Supprimer</button>}
      <span className="spacer" /><button className="btn ghost" onClick={onClose}>Annuler</button><button className="btn primary" onClick={save}>Enregistrer</button></>}>
      <div className="field"><label htmlFor="nt">Titre</label><input id="nt" className="input" autoFocus value={f.title} onChange={(e) => set('title', e.target.value)} /></div>
      <div className="field"><label htmlFor="nu">Lien (Drive, site…)</label><input id="nu" className="input" placeholder="https://" value={f.url} onChange={(e) => set('url', e.target.value)} /></div>
      <div className="field"><label htmlFor="nb">Contenu</label><textarea id="nb" className="textarea" rows={6} value={f.body} onChange={(e) => set('body', e.target.value)} /></div>
      <div className="grid2">
        <div className="field"><label htmlFor="ng">Étiquettes (séparées par des virgules)</label><input id="ng" className="input" value={f.tags} onChange={(e) => set('tags', e.target.value)} /></div>
        <div className="field"><label htmlFor="np">Projet</label><select id="np" className="select" value={f.project_id || ''} onChange={(e) => set('project_id', e.target.value)}><option value="">Aucun</option>{projects.map((p) => <option key={p.id} value={p.id}>{projectLabel(i, p.id)}</option>)}</select></div>
      </div>
    </Modal>
  );
}
