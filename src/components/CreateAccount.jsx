import { useState } from 'react';
import { useStore, adminUsers, displayLogin } from '../lib/store.js';
import { Icon, Modal } from './ui.jsx';

const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '').slice(0, 30);
export const genPassword = () => {
  const a = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const r = crypto.getRandomValues(new Uint32Array(10));
  return Array.from(r, (n) => a[n % a.length]).join('');
};
/** Adresse de la porte d'entrée (même site, chemin /client ou /equipe). */
export const entryUrl = (kind) => window.location.origin + window.location.pathname.replace(/\/(equipe|client)\/?$/i, '').replace(/\/$/, '') + (kind === 'client' ? '/client' : '/equipe');
export const accessMessage = ({ name, kind, login, password }) =>
  `Bonjour ${name},\n\nVoici votre accès à ${kind === 'client' ? 'votre espace client' : 'l’espace équipe'} Horizon :\n${entryUrl(kind)}\n\nIdentifiant : ${login}\nMot de passe : ${password}\n\nÀ bientôt,\nHorizon Communication et Marketing`;

async function copy(text, setCopied) {
  try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { setCopied('fail'); }
}

/** Créer un compte (identifiant + mot de passe) sans passer par Supabase. */
export default function CreateAccount({ clientId, clients = [], defaultName = '' }) {
  const [f, setF] = useState({ full_name: defaultName, login: slug(defaultName), password: genPassword(), role: clientId ? 'client' : 'member', client_id: clientId || '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(null);
  const [copied, setCopied] = useState(false);
  const set = (k, v) => setF((o) => ({ ...o, [k]: v, ...(k === 'full_name' && (!o.login || o.login === slug(o.full_name)) ? { login: slug(v) } : {}) }));
  const valid = f.login.trim().length >= 3 && f.password.length >= 8 && (f.role !== 'client' || f.client_id);
  const create = async () => {
    setBusy(true); setErr('');
    try {
      await adminUsers('create', { ...f, login: f.login.trim().toLowerCase(), full_name: f.full_name.trim() || f.login });
      setDone({ name: f.full_name.trim() || f.login, kind: f.role === 'client' ? 'client' : 'team', login: f.login.trim().toLowerCase(), password: f.password });
      setF((o) => ({ ...o, full_name: '', login: '', password: genPassword() }));
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  return (
    <div className="col" style={{ gap: 8 }}>
      <div className="grid2">
        <div className="field"><label>Nom affiché</label><input className="input" placeholder={clientId ? 'Ex. Fidelis' : 'Ex. Adam'} value={f.full_name} onChange={(e) => set('full_name', e.target.value)} /></div>
        <div className="field"><label>Identifiant de connexion</label><input className="input" autoCapitalize="none" spellCheck={false} placeholder="ex. fidelis, ou un email" value={f.login} onChange={(e) => set('login', e.target.value.toLowerCase().replace(/\s/g, ''))} /></div>
      </div>
      <div className="row wrap" style={{ gap: 8, alignItems: 'flex-end' }}>
        <div className="field" style={{ flex: '1 1 180px', margin: 0 }}><label>Mot de passe (à lui donner)</label><input className="input tnum" value={f.password} onChange={(e) => set('password', e.target.value)} /></div>
        <button type="button" className="btn" onClick={() => set('password', genPassword())}><Icon name="repeat" size={15} />Générer</button>
        {!clientId && <select className="select" style={{ width: 'auto' }} value={f.role} onChange={(e) => set('role', e.target.value)} aria-label="Rôle">
          <option value="member">Équipe</option><option value="client">Client</option><option value="admin">Administrateur</option></select>}
        {!clientId && f.role === 'client' && <select className="select" style={{ width: 'auto' }} value={f.client_id} onChange={(e) => set('client_id', e.target.value)} aria-label="Client">
          <option value="">Quel client ?</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}
        <button className="btn primary" disabled={!valid || busy} onClick={create}><Icon name="plus" size={16} />{busy ? 'Création…' : 'Créer le compte'}</button>
      </div>
      {err && <div className="small danger-text">{err}</div>}
      {done && (
        <div className="card card-pad col" style={{ gap: 8, background: 'var(--ok-soft)', borderColor: 'transparent' }}>
          <b className="ok-text">Compte créé. Envoie-lui ce message :</b>
          <pre className="small" style={{ margin: 0, whiteSpace: 'pre-wrap', fontFamily: 'inherit' }}>{accessMessage(done)}</pre>
          <div className="row"><button className="btn sm" onClick={() => copy(accessMessage(done), setCopied)}><Icon name="copy" size={14} />{copied === true ? 'Copié' : 'Copier le message'}</button>
            {copied === 'fail' && <span className="small muted">Copie impossible ici : sélectionne le texte.</span>}<span className="spacer" /><button className="btn sm ghost" onClick={() => setDone(null)}>OK</button></div>
          <div className="small muted">Le mot de passe n'est plus affiché ensuite. S'il le perd, « Nouveau mot de passe » sur son compte.</div>
        </div>
      )}
    </div>
  );
}

/** Actions sur un compte existant : nouveau mot de passe, suppression. */
export function AccountActions({ p }) {
  const me = useStore((s) => s.me);
  const [open, setOpen] = useState(null);
  if (p.id === me.id) return null;
  return (
    <>
      <button className="btn sm ghost" onClick={() => setOpen('pw')} title="Donner un nouveau mot de passe"><Icon name="lock" size={14} />Mot de passe</button>
      <button className="btn sm ghost icon" onClick={() => setOpen('del')} aria-label="Supprimer le compte" title="Supprimer le compte"><Icon name="trash" size={14} /></button>
      {open === 'pw' && <NewPassword p={p} onClose={() => setOpen(null)} />}
      {open === 'del' && <DeleteAccount p={p} onClose={() => setOpen(null)} />}
    </>
  );
}

function NewPassword({ p, onClose }) {
  const [pw, setPw] = useState(genPassword());
  const [state, setStateL] = useState(null);
  const [copied, setCopied] = useState(false);
  const kind = p.role === 'client' ? 'client' : 'team';
  const save = async () => { setStateL('busy'); try { await adminUsers('set_password', { id: p.id, password: pw }); setStateL('ok'); } catch (e) { setStateL(e.message); } };
  const msg = accessMessage({ name: p.full_name, kind, login: displayLogin(p), password: pw });
  return (
    <Modal title={`Nouveau mot de passe pour ${p.full_name}`} onClose={onClose} footer={state === 'ok'
      ? <><button className="btn" onClick={() => copy(msg, setCopied)}><Icon name="copy" size={14} />{copied === true ? 'Copié' : 'Copier le message'}</button><button className="btn primary" onClick={onClose}>Terminé</button></>
      : <><button className="btn ghost" onClick={onClose}>Annuler</button><button className="btn primary" disabled={pw.length < 8 || state === 'busy'} onClick={save}>Enregistrer</button></>}>
      <div className="small muted" style={{ marginBottom: 8 }}>Identifiant : <b>{displayLogin(p)}</b></div>
      <div className="row"><input className="input tnum" value={pw} onChange={(e) => setPw(e.target.value)} disabled={state === 'ok'} aria-label="Nouveau mot de passe" /><button className="btn" disabled={state === 'ok'} onClick={() => setPw(genPassword())}><Icon name="repeat" size={15} />Générer</button></div>
      {state === 'ok' && <pre className="small" style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', background: 'var(--ok-soft)', padding: 10, borderRadius: 8 }}>{msg}</pre>}
      {state && !['ok', 'busy'].includes(state) && <div className="small danger-text">{state}</div>}
    </Modal>
  );
}

function DeleteAccount({ p, onClose }) {
  const [err, setErr] = useState('');
  const del = async () => { try { await adminUsers('delete', { id: p.id }); onClose(); } catch (e) { setErr(e.message); } };
  return (
    <Modal title="Supprimer ce compte ?" onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Annuler</button><button className="btn danger" onClick={del}>Supprimer définitivement</button></>}>
      <p style={{ marginTop: 0 }}><b>{p.full_name}</b> ({displayLogin(p)}) ne pourra plus se connecter. Ses tâches, commentaires et validations restent dans le CRM. Cette action ne peut pas être annulée ; pour couper l'accès temporairement, utilise plutôt l'interrupteur « Actif ».</p>
      {err && <div className="small danger-text">{err}</div>}
    </Modal>
  );
}
