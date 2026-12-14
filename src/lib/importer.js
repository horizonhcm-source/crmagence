// Import des anciennes applications d'Adil (ancien CRM DMC et app perso « Life OS ») vers le nouveau CRM.
// Lecture seule côté ancien projet Supabase ; tout est inséré en une seule opération, annulable.
import { getState, transact, supaFor, uid } from './store.js';

const norm = (s) => (s || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const nowIso = () => new Date().toISOString();

/** "1h30", "90", "45 min", "2h", "01:30" → minutes */
export function parseDur(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return v > 12 ? v : v * 60;
  const s = String(v).toLowerCase().replace(',', '.').trim();
  let m = s.match(/^(\d+):(\d{2})$/); if (m) return +m[1] * 60 + +m[2];
  m = s.match(/^(\d+(?:\.\d+)?)\s*h\s*(\d+)?/); if (m) return Math.round(+m[1] * 60 + (+m[2] || 0));
  m = s.match(/^(\d+)\s*(min|mn|m)?$/); if (m) return +m[1] > 12 || m[2] ? +m[1] : +m[1] * 60;
  return null;
}
const at = (date, hhmm) => { const [h, mi] = String(hhmm).split(':').map(Number); const d = new Date(date + 'T00:00:00'); d.setHours(h || 0, mi || 0, 0, 0); return d; };

export async function fetchOld(kind, { url, key, email, password }) {
  const sb = await supaFor(url.trim(), key.trim());
  const pull = async (table, optional) => {
    const { data, error } = await sb.from(table).select('*');
    if (error) { if (optional) return []; throw new Error(`Lecture de « ${table} » impossible : ${error.message}`); }
    return data || [];
  };
  if (kind === 'perso') {
    const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw new Error('Connexion à l’ancienne app refusée : ' + error.message);
    const out = {
      tasks: await pull('tasks'), resources: await pull('resources', true),
      portfolios: await pull('investment_portfolios', true), snapshots: await pull('portfolio_snapshots', true), transactions: await pull('portfolio_transactions', true),
    };
    await sb.auth.signOut();
    return out;
  }
  return { members: await pull('members'), clients: await pull('clients'), projects: await pull('projects', true), tasks: await pull('tasks'), week_notes: await pull('week_notes', true) };
}

const DMC_STATUS = { todo: 'todo', in_progress: 'doing', progress_50: 'doing', progress_75: 'doing', completed: 'done', cancelled: 'cancelled' };
const DMC_PRIO = { normal: 'normal', important: 'high', urgent: 'urgent' };
const DMC_TYPE = { design: 'design', video: 'video', editing: 'editing', community_management: 'community', ads: 'ads', web_development: 'web', meeting: 'meeting', strategy: 'strategy', administrative: 'admin', other: 'other' };

/** Prépare l'import de l'ancien CRM DMC. memberMap : id ancien membre → id profil du nouveau CRM. */
export function planDmc(raw, memberMap) {
  const { data, me } = getState();
  const ops = []; const ids = new Map();
  const existingClients = new Map(data.clients.filter((c) => !c.deleted_at).map((c) => [norm(c.name), c.id]));
  let nClients = 0; let nProjects = 0; let nBlocks = 0;
  raw.clients.forEach((c) => {
    const found = existingClients.get(norm(c.name));
    if (found) { ids.set('c' + c.id, found); return; }
    const id = uid(); ids.set('c' + c.id, id); nClients++;
    ops.push({ t: 'insert', table: 'clients', row: { id, name: c.name || 'Client', color: c.color || '#FF6B1A', status: c.status === 'active' || !c.status ? 'active' : 'archived', drive_url: '', contact_name: '', contact_email: '', notes: '', created_at: c.created_at || nowIso(), updated_at: nowIso(), deleted_at: null } });
  });
  const existingProjects = new Map(data.projects.filter((p) => !p.deleted_at).map((p) => [norm(p.name) + '|' + (p.client_id || ''), p.id]));
  const generalFor = new Map(); // un projet « Général » par client pour les tâches sans projet
  raw.projects.forEach((p) => {
    const client_id = ids.get('c' + p.client_id) || null;
    const found = existingProjects.get(norm(p.name) + '|' + (client_id || ''));
    if (found) { ids.set('p' + p.id, found); return; }
    const id = uid(); ids.set('p' + p.id, id); nProjects++;
    ops.push({ t: 'insert', table: 'projects', row: projectRow({ id, name: p.name || 'Projet', client_id, description: [p.description, p.note].filter(Boolean).join('\n'), start_date: p.date_start || null, end_date: p.date_end || null, status: p.archived ? 'done' : (p.status === 'completed' || p.status === 'done' ? 'done' : 'active'), owner_id: memberMap[p.member_id] || me.id }) });
  });
  const general = (clientOldId) => {
    const client_id = ids.get('c' + clientOldId); if (!client_id) return null;
    if (generalFor.has(client_id)) return generalFor.get(client_id);
    const found = existingProjects.get('suivi general|' + client_id) || existingProjects.get('general|' + client_id);
    if (found) { generalFor.set(client_id, found); return found; }
    const id = uid(); generalFor.set(client_id, id); nProjects++;
    ops.push({ t: 'insert', table: 'projects', row: projectRow({ id, name: 'Suivi général', client_id, owner_id: me.id }) });
    return id;
  };
  const tasks = []; const links = []; const people = []; const blocks = [];
  raw.tasks.forEach((t) => {
    const id = uid();
    const dur = parseDur(t.duration);
    tasks.push({ id, title: t.title || 'Tâche', description: t.note || '', space: 'agency', status: DMC_STATUS[t.status] || 'todo', priority: DMC_PRIO[t.priority] || 'normal', task_type: DMC_TYPE[t.task_type] || 'other',
      due_date: t.date || null, estimate_min: dur, client_visible: true, drive_url: t.deliverable_link || '', recurrence: 'none', position: Date.now(), done_at: t.status === 'completed' ? (t.updated_at || t.date || nowIso()) : null,
      created_by: memberMap[t.member_id] || me.id, created_at: t.created_at || nowIso(), updated_at: nowIso(), deleted_at: null });
    const pid = (t.project_id && ids.get('p' + t.project_id)) || general(t.client_id);
    if (pid) links.push({ task_id: id, project_id: pid, is_primary: true });
    people.push({ task_id: id, profile_id: memberMap[t.member_id] || me.id });
    if (t.date && t.scheduled_hour) {
      const s = at(t.date, t.scheduled_hour); const e = new Date(s.getTime() + (dur || 60) * 60000);
      blocks.push({ id: uid(), task_id: id, profile_id: null, starts_at: s.toISOString(), ends_at: e.toISOString(), moved_at: s.toISOString(), created_at: nowIso(), deleted_at: null }); nBlocks++;
    }
  });
  tasks.forEach((row) => ops.push({ t: 'insert', table: 'tasks', row }));
  links.forEach((row) => ops.push({ t: 'insert', table: 'task_projects', row }));
  people.forEach((row) => ops.push({ t: 'insert', table: 'task_assignees', row }));
  blocks.forEach((row) => ops.push({ t: 'insert', table: 'time_blocks', row }));
  return { ops, summary: [`${nClients} clients`, `${nProjects} projets`, `${tasks.length} tâches`, `${nBlocks} créneaux au planning`] };
}

function projectRow(p) {
  return { space: 'agency', status: 'active', start_date: null, end_date: null, drive_url: '', color: '', client_visible: true, client_approval: true, description: '', created_by: getState().me.id, created_at: nowIso(), updated_at: nowIso(), deleted_at: null, ...p };
}

const PERSO_STATUS = { 'À organiser': 'todo', 'Planifié': 'todo', 'En cours': 'doing', 'En attente': 'waiting', 'Bloqué': 'blocked', 'Terminé': 'done', 'Annulé': 'cancelled' };
const PERSO_PRIO = { Normal: 'normal', Normale: 'normal', Haute: 'high', Important: 'high', Importante: 'high', Urgent: 'urgent', Urgente: 'urgent' };
const PERSO_REC = { Aucune: 'none', Quotidienne: 'daily', Hebdomadaire: 'weekly', Mensuelle: 'monthly' };

/** Prépare l'import de l'app perso : tâches → espace perso (projets privés par catégorie / projet), ressources → notes, bourse → bilans. */
export function planPerso(raw) {
  const { data, me } = getState();
  const ops = []; const projByName = new Map(data.projects.filter((p) => !p.deleted_at && p.space === 'personal').map((p) => [norm(p.name), p.id]));
  let nProjects = 0; let nBlocks = 0;
  const proj = (name) => {
    const k = norm(name); if (!k) return null;
    if (projByName.has(k)) return projByName.get(k);
    const id = uid(); projByName.set(k, id); nProjects++;
    ops.push({ t: 'insert', table: 'projects', row: projectRow({ id, name: name.trim(), space: 'personal', client_id: null, owner_id: me.id, client_visible: false, client_approval: false }) });
    return id;
  };
  const tasks = []; const links = []; const people = []; const blocks = [];
  raw.tasks.forEach((t) => {
    const id = uid();
    const name = t.project || (t.category && t.category !== 'Travail professionnel' ? t.category : 'Perso');
    const pid = proj(/doctorat/i.test(t.category || '') && !t.project ? 'Doctorat' : name);
    const s = t.task_date && t.start_time ? at(t.task_date, t.start_time) : null;
    const e = s && t.end_time ? at(t.task_date, t.end_time) : null;
    tasks.push({ id, title: t.title || 'Tâche', description: t.notes || '', space: 'personal', status: t.completed ? 'done' : PERSO_STATUS[t.status] || 'todo', priority: PERSO_PRIO[t.priority] || 'normal', task_type: /doctorat/i.test(t.category || '') ? 'research' : 'other',
      due_date: t.task_date || null, estimate_min: s && e && e > s ? Math.round((e - s) / 60000) : null, client_visible: false, drive_url: t.link || '', recurrence: PERSO_REC[t.recurrence] || 'none', position: Date.now(),
      done_at: t.completed ? (t.updated_at || nowIso()) : null, created_by: me.id, created_at: t.created_at || nowIso(), updated_at: nowIso(), deleted_at: null });
    if (pid) links.push({ task_id: id, project_id: pid, is_primary: true });
    people.push({ task_id: id, profile_id: me.id });
    if (s) { const end = e && e > s ? e : new Date(s.getTime() + 3600000); blocks.push({ id: uid(), task_id: id, profile_id: null, starts_at: s.toISOString(), ends_at: end.toISOString(), moved_at: s.toISOString(), created_at: nowIso(), deleted_at: null }); nBlocks++; }
  });
  tasks.forEach((row) => ops.push({ t: 'insert', table: 'tasks', row }));
  links.forEach((row) => ops.push({ t: 'insert', table: 'task_projects', row }));
  people.forEach((row) => ops.push({ t: 'insert', table: 'task_assignees', row }));
  blocks.forEach((row) => ops.push({ t: 'insert', table: 'time_blocks', row }));
  raw.resources.forEach((r) => ops.push({ t: 'insert', table: 'notes_links', row: { id: uid(), title: r.title || 'Note', url: r.url || '', body: r.content || '', tags: [r.kind, r.tags].filter(Boolean).join(', '),
    project_id: r.project ? proj(r.project) : (/doctorat/i.test(r.space || '') ? proj('Doctorat') : null), owner_id: me.id, created_at: r.created_at || nowIso(), updated_at: nowIso(), deleted_at: null } }));
  // Bourse : valeur au bilan, capital investi et frais calculés à partir des transactions passées à cette date.
  const pname = new Map(raw.portfolios.map((p) => [String(p.id), p.name || 'Compte']));
  let nSnap = 0;
  raw.snapshots.forEach((sn) => {
    const tx = raw.transactions.filter((t) => String(t.portfolio_id) === String(sn.portfolio_id) && t.transaction_date <= sn.snapshot_date);
    const invested = tx.reduce((a, t) => a + (t.unit_price_centimes || 0) * (t.quantity || 0), 0);
    const fees = tx.reduce((a, t) => a + (t.brokerage_centimes || 0) + (t.exchange_fee_centimes || 0) + (t.other_fee_centimes || 0), 0);
    ops.push({ t: 'insert', table: 'broker_snapshots', row: { id: uid(), account_name: pname.get(String(sn.portfolio_id)) || 'Compte', snapshot_date: sn.snapshot_date, value: (sn.market_value_centimes || 0) / 100, invested: invested / 100, fees: fees / 100, note: sn.comment || '', owner_id: me.id, created_at: nowIso(), deleted_at: null } });
    nSnap++;
  });
  return { ops, summary: [`${tasks.length} tâches perso`, `${nProjects} projets privés`, `${nBlocks} créneaux`, `${raw.resources.length} notes`, `${nSnap} bilans Bourse`] };
}

export const applyImport = (label, ops) => transact(label, ops);
