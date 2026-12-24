import * as z from 'zod';
import * as v from 'valibot';
import fs from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { cases, valid, normPath, jsonSchemaParityIgnore } from '../cases.mjs';
import { zWatch, vWatch, vJsonSchema, tbWatch, Value, cvValidate, cvFlatten, CvWatch } from './schemas.ts';
import { validationMetadatasToSchemas } from 'class-validator-jsonschema';
// @ts-ignore
import { defaultMetadataStorage } from 'class-transformer/cjs/storage.js';

type Err = { path: string; code: string; message: string };
const ptr = (p: string) => normPath(p.split('/').slice(1).map((s) => s.replace(/~1/g, '/').replace(/~0/g, '~')));

const impls: Record<string, (x: unknown) => Err[]> = {
  zod: (x) => {
    const r = zWatch.safeParse(x); if (r.success) return [];
    return r.error.issues.flatMap((i: any) => i.code === 'unrecognized_keys' ? i.keys.map((k: string) => ({ path: normPath([...i.path, k]), code: i.code, message: i.message })) : [{ path: normPath(i.path), code: i.code, message: i.message }]);
  },
  valibot: (x) => {
    const r = v.safeParse(vWatch, x); if (r.success) return [];
    return r.issues.map((i: any) => ({ path: normPath((i.path ?? []).map((p: any) => p.key)), code: `${i.type}${i.kind === 'validation' ? '' : ''}`, message: i.message }));
  },
  typebox: (x) => {
    if (Value.Check(tbWatch, x)) return [];
    return Value.Errors(tbWatch, x).flatMap((e: any) => e.keyword === 'additionalProperties'
      ? (e.params.additionalProperties as string[]).map((k) => ({ path: normPath([...ptr(e.instancePath).split('.').filter(Boolean), k]), code: e.keyword, message: e.message }))
      : e.keyword === 'required' ? (e.params.requiredProperties as string[]).map((k) => ({ path: normPath([...ptr(e.instancePath).split('.').filter(Boolean), k]), code: e.keyword, message: e.message }))
      : [{ path: ptr(e.instancePath), code: e.keyword, message: e.message }]);
  },
  'class-validator': (x) => cvFlatten(cvValidate(x)),
};

// ---- JSON Schema emitters
const emit: Record<string, () => any> = {
  zod: () => z.toJSONSchema(zWatch, { target: 'draft-2020-12', io: 'input' }),
  valibot: () => vJsonSchema(),
  typebox: () => JSON.parse(JSON.stringify(tbWatch)),
  'class-validator': () => {
    const schemas = validationMetadatasToSchemas({ classTransformerMetadataStorage: defaultMetadataStorage as any } as any);
    return schemas['CvWatch'] ? { ...schemas['CvWatch'], definitions: schemas } : null;
  },
};

const ajvFor = () => { const a = new Ajv2020({ strict: false, allErrors: true }); addFormats(a); return a; };
const out: any = { versions: Object.fromEntries(['zod','valibot','@valibot/to-json-schema','typebox','class-validator','class-transformer','class-validator-jsonschema','ajv','tinybench','typescript'].map((n)=>[n, JSON.parse(fs.readFileSync(new URL(`./node_modules/${n}/package.json`, import.meta.url),'utf8')).version])), cases: {}, jsonSchema: {}, rawErrors: {} };

for (const [name, fn] of Object.entries(impls)) {
  const per: any = { path_hit: 0, path_total: 0, valid_ok: 0, valid_total: 0, misses: [] as string[], errors_for_two: null };
  for (const [id, payload, expected] of cases as any[]) {
    let errs: Err[]; try { errs = fn(payload); } catch (e: any) { errs = [{ path: '!!threw', code: 'exception', message: e.message }]; }
    if (expected === null) { per.valid_total++; if (errs.length === 0) per.valid_ok++; else per.misses.push(`${id}: wrongly rejected ${JSON.stringify(errs[0])}`); }
    else { per.path_total++; if (errs.some((e) => e.path === expected)) per.path_hit++; else per.misses.push(`${id}: expected path "${expected}", got ${JSON.stringify(errs.map((e) => e.path))}`); }
    if (id === 'two errors (name + radiusKm)') per.errors_for_two = errs;
    if (id === 'regions[1] "jpn"' || id === 'cross: notifyWebhook without webhookUrl' || id === 'unknown key nested') (out.rawErrors[name] ??= {})[id] = errs;
  }
  out.cases[name] = per;
}

// ---- JSON Schema: emit, meta-validate, differential test against the library's own verdicts
for (const [name, e] of Object.entries(emit)) {
  const r: any = {};
  try {
    const schema = e();
    if (!schema) { r.emitted = false; r.note = 'emitter returned nothing for CvWatch'; out.jsonSchema[name] = r; continue; }
    r.emitted = true; r.bytes = JSON.stringify(schema).length; r.dialect = schema.$schema ?? '(none)';
    fs.mkdirSync(new URL('../results/schemas/', import.meta.url), { recursive: true });
    fs.writeFileSync(new URL(`../results/schemas/${name}.schema.json`, import.meta.url), JSON.stringify(schema, null, 2));
    const ajv = ajvFor();
    r.meta_valid = ajv.validateSchema(schema) === true;
    let check: any; try { check = ajv.compile(schema); r.compiles = true; } catch (err: any) { r.compiles = false; r.compile_error = String(err.message).slice(0, 200); }
    if (check) {
      let agree = 0, total = 0; const diffs: string[] = [];
      for (const [id, payload, expected] of cases as any[]) {
        if (jsonSchemaParityIgnore.has(id)) continue;
        total++; const lib = impls[name](payload).length === 0; const js = check(payload) === true;
        if (lib === js) agree++; else diffs.push(`${id}: library=${lib ? 'valid' : 'invalid'} jsonschema=${js ? 'valid' : 'invalid'}`);
      }
      r.parity = `${agree}/${total}`; r.parity_diffs = diffs;
      r.cross_field_in_schema = ['maxMagnitude < minMagnitude', 'notifyWebhook without webhookUrl'].map((k) => `${k}: ${check((cases as any[]).find((c) => c[0].includes(k))[1]) ? 'schema accepts (rule not expressed)' : 'schema rejects'}`);
    }
  } catch (err: any) { r.emitted = false; r.error = String(err.message).slice(0, 300); }
  out.jsonSchema[name] = r;
}
out.fieldCount = (function leaves(o: any): number { return Object.values(o).reduce((n: number, x: any) => n + (x && typeof x === 'object' && !Array.isArray(x) ? leaves(x) : 1), 0); })(valid);
fs.mkdirSync(new URL('../results/', import.meta.url), { recursive: true });
fs.writeFileSync(new URL('../results/validation-ts.json', import.meta.url), JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 1));
