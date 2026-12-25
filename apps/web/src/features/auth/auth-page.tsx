import type { ReactNode } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { LanguageSwitcher } from '../../components/language-switcher.tsx';

/** One narrow centred column with a heading, for sign-in, sign-up and consent. */
export function AuthPage({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto w-full max-w-sm px-4 py-12">
      <LanguageSwitcher className="mb-4 justify-end" />
      <Card>
        <CardContent className="flex flex-col gap-4">
          <h1 className="text-xl font-semibold">{title}</h1>
          {children}
        </CardContent>
      </Card>
    </main>
  );
}
