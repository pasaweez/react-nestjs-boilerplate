import {
  HOLIDAYS_NOTICE,
  MAX_HOLIDAY_YEAR,
  MIN_HOLIDAY_YEAR,
} from '@repo/schemas';
import { useListHolidays } from '../../api/gen/api.ts';
import { useLingui } from '@lingui/react/macro';

const countryName = (code: string, locale: string) =>
  new Intl.DisplayNames([locale], { type: 'region' }).of(code) ?? code;

/**
 * Says when `date` (yyyy-mm-dd, or empty) is a public holiday. A native date input cannot mark
 * days. Only a hint: while the list is loading or unavailable it shows nothing.
 */
export function HolidayHint({ date }: { date: string }) {
  const { t, i18n } = useLingui();
  const year = Number(date.slice(0, 4));
  const { data } = useListHolidays(
    { year },
    {
      query: {
        // A year that is still being typed (0002, 0020) is out of range.
        enabled: year >= MIN_HOLIDAY_YEAR && year <= MAX_HOLIDAY_YEAR,
        staleTime: 3_600_000,
      },
    },
  );
  const holiday = data?.holidays.find(
    ({ startDate, endDate }) => startDate <= date && date <= endDate,
  );
  return (
    <output className="grid gap-1 text-xs empty:sr-only">
      {data && holiday && (
        <>
          <span className="text-sm">
            {t`${{ holiday: holiday.name }} is a public holiday in ${{ country: countryName(data.country, i18n.locale) }}.`}
          </span>
          <span className="text-muted-foreground">
            {HOLIDAYS_NOTICE}{' '}
            <a className="underline" href="https://www.openholidaysapi.org">
              OpenHolidays API
            </a>{' '}
            <a
              className="underline"
              href="https://opendatacommons.org/licenses/odbl/1-0/"
            >
              ODbL 1.0
            </a>
          </span>
        </>
      )}
    </output>
  );
}
