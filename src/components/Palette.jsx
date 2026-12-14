import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../lib/store.js';
import { idx, visibleTasks, visibleProjects, projectLabel, projectIdsOf } from '../lib/select.js';
import { Icon, useEscape, go } from './ui.jsx';
import * as A from '../lib/actions.js';

const norm = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Recherche globale (Ctrl K) : tâches, projets, clients, réalisations et actions rapides. */
export default function Palette({ onClose }) {
  const me = useStore((s) => s.me);
  const data = useStore((s) => s.data);
  const i = idx(data);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const listRef = useRef(null);
  useEscape(onClose);
  const isAdmin = me.role === 'admin';

  const items = useMemo(() => {
    const n = norm(q.trim());
    const out = [];
    const actions = [
      { icon: 'plus', label: 'Nouvelle tâche', hint: 'N', run: () => { const id = A.createTask({ title: q.trim() || 'Nouvelle tâche', label: 'Tâche créée (à planifier)' }); A.openPanel('task', id); } },
      { icon: 'today', label: "Aller à Aujourd'hui", run: () => go('today') },
      { icon: 'calendar', label: 'Aller au planning', run: () => go('planning') },
      { icon: 'folder', label: 'Aller aux projets', run: () => go('projects') },
      { icon: 'star', label: 'Aller aux réalisations', run: () => go('deliverables') },
      { icon: 'users', label: "Voir la charge de l'équipe", run: () => go('team') },
      { icon: 'chart', label: 'Compte rendu', run: () => go('reports') },
      ...(isAdmin ? [
        { icon: 'briefcase', label: 'Aller aux clients', run: () => go('clients') },
        { icon: 'wallet', label: 'Bourse', run: () => go('bourse') },
        { icon: 'note', label: 'Notes et liens', run: () => go('notes') },
        { icon: 'settings', label: 'Réglages', run: () => go('settings') },
      ] : []),
    ];
    actions.forEach((a) => { if (!n || norm(a.label).includes(n)) out.push({ ...a, group: 'Actions' }); });
    if (!n) return out;
    visibleProjects(i, me).forEach((p) => { if (norm(projectLabel(i, p.id)).includes(n)) out.push({ group: 'Projets', icon: p.space === 'personal' ? 'lock' : 'folder', label: projectLabel(i, p.id), run: () => go('projects/' + p.id) }); });
    if (isAdmin) i.clients.forEach((c) => { if (norm(c.name).includes(n)) out.push({ group: 'Clients', icon: 'briefcase', label: c.name, run: () => go('clients/' + c.id) }); });
    visibleTasks(i, me).filter((t) => norm(t.title).includes(n)).slice(0, 25).forEach((t) => {
      const pid = projectIdsOf(i, t.id)[0];
      out.push({ group: 'Tâches', icon: t.status === 'done' ? 'check' : 'list', label: t.title, sub: pid ? projectLabel(i, pid) : (t.space === 'personal' ? 'Perso' : ''), run: () => A.openPanel('task', t.id) });
    });
    i.deliverables.filter((d) => norm(d.title).includes(n)).slice(0, 10).forEach((d) => out.push({ group: 'Réalisations', icon: 'star', label: d.title, sub: projectLabel(i, d.project_id), run: () => A.openPanel('deliverable', d.id) }));
    return out;
  }, [q, data, me]);

  useEffect(() => { setSel(0); }, [q]);
  useEffect(() => { listRef.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest' }); }, [sel]);
  const run = (it) => { onClose(); setTimeout(it.run, 0); };

  let lastGroup = null;
  return (
    <div className="palette" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="palette-box" role="dialog" aria-label="Recherche">
        <input autoFocus placeholder="Chercher une tâche, un projet, un client… ou taper une action" value={q} onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(items.length - 1, s + 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
            if (e.key === 'Enter' && items[sel]) { e.preventDefault(); run(items[sel]); }
          }} />
        <div className="palette-list" ref={listRef}>
          {items.length === 0 && <div className="small muted" style={{ padding: 14 }}>Rien trouvé. Entrée sur « Nouvelle tâche » crée la tâche avec ce titre.</div>}
          {items.map((it, k) => {
            const head = it.group !== lastGroup ? <div key={'g' + k} className="small muted" style={{ padding: '8px 12px 4px', fontWeight: 600 }}>{it.group}</div> : null;
            lastGroup = it.group;
            return [head, (
              <button key={k} className={'palette-item' + (k === sel ? ' on' : '')} onMouseEnter={() => setSel(k)} onClick={() => run(it)}>
                <Icon name={it.icon} size={16} />
                <span className="grow ellipsis">{it.label}{it.sub && <span className="muted small"> · {it.sub}</span>}</span>
                {it.hint && <span className="kbd">{it.hint}</span>}
              </button>
            )];
          })}
        </div>
      </div>
    </div>
  );
}
