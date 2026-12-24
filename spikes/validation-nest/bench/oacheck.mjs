// Check that constraints from the contract appear in the OpenAPI document.
import { readFileSync, writeFileSync } from 'node:fs';
const want = {
  'name': { minLength: 1, maxLength: 80 }, 'description': { maxLength: 500 }, 'lat': { minimum: -90, maximum: 90 }, 'lon': { minimum: -180, maximum: 180 },
  'radiusKm': { minimum: 1, maximum: 200 }, 'tags': { maxItems: 5 }, 'severity': { enum: ['info', 'warning', 'severe'] },
  'cooldownMinutes': { type: 'integer', minimum: 0, maximum: 1440 }, 'webhookUrl': { format: 'uri' }, 'quietHours': { $ref: true }, 'prefs': { $ref: true }, 'alerts': { $ref: true },
};
const nested = { 'alerts.pm25': { minimum: 0, maximum: 1000 }, 'alerts.temperatureMax': { minimum: -50, maximum: 60 }, 'alerts.temperatureMin': { minimum: -50, maximum: 60 }, 'alerts.windGust': { minimum: 0, maximum: 300 }, 'alerts.rain': { minimum: 0, maximum: 500 },
  'quietHours.start': { pattern: true }, 'prefs.units': { enum: ['metric', 'imperial'] }, 'prefs.digest': { enum: ['off', 'daily', 'weekly'] }, 'prefs.notifyEmail': { type: 'boolean' }, 'prefs.notifyWebhook': { type: 'boolean' } };
const requiredWant = ['name', 'lat', 'lon', 'radiusKm', 'alerts', 'tags', 'severity', 'cooldownMinutes', 'quietHours', 'prefs'];
const notRequired = ['description', 'webhookUrl'];
const res = {};
for (const v of ['a', 'b', 'n']) {
  const d = JSON.parse(readFileSync(`openapi/openapi-${v}.json`, 'utf8'));
  const deref = (s) => { let n = 0; while (s && s.$ref && n++ < 5) s = d.components.schemas[s.$ref.split('/').pop()]; return s; };
  const bodyRef = d.paths['/areas'].post.requestBody.content['application/json'].schema;
  const body = deref(bodyRef);
  const missing = [];
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const check = (schemaProps, key, w, label) => {
    let p = schemaProps?.[key];
    if (!p) { missing.push(`${label}: property absent`); return; }
    const raw = p; p = deref(p) ?? p;
    // 3.1 nullable/anyOf wrappers: look inside
    const flat = { ...p, ...(p.allOf?.length === 1 ? deref(p.allOf[0]) : {}) };
    for (const [k, val] of Object.entries(w)) {
      if (k === '$ref') { if (!raw.$ref && !raw.allOf?.[0]?.$ref && flat.type !== 'object') missing.push(`${label}: not a nested object/ref`); continue; }
      if (k === 'pattern') { if (!flat.pattern) missing.push(`${label}: pattern missing`); continue; }
      const got = flat[k] ?? (k === 'maxLength' || k === 'minLength' || k === 'minimum' || k === 'maximum' ? flat.items?.[k] : undefined);
      if (!same(got, val)) missing.push(`${label}.${k}: want ${JSON.stringify(val)}, got ${JSON.stringify(got)}`);
    }
  };
  for (const [k, w] of Object.entries(want)) check(body.properties, k, w, k);
  // tags item constraints
  const tagItems = deref(body.properties.tags)?.items; if (!tagItems || tagItems.minLength !== 1 || tagItems.maxLength !== 24) missing.push(`tags.items min/maxLength: got ${JSON.stringify(tagItems)}`);
  for (const [k, w] of Object.entries(nested)) { const [o, f] = k.split('.'); const sub = deref(body.properties[o]); check(sub?.properties, f, w, k); }
  const req = body.required ?? [];
  for (const r of requiredWant) if (!req.includes(r)) missing.push(`required: ${r} not listed`);
  for (const r of notRequired) if (req.includes(r)) missing.push(`required: ${r} wrongly listed`);
  const subReq = (name) => deref(body.properties[name])?.required ?? [];
  if (!subReq('alerts').includes('pm25')) missing.push('required: alerts.pm25 not listed');
  if (subReq('alerts').includes('temperatureMin')) missing.push('required: alerts.temperatureMin wrongly listed');
  // additionalProperties (strict objects)
  const ap = (n) => deref(body.properties[n])?.additionalProperties;
  if (body.additionalProperties !== false) missing.push(`additionalProperties:false at root: got ${JSON.stringify(body.additionalProperties)}`);
  if (ap('prefs') !== false) missing.push(`additionalProperties:false at prefs: got ${JSON.stringify(ap('prefs'))}`);
  const wh = body.properties.webhookUrl; if (!wh?.pattern || !/https/.test(wh.pattern)) missing.push(`webhookUrl https-only rule not in schema: got ${JSON.stringify(wh)}`);
  // query params
  const params = d.paths['/public/stations'].get.parameters ?? [];
  const pm = Object.fromEntries(params.map((p) => [p.name, p]));
  const qWant = { district: { required: false }, minPm25: { required: false }, page: { required: false } };
  for (const [n, w] of Object.entries(qWant)) { const p = pm[n]; if (!p) { missing.push(`query ${n}: absent`); continue; } if (!!p.required !== w.required) missing.push(`query ${n}: required=${p.required}, want false`); }
  const mp = pm.minPm25?.schema ?? {}; if (mp.minimum !== 0 || mp.maximum !== 1000) missing.push(`query minPm25 min/max: got ${JSON.stringify(mp)}`);
  if (!['number', undefined].includes(mp.type) && !(Array.isArray(mp.type))) missing.push(`query minPm25 type: got ${JSON.stringify(mp.type)}`);
  const pg = pm.page?.schema ?? {}; if (pg.default !== 1) missing.push(`query page default: got ${JSON.stringify(pg.default)}`);
  if (pg.minimum !== 1) missing.push(`query page minimum: got ${JSON.stringify(pg.minimum)}`);
  if (pg.type !== 'integer') missing.push(`query page type: want integer, got ${JSON.stringify(pg.type)}`);
  // not expressible (cross-field) - report as known
  res[v] = { openapi: d.openapi, paths: Object.keys(d.paths), schemas: Object.keys(d.components.schemas), queryParams: params.map((p) => ({ name: p.name, in: p.in, required: p.required, schema: p.schema })), missing };
}
writeFileSync('results/openapi-check.json', JSON.stringify(res, null, 2));
for (const [v, r] of Object.entries(res)) console.log(v, r.openapi, 'missing:', r.missing.length, '\n  ' + r.missing.join('\n  '));
