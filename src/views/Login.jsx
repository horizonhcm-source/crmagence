import { useState } from 'react';
import { useStore, demoLoginAs, signInPassword, resetPassword, setMyPassword, signInGoogle, googleEnabled, entry, displayLogin } from '../lib/store.js';
import { Avatar, Icon, Logo } from '../components/ui.jsx';
import { ROLES } from '../lib/constants.js';

export default function Login() {
  const mode = useStore((s) => s.mode);
  const profiles = useStore((s) => s.data.profiles);
  if (mode === 'demo') {
    const all = [['admin', 'Espace Adil'], ['member', 'Espace équipe'], ['client', 'Portail client']];
    const groups = entry() === 'client' ? all.filter((g) => g[0] === 'client') : all;
    return (
      <div className="login">
        <div className="login-card" style={{ width: 'min(520px, 100%)' }}>
          <Logo variant="signature-couleur" /><div style={{ textAlign: 'center' }}><div className="muted small">CRM · planning, projets, réalisations et portail client</div></div>
          <div className="card card-pad small" style={{ background: 'var(--accent-soft)', borderColor: '#FBD9D8' }}>
            <b>Mode démonstration.</b> Les données sont des exemples, enregistrées dans ce navigateur uniquement. Choisis un compte pour voir chaque espace.
          </div>
          {groups.map(([role, label]) => (
            <div key={role} className="col" style={{ gap: 6 }}>
              <span className="label">{label}</span>
              {profiles.filter((p) => p.role === role && p.active).map((p) => (
                <button key={p.id} className="who" onClick={() => demoLoginAs(p.id)}>
                  <Avatar p={p} size="lg" />
                  <div className="grow"><div style={{ fontWeight: 650 }}>{p.full_name}</div><div className="small muted">{ROLES[p.role]} · {p.login ? 'identifiant : ' + displayLogin(p) : p.email}</div></div>
                  <Icon name="right" />
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
    );
  }
  return <RealLogin />;
}

const GoogleG = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.6-.4-3.9z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z"/></svg>
);

function RealLogin() {
  const loginError = useStore((s) => s.loginError);
  const isClient = entry() === 'client';
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setMsg(null);
    try { await signInPassword(login.trim(), password); }
    catch (err) { setMsg({ ok: false, text: /Invalid login credentials/i.test(err.message) ? 'Identifiant ou mot de passe incorrect.' : err.message }); }
    setBusy(false);
  };
  return (
    <div className="login">
      <form className="login-card" onSubmit={submit}>
        <Logo variant="signature-couleur" />
        <div style={{ textAlign: 'center' }}><h2>{isClient ? 'Espace client' : 'Espace équipe'}</h2><div className="muted small">{isClient ? 'Suivez vos projets et validez nos réalisations.' : 'Planning, projets et réalisations de l\u2019agence.'}</div></div>
        {loginError && <div className="pill danger" style={{ height: 'auto', padding: '8px 10px', whiteSpace: 'normal' }}>{loginError}</div>}
        {googleEnabled() && <>
          <button type="button" className="google-btn" onClick={() => signInGoogle().catch((err) => setMsg({ ok: false, text: err.message }))}><GoogleG />Continuer avec Google</button>
          <div className="or">ou</div>
        </>}
        <div className="field"><label htmlFor="em">{isClient ? 'Identifiant' : 'Email ou identifiant'}</label><input id="em" className="input" autoComplete="username" autoCapitalize="none" spellCheck={false} required value={login} onChange={(e) => setLogin(e.target.value)} /></div>
        <div className="field"><label htmlFor="pw">Mot de passe</label><input id="pw" className="input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></div>
        {msg && <div className={'pill ' + (msg.ok ? 'ok' : 'danger')} style={{ height: 'auto', padding: '8px 10px', whiteSpace: 'normal' }}>{msg.text}</div>}
        <button className="btn primary" disabled={busy} type="submit">{busy ? '…' : 'Se connecter'}</button>
        {isClient
          ? <div className="small muted" style={{ textAlign: 'center' }}>Identifiant ou mot de passe perdu ? Contactez l'agence, elle vous en donne un nouveau.</div>
          : <button type="button" className="btn ghost sm" style={{ alignSelf: 'center' }} onClick={async () => {
              if (!login.includes('@')) { setMsg({ ok: false, text: 'Tape ton email (pas un identifiant) pour recevoir un lien, ou demande un nouveau mot de passe à Adil.' }); return; }
              try { await resetPassword(login.trim()); setMsg({ ok: true, text: 'Un lien pour choisir un nouveau mot de passe t\u2019a été envoyé.' }); } catch (err) { setMsg({ ok: false, text: err.message }); }
            }}>Mot de passe oublié ?</button>}
      </form>
    </div>
  );
}

/** Après une invitation ou « mot de passe oublié » : la personne choisit son mot de passe. */
export function SetPassword() {
  const me = useStore((s) => s.me);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [msg, setMsg] = useState(null);
  const ok = pw.length >= 8 && pw === pw2;
  const submit = async (e) => {
    e.preventDefault(); if (!ok) return;
    try { await setMyPassword(pw); } catch (err) { setMsg(err.message); }
  };
  return (
    <div className="login">
      <form className="login-card" onSubmit={submit}>
        <Logo variant="signature-couleur" /><div className="row"><div><h1 style={{ fontSize: 22 }}>Bienvenue{me?.full_name ? ' ' + me.full_name.split(' ')[0] : ''}</h1><div className="muted small">Choisis ton mot de passe pour les prochaines connexions.</div></div></div>
        <div className="field"><label htmlFor="np1">Nouveau mot de passe (8 caractères minimum)</label><input id="np1" className="input" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></div>
        <div className="field"><label htmlFor="np2">Encore une fois</label><input id="np2" className="input" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} /></div>
        {pw2 && pw !== pw2 && <div className="small danger-text">Les deux mots de passe ne sont pas identiques.</div>}
        {msg && <div className="small danger-text">{msg}</div>}
        <button className="btn primary" disabled={!ok} type="submit">Enregistrer</button>
      </form>
    </div>
  );
}
