import { z } from 'zod';

const schema = z.object({
  /** ISO 3166-1 alpha-2. The covered countries: https://openholidaysapi.org/Countries */
  HOLIDAY_COUNTRY: z
    .string()
    .regex(/^[A-Z]{2}$/)
    .default('DE'),
  HOLIDAYS_API_URL: z
    .url({ protocol: /^https?$/ })
    .default('https://openholidaysapi.org'),
});

/** Its own file, so that it goes away with the example. */
export function holidaysConfig() {
  const { HOLIDAY_COUNTRY, HOLIDAYS_API_URL } = schema.parse(process.env);
  return { country: HOLIDAY_COUNTRY, url: HOLIDAYS_API_URL };
}
