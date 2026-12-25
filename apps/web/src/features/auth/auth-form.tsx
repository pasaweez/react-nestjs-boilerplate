import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { i18n, type MessageDescriptor } from '@lingui/core';
import { plural, t } from '@lingui/core/macro';
import { Trans, useLingui } from '@lingui/react/macro';

export type Field = {
  name: string;
  label: MessageDescriptor;
  type?: 'text' | 'email' | 'password';
  autoComplete: string;
  inputMode?: 'numeric';
  minLength?: number;
  /** Error text for an empty value. */
  required: MessageDescriptor;
};

/** An error, at a field when `field` names one. */
export type FormError = { field?: string; message: string };

/** Error summary plus a message at the field (GOV.UK error summary). */
export function ErrorSummary({ errors }: { errors: FormError[] }) {
  const ref = useRef<HTMLDivElement>(null);
  // Keyed on the text: callers build a new array each render, and a refetch
  // must not pull focus back to the alert.
  const text = errors.map((e) => e.message).join('\n');
  useEffect(() => ref.current?.focus(), [text]);
  if (!errors.length) return null;
  return (
    <div
      ref={ref}
      role="alert"
      tabIndex={-1}
      className="rounded-md border-2 border-destructive p-3 text-sm"
    >
      <h2 className="font-semibold">
        <Trans>There is a problem</Trans>
      </h2>
      <ul>
        {errors.map(({ field, message }) => (
          <li key={`${field}:${message}`}>
            {field ? (
              <a className="text-destructive underline" href={`#${field}`}>
                {message}
              </a>
            ) : (
              <span className="text-destructive">{message}</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function check(field: Field, value: string): string | undefined {
  if (!value) return i18n._(field.required);
  if (field.type === 'email' && !/^\S+@\S+$/.test(value))
    return t`Enter a valid email address`;
  const { minLength } = field;
  if (minLength && value.length < minLength) {
    const label = i18n._(field.label);
    return t`${label} must be at least ${plural(minLength, { one: '# character', other: '# characters' })}`;
  }
}

export function AuthForm({
  fields,
  submit,
  onSubmit,
  initialError,
  children,
}: {
  fields: Field[];
  submit: string;
  /** Returns the error to show, or nothing on success. */
  onSubmit: (
    values: Record<string, string>,
    data: FormData,
  ) => Promise<FormError | void>;
  initialError?: string;
  /** Extra inputs, shown above the button. */
  children?: ReactNode;
}) {
  const { t } = useLingui();
  const [errors, setErrors] = useState<FormError[]>(
    initialError ? [{ message: initialError }] : [],
  );
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState(false);

  async function handle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const values: Record<string, string> = {};
    const invalid: FormError[] = [];
    for (const field of fields) {
      const raw = data.get(field.name);
      const text = typeof raw === 'string' ? raw : '';
      // A password may start or end with a space.
      values[field.name] = field.type === 'password' ? text : text.trim();
      const message = check(field, values[field.name]);
      if (message) invalid.push({ field: field.name, message });
    }
    setErrors(invalid);
    if (invalid.length) return;
    setBusy(true);
    const error = await onSubmit(values, data);
    setBusy(false);
    if (error) setErrors([error]);
  }

  return (
    <form noValidate onSubmit={(e) => void handle(e)} className="grid gap-4">
      <ErrorSummary errors={errors} />
      {fields.map((field) => {
        const error = errors.find((e) => e.field === field.name);
        const password = field.type === 'password';
        return (
          <div key={field.name} className="grid gap-2">
            <Label htmlFor={field.name}>{t(field.label)}</Label>
            {error && (
              <p
                id={`${field.name}-error`}
                className="text-sm text-destructive"
              >
                {error.message}
              </p>
            )}
            <div className="flex gap-2">
              <Input
                id={field.name}
                name={field.name}
                type={password && shown ? 'text' : (field.type ?? 'text')}
                autoComplete={field.autoComplete}
                inputMode={field.inputMode}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${field.name}-error` : undefined}
              />
              {password && (
                <Button
                  type="button"
                  variant="outline"
                  aria-controls={field.name}
                  aria-label={shown ? t`Hide password` : t`Show password`}
                  onClick={() => setShown(!shown)}
                >
                  {shown ? <Trans>Hide</Trans> : <Trans>Show</Trans>}
                </Button>
              )}
            </div>
          </div>
        );
      })}
      {children}
      <Button type="submit" disabled={busy}>
        {submit}
      </Button>
    </form>
  );
}
