import { getState, setState, transact, uid, rpc, toast, refreshTable } from './store.js';
import { idx, projectIdsOf, peopleOf, blocksOf } from './select.js';
import { addDays, addMonths, parseYmd, ymd } from './dates.js';

const now = () => new Date().toISOString();
const S = () => getState();
const I = () => idx(S().data);
const meId = () => S().me?.id;

// ---------- tâches -----------------------------------------------------
export function newTaskRow(patch = {}) {
  return {
    id: uid(), title: 'Nouvelle tâche', description: '', space: 'agency', status: 'todo', priority: 'normal', task_type: 'other',
    due_date: null, estimate_min: null, client_visible: true, drive_url: '', recurrence: 'none', position: Date.now(), done_at: null,
    created_by: meId(), created_at: now(), updated_at: now(), deleted_at: null, ...patch,
  };
}

export function createTask({ title, space = 'agency', projectIds = [], people, start, end, due_date = null, task_type = 'other', label } = {}) {
  const row = newTaskRow({ title: title || 'Nouvelle tâche', space, due_date, task_type });
  const ppl = people && people.length ? people : [meId()];
  const ops = [{ t: 'insert', table: 'tasks', row }];
  projectIds.forEach((p, k) => ops.push({ t: 'insert', table: 'task_projects', row: { task_id: row.id, project_id: p, is_primary: k === 0 } }));
  ppl.forEach((p) => ops.push({ t: 'insert', table: 'task_assignees', row: { task_id: row.id, profile_id: p } }));
  if (start && end) ops.push({ t: 'insert', table: 'time_blocks', row: blockRow(row.id, start, end) });
  transact(label || 'Tâche créée', ops);
  return row.id;
}

const blockRow = (task_id, start, end) => ({ id: uid(), task_id, profile_id: null, starts_at: start.toISOString(), ends_at: end.toISOString(), moved_at: now(), created_at: now(), deleted_at: null });

export function updateTask(id, patch, label = 'Tâche modifiée', opts) {
  transact(label, [{ t: 'update', table: 'tasks', key: { id }, patch: { ...patch, updated_at: now() } }], opts);
}

export function setStatus(id, status) {
  const t = I().task.get(id); if (!t || t.status === status) return;
  const ops = [{ t: 'update', table: 'tasks', key: { id }, patch: { status, done_at: status === 'done' ? now() : null, updated_at: now() } }];
  let label = { done: 'Tâche terminée', doing: 'Tâche en cours', todo: 'Tâche à faire', waiting: 'Tâche en attente', blocked: 'Tâche bloquée', review: 'Tâche en revue', cancelled: 'Tâche annulée' }[status];
  if (status === 'done' && t.recurrence && t.recurrence !== 'none') { ops.push(...nextOccurrence(t)); label += ', la suivante est planifiée'; }
  transact(label, ops);
}

export const cycleStatus = (id) => {
  const t = I().task.get(id); if (!t) return;
  setStatus(id, t.status === 'done' ? 'todo' : t.status === 'doing' ? 'done' : 'doing');
};

function nextOccurrence(t) {
  const i = I();
  const shift = (d) => (t.recurrence === 'daily' ? addDays(d, 1) : t.recurrence === 'weekly' ? addDays(d, 7) : addMonths(d, 1));
  const shiftKeepDay = (d) => { if (t.recurrence !== 'monthly') return shift(d); const x = new Date(d); x.setMonth(x.getMonth() + 1); return x; };
  const row = newTaskRow({ ...t, id: uid(), status: 'todo', done_at: null, created_at: now(), updated_at: now(), due_date: t.due_date ? ymd(shiftKeepDay(parseYmd(t.due_date))) : null });
  const ops = [{ t: 'insert', table: 'tasks', row }];
  projectIdsOf(i, t.id).forEach((p, k) => ops.push({ t: 'insert', table: 'task_projects', row: { task_id: row.id, project_id: p, is_primary: k === 0 } }));
  peopleOf(i, t.id).forEach((p) => ops.push({ t: 'insert', table: 'task_assignees', row: { task_id: row.id, profile_id: p } }));
  blocksOf(i, t.id).forEach((b) => ops.push({ t: 'insert', table: 'time_blocks', row: blockRow(row.id, shiftKeepDay(new Date(b.starts_at)), shiftKeepDay(new Date(b.ends_at))) }));
  return ops;
}

export function duplicateTask(id) {
  const i = I(); const t = i.task.get(id); if (!t) return;
  const row = newTaskRow({ ...t, id: uid(), title: t.title + ' (copie)', status: 'todo', done_at: null, created_at: now(), updated_at: now() });
  const ops = [{ t: 'insert', table: 'tasks', row }];
  projectIdsOf(i, id).forEach((p, k) => ops.push({ t: 'insert', table: 'task_projects', row: { task_id: row.id, project_id: p, is_primary: k === 0 } }));
  peopleOf(i, id).forEach((p) => ops.push({ t: 'insert', table: 'task_assignees', row: { task_id: row.id, profile_id: p } }));
  transact('Tâche dupliquée (à planifier)', ops);
  return row.id;
}

export const trashTask = (id) => transact('Tâche mise à la corbeille', [{ t: 'update', table: 'tasks', key: { id }, patch: { deleted_at: now() } }]);
export const restoreRow = (table, id) => transact('Élément restauré', [{ t: 'update', table, key: { id }, patch: { deleted_at: null } }]);
export const purgeRow = (table, id) => transact('Supprimé définitivement', [{ t: 'delete', table, key: { id } }], { undoable: false });

export function linkProject(taskId, projectId) {
  const has = projectIdsOf(I(), taskId);
  if (has.includes(projectId)) return;
  const p = I().project.get(projectId);
  transact(`Tâche liée à ${p?.name || 'un projet'}`, [{ t: 'insert', table: 'task_projects', row: { task_id: taskId, project_id: projectId, is_primary: has.length === 0 } }]);
}
export const unlinkProject = (taskId, projectId) => transact('Projet retiré de la tâche', [{ t: 'delete', table: 'task_projects', key: { task_id: taskId, project_id: projectId } }]);

export function toggleAssignee(taskId, profileId) {
  const has = peopleOf(I(), taskId).includes(profileId);
  const p = I().profile.get(profileId);
  transact(has ? `${p?.full_name || 'Personne'} retiré de la tâche` : `${p?.full_name || 'Personne'} ajouté à la tâche`,
    [has ? { t: 'delete', table: 'task_assignees', key: { task_id: taskId, profile_id: profileId } }
      : { t: 'insert', table: 'task_assignees', row: { task_id: taskId, profile_id: profileId } }]);
}

/** Confier une tâche : remplace une personne par une autre (glisser dans la vue équipe). */
export function reassign(taskId, fromId, toId, extraOps = [], label) {
  const ppl = peopleOf(I(), taskId);
  const ops = [...extraOps];
  if (fromId !== toId) {
    if (fromId && ppl.includes(fromId)) ops.push({ t: 'delete', table: 'task_assignees', key: { task_id: taskId, profile_id: fromId } });
    if (!ppl.includes(toId)) ops.push({ t: 'insert', table: 'task_assignees', row: { task_id: taskId, profile_id: toId } });
  }
  transact(label || `Confiée à ${I().profile.get(toId)?.full_name || ''}`, ops);
}

// ---------- créneaux ---------------------------------------------------
export function addBlock(taskId, start, end, label = 'Créneau ajouté') {
  transact(label, [{ t: 'insert', table: 'time_blocks', row: blockRow(taskId, start, end) }]);
}
export function blockMoveOp(blockId, start, end) {
  const b = S().data.time_blocks.find((x) => x.id === blockId);
  const patch = { starts_at: start.toISOString(), ends_at: end.toISOString() };
  if (!b || new Date(b.starts_at).getTime() !== start.getTime()) patch.moved_at = now();
  return { t: 'update', table: 'time_blocks', key: { id: blockId }, patch };
}
export const moveBlock = (blockId, start, end, label = 'Créneau déplacé') => transact(label, [blockMoveOp(blockId, start, end)]);
export const removeBlock = (blockId, label = 'Horaire retiré') => transact(label, [{ t: 'delete', table: 'time_blocks', key: { id: blockId } }]);
export function unschedule(taskId) {
  const bs = blocksOf(I(), taskId);
  transact('Remise dans « À planifier »', bs.map((b) => ({ t: 'delete', table: 'time_blocks', key: { id: b.id } })));
}

// ---------- projets, clients, personnes ---------------------------------
export function saveProject(row, isNew) {
  if (isNew) {
    const r = { id: uid(), space: 'agency', status: 'active', client_id: null, start_date: null, end_date: null, owner_id: meId(), drive_url: '', color: '', client_visible: true, client_approval: true, description: '', created_by: meId(), created_at: now(), updated_at: now(), deleted_at: null, ...row };
    transact('Projet créé', [{ t: 'insert', table: 'projects', row: r }]);
    return r.id;
  }
  transact('Projet modifié', [{ t: 'update', table: 'projects', key: { id: row.id }, patch: { ...row, updated_at: now() } }]);
  return row.id;
}
export const trashProject = (id) => transact('Projet mis à la corbeille', [{ t: 'update', table: 'projects', key: { id }, patch: { deleted_at: now() } }]);
export function toggleProjectMember(projectId, profileId) {
  const has = (I().pmByProject.get(projectId) || []).some((m) => m.profile_id === profileId);
  transact(has ? 'Membre retiré du projet' : 'Membre ajouté au projet', [has
    ? { t: 'delete', table: 'project_members', key: { project_id: projectId, profile_id: profileId } }
    : { t: 'insert', table: 'project_members', row: { project_id: projectId, profile_id: profileId } }]);
}
export function saveClient(row, isNew) {
  if (isNew) {
    const r = { id: uid(), color: '#3E63DD', status: 'active', drive_url: '', contact_name: '', contact_email: '', notes: '', created_at: now(), updated_at: now(), deleted_at: null, ...row };
    transact('Client créé', [{ t: 'insert', table: 'clients', row: r }]);
    return r.id;
  }
  transact('Client modifié', [{ t: 'update', table: 'clients', key: { id: row.id }, patch: { ...row, updated_at: now() } }]);
  return row.id;
}
export const trashClient = (id) => transact('Client mis à la corbeille', [{ t: 'update', table: 'clients', key: { id }, patch: { deleted_at: now() } }]);
export function saveProfile(id, patch, label = 'Profil modifié') { transact(label, [{ t: 'update', table: 'profiles', key: { id }, patch }]); }
export function addDemoProfile(row) {
  transact('Compte ajouté (mode démo)', [{ t: 'insert', table: 'profiles', row: { id: uid(), active: true, capacity_hours: 40, client_id: null, ...row } }]);
}

// ---------- réalisations -------------------------------------------------
function eventOp(d, from, to, comment = '') {
  if (S().mode !== 'demo') return null; // en base, le déclencheur SQL écrit l'historique
  return { t: 'insert', table: 'deliverable_events', row: { id: uid(), deliverable_id: d.id, from_status: from, to_status: to, version: d.version, actor_id: meId(), comment, created_at: now() } };
}
export function createDeliverableFromTask(taskId) {
  const i = I(); const t = i.task.get(taskId); if (!t) return;
  const pid = projectIdsOf(i, taskId)[0];
  if (!pid) { toast('Lie d’abord la tâche à un projet pour créer la réalisation', { kind: 'error' }); return; }
  const status = S().me.role === 'admin' ? 'draft' : 'internal_review';
  const d = { id: uid(), title: t.title, project_id: pid, task_id: taskId, description: '', drive_url: t.drive_url || '', status, version: 1, sent_at: null, approved_at: null, approved_by: null, approval_note: '', created_by: meId(), created_at: now(), updated_at: now(), deleted_at: null };
  transact(status === 'draft' ? 'Réalisation créée, prête à envoyer' : 'Réalisation soumise à Adil', [{ t: 'insert', table: 'deliverables', row: d }, eventOp(d, null, status)]);
  return d.id;
}
export function saveDeliverable(row, isNew) {
  if (isNew) {
    const status = S().me.role === 'admin' ? 'draft' : 'internal_review';
    const d = { id: uid(), task_id: null, description: '', drive_url: '', status, version: 1, sent_at: null, approved_at: null, approved_by: null, approval_note: '', created_by: meId(), created_at: now(), updated_at: now(), deleted_at: null, ...row };
    transact('Réalisation créée', [{ t: 'insert', table: 'deliverables', row: d }, eventOp(d, null, d.status)]);
    return d.id;
  }
  transact('Réalisation modifiée', [{ t: 'update', table: 'deliverables', key: { id: row.id }, patch: { ...row, updated_at: now() } }]);
}
export function setDeliverableStatus(id, to, { newVersion = false, note } = {}) {
  const d = I().deliverable.get(id); if (!d) return;
  const p = I().project.get(d.project_id);
  let target = to;
  if (to === 'sent' && p && !p.client_approval) target = 'approved';
  const version = newVersion ? d.version + 1 : d.version;
  const patch = { status: target, version, updated_at: now() };
  if (target === 'sent') patch.sent_at = now();
  if (target === 'approved') { patch.approved_at = now(); patch.approved_by = meId(); }
  if (target !== 'approved') { patch.approved_at = null; patch.approved_by = null; }
  if (newVersion) patch.approval_note = '';
  if (note !== undefined) patch.approval_note = note;
  const labels = { sent: 'Envoyée au client', approved: to === 'sent' ? 'Livrée (projet sans validation client)' : 'Marquée validée', draft: newVersion ? `Nouvelle version v${version}` : 'Revenue en brouillon', internal_review: 'Soumise à validation interne', changes: 'Modifications demandées' };
  transact(labels[target] || 'Statut modifié', [{ t: 'update', table: 'deliverables', key: { id }, patch }, eventOp({ ...d, version }, d.status, target, note || '')]);
  if (S().mode !== 'demo') setTimeout(() => refreshTable('deliverable_events'), 600);
}
export const trashDeliverable = (id) => transact('Réalisation mise à la corbeille', [{ t: 'update', table: 'deliverables', key: { id }, patch: { deleted_at: now() } }]);

export async function clientReview(id, decision, note = '') {
  try {
    await rpc('client_review', { p_deliverable: id, p_decision: decision, p_note: note });
    if (S().mode !== 'demo') { await refreshTable('deliverables'); await refreshTable('deliverable_events'); }
    toast(decision === 'approve' ? 'Merci, la réalisation est validée' : 'Demande envoyée à l’agence');
  } catch (e) { toast(e.message || 'Action impossible', { kind: 'error' }); }
}

// ---------- commentaires, notes, Bourse ------------------------------------
export function addComment(target_type, target_id, body, client_visible) {
  if (!body.trim()) return;
  transact('Commentaire ajouté', [{ t: 'insert', table: 'comments', row: { id: uid(), target_type, target_id, author_id: meId(), body: body.trim(), client_visible: !!client_visible, created_at: now(), deleted_at: null } }], { undoable: false, quiet: true });
}
export function saveWeekNote(weekStart, body) {
  const exists = S().data.week_notes.some((n) => n.profile_id === meId() && n.week_start === weekStart);
  transact('', [exists
    ? { t: 'update', table: 'week_notes', key: { profile_id: meId(), week_start: weekStart }, patch: { body, updated_at: now() } }
    : { t: 'insert', table: 'week_notes', row: { profile_id: meId(), week_start: weekStart, body, updated_at: now() } }], { undoable: false, quiet: true });
}
export function saveNote(row, isNew) {
  if (isNew) { transact('Note ajoutée', [{ t: 'insert', table: 'notes_links', row: { id: uid(), project_id: null, url: '', body: '', tags: '', owner_id: meId(), created_at: now(), updated_at: now(), deleted_at: null, ...row } }]); return; }
  transact('Note modifiée', [{ t: 'update', table: 'notes_links', key: { id: row.id }, patch: { ...row, updated_at: now() } }]);
}
export const trashNote = (id) => transact('Note supprimée', [{ t: 'update', table: 'notes_links', key: { id }, patch: { deleted_at: now() } }]);
export function saveSnapshot(row, isNew) {
  if (isNew) { transact('Bilan ajouté', [{ t: 'insert', table: 'broker_snapshots', row: { id: uid(), fees: 0, note: '', owner_id: meId(), created_at: now(), deleted_at: null, ...row } }]); return; }
  transact('Bilan modifié', [{ t: 'update', table: 'broker_snapshots', key: { id: row.id }, patch: row }]);
}
export const trashSnapshot = (id) => transact('Bilan supprimé', [{ t: 'update', table: 'broker_snapshots', key: { id }, patch: { deleted_at: now() } }]);

/** Planifier une tâche (depuis « À planifier » ou une échéance) sur un créneau, en l'assignant si besoin. */
export function scheduleTask(taskId, start, end, personId, label) {
  const ops = [{ t: 'insert', table: 'time_blocks', row: { id: uid(), task_id: taskId, profile_id: null, starts_at: start.toISOString(), ends_at: end.toISOString(), moved_at: now(), created_at: now(), deleted_at: null } }];
  if (personId && !peopleOf(I(), taskId).includes(personId)) ops.push({ t: 'insert', table: 'task_assignees', row: { task_id: taskId, profile_id: personId } });
  transact(label || 'Tâche planifiée', ops);
}
export const openPanel = (type, id) => setState({ panel: { type, id } });
export const closePanel = () => setState({ panel: null });

// ---------- accès (liste des emails autorisés) -------------------------------
export function grantAccess({ email, role, client_id = null, full_name = '' }) {
  const em = email.trim().toLowerCase();
  if (!em) return;
  if (S().mode === 'demo') {
    const name = full_name.trim() || em.split('@')[0];
    addDemoProfile({ full_name: name, email: em, role, client_id, color: role === 'client' ? '#33508F' : '#E53935', initials: name.slice(0, 2).toUpperCase() });
    return;
  }
  const exists = S().data.access_list.some((a) => a.email === em);
  transact(`Accès donné à ${em}`, [exists
    ? { t: 'update', table: 'access_list', key: { email: em }, patch: { role, client_id, full_name: full_name.trim() } }
    : { t: 'insert', table: 'access_list', row: { email: em, role, client_id, full_name: full_name.trim(), created_by: meId(), created_at: now() } }]);
}
export const revokeAccess = (email) => transact(`Invitation retirée (${email})`, [{ t: 'delete', table: 'access_list', key: { email } }]);
