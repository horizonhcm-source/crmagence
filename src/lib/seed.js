import { addDays, atMinutes, startOfWeek, today, ymd } from './dates.js';

// Données de démonstration, calées sur la semaine en cours pour que le planning soit toujours vivant.
export function buildSeed() {
  const mon = startOfWeek(today());
  const at = (dayOffset, h, m = 0) => atMinutes(addDays(mon, dayOffset), h * 60 + m).toISOString();
  const day = (dayOffset) => ymd(addDays(mon, dayOffset));
  const now = new Date().toISOString();

  const profiles = [
    { id: 'u-adil', full_name: 'Adil Ben Souda', email: 'adil@agence.ma', role: 'admin', client_id: null, color: '#E53935', initials: 'AD', capacity_hours: 45, active: true },
    { id: 'u-adam', full_name: 'Adam', email: 'adam@agence.ma', role: 'member', client_id: null, color: '#3E63DD', initials: 'AM', capacity_hours: 40, active: true },
    { id: 'u-yassine', full_name: 'Yassine', email: 'yassine@agence.ma', role: 'member', client_id: null, color: '#30A46C', initials: 'YA', capacity_hours: 40, active: true },
    { id: 'u-sara', full_name: 'Sara (Bo Village)', email: 'sara@bovillage.ma', role: 'client', client_id: 'c-bo', color: '#00A2C7', initials: 'SB', capacity_hours: 0, active: true },
    { id: 'u-leila', full_name: 'Leila (Are Beauty)', email: 'leila@arebeauty.ma', role: 'client', client_id: 'c-are', color: '#E5A000', initials: 'LA', capacity_hours: 0, active: true },
  ];
  const clients = [
    { id: 'c-elle', name: 'Unique ELLE', color: '#D6409F', status: 'active', drive_url: 'https://drive.google.com/drive/folders/unique-elle', contact_name: 'Nadia', contact_email: '', notes: '' },
    { id: 'c-blend', name: 'Blendimmo', color: '#8E4EC6', status: 'active', drive_url: 'https://drive.google.com/drive/folders/blendimmo', contact_name: 'Karim', contact_email: '', notes: 'Validation rapide, préfère WhatsApp.' },
    { id: 'c-are', name: 'Are Beauty', color: '#E5A000', status: 'active', drive_url: 'https://drive.google.com/drive/folders/are-beauty', contact_name: 'Leila', contact_email: 'leila@arebeauty.ma', notes: '' },
    { id: 'c-bo', name: 'Bo Village', color: '#00A2C7', status: 'active', drive_url: 'https://drive.google.com/drive/folders/bo-village', contact_name: 'Sara', contact_email: 'sara@bovillage.ma', notes: '' },
    { id: 'c-dmc', name: 'Horizon (interne)', color: '#0B1535', status: 'active', drive_url: 'https://drive.google.com/drive/folders/dmc', contact_name: '', contact_email: '', notes: 'Projets internes de l’agence.' },
  ].map((c) => ({ ...c, created_at: now, updated_at: now, deleted_at: null }));

  const P = (id, name, client_id, extra = {}) => ({
    id, name, client_id, space: 'agency', status: 'active', start_date: day(-14), end_date: day(30), owner_id: 'u-adil',
    drive_url: `https://drive.google.com/drive/folders/${id}`, color: '', client_visible: true, client_approval: true,
    description: '', created_by: 'u-adil', created_at: now, updated_at: now, deleted_at: null, ...extra,
  });
  const projects = [
    P('p-are-spring', 'Lancement printemps', 'c-are', { description: 'Campagne de lancement de la gamme printemps : vidéo, social, ads.' }),
    P('p-are-ads', 'Ads Meta mensuelles', 'c-are', { client_approval: false }),
    P('p-blend-social', 'Réseaux sociaux', 'c-blend', { description: 'Gestion Instagram et Facebook, 3 posts par semaine.' }),
    P('p-bo-web', 'Site web', 'c-bo', { description: 'Refonte du site vitrine et réservation.' }),
    P('p-bo-brand', 'Identité visuelle', 'c-bo'),
    P('p-elle-shoot', 'Shooting collection', 'c-elle'),
    P('p-dmc-intern', 'Agence · interne', 'c-dmc', { client_visible: false }),
    P('p-doctorat', 'Doctorat', null, { space: 'personal', owner_id: 'u-adil', drive_url: '', client_visible: false }),
    P('p-perso', 'Perso · admin et finances', null, { space: 'personal', owner_id: 'u-adil', drive_url: '', client_visible: false }),
  ];
  const project_members = [
    ['p-are-spring', 'u-adam'], ['p-are-spring', 'u-yassine'], ['p-are-ads', 'u-yassine'], ['p-blend-social', 'u-yassine'],
    ['p-bo-web', 'u-adam'], ['p-bo-brand', 'u-adam'], ['p-elle-shoot', 'u-yassine'], ['p-dmc-intern', 'u-adam'], ['p-dmc-intern', 'u-yassine'],
  ].map(([project_id, profile_id]) => ({ project_id, profile_id }));

  const tasks = []; const task_projects = []; const task_assignees = []; const time_blocks = [];
  let n = 0;
  const T = (title, opts) => {
    const id = `t-${++n}`;
    const { projects: pj = [], people = ['u-adil'], blocks = [], ...rest } = opts;
    tasks.push({
      id, title, description: '', space: 'agency', status: 'todo', priority: 'normal', task_type: 'other', due_date: null,
      estimate_min: null, client_visible: true, drive_url: '', recurrence: 'none', position: n, done_at: null,
      created_by: 'u-adil', created_at: now, updated_at: now, deleted_at: null, ...rest,
    });
    pj.forEach((p, i) => task_projects.push({ task_id: id, project_id: p, is_primary: i === 0 }));
    people.forEach((p) => task_assignees.push({ task_id: id, profile_id: p }));
    blocks.forEach(([d, h, m, dur]) => {
      const s = atMinutes(addDays(mon, d), h * 60 + m);
      time_blocks.push({ id: `b-${id}-${d}-${h}${m}`, task_id: id, profile_id: null, starts_at: s.toISOString(), ends_at: new Date(s.getTime() + dur * 60000).toISOString(), deleted_at: null });
    });
    return id;
  };
  const done = (d) => ({ status: 'done', done_at: at(d, 18) });

  T('Posts Instagram de la semaine', { projects: ['p-blend-social'], people: ['u-adil', 'u-yassine'], task_type: 'community', blocks: [[0, 9, 0, 90]], ...done(0), recurrence: 'weekly' });
  T('Point hebdo équipe', { projects: ['p-dmc-intern'], people: ['u-adil', 'u-adam', 'u-yassine'], task_type: 'meeting', blocks: [[0, 11, 0, 45]], ...done(0), client_visible: false, recurrence: 'weekly' });
  T('Mettre à jour la landing réservation', { projects: ['p-bo-web'], people: ['u-adil'], task_type: 'web', blocks: [[0, 14, 0, 120]], status: 'doing', due_date: day(2) });
  T('Tournage vidéo produit', { projects: ['p-are-spring'], people: ['u-adam', 'u-yassine'], task_type: 'video', blocks: [[1, 9, 0, 180]], status: 'doing', priority: 'high' });
  T('Réunion client Blendimmo', { projects: ['p-blend-social'], people: ['u-adil'], task_type: 'meeting', blocks: [[1, 10, 0, 60]] });
  T('Relire le devis Bo Village', { projects: ['p-bo-web', 'p-bo-brand'], people: ['u-adil'], task_type: 'admin', blocks: [[1, 10, 30, 60]], priority: 'high', client_visible: false });
  T('Appel fournisseur impression', { projects: ['p-dmc-intern'], people: ['u-adil'], task_type: 'admin', blocks: [[1, 10, 30, 30]], client_visible: false });
  T('Shooting commun Blendimmo + Bo Village', { projects: ['p-blend-social', 'p-bo-brand'], people: ['u-adil', 'u-yassine'], task_type: 'shooting', blocks: [[2, 9, 0, 150]] });
  T('Chapitre 2 : revue de littérature', { projects: ['p-doctorat'], people: ['u-adil'], space: 'personal', task_type: 'research', blocks: [[2, 18, 0, 120], [4, 18, 0, 90]], client_visible: false });
  T('Maquette page d’accueil', { projects: ['p-bo-web'], people: ['u-adil', 'u-adam'], task_type: 'design', blocks: [[3, 11, 0, 180]], status: 'doing', due_date: day(4) });
  T('Montage teaser printemps', { projects: ['p-are-spring'], people: ['u-adam'], task_type: 'editing', blocks: [[3, 14, 0, 120], [4, 9, 30, 120]], due_date: day(4) });
  T('Calendrier éditorial du mois prochain', { projects: ['p-blend-social'], people: ['u-yassine'], task_type: 'strategy', blocks: [[4, 10, 0, 120]], due_date: day(5) });
  T('Optimiser les campagnes Meta', { projects: ['p-are-ads'], people: ['u-yassine'], task_type: 'ads', blocks: [[2, 14, 0, 90]], status: 'doing' });
  T('Retouches photos collection', { projects: ['p-elle-shoot'], people: ['u-yassine'], task_type: 'design', blocks: [[3, 9, 0, 120]] });
  T('Brief stratégie ads printemps', { projects: ['p-are-spring', 'p-are-ads'], people: ['u-adil'], task_type: 'strategy', due_date: day(3), priority: 'urgent' });
  T('Préparer le reporting mensuel', { projects: ['p-blend-social', 'p-are-ads'], people: ['u-adil', 'u-yassine'], task_type: 'strategy', due_date: day(7) });
  T('Déclaration TVA', { projects: ['p-perso'], people: ['u-adil'], space: 'personal', task_type: 'admin', due_date: day(5), priority: 'high', client_visible: false });
  T('Bilan Bourse du mois', { projects: ['p-perso'], people: ['u-adil'], space: 'personal', task_type: 'admin', due_date: day(6), client_visible: false, recurrence: 'monthly' });
  T('Sport', { projects: ['p-perso'], people: ['u-adil'], space: 'personal', task_type: 'other', blocks: [[0, 19, 0, 60], [2, 7, 30, 60], [4, 19, 0, 60]], client_visible: false });
  T('Logo Bo Village : déclinaisons', { projects: ['p-bo-brand'], people: ['u-adam'], task_type: 'design', ...done(-3) });
  T('Vidéo teaser hiver', { projects: ['p-are-spring'], people: ['u-adam'], task_type: 'video', ...done(-5) });
  T('Charte graphique', { projects: ['p-bo-brand'], people: ['u-adam', 'u-adil'], task_type: 'design', ...done(-10) });
  T('Intégration formulaire de contact', { projects: ['p-bo-web'], people: ['u-adam'], task_type: 'web', blocks: [[7, 10, 0, 180]], due_date: day(8) });
  T('Shooting lookbook', { projects: ['p-elle-shoot'], people: ['u-yassine', 'u-adil'], task_type: 'shooting', blocks: [[8, 9, 0, 240]] });
  T('Atelier stratégie 2027', { projects: ['p-dmc-intern'], people: ['u-adil', 'u-adam', 'u-yassine'], task_type: 'strategy', blocks: [[10, 14, 0, 180]], client_visible: false });
  T('Facturation fin de mois', { projects: ['p-dmc-intern'], people: ['u-adil'], task_type: 'admin', blocks: [[11, 9, 0, 90]], client_visible: false });

  const D = (id, title, project_id, status, version, extra = {}) => ({
    id, title, project_id, task_id: null, description: '', drive_url: 'https://drive.google.com/file/d/demo', status, version,
    sent_at: null, approved_at: null, approved_by: null, approval_note: '', created_by: 'u-adil', created_at: now, updated_at: now, deleted_at: null, ...extra,
  });
  const deliverables = [
    D('d-1', 'Posts Instagram semaine en cours', 'p-blend-social', 'internal_review', 1, { created_by: 'u-yassine', task_id: 't-1' }),
    D('d-2', 'Logo Bo Village', 'p-bo-brand', 'sent', 2, { sent_at: at(-1, 16), task_id: 't-20' }),
    D('d-3', 'Vidéo teaser hiver', 'p-are-spring', 'approved', 1, { sent_at: at(-6, 10), approved_at: at(-4, 12), approved_by: 'u-leila', task_id: 't-21' }),
    D('d-4', 'Bannière du site', 'p-bo-web', 'changes', 1, { sent_at: at(-3, 10), approval_note: 'Mettre le logo plus grand et le prix en haut.' }),
    D('d-5', 'Charte graphique', 'p-bo-brand', 'approved', 3, { sent_at: at(-12, 10), approved_at: at(-9, 11), approved_by: 'u-sara', task_id: 't-22' }),
    D('d-6', 'Visuels ads printemps', 'p-are-spring', 'sent', 1, { sent_at: at(0, 17) }),
    D('d-7', 'Moodboard lookbook', 'p-elle-shoot', 'draft', 1, { created_by: 'u-yassine' }),
  ];
  const deliverable_events = [];
  deliverables.forEach((d) => {
    deliverable_events.push({ id: `e-${d.id}-0`, deliverable_id: d.id, from_status: null, to_status: 'draft', version: d.version, actor_id: d.created_by, comment: '', created_at: d.sent_at || now });
    if (['sent', 'approved', 'changes'].includes(d.status)) deliverable_events.push({ id: `e-${d.id}-1`, deliverable_id: d.id, from_status: 'draft', to_status: 'sent', version: d.version, actor_id: 'u-adil', comment: '', created_at: d.sent_at });
    if (d.status === 'approved') deliverable_events.push({ id: `e-${d.id}-2`, deliverable_id: d.id, from_status: 'sent', to_status: 'approved', version: d.version, actor_id: d.approved_by, comment: '', created_at: d.approved_at });
    if (d.status === 'changes') deliverable_events.push({ id: `e-${d.id}-2`, deliverable_id: d.id, from_status: 'sent', to_status: 'changes', version: d.version, actor_id: 'u-sara', comment: d.approval_note, created_at: at(-2, 9) });
  });

  const comments = [
    { id: 'm-1', target_type: 'project', target_id: 'p-bo-web', author_id: 'u-sara', body: 'Pouvez-vous ajouter la page des tarifs dans la nouvelle version ?', client_visible: true, created_at: at(-2, 10), deleted_at: null },
    { id: 'm-2', target_type: 'project', target_id: 'p-bo-web', author_id: 'u-adil', body: 'Oui, prévue dans la maquette de jeudi.', client_visible: true, created_at: at(-2, 11), deleted_at: null },
    { id: 'm-3', target_type: 'project', target_id: 'p-bo-web', author_id: 'u-adam', body: 'Attention, le formulaire doit rester en français et en anglais.', client_visible: false, created_at: at(-1, 15), deleted_at: null },
  ];

  const week_notes = [{ profile_id: 'u-adil', week_start: day(0), body: 'Priorité : valider la maquette Bo Village avant jeudi.\nRelancer Karim pour le shooting.', updated_at: now }];
  const notes_links = [
    { id: 'n-1', title: 'Grille tarifaire 2027', project_id: 'p-dmc-intern', url: 'https://docs.google.com/spreadsheets/d/demo', body: 'Tarifs à jour pour les devis.', tags: 'agence, devis', owner_id: 'u-adil', created_at: now, updated_at: now, deleted_at: null },
    { id: 'n-2', title: 'Bibliographie thèse', project_id: 'p-doctorat', url: 'https://www.zotero.org', body: 'Collection principale sur Zotero.', tags: 'doctorat', owner_id: 'u-adil', created_at: now, updated_at: now, deleted_at: null },
    { id: 'n-3', title: 'Idées de contenus', project_id: null, url: '', body: 'Format coulisses de tournage\nAvant / après retouches\nSérie conseils clients', tags: 'idées', owner_id: 'u-adil', created_at: now, updated_at: now, deleted_at: null },
  ];
  const months = [-5, -4, -3, -2, -1, 0];
  const broker_snapshots = [];
  months.forEach((m, i) => {
    const d = new Date(today()); d.setDate(1); d.setMonth(d.getMonth() + m);
    broker_snapshots.push({ id: `s-a-${i}`, account_name: 'Compte principal', snapshot_date: ymd(d), value: 52000 + i * 1800 + (i % 2 ? -900 : 600), invested: 50000 + i * 1000, fees: 120 + i * 25, note: '', owner_id: 'u-adil', created_at: now, deleted_at: null });
    broker_snapshots.push({ id: `s-b-${i}`, account_name: 'PEA long terme', snapshot_date: ymd(d), value: 18000 + i * 650, invested: 17000 + i * 500, fees: 60 + i * 10, note: '', owner_id: 'u-adil', created_at: now, deleted_at: null });
  });

  return { profiles, clients, projects, project_members, tasks, task_projects, task_assignees, time_blocks, deliverables, deliverable_events, comments, week_notes, notes_links, broker_snapshots };
}
