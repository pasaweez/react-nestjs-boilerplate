import type { Page, Task, TaskStatus } from '@repo/schemas';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { ApiError } from '../../api/mutator.ts';
import {
  getListTasksUrl,
  useCreateTask,
  useDeleteTask,
  useGetTask,
  useListTasks,
  useUpdateTask,
} from '../../api/gen/api.ts';
import { Button } from '@/components/ui/button';
import { ConfirmButton } from '../../components/confirm-button.tsx';
import { QueryState } from '../../components/query-state.tsx';
import { Attachments } from './attachments.tsx';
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

/** The cursor of each list, in the URL. Absent: the newest page. */
export type TaskCursors = { open?: string; done?: string };

/** A row that left its place: moved to `status`, or deleted when there is none. */
type Left = { id: string; status?: TaskStatus };

// A reload that a live event asked for has no user to press a button, so it tries again.
const query = {
  retry: (failures: number, error: Error) =>
    failures < 2 && !(error instanceof ApiError && error.status < 500),
};

// The order of the api.
const newestFirst = (a: Task, b: Task) =>
  b.createdAt.localeCompare(a.createdAt) || (a.id < b.id ? 1 : -1);

export function Tasks() {
  const { t } = useLingui();
  const cursors = useSearch({ from: '/_authed/examples/tasks' });
  const navigate = useNavigate();
  const client = useQueryClient();
  const open = useListTasks({ state: 'open', cursor: cursors.open }, { query });
  const done = useListTasks({ state: 'done', cursor: cursors.done }, { query });
  const create = useCreateTask();
  const [notice, setNotice] = useState('');
  const [left, setLeft] = useState<Left>();
  const focused = useRef<Left>(undefined);
  const heading = useRef<HTMLHeadingElement>(null);
  const summary = useRef<HTMLElement>(null);
  const [doneOpen, setDoneOpen] = useState(!!cursors.done);

  // Both lists and the reminders on screen. Pages that are not on screen load again when they are
  // shown. Ends when every answer is here, and does not throw.
  const reload = () =>
    client.invalidateQueries({
      predicate: ({ queryKey }) =>
        String(queryKey[0]).startsWith(getListTasksUrl()),
    });

  // Changes from elsewhere. They wait while a list loads: that answer can be older than the
  // change, and a second load would end the wait of the row that asked for the first.
  const [changes, setChanges] = useState(0);
  const [reminded, setReminded] = useState<{ taskId: string; dueAt: string }[]>(
    [],
  );
  const loaded = useRef(0);
  const isFetching = open.isFetching || done.isFetching;
  useTaskEvents({
    change: () => setChanges((n) => n + 1),
    reminder: ({ taskId, dueAt }) =>
      setReminded((all) => [
        ...all.filter((r) => r.taskId !== taskId || r.dueAt !== dueAt),
        { taskId, dueAt },
      ]),
  });
  useEffect(() => {
    if (loaded.current === changes || isFetching) return;
    loaded.current = changes;
    void reload();
  });

  // A row in edit mode stays as it was, also on another page, until the edit ends. Otherwise a
  // task that is deleted or finished elsewhere would take the typed text with it.
  const [editing, setEditing] = useState<Task[]>([]);
  const isEditing = (id: string) => editing.some((task) => task.id === id);
  const rows = (page: Page<Task> | undefined, isDone: boolean) =>
    [
      ...(page?.items ?? []).filter((task) => !isEditing(task.id)),
      ...editing.filter((task) => (task.status === 'done') === isDone),
    ].sort(newestFirst);
  const openRows = rows(open.data, false);
  const doneRows = rows(done.data, true);

  // The focused control went away with its row. Move the focus once both new lists are on screen.
  useEffect(() => {
    if (!left || focused.current === left || isFetching) return;
    focused.current = left;
    // The user is already somewhere else: leave the focus there.
    if (document.activeElement && document.activeElement !== document.body)
      return;
    const target =
      left.status === 'done'
        ? summary.current
        : left.status && document.getElementById(`status-${left.id}`);
    // Deleted, or on a page that is not on screen.
    (target || heading.current)?.focus();
  }, [left, isFetching]);

  const row = (now: number) => (task: Task) => (
    <Row
      key={task.id}
      task={task}
      now={now}
      onChanged={reload}
      onLeft={setLeft}
      onNotice={setNotice}
      editing={isEditing(task.id)}
      onEditing={(on) => {
        setEditing((all) => [
          ...all.filter((r) => r.id !== task.id),
          ...(on ? [task] : []),
        ]);
        // The row takes the focus back, unless it is on a page that is not on screen.
        if (!on) setLeft({ id: task.id });
      }}
    />
  );

  const noTasks =
    !cursors.open && !cursors.done && done.data && !doneRows.length;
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
          // The new task is on the newest page.
          if (cursors.open)
            await navigate({
              to: '/examples/tasks',
              // Not `cursors`: the done list can have moved while this saved.
              search: (now) => ({ ...now, open: undefined }),
            });
          await reload();
        }}
      />
      <output className="text-sm empty:sr-only">{notice}</output>
      <output className="text-sm font-semibold empty:sr-only">
        {reminded.map(({ taskId, dueAt }) => (
          <Reminder
            key={`${taskId} ${dueAt}`}
            taskId={taskId}
            dueAt={dueAt}
            row={[
              ...(open.data?.items ?? []),
              ...(done.data?.items ?? []),
            ].find((task) => task.id === taskId)}
          />
        ))}
      </output>
      <QueryState
        query={{
          isPending: open.isPending || (!openRows.length && done.isPending),
          error: open.error,
          data: openRows,
        }}
        empty={
          cursors.open
            ? t`No tasks on this page.`
            : noTasks
              ? t`No tasks yet. Add your first task above.`
              : t`No open tasks.`
        }
      />
      <TaskPage
        list="open"
        label={t`Open tasks`}
        cursors={cursors}
        query={open}
        heading={heading}
      >
        {openRows.map(row(open.dataUpdatedAt))}
      </TaskPage>
      {/* One message when both lists fail. */}
      {!open.error && (done.error || cursors.done) && (
        <QueryState
          query={{
            isPending: done.isPending,
            error: done.error,
            data: doneRows,
          }}
          empty={t`No tasks on this page.`}
        />
      )}
      {/* An open list stays while a page loads, so the focus can go to its new rows. */}
      {(!!doneRows.length || cursors.done || (doneOpen && done.isPending)) && (
        <details
          open={doneOpen}
          onToggle={(event) => setDoneOpen(event.currentTarget.open)}
        >
          <summary ref={summary} className="cursor-pointer font-semibold">
            {t(STATUS.done)}
          </summary>
          <TaskPage
            list="done"
            label={t`Done tasks`}
            cursors={cursors}
            query={done}
            heading={heading}
          >
            {doneRows.map(row(done.dataUpdatedAt))}
          </TaskPage>
        </details>
      )}
    </div>
  );
}

/** One page of a list, and the links to the next and the newest page. Back is the page before. */
function TaskPage({
  list,
  label,
  cursors,
  query,
  heading,
  children,
}: {
  list: keyof TaskCursors;
  label: string;
  cursors: TaskCursors;
  query: { data?: Page<Task>; isPending: boolean };
  heading: RefObject<HTMLHeadingElement | null>;
  children: ReactNode[];
}) {
  const ul = useRef<HTMLUListElement>(null);
  const moved = useRef(false);
  const cursor = cursors[list];
  const next = query.data?.nextCursor;

  // The link that was pressed can be gone on the new page, so the focus goes to the new rows.
  // An empty or failed page has none.
  useEffect(() => {
    if (!moved.current || query.isPending) return;
    moved.current = false;
    (ul.current ?? heading.current)?.focus();
  }, [cursor, query.isPending, heading]);

  const link = (to: string | undefined, text: ReactNode) => (
    <Button asChild variant="outline" size="sm">
      <Link
        to="/examples/tasks"
        search={{ ...cursors, [list]: to }}
        resetScroll={false}
        onClick={(event) => {
          // With one of these keys the page opens somewhere else.
          moved.current = !(event.metaKey || event.ctrlKey || event.shiftKey);
        }}
      >
        {text}
      </Link>
    </Button>
  );
  return (
    <>
      {!!children.length && (
        <ul ref={ul} tabIndex={-1} aria-label={label} className="divide-y">
          {children}
        </ul>
      )}
      {(cursor || next) && (
        <nav aria-label={label} className="flex gap-2">
          {cursor && link(undefined, <Trans>Newest</Trans>)}
          {next && link(next, <Trans>Next</Trans>)}
        </nav>
      )}
    </>
  );
}

/** Loaded by id: the task can be on a page that is not on screen. */
function Reminder({
  taskId,
  dueAt,
  row,
}: {
  taskId: string;
  dueAt: string;
  /** The task when it is on screen, for when the request fails. */
  row?: Task;
}) {
  const { t, i18n } = useLingui();
  const { data: task = row, error } = useGetTask(taskId, { query });
  // It goes away when its task is done, deleted or gets another due date.
  if (!task || gone(error) || task.status === 'done' || task.dueAt !== dueAt)
    return null;
  const { title } = task;
  return (
    <span className="block wrap-anywhere">
      {t`Reminder: ${title} is due ${{ date: formatDue(dueAt, i18n.locale) }}.`}
    </span>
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
      <Attachments taskId={id} title={title} onNotice={onNotice} />
    </li>
  );
}
