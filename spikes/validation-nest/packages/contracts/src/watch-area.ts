import { z } from 'zod';

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

export const WatchAreaInput = z
  .strictObject({
    name: z.string().min(1).max(80),
    description: z.string().max(500).optional(),
    lat: z.number().min(-90).max(90),
    lon: z.number().min(-180).max(180),
    radiusKm: z.number().min(1).max(200),
    alerts: z.strictObject({
      pm25: z.number().min(0).max(1000),
      temperatureMax: z.number().min(-50).max(60),
      temperatureMin: z.number().min(-50).max(60).optional(),
      windGust: z.number().min(0).max(300),
      rain: z.number().min(0).max(500),
    }),
    tags: z.array(z.string().min(1).max(24)).max(5),
    severity: z.enum(['info', 'warning', 'severe']),
    cooldownMinutes: z.int().min(0).max(1440),
    webhookUrl: z.url({ protocol: /^https$/ }).optional(),
    quietHours: z.strictObject({ start: hhmm, end: hhmm }),
    prefs: z.strictObject({
      units: z.enum(['metric', 'imperial']),
      digest: z.enum(['off', 'daily', 'weekly']),
      notifyEmail: z.boolean(),
      notifyWebhook: z.boolean(),
    }),
  })
  .superRefine((v, ctx) => {
    if (v.alerts.temperatureMin !== undefined && v.alerts.temperatureMin > v.alerts.temperatureMax)
      ctx.addIssue({ code: 'custom', path: ['alerts', 'temperatureMin'], message: 'temperatureMin must be <= temperatureMax' });
    if (v.prefs.notifyWebhook && v.webhookUrl === undefined)
      ctx.addIssue({ code: 'custom', path: ['webhookUrl'], message: 'webhookUrl is required when prefs.notifyWebhook is true' });
  });
export type WatchAreaInput = z.infer<typeof WatchAreaInput>;

export const WatchAreaResponse = z.object({ id: z.int(), createdAt: z.iso.datetime() }).extend(WatchAreaInput.shape);
