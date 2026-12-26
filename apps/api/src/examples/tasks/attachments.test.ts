import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
} from 'node:fs';
import http from 'node:http';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { Logger } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { LiveGateway } from '../../live/live.gateway.ts';
import { Client, signUp, startTestApp, WEB } from '../../testing.ts';
import { AttachmentFiles } from './attachments.files.ts';
import { pdf, png } from './attachments.fixtures.ts';

const UUID = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/;

let test: Awaited<ReturnType<typeof startTestApp>>;
let dir: string;
let url: string;
beforeAll(async () => {
  test = await startTestApp();
  dir = process.env.ATTACHMENTS_DIR!;
  await test.app.listen(0, '127.0.0.1');
  url = await test.app.getUrl();
}, 60_000);
afterAll(() => test.close());

const files = () => readdirSync(dir).sort();
/** The files and the rows: a refused request must change neither. */
const stored = async () => ({
  files: files(),
  rows: await test.db.client.attachment.findMany({ orderBy: { id: 'asc' } }),
});

/** A signed-in user with one task. */
const setup = async (email: string) => {
  const user = await signUp(test.app, email);
  const task = await addTask(user);
  return { user, task, path: `/api/v1/tasks/${task}/attachments` };
};
const addTask = async (user: Client) =>
  (await user.post('/api/v1/tasks', { title: 'x' })).body!.id as string;

/** `count` files of one user, over two tasks. */
const fill = async (email: string, count: number) => {
  const { user, path } = await setup(email);
  const second = `/api/v1/tasks/${await addTask(user)}/attachments`;
  let id = '';
  for (let i = 0; i < count; i++) {
    const response = await upload(user, i % 2 ? second : path, ['file', pdf()]);
    expect(response.status).toBe(201);
    id = response.body!.id as string;
  }
  return { user, path, id };
};

/** An upload over a real socket. The body stays open until `finish`. */
const startUpload = (user: Client, path: string, data: Buffer) => {
  const request = http.request(url + path, {
    method: 'POST',
    headers: {
      cookie: user.cookieHeader(),
      origin: WEB,
      'content-type': 'multipart/form-data; boundary=b',
    },
  });
  const status = new Promise<number>((resolve, reject) => {
    request.on('error', reject);
    request.on('response', (response) => {
      response.resume();
      response.on('end', () => resolve(response.statusCode!));
    });
  });
  // A test that destroys the request never reads the status.
  status.catch(() => {});
  request.write(
    '--b\r\nContent-Disposition: form-data; name="file"; filename="a.pdf"\r\n\r\n',
  );
  request.write(data);
  return {
    status,
    finish: () => request.end('\r\n--b--\r\n'),
    destroy: () => request.destroy(),
  };
};

type Part = [
  field: string,
  data: Buffer | string,
  name?: string,
  type?: string,
];

/** A multipart body, as a browser sends it. A string is a text field. */
const multipart = async (...parts: Part[]) => {
  const form = new FormData();
  for (const [field, data, name = 'a.pdf', type = 'application/pdf'] of parts)
    if (typeof data === 'string') form.append(field, data);
    else form.append(field, new Blob([new Uint8Array(data)], { type }), name);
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

  it('the content decides the type, not the name or the header', async () => {
    const { user, path } = await setup('type@example.test');
    const png1 = await upload(user, path, [
      'file',
      png(),
      'x.txt',
      'text/html',
    ]);
    expect(png1.status).toBe(201);
    expect(png1.body!.type).toBe('image/png');
    const before = await stored();
    for (const [data, name] of [
      [Buffer.from('GIF89a\x01\x00\x01\x00'), 'photo.png'],
      [Buffer.alloc(0), 'a.pdf'],
    ] as const) {
      const part: Part = ['file', data, name, 'image/png'];
      expect((await upload(user, path, part)).status).toBe(415);
      expect(await stored()).toEqual(before);
    }
  });

  it('a file over 5 MB is a 413 and no part of it stays', async () => {
    const { user, path } = await setup('size@example.test');
    const exact = await upload(user, path, ['file', pdf(5_242_880)]);
    expect(exact.status).toBe(201);
    expect(exact.body!.size).toBe(5_242_880);
    const before = await stored();
    for (const size of [5_242_881, 8_388_608]) {
      expect((await upload(user, path, ['file', pdf(size)])).status).toBe(413);
      expect(await stored()).toEqual(before);
    }
  });

  it('anything but one file in "file" is a 400 and nothing stays', async () => {
    const { user, path } = await setup('shape@example.test');
    const before = await stored();
    const cases: [string, () => ReturnType<Client['send']>][] = [
      ['a text field', () => upload(user, path, ['x', 'y'])],
      ['another field', () => upload(user, path, ['other', pdf()])],
      ['two files', () => upload(user, path, ['file', pdf()], ['file', pdf()])],
      ['a field after', () => upload(user, path, ['file', pdf()], ['x', 'y'])],
      ['JSON', () => user.send('POST', path, {})],
    ];
    for (const [name, request] of cases) {
      expect([name, (await request()).status]).toEqual([name, 400]);
      expect(await stored()).toEqual(before);
    }
  });

  it('a file name cannot change the storage path', async () => {
    const { user, path } = await setup('path@example.test');
    for (const name of ['../../x', '..\\..\\x', '/etc/passwd']) {
      const before = files();
      const response = await upload(user, path, ['file', pdf(), name]);
      expect(response.status).toBe(201);
      const id = response.body!.id as string;
      expect(id).toMatch(UUID);
      expect(files()).toEqual([...before, id].sort());
      expect(existsSync(join(dir, '..', 'x'))).toBe(false);
      expect(existsSync(join(dir, '..', '..', 'x'))).toBe(false);
    }
  });

  it('the list has the files of one task', async () => {
    const { user, path } = await setup('list@example.test');
    const ids: string[] = [];
    for (const data of [pdf(), png()]) {
      const { body } = await upload(user, path, ['file', data]);
      ids.push(body!.id as string);
    }
    const other = `/api/v1/tasks/${await addTask(user)}/attachments`;
    await upload(user, other, ['file', pdf()]);
    const list = await user.get(path);
    expect(list.status).toBe(200);
    const listed = list.body as unknown as { id: string }[];
    expect(listed.map(({ id }) => id).sort()).toEqual(ids.sort());
    const empty = `/api/v1/tasks/${await addTask(user)}/attachments`;
    expect((await user.get(empty)).body).toEqual([]);
  });

  it('a download is sent as an attachment with nosniff', async () => {
    const { user, path } = await setup('download@example.test');
    const { body } = await upload(user, path, ['file', pdf()]);
    const response = await test.app.inject({
      url: `/api/v1/attachments/${body!.id as string}/file`,
      headers: { cookie: user.cookieHeader() },
    });
    expect(response.statusCode).toBe(200);
    expect(response.rawPayload).toEqual(pdf());
    expect(response.headers).toMatchObject({
      'content-type': 'application/pdf',
      'x-content-type-options': 'nosniff',
      'cache-control': 'private, no-store',
    });
    expect(response.headers['content-disposition']).toMatch(/^attachment;/);
  });

  it('the name is kept for display, also in the download', async () => {
    const { user, path } = await setup('name@example.test');
    const name = 'ใบเสร็จ "1".pdf';
    const { body } = await upload(user, path, ['file', pdf(), name]);
    expect((await user.get(path)).body).toMatchObject([{ name }]);
    const response = await user.get(
      `/api/v1/attachments/${body!.id as string}/file`,
    );
    expect(response.headers['content-disposition']).toBe(
      "attachment; filename*=UTF-8''%E0%B9%83%E0%B8%9A%E0%B9%80%E0%B8%AA%E0%B8%A3%E0%B9%87%E0%B8%88%20%221%22.pdf",
    );
  });

  it('a row with no file is a 404', async () => {
    const { user, path } = await setup('lost@example.test');
    const { body } = await upload(user, path, ['file', pdf()]);
    const id = body!.id as string;
    rmSync(join(dir, id));
    expect((await user.get(`/api/v1/attachments/${id}/file`)).status).toBe(404);
  });

  it('delete removes the row and the file, and signals the owner', async () => {
    const { user, task, path } = await setup('delete@example.test');
    const owner = (await user.get('/api/v1/me')).body!.id;
    const before = await stored();
    const send = vi.spyOn(test.app.get(LiveGateway), 'send');
    const signal = [owner, 'task.changed', { taskId: task }];

    const id = (await upload(user, path, ['file', pdf()])).body!.id as string;
    expect(send.mock.calls).toEqual([signal]);
    const url = `/api/v1/attachments/${id}`;
    expect((await user.send('DELETE', url)).status).toBe(204);
    expect(send.mock.calls).toEqual([signal, signal]);
    expect(await stored()).toEqual(before);
    expect((await user.send('DELETE', url)).status).toBe(404);
    expect((await user.get(`${url}/file`)).status).toBe(404);
    send.mockRestore();
  });

  it('the files of another user are a 404', async () => {
    const a = await setup('owner@example.test');
    const b = await setup('other@example.test');
    const id = (await upload(a.user, a.path, ['file', pdf()])).body!.id;
    const before = await stored();
    const requests = async (user: Client, path: string, file: string) => [
      (await upload(user, path, ['file', pdf()])).status,
      (await user.get(path)).status,
      (await user.get(`/api/v1/attachments/${file}/file`)).status,
      (await user.send('DELETE', `/api/v1/attachments/${file}`)).status,
    ];
    expect(await requests(b.user, a.path, id as string)).toEqual([
      404, 404, 404, 404,
    ]);
    const unknown = '/api/v1/tasks/nope/attachments';
    expect(await requests(a.user, unknown, 'nope')).toEqual([
      404, 404, 404, 404,
    ]);
    const nobody = new Client(test.app);
    expect(await requests(nobody, a.path, id as string)).toEqual([
      401, 401, 401, 401,
    ]);
    expect(await stored()).toEqual(before);
  });

  it('each user can have 20 files', async () => {
    const { user, path, id } = await fill('limit@example.test', 20);
    const before = await stored();
    expect((await upload(user, path, ['file', pdf()])).status).toBe(409);
    expect(await stored()).toEqual(before);
    const other = await setup('free@example.test');
    const theirs = await upload(other.user, other.path, ['file', pdf()]);
    expect(theirs.status).toBe(201);
    await user.send('DELETE', `/api/v1/attachments/${id}`);
    expect((await upload(user, path, ['file', pdf()])).status).toBe(201);
  });

  it('parallel uploads cannot pass the limit', async () => {
    const { user, path } = await fill('parallel@example.test', 19);
    const before = files().length;
    const uploads = Array.from({ length: 10 }, () =>
      startUpload(user, path, pdf()),
    );
    // All have passed the first check and are on disk before one is finished.
    await expect.poll(() => files().length).toBe(before + 10);
    uploads.forEach(({ finish }) => finish());
    const statuses = await Promise.all(uploads.map(({ status }) => status));
    expect(statuses.toSorted((a, b) => a - b)).toEqual([
      201,
      ...Array<number>(9).fill(409),
    ]);
    expect(files()).toHaveLength(before + 1);
    const me = (await user.get('/api/v1/me')).body!.id as string;
    const where = { ownerId: me };
    expect(await test.db.client.attachment.count({ where })).toBe(20);
  });

  it('a refusal comes before the body, and the client can read it', async () => {
    const a = await fill('early@example.test', 20);
    const b = await setup('early-other@example.test');
    const before = await stored();
    const unfinished = async (user: Client) => {
      const upload = startUpload(user, a.path, pdf());
      const answer = await Promise.race([
        upload.status,
        delay(2000, 'no answer'),
      ]);
      upload.destroy();
      return answer;
    };
    expect(await unfinished(b.user)).toBe(404);
    expect(await unfinished(a.user)).toBe(409);

    // Whole requests, as a browser sends them: the answer arrives, no reset.
    const send = async (
      user: Client,
      request: { body: Buffer | string; headers: Record<string, string> },
    ) => {
      const response = await fetch(url + a.path, {
        ...request,
        method: 'POST',
        headers: {
          ...request.headers,
          cookie: user.cookieHeader(),
          origin: WEB,
        },
      });
      await response.arrayBuffer();
      return response.status;
    };
    const file = async (data: Buffer) => {
      const { body, type } = await multipart(['file', data]);
      return { body, headers: { 'content-type': type } };
    };
    const big = await file(pdf(5_242_880));
    const gif = await file(Buffer.from('GIF89a'));
    const json = {
      body: '{}',
      headers: { 'content-type': 'application/json' },
    };
    expect(await send(b.user, big)).toBe(404);
    expect(await send(b.user, gif)).toBe(404);
    expect(await send(b.user, json)).toBe(404);
    expect(await send(a.user, big)).toBe(409);
    expect(await stored()).toEqual(before);
  });

  it('it streams to disk, and a client that goes away leaves nothing', async () => {
    const { user, path } = await setup('abort@example.test');
    const before = await stored();
    const half = startUpload(user, path, pdf(2_000_000));
    const added = () => files().filter((id) => !before.files.includes(id));
    await expect
      .poll(() => added().map((id) => statSync(join(dir, id)).size > 0))
      .toEqual([true]);
    expect((await user.get(path)).body).toEqual([]);
    half.destroy();
    await expect.poll(added).toEqual([]);
    expect(await stored()).toEqual(before);
    expect((await upload(user, path, ['file', pdf()])).status).toBe(201);
  });

  it('a failed insert and a cut-off body leave no file', async () => {
    const { user, path } = await setup('fail@example.test');
    const before = await stored();
    const body = Buffer.concat([
      Buffer.from(
        '--b\r\nContent-Disposition: form-data; name="file"; filename="a.pdf"\r\n\r\n',
      ),
      pdf(),
    ]);
    const headers = { 'content-type': 'multipart/form-data; boundary=b' };
    expect((await user.send('POST', path, body, headers)).status).toBe(400);
    expect(await stored()).toEqual(before);

    await test.db.client.$executeRawUnsafe(
      `CREATE TRIGGER no_insert BEFORE INSERT ON "Attachment" BEGIN SELECT RAISE(ABORT, 'no'); END`,
    );
    try {
      expect((await upload(user, path, ['file', pdf()])).status).toBe(500);
    } finally {
      await test.db.client.$executeRawUnsafe('DROP TRIGGER no_insert');
    }
    expect(await stored()).toEqual(before);
  });

  it('deleting a task deletes its files', async () => {
    const { user, task, path } = await setup('cascade@example.test');
    const second = `/api/v1/tasks/${await addTask(user)}/attachments`;
    await upload(user, second, ['file', pdf()]);
    const kept = await stored();
    const ids: string[] = [];
    for (const data of [pdf(), png()])
      ids.push((await upload(user, path, ['file', data])).body!.id as string);
    const before = await stored();

    await test.db.client.$executeRawUnsafe(
      `CREATE TRIGGER no_delete BEFORE DELETE ON "Attachment" BEGIN SELECT RAISE(ABORT, 'no'); END`,
    );
    try {
      const failed = await user.send('DELETE', `/api/v1/tasks/${task}`);
      expect(failed.status).toBe(500);
    } finally {
      await test.db.client.$executeRawUnsafe('DROP TRIGGER no_delete');
    }
    expect(await stored()).toEqual(before);

    rmSync(join(dir, ids[0]));
    const deleted = await user.send('DELETE', `/api/v1/tasks/${task}`);
    expect(deleted.status).toBe(204);
    expect(await stored()).toEqual(kept);
  });

  it('a file that cannot be removed is logged, and the delete still works', async () => {
    const { user, task, path } = await setup('stuck@example.test');
    const log = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => {});
    const add = async () =>
      (await upload(user, path, ['file', pdf()])).body!.id as string;
    // A folder in place of a file: `rm` cannot remove it.
    const block = (id: string) => {
      rmSync(join(dir, id));
      mkdirSync(join(dir, id));
    };
    const one = await add();
    block(one);
    const gone = await user.send('DELETE', `/api/v1/attachments/${one}`);
    expect(gone.status).toBe(204);
    expect(log).toHaveBeenCalledTimes(1);

    const [two, three] = [await add(), await add()];
    block(two);
    const deleted = await user.send('DELETE', `/api/v1/tasks/${task}`);
    expect(deleted.status).toBe(204);
    expect(log).toHaveBeenCalledTimes(2);
    // The other file of the task is gone all the same.
    expect(existsSync(join(dir, three))).toBe(false);
    for (const id of [one, two]) rmSync(join(dir, id), { recursive: true });
    log.mockRestore();
  });

  it('a refused file that cannot be removed is logged, and the answer stays', async () => {
    const { user, path } = await setup('refused-stuck@example.test');
    const before = files();
    const log = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => {});
    const remove = vi
      .spyOn(AttachmentFiles.prototype, 'remove')
      .mockRejectedValue(new Error('EIO'));
    const stays = () =>
      log.mock.calls.filter(([text]) => /^File .* stays$/.test(String(text)));

    const gif = await upload(user, path, ['file', Buffer.from('GIF89a')]);
    expect(gif.status).toBe(415);
    expect(stays()).toHaveLength(1);
    const big = await upload(user, path, ['file', pdf(5_242_881)]);
    expect(big.status).toBe(413);
    expect(stays()).toHaveLength(2);

    remove.mockRestore();
    log.mockRestore();
    for (const name of files())
      if (!before.includes(name)) rmSync(join(dir, name));
  });

  it('a task deleted during its upload is a 404, and nothing stays', async () => {
    const { user, task, path } = await setup('gone@example.test');
    const before = await stored();
    const upload = startUpload(user, path, pdf(2_000_000));
    await expect.poll(() => files().length).toBe(before.files.length + 1);
    const deleted = await user.send('DELETE', `/api/v1/tasks/${task}`);
    expect(deleted.status).toBe(204);
    upload.finish();
    expect(await upload.status).toBe(404);
    expect(await stored()).toEqual(before);
  });
});
