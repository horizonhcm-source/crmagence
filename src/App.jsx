import { useEffect, useState } from 'react';
import { useStore, undo, hideToast, signOut, setState, getState } from './lib/store.js';
import { idx } from './lib/select.js';
import { DragGhost } from './lib/drag.jsx';
import { Icon, Avatar, useRoute, go, Logo, FilePreviewHost } from './components/ui.jsx';
import AccountModal from './components/AccountModal.jsx';
import TaskPanel from './components/TaskPanel.jsx';
import DeliverablePanel from './components/DeliverablePanel.jsx';
import Palette from './components/Palette.jsx';
import Login, { SetPassword } from './views/Login.jsx';
import Planning from './views/Planning.jsx';
import Today from './views/Today.jsx';
import Projects, { ProjectDetail } from './views/Projects.jsx';
import Clients, { ClientDetail } from './views/Clients.jsx';
import Deliverables from './views/Deliverables.jsx';
import Team from './views/Team.jsx';
import Reports from './views/Reports.jsx';
import Bourse from './views/Bourse.jsx';
import Notes from './views/Notes.jsx';
import Settings from './views/Settings.jsx';
import Portal from './views/Portal.jsx';
import * as A from './lib/actions.js';

export default function App() {
  const status = useStore((s) => s.status);
  const me = useStore((s) => s.me);
  const error = useStore((s) => s.error);
  const askPassword = useStore((s) => s.askPassword);
  if (status === 'loading') return <div className="login"><div className="login-card" style={{ alignItems: 'center' }}><Logo variant="signature-couleur" /><div className="muted">Chargement…</div></div></div>;
  if (status === 'error') return <div className="login"><div className="login-card"><h2>Oups</h2><p>{error}</p><button className="btn" onClick={() => location.reload()}>Réessayer</button></div></div>;
  if (askPassword && me && (status === 'pending' || status === 'ready') && me.role !== 'client') return <SetPassword />;
  if (status === 'pending') return <div className="login"><div className="login-card"><h2>Compte en attente</h2><p className="muted">Ton compte existe, mais Adil doit encore lui donner un rôle. Reviens un peu plus tard.</p><button className="btn" onClick={signOut}>Se déconnecter</button></div></div>;
  if (status === 'login' || !me) return <Login />;
  return <><Root me={me} /><Toast /><DragGhost /><FilePreviewHost /></>;
}

function Root({ me }) {
  const route = useRoute();
  const preview = useStore((s) => s.preview);
  if (me.role === 'client') return <Portal clientId={me.client_id} />;
  if (route[0] === 'portal-preview' && me.role === 'admin') return <Portal clientId={route[1]} preview />;
  return <Shell me={me} route={route} preview={preview} />;
}

const NAV = [
  { id: 'today', label: "Aujourd'hui", icon: 'today' },
  { id: 'planning', label: 'Planning', icon: 'calendar' },
  { id: 'projects', label: 'Projets', icon: 'folder' },
  { id: 'clients', label: 'Clients', icon: 'briefcase', admin: true },
  { id: 'deliverables', label: 'Réalisations', icon: 'star' },
  { id: 'team', label: 'Équipe', icon: 'users' },
  { id: 'reports', label: 'Compte rendu', icon: 'chart' },
];
const PERSO = [
  { id: 'bourse', label: 'Bourse', icon: 'wallet' },
  { id: 'notes', label: 'Notes et liens', icon: 'note' },
];

function Shell({ me, route }) {
  const data = useStore((s) => s.data);
  const panel = useStore((s) => s.panel);
  const mode = useStore((s) => s.mode);
  const canUndo = useStore((s) => s.canUndo);
  const [menu, setMenu] = useState(false);
  const [palette, setPalette] = useState(false);
  const [account, setAccount] = useState(false);
  const i = idx(data);
  const page = route[0] || 'today';
  const isAdmin = me.role === 'admin';
  const pending = i.deliverables.filter((d) => isAdmin ? ['draft', 'internal_review', 'changes'].includes(d.status) : d.status === 'changes' && d.created_by === me.id).length;

  useEffect(() => {
    const h = (e) => {
      const typing = e.target.closest?.('input, textarea, select, [contenteditable]');
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.shiftKey && !typing) { e.preventDefault(); undo(); }
      else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette(true); }
      else if (!typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (e.key === 'n') { e.preventDefault(); const id = A.createTask({ title: 'Nouvelle tâche', label: 'Tâche créée (à planifier)' }); A.openPanel('task', id); }
        else if (e.key === '/') { e.preventDefault(); setPalette(true); }
      }
    };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  }, []);
  useEffect(() => { setMenu(false); }, [page]);

  const allowed = (id) => isAdmin || !['clients', 'bourse', 'notes', 'settings'].includes(id);
  const body = (() => {
    if (!allowed(page)) return <Today />;
    switch (page) {
      case 'planning': return <Planning />;
      case 'projects': return route[1] ? <ProjectDetail id={route[1]} /> : <Projects />;
      case 'clients': return route[1] ? <ClientDetail id={route[1]} /> : <Clients />;
      case 'deliverables': return <Deliverables />;
      case 'team': return <Team />;
      case 'reports': return <Reports />;
      case 'bourse': return <Bourse />;
      case 'notes': return <Notes />;
      case 'settings': return <Settings />;
      default: return <Today />;
    }
  })();

  return (
    <div className="shell">
      {menu && <div className="scrim" onClick={() => setMenu(false)} />}
      <nav className={'side' + (menu ? ' open' : '')} aria-label="Navigation principale">
        <div className="brand"><Logo variant="horizon-inverse" /><div className="brand-sub">CRM · {isAdmin ? 'Espace Adil' : 'Espace équipe'}</div></div>
        <button className="nav-item" onClick={() => setPalette(true)} style={{ background: 'var(--side-2)', color: 'var(--side-muted)' }}><Icon name="search" />Rechercher<span className="kbd" style={{ marginLeft: 'auto', background: 'transparent', color: 'var(--side-muted)', borderColor: '#26325E' }}>Ctrl K</span></button>
        <div className="nav-title">Agence</div>
        {NAV.filter((n) => !n.admin || isAdmin).map((n) => (
          <a key={n.id} href={'#/' + n.id} className={'nav-item' + (page === n.id ? ' on' : '')}><Icon name={n.icon} />{n.label}{n.id === 'deliverables' && pending > 0 && <span className="nav-badge">{pending}</span>}</a>
        ))}
        {isAdmin && <>
          <div className="nav-title"><Icon name="lock" size={11} /> Perso (visible par toi seul)</div>
          {PERSO.map((n) => <a key={n.id} href={'#/' + n.id} className={'nav-item' + (page === n.id ? ' on' : '')}><Icon name={n.icon} />{n.label}</a>)}
        </>}
        <div className="side-foot">
          {isAdmin && <a href="#/settings" className={'nav-item' + (page === 'settings' ? ' on' : '')}><Icon name="settings" />Réglages</a>}
          <div className="me"><button className="me-btn" onClick={() => setAccount(true)} title="Mon compte"><Avatar p={me} /></button><div className="grow" role="button" tabIndex={0} style={{ cursor: 'pointer' }} onClick={() => setAccount(true)}><div className="ellipsis" style={{ fontWeight: 600 }}>{me.full_name}</div><div className="small" style={{ color: 'var(--side-muted)' }}>{mode === 'demo' ? 'Mode démo' : me.email}</div></div>
            <button className="btn sm ghost icon" style={{ color: 'var(--side-muted)' }} onClick={signOut} aria-label={mode === 'demo' ? 'Changer de compte' : 'Se déconnecter'} title={mode === 'demo' ? 'Changer de compte' : 'Se déconnecter'}><Icon name="logout" size={16} /></button></div>
        </div>
      </nav>
      <main className="main">
        <div className="topbar" style={{ minHeight: 52, display: page === 'planning' ? 'none' : 'flex' }}>
          <button className="btn ghost icon menu-btn" onClick={() => setMenu(true)} aria-label="Ouvrir le menu"><Icon name="menu" /></button>
          <span className="spacer" />
          <button className="btn sm ghost" disabled={!canUndo} onClick={undo} title="Annuler (Ctrl Z)"><Icon name="undo" size={16} />Annuler</button>
          <button className="btn sm primary" onClick={() => { const id = A.createTask({ title: 'Nouvelle tâche', label: 'Tâche créée (à planifier)' }); A.openPanel('task', id); }}><Icon name="plus" size={16} />Nouvelle tâche <span className="kbd" style={{ background: 'transparent', color: '#ddd', borderColor: '#555' }}>N</span></button>
        </div>
        {page === 'planning' && <button className="btn icon menu-btn" style={{ position: 'fixed', left: 10, bottom: 12, zIndex: 40 }} onClick={() => setMenu(true)} aria-label="Ouvrir le menu"><Icon name="menu" /></button>}
        <div className="page" style={page === 'planning' ? { overflow: 'hidden' } : null}>{body}</div>
      </main>
      {panel?.type === 'task' && <TaskPanel key={panel.id} id={panel.id} />}
      {panel?.type === 'deliverable' && <DeliverablePanel key={panel.id} id={panel.id} />}
      {palette && <Palette onClose={() => setPalette(false)} />}
      {account && <AccountModal onClose={() => setAccount(false)} />}
    </div>
  );
}

function Toast() {
  const t = useStore((s) => s.toast);
  if (!t) return null;
  return (
    <div className={'toast' + (t.kind === 'error' ? ' error' : '')} role="status">
      <span>{t.msg}</span>
      {t.undo && <button className="btn sm" onClick={() => { hideToast(); undo(); }}><Icon name="undo" size={14} />Annuler</button>}
      <button className="btn sm ghost icon" style={{ background: 'transparent', color: '#fff' }} onClick={hideToast} aria-label="Fermer"><Icon name="x" size={14} /></button>
    </div>
  );
}
