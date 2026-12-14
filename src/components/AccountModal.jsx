import { useState } from 'react';
import { useStore, setMyPassword, signOut } from '../lib/store.js';
import { PALETTE, ROLES } from '../lib/constants.js';
import { Modal, Swatches, Icon, Avatar } from './ui.jsx';
import * as A from '../lib/actions.js';

/** Mon compte : nom, couleur, mot de passe de secours (si on se connecte d'habitude avec Google). */
export default function AccountModal({ onClose }) {
  const me = useStore((s) => s.me);
  const mode = useStore((s) => s.mode);
  const profile = useStore((s) => s.data.profiles.find((p) => p.id === s.me?.id)) || me;
  const [name, setName] = useState(profile.full_name || '');
  const [pw, setPw] = useState(''); const [pw2, setPw2] = useState('');
  const [msg, setMsg] = useState(null);
  const saveName = () => { const n = name.trim(); if (n && n !== profile.full_name) A.saveProfile(me.id, { full_name: n, initials: n.replace(/[^\p{L}]/gu, '').slice(0, 2).toUpperCase() }, 'Nom modifié'); };
  const savePw = async () => {
    try { await setMyPassword(pw); setPw(''); setPw2(''); setMsg({ ok: true, text: 'Mot de passe enregistré. Tu peux maintenant te connecter avec ton email et ce mot de passe, en plus de Google.' }); }
    catch (e) { setMsg({ ok: false, text: e.message }); }
  };
  return (
    <Modal title="Mon compte" onClose={onClose} footer={<><button className="btn ghost" onClick={signOut}><Icon name="logout" size={15} />Se déconnecter</button><span className="spacer" /><button className="btn primary" onClick={() => { saveName(); onClose(); }}>Fermer</button></>}>
      <div className="row" style={{ marginBottom: 12 }}><Avatar p={profile} size="lg" /><div><b>{profile.email}</b><div className="small muted">{ROLES[profile.role]}{mode === 'demo' ? ' · mode démo' : ''}</div></div></div>
      <div className="field"><label htmlFor="acn">Nom affiché</label><input id="acn" className="input" value={name} onChange={(e) => setName(e.target.value)} onBlur={saveName} /></div>
      <div className="field"><span className="label">Ma couleur dans le planning</span><Swatches value={profile.color} onChange={(c) => A.saveProfile(me.id, { color: c }, 'Couleur modifiée')} colors={PALETTE} /></div>
      {mode !== 'demo' && <div className="card card-pad col" style={{ gap: 8, marginTop: 8 }}>
        <b>Mot de passe de secours</b>
        <div className="small muted">Utile si tu n'as pas accès à ton compte Google : tu pourras te connecter avec ton email et ce mot de passe.</div>
        <div className="grid2">
          <input className="input" type="password" autoComplete="new-password" placeholder="Nouveau mot de passe (8 caractères min.)" value={pw} onChange={(e) => setPw(e.target.value)} aria-label="Nouveau mot de passe" />
          <input className="input" type="password" autoComplete="new-password" placeholder="Encore une fois" value={pw2} onChange={(e) => setPw2(e.target.value)} aria-label="Confirmer le mot de passe" />
        </div>
        <button className="btn" style={{ alignSelf: 'flex-start' }} disabled={pw.length < 8 || pw !== pw2} onClick={savePw}>Enregistrer le mot de passe</button>
        {msg && <div className={'small ' + (msg.ok ? 'ok-text' : 'danger-text')}>{msg.text}</div>}
      </div>}
    </Modal>
  );
}
