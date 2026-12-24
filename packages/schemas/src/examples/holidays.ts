import { z } from 'zod';

/** ODbL 4.3 asks for this notice wherever the data is shown. */
export const HOLIDAYS_NOTICE =
  'Contains information from OpenHolidays API, which is made available here under the Open Database License (ODbL).';

export const MIN_HOLIDAY_YEAR = 2000;
export const MAX_HOLIDAY_YEAR = 2100;

// The range also bounds the cache: one entry per year.
export const holidaysQuerySchema = z.strictObject({
  year: z.coerce.number().int().min(MIN_HOLIDAY_YEAR).max(MAX_HOLIDAY_YEAR),
});
export type HolidaysQuery = z.infer<typeof holidaysQuerySchema>;

export const holidaySchema = z.object({
  startDate: z.iso.date(),
  /** The last day. The same as `startDate` for a one-day holiday. */
  endDate: z.iso.date(),
  name: z.string(),
});
export type Holiday = z.infer<typeof holidaySchema>;

export const holidaysSchema = z.object({
  country: z.string(),
  year: z.int(),
  holidays: z.array(holidaySchema),
  notice: z.string(),
  fetchedAt: z.iso.datetime(),
  /** True when the list is over a day old. A refresh is running or has failed. */
  stale: z.boolean(),
});
export type Holidays = z.infer<typeof holidaysSchema>;
