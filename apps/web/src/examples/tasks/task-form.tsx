import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { HolidayHint } from '../holidays/holiday-hint.tsx';
import { toIso, toLocalInput } from './local-time.ts';
import { Trans, useLingui } from '@lingui/react/macro';

export type TaskValues = { title: string; dueAt?: string | null };

const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;

/** The add form, and with `task` the edit form of one row. */
export function TaskForm({
  task,
  submit,
  onSave,
  onCancel,
}: {
  task?: { title: string; dueAt: string | null };
  submit: string;
  /** Throws to keep what was typed and show the error. */
  onSave: (values: TaskValues) => Promise<unknown>;
  onCancel?: () => void;
}) {
  const { t } = useLingui();
  const id = useId();
  const title = useRef<HTMLInputElement>(null);
  const busy = useRef(false);
  const initialDue = toLocalInput(task?.dueAt ?? null);
  const [dueDate, setDueDate] = useState(initialDue.slice(0, 10));
  const [error, setError] = useState('');
  // Read-only while saving: the reset after a save would erase newly typed text.
  const [saving, setSaving] = useState(false);

  // An edit form opens with the focus in it.
  const editing = !!task;
  useEffect(() => {
    if (editing) title.current?.focus();
  }, [editing]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const form = event.currentTarget;
    const due = form.elements.namedItem('due') as HTMLInputElement;
    const values: TaskValues = { title: title.current!.value.trim() };
    if (!values.title) {
      setError(t`Enter a title.`);
      title.current!.focus();
      return;
    }
    // An untouched field is not sent: the input has no seconds, so sending it would cut them.
    if (due.value !== due.defaultValue) values.dueAt = toIso(due.value);
    busy.current = true;
    setSaving(true);
    setError('');
    try {
      await onSave(values);
      form.reset();
      setDueDate(initialDue.slice(0, 10));
      if (!editing) title.current?.focus();
    } catch (failure) {
      setError((failure as Error).message);
    }
    busy.current = false;
    setSaving(false);
  }

  return (
    // Native checks stay on: they block a half-typed date, which would read as empty.
    // Esc bubbles up from the form's own fields and buttons.
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <form
      aria-label={task ? t`Edit ${{ title: task.title }}` : t`Add a task`}
      className="grid gap-3"
      onSubmit={(event) => void save(event)}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onCancel?.();
      }}
    >
      <div className="grid gap-2">
        <Label htmlFor={`${id}-title`}>
          <Trans>Title</Trans>
        </Label>
        <Input
          ref={title}
          id={`${id}-title`}
          name="title"
          required
          readOnly={saving}
          maxLength={200}
          autoComplete="off"
          defaultValue={task?.title}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-due`}>
          <Trans>Due (optional)</Trans>
        </Label>
        <Input
          id={`${id}-due`}
          name="due"
          type="datetime-local"
          readOnly={saving}
          max="9999-12-31T23:59"
          aria-describedby={`${id}-zone`}
          defaultValue={initialDue}
          onChange={(event) => setDueDate(event.target.value.slice(0, 10))}
        />
        <p id={`${id}-zone`} className="text-xs text-muted-foreground">
          {t`Time zone: ${zone}`}
        </p>
        <HolidayHint date={dueDate} />
      </div>
      <p role="alert" className="text-sm text-destructive empty:sr-only">
        {error}
      </p>
      <div className="flex gap-2">
        <Button type="submit">{submit}</Button>
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            <Trans>Cancel</Trans>
          </Button>
        )}
      </div>
    </form>
  );
}
