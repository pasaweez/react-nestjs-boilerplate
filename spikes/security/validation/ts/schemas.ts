import 'reflect-metadata';
import * as z from 'zod';
import * as v from 'valibot';
import { toJsonSchema as valibotToJsonSchema } from '@valibot/to-json-schema';
import Type, { type Static } from 'typebox';
import Value from 'typebox/value';
import { plainToInstance, Type as CtType } from 'class-transformer';
import {
  validateSync, IsString, IsNumber, IsInt, IsBoolean, IsIn, IsOptional, IsEmail, IsUrl, Length, Min, Max, Matches, ValidateNested,
  IsArray, ArrayMaxSize, ValidateIf, IsDefined, Validate, ValidatorConstraint, type ValidatorConstraintInterface, type ValidationArguments,
  type ValidationError,
} from 'class-validator';

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

// ---------------- zod 4
const zQuiet = z.strictObject({ start: z.string().regex(HHMM), end: z.string().regex(HHMM) });
export const zWatch = z.strictObject({
  name: z.string().min(1).max(80), description: z.string().max(500).optional(),
  center: z.strictObject({ lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) }),
  radiusKm: z.number().min(1).max(2000), minMagnitude: z.number().min(0).max(10), maxMagnitude: z.number().min(0).max(10).optional(),
  depthMaxKm: z.number().int().min(0).max(700).optional(), regions: z.array(z.string().regex(/^[A-Z]{2}$/)).max(10),
  tags: z.array(z.string().min(1).max(24)).max(5), active: z.boolean(), severity: z.enum(['minor', 'moderate', 'major']),
  cooldownMinutes: z.number().int().min(0).max(1440), webhookUrl: z.url({ protocol: /^https$/ }).optional(),
  schedule: z.strictObject({ quietHours: zQuiet }),
  user: z.strictObject({
    email: z.email(), displayName: z.string().min(2).max(40), locale: z.enum(['en', 'th', 'ja']),
    prefs: z.strictObject({ units: z.enum(['km', 'mi']), digest: z.enum(['off', 'daily', 'weekly']), notifyEmail: z.boolean(), notifyWebhook: z.boolean() }),
  }),
}).check((ctx) => {
  const d = ctx.value;
  if (d.maxMagnitude !== undefined && d.maxMagnitude < d.minMagnitude) ctx.issues.push({ code: 'custom', message: 'maxMagnitude must be >= minMagnitude', path: ['maxMagnitude'], input: d.maxMagnitude });
  if (d.user.prefs.notifyWebhook && !d.webhookUrl) ctx.issues.push({ code: 'custom', message: 'webhookUrl required when notifyWebhook', path: ['webhookUrl'], input: d.webhookUrl });
});
export type ZWatch = z.infer<typeof zWatch>;

// ---------------- valibot
export const vWatch = v.pipe(v.strictObject({
  name: v.pipe(v.string(), v.minLength(1), v.maxLength(80)), description: v.optional(v.pipe(v.string(), v.maxLength(500))),
  center: v.strictObject({ lat: v.pipe(v.number(), v.minValue(-90), v.maxValue(90)), lon: v.pipe(v.number(), v.minValue(-180), v.maxValue(180)) }),
  radiusKm: v.pipe(v.number(), v.minValue(1), v.maxValue(2000)), minMagnitude: v.pipe(v.number(), v.minValue(0), v.maxValue(10)),
  maxMagnitude: v.optional(v.pipe(v.number(), v.minValue(0), v.maxValue(10))),
  depthMaxKm: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(700))),
  regions: v.pipe(v.array(v.pipe(v.string(), v.regex(/^[A-Z]{2}$/))), v.maxLength(10)),
  tags: v.pipe(v.array(v.pipe(v.string(), v.minLength(1), v.maxLength(24))), v.maxLength(5)),
  active: v.boolean(), severity: v.picklist(['minor', 'moderate', 'major']), cooldownMinutes: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(1440)),
  webhookUrl: v.optional(v.pipe(v.string(), v.url(), v.regex(/^https:\/\//))),
  schedule: v.strictObject({ quietHours: v.strictObject({ start: v.pipe(v.string(), v.regex(HHMM)), end: v.pipe(v.string(), v.regex(HHMM)) }) }),
  user: v.strictObject({
    email: v.pipe(v.string(), v.email()), displayName: v.pipe(v.string(), v.minLength(2), v.maxLength(40)), locale: v.picklist(['en', 'th', 'ja']),
    prefs: v.strictObject({ units: v.picklist(['km', 'mi']), digest: v.picklist(['off', 'daily', 'weekly']), notifyEmail: v.boolean(), notifyWebhook: v.boolean() }),
  }),
}),
v.forward(v.partialCheck([['minMagnitude'], ['maxMagnitude']], (i) => i.maxMagnitude === undefined || i.maxMagnitude >= i.minMagnitude, 'maxMagnitude must be >= minMagnitude'), ['maxMagnitude']),
v.forward(v.partialCheck([['user', 'prefs', 'notifyWebhook'], ['webhookUrl']], (i) => !i.user.prefs.notifyWebhook || !!i.webhookUrl, 'webhookUrl required when notifyWebhook'), ['webhookUrl']));
export type VWatch = v.InferOutput<typeof vWatch>;
export const vJsonSchema = () => valibotToJsonSchema(vWatch as any, { errorMode: 'ignore', target: 'draft-2020-12' as any } as any);

// ---------------- TypeBox 1.x
const tbHHMM = Type.String({ pattern: HHMM.source });
export const tbWatch = Type.Object({
  name: Type.String({ minLength: 1, maxLength: 80 }), description: Type.Optional(Type.String({ maxLength: 500 })),
  center: Type.Object({ lat: Type.Number({ minimum: -90, maximum: 90 }), lon: Type.Number({ minimum: -180, maximum: 180 }) }, { additionalProperties: false }),
  radiusKm: Type.Number({ minimum: 1, maximum: 2000 }), minMagnitude: Type.Number({ minimum: 0, maximum: 10 }), maxMagnitude: Type.Optional(Type.Number({ minimum: 0, maximum: 10 })),
  depthMaxKm: Type.Optional(Type.Integer({ minimum: 0, maximum: 700 })), regions: Type.Array(Type.String({ pattern: '^[A-Z]{2}$' }), { maxItems: 10 }),
  tags: Type.Array(Type.String({ minLength: 1, maxLength: 24 }), { maxItems: 5 }), active: Type.Boolean(),
  severity: Type.Union([Type.Literal('minor'), Type.Literal('moderate'), Type.Literal('major')]), cooldownMinutes: Type.Integer({ minimum: 0, maximum: 1440 }),
  webhookUrl: Type.Optional(Type.String({ format: 'uri', pattern: '^https://' })),
  schedule: Type.Object({ quietHours: Type.Object({ start: tbHHMM, end: tbHHMM }, { additionalProperties: false }) }, { additionalProperties: false }),
  user: Type.Object({
    email: Type.String({ format: 'email' }), displayName: Type.String({ minLength: 2, maxLength: 40 }),
    locale: Type.Union([Type.Literal('en'), Type.Literal('th'), Type.Literal('ja')]),
    prefs: Type.Object({
      units: Type.Union([Type.Literal('km'), Type.Literal('mi')]), digest: Type.Union([Type.Literal('off'), Type.Literal('daily'), Type.Literal('weekly')]),
      notifyEmail: Type.Boolean(), notifyWebhook: Type.Boolean(),
    }, { additionalProperties: false }),
  }, { additionalProperties: false }),
}, { additionalProperties: false });
export type TbWatch = Static<typeof tbWatch>;
export { Value };

// ---------------- class-validator (decorators)
@ValidatorConstraint({ name: 'maxGteMin', async: false })
class MaxGteMin implements ValidatorConstraintInterface {
  validate(max: number | undefined, a: ValidationArguments) { return max === undefined || max >= (a.object as any).minMagnitude; }
  defaultMessage() { return 'maxMagnitude must be >= minMagnitude'; }
}
class LatLon { @IsNumber() @Min(-90) @Max(90) lat!: number; @IsNumber() @Min(-180) @Max(180) lon!: number; }
class Quiet { @Matches(HHMM) start!: string; @Matches(HHMM) end!: string; }
class Schedule { @ValidateNested() @CtType(() => Quiet) @IsDefined() quietHours!: Quiet; }
class Prefs {
  @IsIn(['km', 'mi']) units!: string; @IsIn(['off', 'daily', 'weekly']) digest!: string;
  @IsBoolean() notifyEmail!: boolean; @IsBoolean() notifyWebhook!: boolean;
}
class User {
  @IsEmail() email!: string; @IsString() @Length(2, 40) displayName!: string; @IsIn(['en', 'th', 'ja']) locale!: string;
  @ValidateNested() @CtType(() => Prefs) @IsDefined() prefs!: Prefs;
}
export class CvWatch {
  @IsString() @Length(1, 80) name!: string; @IsOptional() @IsString() @Length(0, 500) description?: string;
  @ValidateNested() @CtType(() => LatLon) @IsDefined() center!: LatLon;
  @IsNumber() @Min(1) @Max(2000) radiusKm!: number; @IsNumber() @Min(0) @Max(10) minMagnitude!: number;
  @IsOptional() @IsNumber() @Min(0) @Max(10) @Validate(MaxGteMin) maxMagnitude?: number;
  @IsOptional() @IsInt() @Min(0) @Max(700) depthMaxKm?: number;
  @IsArray() @ArrayMaxSize(10) @Matches(/^[A-Z]{2}$/, { each: true }) regions!: string[];
  @IsArray() @ArrayMaxSize(5) @Length(1, 24, { each: true }) tags!: string[];
  @IsBoolean() active!: boolean; @IsIn(['minor', 'moderate', 'major']) severity!: string; @IsInt() @Min(0) @Max(1440) cooldownMinutes!: number;
  @ValidateIf((o: CvWatch) => o.webhookUrl !== undefined || o.user?.prefs?.notifyWebhook === true) @IsUrl({ protocols: ['https'], require_protocol: true }) webhookUrl?: string;
  @ValidateNested() @CtType(() => Schedule) @IsDefined() schedule!: Schedule;
  @ValidateNested() @CtType(() => User) @IsDefined() user!: User;
}
// class-validator has no strict mode for unknown keys except whitelist+forbidNonWhitelisted (needs a decorator on every field)
export function cvValidate(input: unknown): ValidationError[] {
  if (input === null || typeof input !== 'object') return [{ property: '', constraints: { isObject: 'body must be an object' } } as ValidationError];
  const inst = plainToInstance(CvWatch, input);
  return validateSync(inst, { whitelist: true, forbidNonWhitelisted: true, forbidUnknownValues: true });
}
export function cvFlatten(errs: ValidationError[], prefix = ''): { path: string; code: string; message: string }[] {
  return errs.flatMap((e) => {
    const p = e.property === '' ? prefix : /^\d+$/.test(e.property) ? `${prefix}[${e.property}]` : prefix ? `${prefix}.${e.property}` : e.property;
    const own = Object.entries(e.constraints ?? {}).map(([code, message]) => ({ path: p, code, message }));
    return [...own, ...cvFlatten(e.children ?? [], p)];
  });
}
