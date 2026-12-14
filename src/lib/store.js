import { useSyncExternalStore } from 'react';
import { buildSeed } from './seed.js';

export const TABLES = ['profiles', 'clients', 'projects', 'project_members', 'tasks', 'task_projects', 'task_assignees',
  'time_blocks', 'deliverables', 'deliverable_events', 'comments', 'week_notes', 'notes_links', 'broker_snapshots', 'access_list'];
const KEYS = {
  task_projects: ['task_id', 'project_id'], task_assignees: ['task_id', 'profile_id'],
  project_members: ['project_id', 'profile_id'], week_notes: ['profile_id', 'week_start'], access_list: ['email'],
};
export const keyCols = (table) => KEYS[table] || ['id'];
export const keyOf = (table, row) => Object.fromEntries(keyCols(table).map((k) => [k, row[k]]));
const sameKey = (table, row, key) => keyCols(table).every((k) => row[k] === key[k]);

export const uid = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID()
  : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 3) | 8).toString(16); }));

// ---------- état global -------------------------------------------------
let state = { mode: 'demo', status: 'loading', me: null, data: emptyData(), toast: null, error: null, canUndo: false, preview: null };
const listeners = new Set();
function emptyData() { return Object.fromEntries(TABLES.map((t) => [t, []])); }
export const getState = () => state;
export function setState(patch) { state = { ...state, ...patch }; listeners.forEach((l) => l()); }
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };
export function useStore(selector = (s) => s) { const s = useSyncExternalStore(subscribe, getState); return selector(s); }

// ---------- stockage local (mode démo) ----------------------------------
const LS_DATA = 'crm-agence.demo.v4';
const LS_ME = 'crm-agence.demo.me';
const memory = {};
const ls = {
  get(k) { try { return localStorage.getItem(k); } catch { return memory[k] ?? null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { memory[k] = v; } },
  del(k) { try { localStorage.removeItem(k); } catch { delete memory[k]; } },
};
let saveTimer = null;
function persistDemo() {
  if (state.mode !== 'demo') return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => ls.set(LS_DATA, JSON.stringify(state.data)), 250);
}

const demoBackend = {
  async load() {
    const raw = ls.get(LS_DATA);
    if (raw) { try { const d = JSON.parse(raw); return { ...emptyData(), ...d }; } catch { /* données corrompues : on repart du jeu de démo */ } }
    const seed = buildSeed(); ls.set(LS_DATA, JSON.stringify(seed)); return seed;
  },
  async insert() {}, async update() {}, async remove() {},
  async rpc(name, args) { if (name === 'client_review') return demoClientReview(args); return null; },
};

// ---------- Supabase ----------------------------------------------------
let supa = null;
let channel = null;
async function supaClient() {
  if (supa) return supa;
  const cfg = window.CRM_CONFIG || {};
  const { createClient } = await import('@supabase/supabase-js');
  supa = createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true } });
  return supa;
}
export const hasSupabaseConfig = () => { const c = window.CRM_CONFIG || {}; return !!(c.supabaseUrl && c.supabaseAnonKey && !c.demo); };

const supaBackend = {
  async load(me) {
    const sb = await supaClient();
    const data = emptyData();
    const pull = async (table, q) => { const { data: rows, error } = await (q || sb.from(table).select('*')); if (!error && rows) data[table] = rows; };
    if (me.role === 'client') {
      const { data: c } = await sb.rpc('portal_client');
      data.clients = c || [];
      await Promise.all([
        pull('projects'), pull('deliverables'), pull('deliverable_events'), pull('comments'), pull('task_projects'),
        pull('profiles', sb.from('profiles').select('*').eq('id', me.id)),
      ]);
      const { data: pt } = await sb.from('portal_tasks').select('*');
      data.portal_tasks = pt || [];
    } else {
      await Promise.all(TABLES.map((t) => pull(t)));
    }
    return data;
  },
  async insert(table, row) { const sb = await supaClient(); const { error } = await sb.from(table).insert(row); if (error) throw error; },
  async update(table, key, patch) { const sb = await supaClient(); const { error } = await sb.from(table).update(patch).match(key); if (error) throw error; },
  async remove(table, key) { const sb = await supaClient(); const { error } = await sb.from(table).delete().match(key); if (error) throw error; },
  async rpc(name, args) { const sb = await supaClient(); const { data, error } = await sb.rpc(name, args); if (error) throw error; return data; },
};
const backend = () => (state.mode === 'demo' ? demoBackend : supaBackend);

// ---------- démarrage et connexion ---------------------------------------
export async function boot() {
  if (!hasSupabaseConfig()) {
    const meId = ls.get(LS_ME);
    const data = await demoBackend.load();
    const me = data.profiles.find((p) => p.id === meId) || null;
    setState({ mode: 'demo', data, me, status: me ? 'ready' : 'login' });
    return;
  }
  try {
    // Lien d'invitation ou de mot de passe oublié : on demandera de choisir un mot de passe après la connexion.
    const h = window.location.hash + window.location.search;
    if (/type=(invite|recovery)/.test(h)) setState({ askPassword: true });
    // Retour de Google ou d'un lien refusé (email non autorisé, lien expiré…) : on affiche la raison sur l'écran de connexion.
    const err = new URLSearchParams(window.location.search).get('error_description') || new URLSearchParams(window.location.hash.replace(/^#\/?/, '')).get('error_description');
    if (err) { setState({ loginError: /not.*(allowed|access)|403|accès/i.test(err) ? 'Cet email n\u2019a pas encore accès au CRM. Demande à l\u2019agence de t\u2019ajouter.' : err }); window.history.replaceState(null, '', window.location.pathname); }
    const sb = await supaClient();
    setState({ mode: 'supabase' });
    const { data: { session } } = await sb.auth.getSession();
    sb.auth.onAuthStateChange((ev, sess) => {
      if (ev === 'SIGNED_OUT') setState({ me: null, status: 'login', data: emptyData() });
      if (ev === 'SIGNED_IN' && sess && !state.me) afterLogin(sess.user.id);
    });
    if (session) await afterLogin(session.user.id); else setState({ status: 'login' });
  } catch (e) {
    setState({ status: 'error', error: 'Connexion à Supabase impossible : ' + (e.message || e) });
  }
}

async function afterLogin(userId) {
  const sb = await supaClient();
  const { data: me, error } = await sb.from('profiles').select('*').eq('id', userId).single();
  if (error || !me) { setState({ status: 'error', error: 'Profil introuvable. Demande à l’administrateur de t’ajouter.' }); return; }
  if (me.role === 'pending' || !me.active) { setState({ status: 'pending', me }); return; }
  setState({ me, status: 'loading' });
  const data = await supaBackend.load(me);
  setState({ data, status: 'ready' });
  listenRealtime(sb);
}

function listenRealtime(sb) {
  if (channel) sb.removeChannel(channel);
  channel = sb.channel('crm-live');
  ['clients', 'projects', 'project_members', 'tasks', 'task_projects', 'task_assignees', 'time_blocks', 'deliverables', 'comments', 'profiles'].forEach((table) => {
    channel.on('postgres_changes', { event: '*', schema: 'public', table }, (p) => {
      if (p.eventType === 'DELETE') applyLocal({ t: 'delete', table, key: keyOf(table, p.old) });
      else applyLocal({ t: 'upsert', table, row: p.new });
      if (table === 'deliverables') refreshTable('deliverable_events');
    });
  });
  channel.subscribe();
}

export async function refreshTable(table) {
  if (state.mode === 'demo') return;
  const sb = await supaClient();
  const { data, error } = await sb.from(table).select('*');
  if (!error && data) setState({ data: { ...state.data, [table]: data } });
}

// Un identifiant simple (« fidelis ») correspond à une adresse technique, la même que dans la fonction admin-users.
export const LOGIN_DOMAIN = 'clients.horizon-crm.app';
export const loginToEmail = (login) => (login.includes('@') ? login : `${login}@${LOGIN_DOMAIN}`).trim().toLowerCase();
export const displayLogin = (p) => p?.login || (p?.email || '').replace('@' + LOGIN_DOMAIN, '');
/** Quelle porte d'entrée : /client (portail) ou /equipe (par défaut). */
export const entry = () => (/(^|\/)client\/?$/i.test(window.location.pathname) ? 'client' : 'team');

/** Gestion des comptes par l'administrateur (fonction Supabase « admin-users », ou simulation en démo). */
export async function adminUsers(action, body) {
  if (state.mode === 'demo') {
    if (action === 'create') {
      const login = body.login.trim().toLowerCase();
      if (state.data.profiles.some((p) => displayLogin(p) === login)) throw new Error('Cet identifiant existe déjà.');
      const name = (body.full_name || login).trim();
      const row = { id: uid(), full_name: name, email: loginToEmail(login), login, role: body.role, client_id: body.role === 'client' ? body.client_id : null, color: body.color || '#33508F', initials: name.replace(/[^\p{L}]/gu, '').slice(0, 2).toUpperCase(), capacity_hours: 40, active: true };
      applyLocal({ t: 'insert', table: 'profiles', row }); setState({}); persistDemo();
      return { profile: row };
    }
    if (action === 'delete') { applyLocal({ t: 'delete', table: 'profiles', key: { id: body.id } }); setState({}); persistDemo(); }
    return { ok: true };
  }
  const sb = await supaClient();
  const { data, error } = await sb.functions.invoke('admin-users', { body: { action, ...body } });
  if (error) {
    let msg = error.message; const status = error.context?.status;
    try { const j = await error.context.json(); msg = j.error || j.msg || j.message || msg; } catch { /* réponse sans détail */ }
    if (status === 404 || /not found/i.test(msg)) msg = 'La fonction « admin-users » est introuvable dans Supabase : vérifie son nom exact (guide, étape 4).';
    else if (status === 401 || /jwt/i.test(msg)) msg = 'Supabase refuse l\u2019appel : désactive « Verify JWT » dans les réglages de la fonction admin-users (guide, étape 4).';
    else if (/Failed to send|fetch/i.test(msg)) msg = 'Impossible de joindre la fonction « admin-users » : est-elle bien déployée (guide, étape 4) ?';
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  if (data?.profile) { applyLocal({ t: 'upsert', table: 'profiles', row: data.profile }); setState({}); }
  if (action === 'delete') { applyLocal({ t: 'delete', table: 'profiles', key: { id: body.id } }); setState({}); }
  return data;
}

export async function signInPassword(login, password) {
  const sb = await supaClient();
  const { error } = await sb.auth.signInWithPassword({ email: loginToEmail(login), password });
  if (error) throw error;
}
export async function sendMagicLink(email) {
  const sb = await supaClient();
  const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: window.location.origin + window.location.pathname } });
  if (error) throw error;
}
export async function signInGoogle() {
  const sb = await supaClient();
  const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin + window.location.pathname, queryParams: { prompt: 'select_account' } } });
  if (error) throw error;
}
export const googleEnabled = () => (window.CRM_CONFIG || {}).google === true;
export async function resetPassword(email) {
  const sb = await supaClient();
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + window.location.pathname });
  if (error) throw error;
}
export async function setMyPassword(password) {
  const sb = await supaClient();
  const { error } = await sb.auth.updateUser({ password });
  if (error) throw error;
  setState({ askPassword: false });
  if (/access_token|type=/.test(window.location.hash)) window.location.hash = '#/today';
}
export async function signOut() {
  if (state.mode === 'demo') { ls.del(LS_ME); setState({ me: null, status: 'login' }); history.length = 0; setState({ canUndo: false }); return; }
  const sb = await supaClient(); await sb.auth.signOut();
}
export function demoLoginAs(profileId) {
  ls.set(LS_ME, profileId);
  const me = state.data.profiles.find((p) => p.id === profileId);
  history.length = 0;
  setState({ me, status: 'ready', canUndo: false, preview: null });
}
export function resetDemo() {
  const seed = buildSeed(); ls.set(LS_DATA, JSON.stringify(seed)); history.length = 0;
  setState({ data: seed, canUndo: false });
  toast('Données de démonstration réinitialisées');
}

// ---------- opérations, annulation --------------------------------------
function applyLocal(op) {
  const rows = state.data[op.table] || [];
  let next;
  if (op.t === 'insert') next = [...rows, op.row];
  else if (op.t === 'upsert') {
    const k = keyOf(op.table, op.row);
    next = rows.some((r) => sameKey(op.table, r, k)) ? rows.map((r) => (sameKey(op.table, r, k) ? { ...r, ...op.row } : r)) : [...rows, op.row];
  } else if (op.t === 'update') next = rows.map((r) => (sameKey(op.table, r, op.key) ? { ...r, ...op.patch } : r));
  else if (op.t === 'delete') next = rows.filter((r) => !sameKey(op.table, r, op.key));
  state = { ...state, data: { ...state.data, [op.table]: next } };
}

function inverseOf(op) {
  const rows = state.data[op.table] || [];
  if (op.t === 'insert') return { t: 'delete', table: op.table, key: keyOf(op.table, op.row) };
  if (op.t === 'update') {
    const old = rows.find((r) => sameKey(op.table, r, op.key)); if (!old) return null;
    return { t: 'update', table: op.table, key: op.key, patch: Object.fromEntries(Object.keys(op.patch).map((k) => [k, old[k] ?? null])) };
  }
  if (op.t === 'delete') { const old = rows.find((r) => sameKey(op.table, r, op.key)); return old ? { t: 'insert', table: op.table, row: old } : null; }
  return null;
}

const history = [];
async function runRemote(ops) {
  const b = backend();
  // Les insertions qui se suivent dans une même table partent en un seul appel (import, duplication…).
  for (let k = 0; k < ops.length; k++) {
    const op = ops[k];
    if (op.t === 'insert') {
      const rows = [op.row];
      while (ops[k + 1]?.t === 'insert' && ops[k + 1].table === op.table && rows.length < 500) rows.push(ops[++k].row);
      await b.insert(op.table, rows.length === 1 ? rows[0] : rows);
    } else if (op.t === 'update') await b.update(op.table, op.key, op.patch);
    else if (op.t === 'delete') await b.remove(op.table, op.key);
  }
}

/** Applique un lot d'opérations tout de suite à l'écran, puis en base. Annulable par défaut. */
export async function transact(label, ops, { undoable = true, quiet = false } = {}) {
  ops = ops.filter(Boolean);
  if (!ops.length) return;
  const inverse = [];
  for (const op of ops) { const inv = inverseOf(op); if (inv) inverse.unshift(inv); applyLocal(op); }
  if (undoable) { history.push({ label, inverse }); if (history.length > 60) history.shift(); }
  setState({ canUndo: history.length > 0 });
  if (label && !quiet) toast(label, { undo: undoable });
  persistDemo();
  try { await runRemote(ops); } catch (e) {
    inverse.forEach(applyLocal);
    if (undoable) history.pop();
    setState({ canUndo: history.length > 0 });
    toast('Action refusée : ' + (e.message || 'erreur inconnue'), { kind: 'error' });
  }
}

export async function undo() {
  const last = history.pop();
  if (!last) return;
  last.inverse.forEach(applyLocal);
  setState({ canUndo: history.length > 0 });
  persistDemo();
  toast(`Annulé : ${last.label.charAt(0).toLowerCase() + last.label.slice(1)}`);
  try { await runRemote(last.inverse); } catch (e) { toast('Annulation impossible en base : ' + e.message, { kind: 'error' }); }
}

export const supaFor = async (url, key) => { const { createClient } = await import('@supabase/supabase-js'); return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, storageKey: 'crm-import-' + url } }); };

export async function rpc(name, args) { const r = await backend().rpc(name, args); persistDemo(); return r; }

// ---------- notifications ----------------------------------------------
let toastTimer = null;
export function toast(msg, { undo: canUndo = false, kind = 'info' } = {}) {
  clearTimeout(toastTimer);
  setState({ toast: { id: Date.now(), msg, undo: canUndo, kind } });
  toastTimer = setTimeout(() => setState({ toast: null }), canUndo ? 7000 : 4000);
}
export const hideToast = () => setState({ toast: null });

// ---------- validation client en mode démo ------------------------------
function demoClientReview({ p_deliverable, p_decision, p_note }) {
  const d = state.data.deliverables.find((x) => x.id === p_deliverable);
  if (!d || d.status !== 'sent') throw new Error('Cette réalisation n’est pas en attente de validation');
  const to = p_decision === 'approve' ? 'approved' : 'changes';
  const now = new Date().toISOString();
  applyLocal({ t: 'update', table: 'deliverables', key: { id: d.id }, patch: { status: to, approval_note: p_note || '', approved_at: to === 'approved' ? now : null, approved_by: to === 'approved' ? state.me.id : null } });
  applyLocal({ t: 'insert', table: 'deliverable_events', row: { id: uid(), deliverable_id: d.id, from_status: 'sent', to_status: to, version: d.version, actor_id: state.me.id, comment: p_note || '', created_at: now } });
  setState({});
  return null;
}
