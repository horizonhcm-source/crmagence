import { OPEN_STATUSES } from './constants.js';
import { today, ymd } from './dates.js';
import { getState } from './store.js';

const cache = new WeakMap();
const group = (rows, key) => { const m = new Map(); rows.forEach((r) => { const k = r[key]; if (!m.has(k)) m.set(k, []); m.get(k).push(r); }); return m; };

/** Index calculés une seule fois par version des données. */
export function idx(data) {
  const me = getState().me;
  const scopeId = me?.role === 'member' ? me.id : '';
  const hit = cache.get(data);
  if (hit && hit.scopeId === scopeId) return hit.i;
  const alive = (r) => !r.deleted_at;
  let tasks = data.tasks.filter(alive);
  let projects = data.projects.filter(alive);
  let clients = data.clients.filter(alive);
  let blocks = data.time_blocks.filter(alive);
  let deliverables = data.deliverables.filter(alive);
  if (scopeId) {
    // Un membre de l'équipe ne voit que les projets où il est assigné (ou qu'il a créés),
    // et les tâches de ces projets, celles qu'il a créées ou qui lui sont assignées. La base applique la même règle.
    const mine = new Set(data.project_members.filter((m) => m.profile_id === scopeId).map((m) => m.project_id));
    projects = projects.filter((p) => p.space === 'agency' && (mine.has(p.id) || p.created_by === scopeId));
    const pids = new Set(projects.map((p) => p.id));
    const assigned = new Set(data.task_assignees.filter((a) => a.profile_id === scopeId).map((a) => a.task_id));
    const linked = new Set(data.task_projects.filter((tp) => pids.has(tp.project_id)).map((tp) => tp.task_id));
    tasks = tasks.filter((t) => t.space === 'agency' && (t.created_by === scopeId || assigned.has(t.id) || linked.has(t.id)));
    const tids = new Set(tasks.map((t) => t.id));
    blocks = blocks.filter((b) => tids.has(b.task_id));
    deliverables = deliverables.filter((d) => pids.has(d.project_id));
    const cids = new Set(projects.map((p) => p.client_id));
    clients = clients.filter((c) => cids.has(c.id));
  }
  const byId = (rows) => new Map(rows.map((r) => [r.id, r]));
  const i = {
    tasks, projects, clients, blocks, deliverables,
    task: byId(data.tasks), project: byId(data.projects), client: byId(data.clients), profile: byId(data.profiles),
    deliverable: byId(data.deliverables),
    tpByTask: group(data.task_projects, 'task_id'), tpByProject: group(data.task_projects, 'project_id'),
    taByTask: group(data.task_assignees, 'task_id'), taByProfile: group(data.task_assignees, 'profile_id'),
    blocksByTask: group(blocks, 'task_id'),
    pmByProject: group(data.project_members, 'project_id'),
    delivByProject: group(deliverables, 'project_id'),
    eventsByDeliv: group(data.deliverable_events, 'deliverable_id'),
    staff: data.profiles.filter((p) => (p.role === 'admin' || p.role === 'member') && p.active),
  };
  cache.set(data, { scopeId, i });
  return i;
}

export const projectIdsOf = (i, taskId) => (i.tpByTask.get(taskId) || []).sort((a, b) => b.is_primary - a.is_primary).map((r) => r.project_id);
export const peopleOf = (i, taskId) => (i.taByTask.get(taskId) || []).map((r) => r.profile_id);
export const blocksOf = (i, taskId) => (i.blocksByTask.get(taskId) || []).slice().sort((a, b) => a.starts_at.localeCompare(b.starts_at));
export const clientOfProject = (i, projectId) => { const p = i.project.get(projectId); return p && p.client_id ? i.client.get(p.client_id) : null; };
export function taskColor(i, taskId) {
  const pid = projectIdsOf(i, taskId)[0];
  const p = pid && i.project.get(pid);
  if (p?.color) return p.color;
  const c = p?.client_id && i.client.get(p.client_id);
  if (c) return c.color;
  return p?.space === 'personal' ? '#6F6D66' : '#7A8194';
}
export const projectLabel = (i, projectId) => {
  const p = i.project.get(projectId); if (!p) return '';
  const c = p.client_id && i.client.get(p.client_id);
  return c && c.name !== p.name ? `${c.name} · ${p.name}` : p.name;
};
export const isOverdue = (t) => t.due_date && OPEN_STATUSES.includes(t.status) && t.due_date < ymd(today());
export const isOpen = (t) => OPEN_STATUSES.includes(t.status);

/** Ce qu'un utilisateur a le droit de voir dans l'interface (la base l'impose aussi en mode Supabase). */
export function visibleTasks(i, me, space = 'all') {
  return i.tasks.filter((t) => {
    if (me.role !== 'admin' && t.space === 'personal') return false;
    if (space !== 'all' && t.space !== space) return false;
    return true;
  });
}
export function visibleProjects(i, me) {
  return i.projects.filter((p) => me.role === 'admin' || p.space === 'agency');
}
export function projectProgress(i, projectId) {
  const ids = (i.tpByProject.get(projectId) || []).map((r) => r.task_id);
  const ts = ids.map((id) => i.task.get(id)).filter((t) => t && !t.deleted_at && t.status !== 'cancelled');
  const done = ts.filter((t) => t.status === 'done').length;
  return { total: ts.length, done, pct: ts.length ? Math.round((done / ts.length) * 100) : 0 };
}
export const canEditTask = (i, me, t) => {
  if (!t) return false;
  if (me.role === 'admin') return true;
  if (me.role !== 'member' || t.space !== 'agency') return false;
  if (t.created_by === me.id || peopleOf(i, t.id).includes(me.id)) return true;
  const pids = projectIdsOf(i, t.id);
  return pids.some((p) => (i.pmByProject.get(p) || []).some((m) => m.profile_id === me.id) || i.project.get(p)?.created_by === me.id);
};

/**
 * Mise en page des créneaux qui se chevauchent.
 * 1. On regroupe les créneaux qui se touchent (grappes).
 * 2. Dans une grappe, chaque créneau prend la première colonne libre, dans l'ordre où ils ont été posés (moved_at) :
 *    une tâche posée à côté d'une autre se met à sa droite, et les cartes déjà en place ne bougent pas.
 * 3. Une carte s'étend à droite tant que la colonne voisine est libre sur toute sa durée.
 */
export function layoutDay(items) {
  const byTime = items.slice().sort((a, b) => a.start - b.start || b.end - a.end);
  const out = new Map();
  const clusters = []; let curC = null; let curEnd = -1;
  byTime.forEach((it) => {
    if (!curC || it.start >= curEnd) { curC = []; clusters.push(curC); curEnd = -1; }
    curC.push(it); curEnd = Math.max(curEnd, it.end);
  });
  const ov = (a, b) => a.start < b.end && b.start < a.end;
  clusters.forEach((cl) => {
    const placed = [];
    cl.slice().sort((a, b) => String(a.order || '').localeCompare(String(b.order || '')) || a.start - b.start || String(a.id).localeCompare(String(b.id)))
      .forEach((it) => {
        let c = 0;
        while (placed.some((x) => x.col === c && ov(x.it, it))) c++;
        placed.push({ it, col: c });
        out.set(it.id, { col: c, cols: 1, span: 1 });
      });
    const n = Math.max(...placed.map((x) => x.col)) + 1;
    placed.forEach(({ it, col }) => {
      let span = 1;
      for (let c = col + 1; c < n; c++) { if (placed.some((x) => x.col === c && ov(x.it, it))) break; span++; }
      out.set(it.id, { col, cols: n, span });
    });
  });
  return out;
}
