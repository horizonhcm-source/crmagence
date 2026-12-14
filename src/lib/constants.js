export const STATUSES = [
  { id: 'todo', label: 'À faire' },
  { id: 'doing', label: 'En cours' },
  { id: 'waiting', label: 'En attente' },
  { id: 'blocked', label: 'Bloquée' },
  { id: 'review', label: 'En revue' },
  { id: 'done', label: 'Terminée' },
  { id: 'cancelled', label: 'Annulée' },
];
export const STATUS = Object.fromEntries(STATUSES.map((s) => [s.id, s]));
export const OPEN_STATUSES = ['todo', 'doing', 'waiting', 'blocked', 'review'];
export const PRIORITIES = [
  { id: 'normal', label: 'Normale' },
  { id: 'high', label: 'Importante' },
  { id: 'urgent', label: 'Urgente' },
];
export const PRIORITY = Object.fromEntries(PRIORITIES.map((s) => [s.id, s]));
export const TASK_TYPES = [
  ['design', 'Design'], ['video', 'Vidéo'], ['editing', 'Montage'], ['community', 'Community management'],
  ['ads', 'Ads'], ['web', 'Dev web'], ['meeting', 'Réunion'], ['strategy', 'Stratégie'], ['shooting', 'Shooting'],
  ['admin', 'Administratif'], ['research', 'Recherche'], ['other', 'Autre'],
].map(([id, label]) => ({ id, label }));
export const TASK_TYPE = Object.fromEntries(TASK_TYPES.map((s) => [s.id, s]));
export const PROJECT_STATUSES = [
  { id: 'active', label: 'En cours' }, { id: 'paused', label: 'En pause' },
  { id: 'done', label: 'Terminé' }, { id: 'cancelled', label: 'Annulé' },
];
export const PROJECT_STATUS = Object.fromEntries(PROJECT_STATUSES.map((s) => [s.id, s]));
export const DELIV = {
  draft: { label: 'Brouillon' },
  internal_review: { label: 'À valider en interne' },
  sent: { label: 'Envoyée au client' },
  approved: { label: 'Validée' },
  changes: { label: 'Modifications demandées' },
};
export const RECURRENCES = [
  { id: 'none', label: 'Aucune' }, { id: 'daily', label: 'Chaque jour' },
  { id: 'weekly', label: 'Chaque semaine' }, { id: 'monthly', label: 'Chaque mois' },
];
export const ROLES = { admin: 'Administrateur', member: 'Équipe', client: 'Client', pending: 'En attente' };
export const PALETTE = ['#E53935', '#E5484D', '#D6409F', '#8E4EC6', '#6E56CF', '#3E63DD', '#0090FF', '#00A2C7', '#12A594', '#30A46C', '#46A758', '#E5A000', '#AD7F58', '#6F6D66'];
