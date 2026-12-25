import { useLingui } from '@lingui/react/macro';
import { Button } from '@/components/ui/button';
import { locales, switchLocale, type Locale } from '../i18n.ts';

// Each name is in its own language, so it is not translated.
const NAMES: Record<Locale, string> = { en: 'English', th: 'ไทย' };

export function LanguageSwitcher() {
  const { t, i18n } = useLingui();
  return (
    <fieldset aria-label={t`Language`} className="flex gap-1">
      {locales.map((locale) => (
        <Button
          key={locale}
          type="button"
          size="sm"
          variant={i18n.locale === locale ? 'secondary' : 'ghost'}
          lang={locale}
          aria-pressed={i18n.locale === locale}
          onClick={() => void switchLocale(locale)}
        >
          {NAMES[locale]}
        </Button>
      ))}
    </fieldset>
  );
}
