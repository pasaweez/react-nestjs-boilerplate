import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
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

  it('other content is refused, and no file stays', async () => {
    const cases = [
      Buffer.from('GIF89a\x01\x00\x01\x00'),
      Buffer.from('<html></html>'),
      Buffer.from('%PD'),
      png().subarray(0, 7),
      Buffer.from(' %PDF-1.7\n'),
      Buffer.alloc(0),
    ];
    const before = readdirSync(dir);
    for (const data of cases)
      await expect(save(data)).rejects.toThrow(
        'Only PNG, JPEG and PDF files are allowed',
      );
    expect(readdirSync(dir)).toEqual(before);
  });
});
