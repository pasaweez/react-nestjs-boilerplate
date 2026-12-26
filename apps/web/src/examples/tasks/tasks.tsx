import type { Task, TaskStatus } from '@repo/schemas';
import { useEffect, useRef, useState } from 'react';
import { ApiError } from '../../api/mutator.ts';
import {
  useCreateTask,
  useDeleteTask,
  useListTasks,
  useUpdateTask,
} from '../../api/gen/api.ts';
import { Button } from '@/components/ui/button';
import { ConfirmButton } from '../../components/confirm-button.tsx';
import { QueryState } from '../../components/query-state.tsx';
import { TaskForm } from './task-form.tsx';
import { useTaskEvents } from './use-task-events.ts';
import { i18n, type MessageDescriptor } from '@lingui/core';
import { msg } from '@lingui/core/macro';
import { Trans, useLingui } from '@lingui/react/macro';

const STATUS: Record<TaskStatus, MessageDescriptor> = {
  todo: msg`To do`,
  doing: msg`Doing`,
  done: msg({ message: 'Done', context: 'task status' }),
};

const GONE = msg`This task no longer exists. It was deleted elsewhere.`;
const gone = (error: unknown) =>
  error instanceof ApiError && error.status === 404;
const explain = (error: unknown) =>
  gone(error) ? new Error(i18n._(GONE)) : (error as Error);

const formatDue = (dueAt: string, locale: string) =>
  new Date(dueAt).toLocaleString(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    // Matches the date input, also in Thai.
    calendar: 'gregory',
  });

/** A row that left its place: moved to `status`, or deleted when there is none. */
type Left = { id: string; status?: TaskStatus };

export function Tasks() {
  const { t, i18n } = useLingui();
  // A reload that a live event asked for has no user to press a button, so it tries again.
  const tasks = useListTasks(undefined, {
    query: {
      retry: (failures, error) =>
        failures < 2 && !(error instanceof ApiError && error.status < 500),
    },
  });
  const create = useCreateTask();
  const [notice, setNotice] = useState('');
  const [left, setLeft] = useState<Left>();
  const focused = useRef<Left>(undefined);
  const heading = useRef<HTMLHeadingElement>(null);
  const summary = useRef<HTMLElement>(null);

  // Changes from elsewhere. They wait while the list loads: that answer can be older than the
  // change, and a second load would end the wait of the row that asked for the first.
  const [changes, setChanges] = useState(0);
  const [reminded, setReminded] = useState<string[]>([]);
  const loaded = useRef(0);
  const { isFetching, refetch } = tasks;
  useTaskEvents({
    change: () => setChanges((n) => n + 1),
    reminder: ({ taskId, dueAt }) =>
      setReminded((keys) => [...keys, `${taskId} ${dueAt}`]),
  });
  useEffect(() => {
    if (loaded.current === changes || isFetching) return;
    loaded.current = changes;
    void refetch();
  }, [changes, isFetching, refetch]);

  // A row in edit mode stays as it was, and where it was, until the edit ends. Otherwise a task
  // that is deleted or finished elsewhere would take the typed text with it.
  const [editing, setEditing] = useState<Task[]>([]);
  const isEditing = (id: string) => editing.some((task) => task.id === id);
  const all = [
    ...(tasks.data?.items ?? []).filter((task) => !isEditing(task.id)),
    ...editing,
  ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const open = all.filter((task) => task.status !== 'done');
  const done = all
    .filter((task) => task.status === 'done')
    .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''));

  // The focused control went away with its row. Move the focus once the new list is on screen.
  useEffect(() => {
    if (!left || focused.current === left) return;
    if (tasks.data?.items.find((t) => t.id === left.id)?.status !== left.status)
      return;
    focused.current = left;
    // The user is already somewhere else: leave the focus there.
    if (document.activeElement && document.activeElement !== document.body)
      return;
    if (left.status === 'done') summary.current?.focus();
    else if (left.status) document.getElementById(`status-${left.id}`)?.focus();
    else heading.current?.focus();
  }, [left, tasks.data]);

  const row = (task: Task) => (
    <Row
      key={task.id}
      task={task}
      now={tasks.dataUpdatedAt}
      onChanged={() => tasks.refetch()}
      onLeft={setLeft}
      onNotice={setNotice}
      editing={isEditing(task.id)}
      onEditing={(on) =>
        setEditing((rows) => [
          ...rows.filter((r) => r.id !== task.id),
          ...(on ? [task] : []),
        ])
      }
    />
  );

  return (
    <div className="grid gap-6">
      <h1 ref={heading} tabIndex={-1} className="text-xl font-semibold">
        <Trans>Tasks</Trans>
      </h1>
      <TaskForm
        submit={t`Add`}
        onSave={async ({ title, dueAt }) => {
          setNotice('');
          await create.mutateAsync({ data: { title, dueAt } });
          await tasks.refetch();
        }}
      />
      <output className="text-sm empty:sr-only">{notice}</output>
      {/* A reminder goes away when its task is done, deleted or gets another due date. */}
      <output className="text-sm font-semibold empty:sr-only">
        {open.map(
          ({ id, title, dueAt }) =>
            dueAt &&
            reminded.includes(`${id} ${dueAt}`) && (
              <span key={id} className="block wrap-anywhere">
                {t`Reminder: ${title} is due ${{ date: formatDue(dueAt, i18n.locale) }}.`}
              </span>
            ),
        )}
      </output>
      <QueryState
        query={tasks}
        empty={t`No tasks yet. Add your first task above.`}
      />
      {!open.length && !!done.length && (
        <p className="text-sm">
          <Trans>No open tasks.</Trans>
        </p>
      )}
      {!!open.length && (
        <ul aria-label={t`Open tasks`} className="divide-y">
          {open.map(row)}
        </ul>
      )}
      {!!done.length && (
        <details>
          <summary ref={summary} className="cursor-pointer font-semibold">
            {t`Done (${{ count: done.length }})`}
          </summary>
          <ul aria-label={t`Done tasks`} className="divide-y">
            {done.map(row)}
          </ul>
        </details>
      )}
    </div>
  );
}

function Row({
  task,
  now,
  onChanged,
  onLeft,
  onNotice,
  editing,
  onEditing,
}: {
  task: Task;
  /** When the list was loaded. */
  now: number;
  onChanged: () => Promise<unknown>;
  onLeft: (left: Left) => void;
  onNotice: (notice: string) => void;
  editing: boolean;
  onEditing: (on: boolean) => void;
}) {
  const { t, i18n } = useLingui();
  const { id, title, status, dueAt } = task;
  const save = useUpdateTask();
  // Pending until the new list is here, so the select does not flick back.
  const move = useUpdateTask({ mutation: { onSuccess: onChanged } });
  const remove = useDeleteTask();
  const edit = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);

  // Save and Cancel give the focus back to Edit.
  useEffect(() => {
    if (wasEditing.current && !editing) edit.current?.focus();
    wasEditing.current = editing;
  }, [editing]);

  async function setStatus(next: TaskStatus) {
    onNotice('');
    try {
      await move.mutateAsync({ id, data: { status: next } });
      if ((next === 'done') === (status === 'done')) return;
      onLeft({ id, status: next });
      const nextName = t(STATUS[next]);
      onNotice(t`${title} moved to ${nextName}.`);
    } catch (error) {
      // Any other failure shows in the row, from `move.error`.
      if (!gone(error)) return;
      onNotice(t(GONE));
      await onChanged();
      onLeft({ id });
    }
  }

  if (editing)
    return (
      <li className="py-3">
        <TaskForm
          task={task}
          submit={t`Save`}
          onCancel={() => onEditing(false)}
          onSave={async (data) => {
            onNotice('');
            try {
              await save.mutateAsync({ id, data });
            } catch (error) {
              // No reload here: it would remove the row and what was typed.
              throw explain(error);
            }
            await onChanged();
            onEditing(false);
          }}
        />
      </li>
    );

  const overdue =
    status !== 'done' && !!dueAt && new Date(dueAt).getTime() < now;
  return (
    <li className="flex flex-wrap items-center gap-2 py-3">
      <div className="min-w-0 flex-1 basis-48">
        <p className="wrap-anywhere">{title}</p>
        {dueAt && (
          <p className="text-sm text-muted-foreground">
            {t`Due ${{ date: formatDue(dueAt, i18n.locale) }}`}
            {overdue && (
              <strong className="ml-2 text-destructive">
                <Trans>Overdue</Trans>
              </strong>
            )}
          </p>
        )}
      </div>
      <div className="flex gap-2">
        <select
          id={`status-${id}`}
          aria-label={t`Status of ${title}`}
          className="h-8 rounded-md border border-input bg-background px-2 text-sm"
          value={move.isPending ? move.variables.data.status : status}
          onChange={(event) => void setStatus(event.target.value as TaskStatus)}
        >
          {Object.entries(STATUS).map(([value, label]) => (
            <option key={value} value={value}>
              {t(label)}
            </option>
          ))}
        </select>
        <Button
          ref={edit}
          variant="outline"
          size="sm"
          aria-label={t`Edit ${title}`}
          onClick={() => onEditing(true)}
        >
          <Trans>Edit</Trans>
        </Button>
        <ConfirmButton
          label={t`Delete`}
          name={title}
          message={t`Delete ${title}? This cannot be undone.`}
          onConfirm={async () => {
            onNotice('');
            try {
              await remove.mutateAsync({ id });
            } catch (error) {
              // Already gone: the same result, so reload the list and say why.
              if (!gone(error)) throw error;
              onNotice(t(GONE));
            }
            await onChanged();
            onLeft({ id });
          }}
        />
      </div>
      <p
        role="alert"
        className="basis-full text-sm text-destructive empty:sr-only"
      >
        {move.error && !gone(move.error) && explain(move.error).message}
      </p>
    </li>
  );
}
