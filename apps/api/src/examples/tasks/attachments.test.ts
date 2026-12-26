import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { signUp, startTestApp, type Client } from '../../testing.ts';
import { pdf } from './attachments.fixtures.ts';

const UUID = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/;

let test: Awaited<ReturnType<typeof startTestApp>>;
let dir: string;
beforeAll(async () => {
  test = await startTestApp();
  dir = process.env.ATTACHMENTS_DIR!;
}, 60_000);
afterAll(() => test.close());

const files = () => readdirSync(dir).sort();

/** A signed-in user with one task. */
const setup = async (email: string) => {
  const user = await signUp(test.app, email);
  const task = await addTask(user);
  return { user, task, path: `/api/v1/tasks/${task}/attachments` };
};
const addTask = async (user: Client) =>
  (await user.post('/api/v1/tasks', { title: 'x' })).body!.id as string;

type Part = [field: string, data: Buffer | string, name?: string, type?: string];

/** A multipart body, as a browser sends it. A string is a text field. */
const multipart = async (...parts: Part[]) => {
  const form = new FormData();
  for (const [field, data, name = 'a.pdf', type = 'application/pdf'] of parts)
    if (typeof data === 'string') form.append(field, data);
    else
      form.append(field, new Blob([new Uint8Array(data)], { type }), name);
  const response = new Response(form);
  return {
    body: Buffer.from(await response.arrayBuffer()),
    type: response.headers.get('content-type')!,
  };
};

const upload = async (user: Client, path: string, ...parts: Part[]) => {
  const { body, type } = await multipart(...parts);
  return user.send('POST', path, body, { 'content-type': type });
};

describe('Attachments', () => {
  it('a file is stored under a name that api makes', async () => {
    const { user, path } = await setup('upload@example.test');
    const response = await upload(user, path, ['file', pdf(), 'report.pdf']);
    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      name: 'report.pdf',
      type: 'application/pdf',
      size: 64,
    });
    const id = response.body!.id as string;
    expect(id).toMatch(UUID);
    expect(files()).toEqual([id]);
    expect(readFileSync(join(dir, id))).toEqual(pdf());
  });
});
