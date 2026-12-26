// Example E7: the task tools, through mcp and api, with the official SDK client and API keys.
import type { Client as McpClient } from '@modelcontextprotocol/client';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { signUp, type Client } from '../../../../apps/api/src/testing.ts';
import { connect, startMcpStack } from '../mcp-harness.ts';

let stack: Awaited<ReturnType<typeof startMcpStack>>;
let alice: Client;
let bob: Client;
let agent: McpClient;

beforeAll(async () => {
  stack = await startMcpStack();
  alice = await signUp(stack.api.app, 'alice@example.test');
  bob = await signUp(stack.api.app, 'bob@example.test');
  const created = await alice.post('/api/auth/api-key/create', {
    name: 'agent',
  });
  agent = await connect(stack.mcpUrl, created.body?.key as string);
}, 60_000);
afterEach(() => vi.restoreAllMocks());
afterAll(async () => {
  await agent.close();
  await stack.close();
});

async function call(name: string, input: Record<string, unknown> = {}) {
  const result = await agent.callTool({ name, arguments: input });
  const { text } = (result.content as { text: string }[])[0];
  return { failed: result.isError === true, text };
}
async function ok<T>(name: string, input?: Record<string, unknown>) {
  const { failed, text } = await call(name, input);
  expect(failed, text).toBe(false);
  return JSON.parse(text) as T;
}
const titles = async (input?: Record<string, unknown>) =>
  (await ok<{ items: { title: string }[] }>('list_tasks', input)).items.map(
    (t) => t.title,
  );

it('Inspector lists and calls every task tool', async () => {
  const { tools } = await agent.listTools();
  expect(tools.map((tool) => tool.name)).toEqual(
    expect.arrayContaining([
      'whoami',
      'list_tasks',
      'create_task',
      'complete_task',
    ]),
  );
  for (const tool of tools) expect(tool.inputSchema.type).toBe('object');

  const { id } = await ok<{ id: string }>('create_task', {
    title: 'Call bank',
    dueAt: '2030-01-31T09:30:00+07:00',
  });
  await ok('create_task', { title: 'No due date' });
  expect(await titles()).toEqual(['No due date', 'Call bank']);
  expect(await titles({ dueBefore: '2030-01-31T02:31:00Z' })).toEqual([
    'Call bank',
  ]);
  expect(await titles({ dueBefore: '2030-01-31T02:30:00Z' })).toEqual([]);
  expect(await titles({ dueBefore: '1970-01-01T00:00:00Z' })).toEqual([]);

  expect(await ok('complete_task', { taskId: id })).toEqual({
    id,
    title: 'Call bank',
    status: 'done',
    dueAt: '2030-01-31T02:30:00.000Z',
  });
  expect((await alice.get(`/api/v1/tasks/${id}`)).body?.status).toBe('done');
  expect(await titles({ status: 'done' })).toEqual(['Call bank']);
  // The same service as the web app, so the webhook event is raised too.
  expect(
    await stack.api.db.client.outboxEvent.count({
      where: { eventType: 'task.completed' },
    }),
  ).toBe(1);

  // The tasks belong to the owner of the key.
  expect((await bob.get('/api/v1/tasks')).body).toEqual({
    items: [],
    nextCursor: null,
  });
});

it('list_tasks answers one page, and the cursor gives the next', async () => {
  const input = { limit: 1 };
  type Listed = { items: object[]; nextCursor: string | null };
  const first = await ok<Listed>('list_tasks', input);
  expect(first).toEqual({
    items: [
      {
        id: expect.any(String),
        title: 'No due date',
        status: 'todo',
        dueAt: null,
      },
    ],
    nextCursor: expect.any(String),
  });
  const second = await ok<Listed>('list_tasks', {
    ...input,
    cursor: first.nextCursor,
  });
  expect(second).toMatchObject({
    items: [{ title: 'Call bank' }],
    nextCursor: null,
  });
});

it('list_tasks tells the agent how to get the next page', async () => {
  const { tools } = await agent.listTools();
  const tool = tools.find((t) => t.name === 'list_tasks')!;
  expect(tool.description).toContain('nextCursor');
  expect(tool.description).toContain('cursor');
  expect(Object.keys(tool.inputSchema.properties ?? {})).toEqual(
    expect.arrayContaining(['limit', 'cursor']),
  );
});

it('list_tasks names a bad cursor or limit', async () => {
  expect((await call('list_tasks', { limit: 1 })).failed).toBe(false);
  for (const [field, input] of [
    ['cursor', { cursor: 'not-a-cursor' }],
    ['limit', { limit: 101 }],
  ] as const) {
    const { failed, text } = await call('list_tasks', input);
    expect(failed).toBe(true);
    expect(text).toContain(field);
    expect(text).not.toContain('may or may not be saved');
  }
});

it("An agent cannot close another user's task", async () => {
  const { body } = await bob.post('/api/v1/tasks', { title: 'Mine' });
  expect(await call('complete_task', { taskId: body?.id })).toEqual({
    failed: true,
    text: 'Task not found.',
  });
  expect((await bob.get(`/api/v1/tasks/${body?.id as string}`)).body).toEqual(
    body,
  );
});

it('Bad tool input never reaches api', async () => {
  const fetched = vi.spyOn(globalThis, 'fetch');
  for (const input of [{ title: ' ' }, { title: 'x', ownerId: 'someone' }]) {
    const { failed, text } = await call('create_task', input);
    expect(failed).toBe(true);
    expect(text).toContain('Input validation error');
  }
  const urls = fetched.mock.calls.map(([input]) =>
    input instanceof Request ? input.url : String(input),
  );
  expect(urls.length).toBeGreaterThan(0); // the spy sees the calls of mcp
  expect(urls.filter((url) => url.includes('/internal/tasks'))).toEqual([]);
});

it('hides an internal failure from the agent, and logs it', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const { client } = stack.api.db;
  await client.$executeRaw`CREATE TRIGGER "fail_task" BEFORE INSERT ON "Task"
    BEGIN SELECT RAISE(ABORT, 'forced'); END`;
  const result = await call('create_task', { title: 'x' });
  await client.$executeRaw`DROP TRIGGER "fail_task"`;
  expect(result).toEqual({
    failed: true,
    text: 'The tool failed. The change may or may not be saved: check before you try again.',
  });
  expect(log.mock.calls.map((c) => c.map(String).join(' ')).join('\n')).toMatch(
    /tool create_task failed.*api answered 500/,
  );
});
