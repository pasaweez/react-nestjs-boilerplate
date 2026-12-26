import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { afterAll, describe, expect, it } from 'vitest';
import { AttachmentFiles } from './attachments.files.ts';
import { jpeg, pdf, png } from './attachments.fixtures.ts';

const dir = mkdtempSync(join(tmpdir(), 'attachment-files-'));
const files = new AttachmentFiles(dir);
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const save = (...chunks: Buffer[]) => files.save(Readable.from(chunks));

describe('Attachment files', () => {
  it('the type comes from the first bytes, and all bytes are kept', async () => {
    const oneByOne = [...png()].map((byte) => Buffer.from([byte]));
    const cases = [
      { chunks: [png()], type: 'image/png', data: png() },
      { chunks: [jpeg()], type: 'image/jpeg', data: jpeg() },
      { chunks: [pdf()], type: 'application/pdf', data: pdf() },
      { chunks: oneByOne, type: 'image/png', data: png() },
    ];
    for (const { chunks, type, data } of cases) {
      const stored = await save(...chunks);
      expect(stored).toMatchObject({ type, size: 64 });
      expect(readFileSync(join(dir, stored.id))).toEqual(data);
    }
  });
});
