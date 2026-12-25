// The calendar is the default of the language: Thai shows Buddhist years.
export const formatDate = (value: string | Date, locale: string) =>
  new Date(value).toLocaleDateString(locale, { dateStyle: 'medium' });

export const formatDateTime = (value: string | Date, locale: string) =>
  new Date(value).toLocaleString(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
