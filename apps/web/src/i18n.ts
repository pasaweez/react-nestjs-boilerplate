import { i18n, type Messages } from '@lingui/core';

export const locales = ['en', 'th'] as const;
export type Locale = (typeof locales)[number];

const KEY = 'locale';
const isLocale = (value: unknown): value is Locale =>
  locales.includes(value as Locale);

/** The saved choice, else the first browser language we have, else English. */
export function detectLocale(
  saved: string | null,
  languages: readonly string[],
): Locale {
  if (isLocale(saved)) return saved;
  return (
    languages.map((tag) => tag.split('-')[0].toLowerCase()).find(isLocale) ??
    'en'
  );
}

// A browser that blocks storage throws on every access.
export function savedLocale(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

let latest = 0;

/** Activates `locale`, unless a later call started while its catalog loaded. */
export async function loadLocale(locale: Locale): Promise<boolean> {
  const request = ++latest;
  // TypeScript gives a template-literal import the type any.
  const { messages } = (await import(`./locales/${locale}.po`)) as {
    messages: Messages;
  };
  if (request !== latest) return false;
  i18n.loadAndActivate({ locale, messages });
  // Unit tests have no document.
  if (typeof document !== 'undefined') document.documentElement.lang = locale;
  return true;
}

/** The choice of the user. Only this saves a language. */
export async function switchLocale(locale: Locale): Promise<void> {
  try {
    if (!(await loadLocale(locale))) return;
  } catch {
    // Stay on the current language.
    return;
  }
  try {
    localStorage.setItem(KEY, locale);
  } catch {
    // The choice lasts until a reload.
  }
}
