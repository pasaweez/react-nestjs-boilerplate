import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { HttpClient } from '@nestjs/http-client';
import { HOLIDAYS_NOTICE, type Holiday, type Holidays } from '@repo/schemas';
import { z } from 'zod';

const FRESH_MS = 24 * 3_600_000;
/** After a failure, no new call for any year for this long. Callers get the old list or a 503. */
const RETRY_AFTER_FAILURE_MS = 30_000;

/** The part of `GET /PublicHolidays` that we read. */
const upstreamSchema = z.array(
  z.object({
    startDate: z.iso.date(),
    endDate: z.iso.date(),
    name: z.array(z.object({ text: z.string() })).min(1),
    nationwide: z.boolean(),
  }),
);

interface Entry {
  value?: { holidays: Holiday[]; fetchedAt: number };
  nextFetch: number;
  loading?: Promise<void>;
}

/**
 * Reads an external API: a time limit, retries, a cache, and one call for many waiting requests.
 * ponytail: the cache is in this process, one entry per year. With two or more api processes each
 * one makes its own calls. Move it to Redis when that costs too much.
 */
@Injectable()
export class HolidaysService {
  private readonly logger = new Logger('Holidays');
  private readonly years = new Map<number, Entry>();
  private blockedUntil = 0;
  private readonly http: HttpClient;
  private readonly country: string;
  private readonly now: () => number;

  constructor(
    { url, country }: { url: string; country: string },
    now = Date.now,
  ) {
    this.country = country;
    this.now = now;
    this.http = new HttpClient({
      baseUrl: url,
      timeout: 2_000, // for each attempt
      // Three attempts. A `Retry-After` over 1 s is not waited for: a request is waiting for us.
      retry: { attempts: 3, backoff: { delay: 200, maxDelay: 1_000 } },
    });
  }

  async list(year: number): Promise<Holidays> {
    let entry = this.years.get(year);
    if (!entry) this.years.set(year, (entry = { nextFetch: 0 }));
    if (this.now() >= Math.max(entry.nextFetch, this.blockedUntil))
      entry.loading ??= this.load(year, entry);
    // An old list is served at once, while the refresh runs.
    if (!entry.value) await entry.loading;
    if (!entry.value)
      throw new ServiceUnavailableException('Holidays are unavailable');
    const { holidays, fetchedAt } = entry.value;
    return {
      country: this.country,
      year,
      holidays,
      notice: HOLIDAYS_NOTICE,
      fetchedAt: new Date(fetchedAt).toISOString(),
      stale: this.now() - fetchedAt >= FRESH_MS,
    };
  }

  /** Never rejects: `list` decides from what is in the entry. */
  private async load(year: number, entry: Entry) {
    try {
      const { data } = await this.http.get('PublicHolidays', {
        query: {
          countryIsoCode: this.country,
          languageIsoCode: 'EN',
          validFrom: `${year}-01-01`,
          validTo: `${year}-12-31`,
        },
      });
      const holidays = upstreamSchema
        .parse(data)
        // A regional holiday is not a day off for everyone.
        .filter(({ nationwide }) => nationwide)
        .map(({ startDate, endDate, name }) => ({
          startDate,
          endDate,
          name: name[0].text,
        }));
      if (!holidays.length) {
        // Holidays do not all go away: keep the good list that we have.
        if (entry.value?.holidays.length) throw new Error('an empty list');
        this.logger.warn(
          `no holidays for ${this.country} ${year}: is the country covered?`,
        );
      }
      entry.value = { holidays, fetchedAt: this.now() };
      entry.nextFetch = this.now() + FRESH_MS;
    } catch (error) {
      this.logger.error(`cannot load ${year}: ${(error as Error).message}`);
      this.blockedUntil = this.now() + RETRY_AFTER_FAILURE_MS;
    } finally {
      entry.loading = undefined;
    }
  }
}
