import { useState } from 'react';
import { useStore } from '../lib/store.js';
import { idx } from '../lib/select.js';
import { addComment } from '../lib/actions.js';
import { Avatar, Icon, Toggle } from './ui.jsx';
import { fmtDateShort, fmtTime } from '../lib/dates.js';

export function Comments({ target_type, target_id, allowClient = true, clientMode = false, title = 'Discussion' }) {
  const me = useStore((s) => s.me);
  const data = useStore((s) => s.data);
  const i = idx(data);
  const [body, setBody] = useState('');
  const [toClient, setToClient] = useState(clientMode);
  const list = data.comments.filter((c) => c.target_type === target_type && c.target_id === target_id && !c.deleted_at && (!clientMode || c.client_visible))
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  const send = () => { addComment(target_type, target_id, body, clientMode || toClient); setBody(''); };
  return (
    <div className="col" style={{ gap: 10 }}>
      <span className="label">{title}</span>
      {list.length === 0 && <div className="small muted">Aucun message pour l'instant.</div>}
      {list.map((c) => {
        const a = i.profile.get(c.author_id);
        const isClient = a ? a.role === 'client' : clientMode ? false : true;
        return (
          <div key={c.id} className={'comment' + (isClient ? ' client' : '')}>
            {a ? <Avatar p={a} /> : <span className="avatar" style={{ '--c': '#E53935' }}>AG</span>}
            <div className="bubble">
              <div className="row small" style={{ gap: 6 }}><b>{a?.full_name || 'Agence'}</b><span className="muted">{fmtDateShort(c.created_at)} {fmtTime(new Date(c.created_at))}</span>
                {!clientMode && c.client_visible && <span className="pill info" style={{ height: 18 }}>visible client</span>}</div>
              <div style={{ whiteSpace: 'pre-wrap' }}>{c.body}</div>
            </div>
          </div>
        );
      })}
      <textarea className="textarea" rows={2} placeholder={clientMode ? 'Écrire à l’agence…' : 'Écrire un message…'} value={body} onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send(); }} aria-label="Message" />
      <div className="row">
        {allowClient && !clientMode && <Toggle checked={toClient} onChange={setToClient} label="Visible par le client" />}
        <span className="spacer" />
        <button className="btn sm primary" disabled={!body.trim()} onClick={send}><Icon name="send" size={14} />Envoyer</button>
      </div>
    </div>
  );
}
