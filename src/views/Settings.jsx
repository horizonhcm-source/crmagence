import { useState } from 'react';
import { useStore, resetDemo, getState, displayLogin } from '../lib/store.js';
import { idx } from '../lib/select.js';
import { ROLES, PALETTE } from '../lib/constants.js';
import { Icon, Avatar, Empty, Toggle, LazyInput } from '../components/ui.jsx';
import { fmtDateShort } from '../lib/dates.js';
import * as A from '../lib/actions.js';
import CreateAccount, { AccountActions, entryUrl } from '../components/CreateAccount.jsx';
import { fetchOld, planDmc, planPerso, applyImport } from '../lib/importer.js';

const TABS = [['team', 'Équipe et accès'], ['trash', 'Corbeille'], ['data', 'Données'], ['keys', 'Raccourcis']];

export default function Settings() {
  const [tab, setTab] = useState('team');
  return (
    <div className="page-inner">
      <div className="page-head"><div className="grow"><h1>Réglages</h1><p>Accès de l'équipe et des clients, corbeille, sauvegarde.</p></div></div>
      <div className="tabs">{TABS.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>
      {tab === 'team' && <TeamAccess />}
      {tab === 'trash' && <Trash />}
      {tab === 'data' && <DataTab />}
      {tab === 'keys' && <Keys />}
    </div>
  );
}

function TeamAccess() {
  const me = useStore((s) => s.me);
  const mode = useStore((s) => s.mode);
  const data = useStore((s) => s.data);
  const i = idx(data);
  const people = data.profiles.slice().sort((a, b) => ['admin', 'member', 'pending', 'client'].indexOf(a.role) - ['admin', 'member', 'pending', 'client'].indexOf(b.role) || (a.full_name || '').localeCompare(b.full_name || ''));
  return (
    <div className="col" style={{ gap: 16 }}>
      <div className="card">
        <div className="scroll-x"><table className="table">
          <thead><tr><th>Personne</th><th>Rôle</th><th>Client</th><th>Couleur</th><th>Capacité / sem.</th><th>Actif</th><th></th></tr></thead>
          <tbody>{people.map((p) => (
            <tr key={p.id}>
              <td><div className="row"><Avatar p={p} /><div><LazyInput className="input sm bare" value={p.full_name} onCommit={(v) => v.trim() && A.saveProfile(p.id, { full_name: v.trim() }, 'Nom modifié')} aria-label="Nom" /><div className="small muted">{p.login ? 'identifiant : ' + displayLogin(p) : p.email}</div></div></div></td>
              <td><select className="select sm" value={p.role} disabled={p.id === me.id} onChange={(e) => A.saveProfile(p.id, { role: e.target.value, client_id: e.target.value === 'client' ? p.client_id : null }, 'Rôle modifié')} aria-label="Rôle">
                {Object.entries(ROLES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></td>
              <td>{p.role === 'client' ? <select className="select sm" value={p.client_id || ''} onChange={(e) => A.saveProfile(p.id, { client_id: e.target.value || null }, 'Client modifié')} aria-label="Client"><option value="">À choisir</option>{i.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select> : <span className="muted">–</span>}</td>
              <td><input type="color" value={p.color || '#888888'} onChange={(e) => A.saveProfile(p.id, { color: e.target.value }, 'Couleur modifiée', )} aria-label="Couleur" style={{ width: 34, height: 26, border: 0, background: 'none', padding: 0 }} /></td>
              <td>{p.role === 'client' ? <span className="muted">–</span> : <LazyInput className="input sm" style={{ width: 70 }} type="number" value={String(p.capacity_hours ?? 40)} onCommit={(v) => A.saveProfile(p.id, { capacity_hours: Number(v) || 0 }, 'Capacité modifiée')} aria-label="Capacité en heures" />}</td>
              <td><Toggle checked={p.active} onChange={(v) => p.id !== me.id && A.saveProfile(p.id, { active: v }, v ? 'Accès réactivé' : 'Accès désactivé')} /></td>
              <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{p.id !== me.id && <AccountActions p={p} />}</td>
            </tr>
          ))}</tbody>
        </table></div>
      </div>
      <div className="card card-pad col" style={{ gap: 10 }}>
        <h3>Créer un compte</h3>
        <p className="small muted" style={{ margin: 0 }}>Le compte est créé directement, sans passer par Supabase. Lien équipe : <CopyLink url={entryUrl('team')} /> · Lien clients : <CopyLink url={entryUrl('client')} /></p>
        <CreateAccount clients={i.clients} />
      </div>
    </div>
  );
}

function CopyLink({ url }) {
  const [ok, setOk] = useState(false);
  return <button className="btn sm ghost" title="Copier le lien" onClick={() => { navigator.clipboard?.writeText(url); setOk(true); setTimeout(() => setOk(false), 1500); }}><b>{url.replace(/^https?:\/\//, '')}</b>{ok ? ' ✓ copié' : ''}</button>;
}
export { CopyLink };

const TRASH = [
  ['tasks', 'Tâches', (r) => r.title], ['projects', 'Projets', (r) => r.name], ['clients', 'Clients', (r) => r.name],
  ['deliverables', 'Réalisations', (r) => r.title], ['notes_links', 'Notes', (r) => r.title], ['broker_snapshots', 'Bilans Bourse', (r) => `${r.account_name} · ${fmtDateShort(r.snapshot_date)}`],
];
function Trash() {
  const data = useStore((s) => s.data);
  const [confirm, setConfirm] = useState(null);
  const all = TRASH.flatMap(([table, label, name]) => (data[table] || []).filter((r) => r.deleted_at).map((r) => ({ table, label, name: name(r) || 'Sans titre', r })))
    .sort((a, b) => b.r.deleted_at.localeCompare(a.r.deleted_at));
  if (!all.length) return <Empty icon="trash">La corbeille est vide.</Empty>;
  return (
    <div className="card">
      <div className="card-pad small muted">Tout ce qui est supprimé arrive ici. « Restaurer » le remet à sa place ; « Supprimer définitivement » ne peut pas être annulé.</div>
      <table className="table"><tbody>{all.map(({ table, label, name, r }) => (
        <tr key={table + r.id}>
          <td><span className="pill">{label}</span></td><td style={{ fontWeight: 600 }}>{name}</td><td className="small muted">supprimé le {fmtDateShort(r.deleted_at)}</td>
          <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
            <button className="btn sm" onClick={() => A.restoreRow(table, r.id)}><Icon name="undo" size={14} />Restaurer</button>{' '}
            {confirm === r.id
              ? <button className="btn sm danger" onClick={() => { A.purgeRow(table, r.id); setConfirm(null); }}>Confirmer la suppression</button>
              : <button className="btn sm ghost" onClick={() => setConfirm(r.id)}><Icon name="trash" size={14} />Supprimer définitivement</button>}
          </td>
        </tr>
      ))}</tbody></table>
    </div>
  );
}

function DataTab() {
  const mode = useStore((s) => s.mode);
  const [sure, setSure] = useState(false);
  const exportJson = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(getState().data, null, 2)], { type: 'application/json' }));
    a.download = `crm-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`; a.click();
  };
  return (
    <div className="col" style={{ gap: 12 }}>
      <div className="card card-pad col" style={{ gap: 8 }}>
        <h3>Mode actuel : {mode === 'demo' ? 'démonstration' : 'Supabase (données réelles)'}</h3>
        <div className="small muted">{mode === 'demo'
          ? 'Les données restent dans ce navigateur. Pour passer en réel, renseigne les clés Supabase dans config.js (voir le guide d’installation).'
          : 'Les données sont dans ta base Supabase, partagées en temps réel avec l’équipe.'}</div>
      </div>
      <div className="card card-pad row wrap" style={{ gap: 10 }}>
        <div className="grow"><h3>Sauvegarde</h3><div className="small muted">Télécharge toutes les données visibles dans un fichier JSON.</div></div>
        <button className="btn" onClick={exportJson}><Icon name="download" size={16} />Exporter en JSON</button>
      </div>
      <Importer />
      {mode === 'demo' && <div className="card card-pad row wrap" style={{ gap: 10 }}>
        <div className="grow"><h3>Repartir de zéro</h3><div className="small muted">Remet les données de démonstration d'origine dans ce navigateur.</div></div>
        {sure ? <button className="btn danger" onClick={() => { resetDemo(); setSure(false); }}>Oui, réinitialiser</button> : <button className="btn" onClick={() => setSure(true)}>Réinitialiser la démo</button>}
      </div>}
    </div>
  );
}

function Keys() {
  const K = [['N', 'Nouvelle tâche'], ['Ctrl K ou /', 'Rechercher partout'], ['Ctrl Z', 'Annuler la dernière action'], ['T', 'Planning : aujourd’hui'],
    ['← →', 'Planning : période précédente / suivante'], ['D W M K L', 'Planning : jour, semaine, mois, tableau, liste'], ['Échap', 'Fermer un panneau'],
    ['Glisser', 'Déplacer une tâche, la planifier, la confier à quelqu’un'], ['Cliquer-glisser dans le planning', 'Créer une tâche sur ce créneau'], ['Bord bas d’une carte', 'Changer la durée']];
  return <div className="card"><table className="table"><tbody>{K.map(([k, l]) => <tr key={k}><td style={{ width: 220 }}><span className="kbd">{k}</span></td><td>{l}</td></tr>)}</tbody></table></div>;
}

/** Import des anciennes apps : on lit l'ancien projet Supabase, on montre ce qui sera créé, puis on importe en un clic (annulable). */
function Importer() {
  const data = useStore((s) => s.data);
  const me = useStore((s) => s.me);
  const i = idx(data);
  const [kind, setKind] = useState('dmc');
  const [f, setF] = useState({ url: '', key: '', email: me.email || '', password: '' });
  const [raw, setRaw] = useState(null);
  const [map, setMap] = useState({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState('');
  const read = async () => {
    setBusy(true); setErr(''); setRaw(null); setDone('');
    try {
      const r = await fetchOld(kind, f);
      if (kind === 'dmc') {
        const m = {};
        r.members.forEach((x) => { const hit = i.staff.find((p) => (p.full_name || '').toLowerCase().split(' ')[0] === (x.name || '').toLowerCase().split(' ')[0]); m[x.id] = hit ? hit.id : me.id; });
        setMap(m);
      }
      setRaw(r);
    } catch (e) { setErr(e.message || String(e)); }
    setBusy(false); setF((o) => ({ ...o, password: '' }));
  };
  const plan = raw ? (kind === 'dmc' ? planDmc(raw, map) : planPerso(raw)) : null;
  const go = () => { applyImport(kind === 'dmc' ? 'Import de l\u2019ancien CRM DMC' : 'Import de l\u2019app perso', plan.ops); setDone(plan.summary.join(', ')); setRaw(null); };
  return (
    <div className="card card-pad col" style={{ gap: 12 }}>
      <div><h3>Importer mes anciennes données</h3><div className="small muted">Lit ton ancien projet Supabase (sans rien y modifier) et recopie tout ici. Les clients et projets qui existent déjà sont réutilisés. Un clic sur « Annuler » défait l'import.</div></div>
      <div className="seg" style={{ alignSelf: 'flex-start' }}>
        <button className={kind === 'dmc' ? 'on' : ''} onClick={() => { setKind('dmc'); setRaw(null); }}>Ancien CRM DMC</button>
        <button className={kind === 'perso' ? 'on' : ''} onClick={() => { setKind('perso'); setRaw(null); }}>App perso (Life OS)</button>
      </div>
      <div className="small muted">{kind === 'dmc'
        ? 'L\u2019adresse et la clé se trouvent dans le fichier index.html de l\u2019ancien CRM (ligne createClient).'
        : 'L\u2019adresse et la clé se trouvent dans le fichier config.js de l\u2019app perso. Tu tapes ton mot de passe toi-même : il sert une seule fois et n\u2019est jamais enregistré.'}</div>
      <div className="grid2">
        <div className="field"><label htmlFor="iu">Adresse Supabase de l'ancienne app</label><input id="iu" className="input" placeholder="https://xxxx.supabase.co" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} /></div>
        <div className="field"><label htmlFor="ik">Clé publique (anon / publishable)</label><input id="ik" className="input" value={f.key} onChange={(e) => setF({ ...f, key: e.target.value })} /></div>
      </div>
      {kind === 'perso' && <div className="grid2">
        <div className="field"><label htmlFor="ie">Email de connexion</label><input id="ie" className="input" type="email" autoComplete="username" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
        <div className="field"><label htmlFor="ip">Mot de passe de l'app perso</label><input id="ip" className="input" type="password" autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></div>
      </div>}
      <div className="row"><button className="btn" disabled={busy || !f.url || !f.key || (kind === 'perso' && !f.password)} onClick={read}>{busy ? 'Lecture…' : 'Lire les anciennes données'}</button>{err && <span className="small danger-text">{err}</span>}{done && <span className="small ok-text">Importé : {done}.</span>}</div>
      {raw && kind === 'dmc' && raw.members.length > 0 && <div className="col" style={{ gap: 6 }}>
        <span className="label">À qui reviennent les tâches de chaque ancien membre ?</span>
        {raw.members.map((m) => <div key={m.id} className="row"><span style={{ width: 140 }}>{m.name}</span><select className="select sm" value={map[m.id] || me.id} onChange={(e) => setMap({ ...map, [m.id]: e.target.value })}>{i.staff.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}</select></div>)}
      </div>}
      {plan && <div className="row wrap" style={{ gap: 8, padding: 12, background: 'var(--surface-2)', borderRadius: 10 }}>
        <span className="grow">Prêt à importer : <b>{plan.summary.join(' · ')}</b></span>
        <button className="btn primary" onClick={go}><Icon name="download" size={16} />Importer</button>
      </div>}
    </div>
  );
}
