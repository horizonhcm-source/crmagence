// Fonction Supabase « admin-users » : l'administrateur du CRM crée, modifie ou supprime des comptes
// sans jamais ouvrir le tableau de bord Supabase. La clé « service_role » reste ici, côté serveur.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
// Un identifiant simple (« fidelis ») devient une adresse technique : aucun email n'y est jamais envoyé.
const LOGIN_DOMAIN = 'clients.horizon-crm.app';
const toEmail = (login: string) => (login.includes('@') ? login : `${login}@${LOGIN_DOMAIN}`).trim().toLowerCase();
const initials = (name: string) => name.replace(/[^\p{L}]/gu, '').slice(0, 2).toUpperCase() || '??';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    // Clé serveur fournie automatiquement par Supabase (ancienne « service_role » ou nouvelle clé secrète).
    let key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
    if (!key) { try { const all = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}'); key = all.default || Object.values(all)[0] || ''; } catch { /* rien */ } }
    if (!key) return json({ error: 'Clé serveur Supabase absente pour la fonction.' }, 500);
    const admin = createClient(url, key as string, { auth: { persistSession: false } });
    // Qui appelle ? Seul un administrateur actif du CRM a le droit.
    const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    const { data: { user } } = await admin.auth.getUser(token);
    if (!user) return json({ error: 'Session expirée, reconnecte-toi.' }, 401);
    const { data: me, error: meErr } = await admin.from('profiles').select('role, active').eq('id', user.id).maybeSingle();
    if (meErr) return json({ error: 'Lecture du profil impossible : ' + meErr.message }, 500);
    if (!me || me.role !== 'admin' || !me.active) return json({ error: 'Réservé à l’administrateur.' }, 403);

    const b = await req.json();
    if (b.action === 'create') {
      const login = String(b.login || '').trim().toLowerCase();
      if (!/^[a-z0-9._@+-]{3,}$/.test(login)) return json({ error: 'Identifiant invalide (lettres, chiffres, points ou tirets, 3 caractères minimum).' }, 400);
      if (String(b.password || '').length < 8) return json({ error: 'Le mot de passe doit faire au moins 8 caractères.' }, 400);
      if (!['admin', 'member', 'client'].includes(b.role)) return json({ error: 'Rôle inconnu.' }, 400);
      if (b.role === 'client' && !b.client_id) return json({ error: 'Choisis le client de ce compte.' }, 400);
      const name = String(b.full_name || login).trim();
      const { data, error } = await admin.auth.admin.createUser({ email: toEmail(login), password: b.password, email_confirm: true, user_metadata: { full_name: name } });
      if (error) return json({ error: /already|registered|exists/i.test(error.message) ? 'Cet identifiant existe déjà.' : error.message }, 400);
      // Garde une trace dans la liste d'accès (utile si le crochet « liste d'accès » est activé).
      await admin.from('access_list').upsert({ email: toEmail(login), role: b.role, client_id: b.role === 'client' ? b.client_id : null, full_name: name });
      const patch = { role: b.role, client_id: b.role === 'client' ? b.client_id : null, full_name: name, initials: initials(name), login, active: true, ...(b.color ? { color: b.color } : {}) };
      const { data: profile, error: e2 } = await admin.from('profiles').update(patch).eq('id', data.user.id).select().single();
      if (e2) return json({ error: e2.message }, 400);
      return json({ profile });
    }
    if (b.action === 'set_password') {
      if (String(b.password || '').length < 8) return json({ error: 'Le mot de passe doit faire au moins 8 caractères.' }, 400);
      const { error } = await admin.auth.admin.updateUserById(b.id, { password: b.password });
      return error ? json({ error: error.message }, 400) : json({ ok: true });
    }
    if (b.action === 'delete') {
      if (b.id === user.id) return json({ error: 'Tu ne peux pas supprimer ton propre compte.' }, 400);
      const { data: target } = await admin.auth.admin.getUserById(b.id);
      const { error } = await admin.auth.admin.deleteUser(b.id);
      if (!error && target?.user?.email) await admin.from('access_list').delete().eq('email', target.user.email);
      return error ? json({ error: error.message }, 400) : json({ ok: true });
    }
    return json({ error: 'Action inconnue.' }, 400);
  } catch (e) {
    return json({ error: String((e as Error).message || e) }, 500);
  }
});
