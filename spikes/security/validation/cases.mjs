// One payload, one rule set, shared by every candidate. 22 leaf fields (WatchArea + nested user prefs).
// Rules (R):
//  name: string 1..80 | description?: string <=500 | center.lat: number -90..90 | center.lon: number -180..180
//  radiusKm: number 1..2000 | minMagnitude: number 0..10 | maxMagnitude?: number 0..10, must be >= minMagnitude
//  depthMaxKm?: int 0..700 | regions: string[] (0..10) each /^[A-Z]{2}$/ | tags: string[] (0..5) each 1..24 chars
//  active: boolean | severity: 'minor'|'moderate'|'major' | cooldownMinutes: int 0..1440
//  webhookUrl?: https URL | schedule.quietHours.start/end: "HH:MM" 24h
//  user.email: email | user.displayName: string 2..40 | user.locale: 'en'|'th'|'ja'
//  user.prefs.units: 'km'|'mi' | user.prefs.digest: 'off'|'daily'|'weekly' | user.prefs.notifyEmail: bool | user.prefs.notifyWebhook: bool
//  cross-field: notifyWebhook=true requires webhookUrl; maxMagnitude >= minMagnitude. Unknown keys: rejected (strict).
export const valid = {
  name: 'Tokyo Bay', description: 'Quakes near home', center: { lat: 35.6, lon: 139.7 }, radiusKm: 150, minMagnitude: 4.5, maxMagnitude: 9.5,
  depthMaxKm: 70, regions: ['JP', 'TW'], tags: ['home', 'work'], active: true, severity: 'moderate', cooldownMinutes: 30,
  webhookUrl: 'https://example.com/hook', schedule: { quietHours: { start: '22:00', end: '07:00' } },
  user: { email: 'a@example.com', displayName: 'Aoi', locale: 'ja', prefs: { units: 'km', digest: 'daily', notifyEmail: true, notifyWebhook: true } },
};
const clone = (o) => structuredClone(o);
const mut = (f) => { const o = clone(valid); f(o); return o; };
// [id, payload, expectedPath (dot form, [] for array index) or null when valid]
export const cases = [
  ['valid', valid, null],
  ['valid-minimal (optionals omitted)', mut((o) => { delete o.description; delete o.maxMagnitude; delete o.depthMaxKm; delete o.webhookUrl; o.user.prefs.notifyWebhook = false; }), null],
  ['name empty', mut((o) => { o.name = ''; }), 'name'],
  ['name wrong type', mut((o) => { o.name = 42; }), 'name'],
  ['center.lat 91', mut((o) => { o.center.lat = 91; }), 'center.lat'],
  ['radiusKm 0', mut((o) => { o.radiusKm = 0; }), 'radiusKm'],
  ['minMagnitude "4" (string)', mut((o) => { o.minMagnitude = '4'; }), 'minMagnitude'],
  ['depthMaxKm 1.5 (non-int)', mut((o) => { o.depthMaxKm = 1.5; }), 'depthMaxKm'],
  ['regions[1] "jpn"', mut((o) => { o.regions[1] = 'jpn'; }), 'regions[1]'],
  ['tags 6 items', mut((o) => { o.tags = ['a', 'b', 'c', 'd', 'e', 'f']; }), 'tags'],
  ['severity "critical"', mut((o) => { o.severity = 'critical'; }), 'severity'],
  ['cooldownMinutes -1', mut((o) => { o.cooldownMinutes = -1; }), 'cooldownMinutes'],
  ['webhookUrl http://', mut((o) => { o.webhookUrl = 'http://example.com/h'; }), 'webhookUrl'],
  ['webhookUrl not a url', mut((o) => { o.webhookUrl = 'nope'; }), 'webhookUrl'],
  ['quietHours.start "25:00"', mut((o) => { o.schedule.quietHours.start = '25:00'; }), 'schedule.quietHours.start'],
  ['user.email bad', mut((o) => { o.user.email = 'not-an-email'; }), 'user.email'],
  ['user.displayName 1 char', mut((o) => { o.user.displayName = 'A'; }), 'user.displayName'],
  ['user.locale "fr"', mut((o) => { o.user.locale = 'fr'; }), 'user.locale'],
  ['user.prefs.units "m"', mut((o) => { o.user.prefs.units = 'm'; }), 'user.prefs.units'],
  ['user.prefs.notifyEmail "yes"', mut((o) => { o.user.prefs.notifyEmail = 'yes'; }), 'user.prefs.notifyEmail'],
  ['missing center', mut((o) => { delete o.center; }), 'center'],
  ['missing user.prefs', mut((o) => { delete o.user.prefs; }), 'user.prefs'],
  ['cross: maxMagnitude < minMagnitude', mut((o) => { o.maxMagnitude = 3; }), 'maxMagnitude'],
  ['cross: notifyWebhook without webhookUrl', mut((o) => { delete o.webhookUrl; }), 'webhookUrl'],
  ['unknown key at root', mut((o) => { o.isAdmin = true; }), 'isAdmin'],
  ['unknown key nested', mut((o) => { o.user.prefs.role = 'x'; }), 'user.prefs.role'],
  ['two errors (name + radiusKm)', mut((o) => { o.name = ''; o.radiusKm = 5000; }), 'name'],
  ['null body', null, ''],
];
// cases a JSON Schema CAN express (cross-field if/then is not tested for Ajv parity, see the report)
export const jsonSchemaParityIgnore = new Set(['cross: maxMagnitude < minMagnitude', 'cross: notifyWebhook without webhookUrl']);
// normalise a path to "a.b[1].c"
export const normPath = (segs) => segs.reduce((a, s) => (typeof s === 'number' || /^\d+$/.test(String(s)) ? `${a}[${s}]` : a ? `${a}.${s}` : `${s}`), '');
