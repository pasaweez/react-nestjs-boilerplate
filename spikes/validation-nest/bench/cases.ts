// 28 cases adapted from docs/research/security.md (spikes/security/validation/cases.mjs) for the weather WatchArea.
export const valid = {
  name: 'Bang Na home', description: 'Near the flat', lat: 13.67, lon: 100.6, radiusKm: 5,
  alerts: { pm25: 50, temperatureMax: 38, temperatureMin: 10, windGust: 60, rain: 20 },
  tags: ['home', 'work'], severity: 'warning', cooldownMinutes: 30, webhookUrl: 'https://example.com/hook',
  quietHours: { start: '22:00', end: '07:00' },
  prefs: { units: 'metric', digest: 'daily', notifyEmail: true, notifyWebhook: true },
};
const mut = (f: (o: any) => void) => { const o = structuredClone(valid); f(o); return o; };
// [id, payload, expectedPath or null when valid]
export const cases: [string, any, string | null][] = [
  ['valid', valid, null],
  ['valid-minimal (optionals omitted)', mut((o) => { delete o.description; delete o.webhookUrl; delete o.alerts.temperatureMin; o.prefs.notifyWebhook = false; }), null],
  ['name empty', mut((o) => { o.name = ''; }), 'name'],
  ['name wrong type', mut((o) => { o.name = 42; }), 'name'],
  ['lat 91', mut((o) => { o.lat = 91; }), 'lat'],
  ['radiusKm 0', mut((o) => { o.radiusKm = 0; }), 'radiusKm'],
  ['alerts.pm25 "50" (string)', mut((o) => { o.alerts.pm25 = '50'; }), 'alerts.pm25'],
  ['cooldownMinutes 1.5 (non-int)', mut((o) => { o.cooldownMinutes = 1.5; }), 'cooldownMinutes'],
  ['tags[1] "" (empty)', mut((o) => { o.tags[1] = ''; }), 'tags[1]'],
  ['tags 6 items', mut((o) => { o.tags = ['a', 'b', 'c', 'd', 'e', 'f']; }), 'tags'],
  ['severity "critical"', mut((o) => { o.severity = 'critical'; }), 'severity'],
  ['cooldownMinutes -1', mut((o) => { o.cooldownMinutes = -1; }), 'cooldownMinutes'],
  ['webhookUrl http://', mut((o) => { o.webhookUrl = 'http://example.com/h'; }), 'webhookUrl'],
  ['webhookUrl not a url', mut((o) => { o.webhookUrl = 'nope'; }), 'webhookUrl'],
  ['quietHours.start "25:00"', mut((o) => { o.quietHours.start = '25:00'; }), 'quietHours.start'],
  ['prefs.units "kelvin"', mut((o) => { o.prefs.units = 'kelvin'; }), 'prefs.units'],
  ['prefs.digest "hourly"', mut((o) => { o.prefs.digest = 'hourly'; }), 'prefs.digest'],
  ['prefs.notifyEmail "yes"', mut((o) => { o.prefs.notifyEmail = 'yes'; }), 'prefs.notifyEmail'],
  ['alerts.rain -1', mut((o) => { o.alerts.rain = -1; }), 'alerts.rain'],
  ['alerts.temperatureMax 100', mut((o) => { o.alerts.temperatureMax = 100; }), 'alerts.temperatureMax'],
  ['missing alerts', mut((o) => { delete o.alerts; }), 'alerts'],
  ['missing prefs', mut((o) => { delete o.prefs; }), 'prefs'],
  ['cross: temperatureMin > temperatureMax', mut((o) => { o.alerts.temperatureMin = 45; }), 'alerts.temperatureMin'],
  ['cross: notifyWebhook without webhookUrl', mut((o) => { delete o.webhookUrl; }), 'webhookUrl'],
  ['unknown key at root', mut((o) => { o.isAdmin = true; }), 'isAdmin'],
  ['unknown key nested', mut((o) => { o.prefs.role = 'x'; }), 'prefs.role'],
  ['two errors (name + radiusKm)', mut((o) => { o.name = ''; o.radiusKm = 5000; }), 'name'],
  ['null body', null, ''],
];
export const normPath = (segs: (string | number)[]) => segs.reduce<string>((a, s) => (typeof s === 'number' || /^\d+$/.test(String(s)) ? `${a}[${s}]` : a ? `${a}.${s}` : `${s}`), '');
