import { i18n, type Messages } from '@lingui/core';

export async function loadLocale(locale: 'en'): Promise<void> {
  // TypeScript gives a template-literal import the type any.
  const { messages } = (await import(`./locales/${locale}.po`)) as {
    messages: Messages;
  };
  i18n.loadAndActivate({ locale, messages });
}
