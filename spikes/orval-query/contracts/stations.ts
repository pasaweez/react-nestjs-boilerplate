import { z } from 'zod';

export const StationsQuery = z.object({
  district: z.string().min(1).max(60).optional(),
  minPm25: z.coerce.number().min(0).max(1000).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
});
export type StationsQuery = z.infer<typeof StationsQuery>;

export const Station = z.object({ id: z.string(), name: z.string(), district: z.string(), pm25: z.number() });
export const StationsPage = z.object({
  items: z.array(Station),
  page: z.int(),
  total: z.int(),
  echo: z.object({ district: z.string().optional(), minPm25: z.number().optional(), page: z.number(), minPm25Type: z.string(), pageType: z.string() }),
});
