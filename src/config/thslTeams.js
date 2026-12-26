/**
 * Starting clubs available in the THSL for career creation.
 *
 * Edit or extend this list to match the clubs used by your existing bot.
 * Keep `id` values unique and stable: they are stored in saved careers.
 */
export const THSL_TEAMS = Object.freeze([
  Object.freeze({
    id: 'northbridge_united',
    name: 'Northbridge United',
    shortName: 'NBU',
    city: 'Northbridge',
    manager: 'Elena Vasquez',
    primaryColor: 0x1d4ed8,
    secondaryColor: 0xfacc15,
  }),
  Object.freeze({
    id: 'riverside_athletic',
    name: 'Riverside Athletic',
    shortName: 'RCA',
    city: 'Riverside',
    manager: 'Marcus Hale',
    primaryColor: 0x0f766e,
    secondaryColor: 0xf8fafc,
  }),
  Object.freeze({
    id: 'eastgate_city',
    name: 'Eastgate City',
    shortName: 'EGC',
    city: 'Eastgate',
    manager: 'Sofia Marchetti',
    primaryColor: 0xdc2626,
    secondaryColor: 0x111827,
  }),
  Object.freeze({
    id: 'harborview_fc',
    name: 'Harborview FC',
    shortName: 'HVF',
    city: 'Harborview',
    manager: 'Theo Lindqvist',
    primaryColor: 0x0369a1,
    secondaryColor: 0xe0f2fe,
  }),
  Object.freeze({
    id: 'ironvale_rovers',
    name: 'Ironvale Rovers',
    shortName: 'IRV',
    city: 'Ironvale',
    manager: 'Nadia Okafor',
    primaryColor: 0x4b5563,
    secondaryColor: 0xf97316,
  }),
  Object.freeze({
    id: 'kingsfield_park',
    name: 'Kingsfield Park',
    shortName: 'KFP',
    city: 'Kingsfield',
    manager: 'James Whitmore',
    primaryColor: 0x7c3aed,
    secondaryColor: 0xfde047,
  }),
  Object.freeze({
    id: 'lakeshore_sc',
    name: 'Lakeshore SC',
    shortName: 'LSC',
    city: 'Lakeshore',
    manager: 'Camila Duarte',
    primaryColor: 0x0891b2,
    secondaryColor: 0xf1f5f9,
  }),
  Object.freeze({
    id: 'oldtown_wanderers',
    name: 'Oldtown Wanderers',
    shortName: 'OTW',
    city: 'Oldtown',
    manager: 'Peter Ashworth',
    primaryColor: 0x92400e,
    secondaryColor: 0xfef3c7,
  }),
  Object.freeze({
    id: 'redwood_albion',
    name: 'Redwood Albion',
    shortName: 'RWA',
    city: 'Redwood',
    manager: 'Grace Chen',
    primaryColor: 0x166534,
    secondaryColor: 0xbbf7d0,
  }),
  Object.freeze({
    id: 'summit_bay_fc',
    name: 'Summit Bay FC',
    shortName: 'SBF',
    city: 'Summit Bay',
    manager: 'Lucas Ferreira',
    primaryColor: 0xc2410c,
    secondaryColor: 0xffedd5,
  }),
  Object.freeze({
    id: 'westbrook_dynamo',
    name: 'Westbrook Dynamo',
    shortName: 'WBD',
    city: 'Westbrook',
    manager: 'Hannah Lind',
    primaryColor: 0xbe185d,
    secondaryColor: 0xfce7f3,
  }),
  Object.freeze({
    id: 'silverpeak_fc',
    name: 'Silverpeak FC',
    shortName: 'SPF',
    city: 'Silverpeak',
    manager: 'Omar Haddad',
    primaryColor: 0x475569,
    secondaryColor: 0xcbd5e1,
  }),
]);

const teamsById = new Map(THSL_TEAMS.map((team) => [team.id, team]));

export function findTeam(teamId) {
  if (typeof teamId !== 'string') return null;
  return teamsById.get(teamId) ?? null;
}
