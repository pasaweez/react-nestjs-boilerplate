import { randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { Readable } from 'node:stream';
import { finished, pipeline } from 'node:stream/promises';
import { UnsupportedMediaTypeException } from '@nestjs/common';
import type { AttachmentType } from '@repo/schemas';

/** What `AttachmentFiles` stored: the file is complete and its type is known. */
export interface StoredFile {
  id: string;
  type: AttachmentType;
  size: number;
}

/** First bytes: https://mimesniff.spec.whatwg.org/, sections 6.1 and 7.1. */
const SIGNATURES: [AttachmentType, Buffer][] = [
  ['image/png', Buffer.from('89504e470d0a1a0a', 'hex')],
  ['image/jpeg', Buffer.from('ffd8ff', 'hex')],
  ['application/pdf', Buffer.from('%PDF-')],
];
const HEAD_BYTES = 8;

/** The files of the attachments, in one flat folder. A file is named by the id of its row. */
export class AttachmentFiles {
  private readonly dir: string;
  constructor(dir: string) {
    this.dir = dir;
  }

  /** Streams to disk. On any failure, also a client that goes away, no file stays. */
  async save(source: Readable): Promise<StoredFile> {
    const id = randomUUID();
    let type: AttachmentType | undefined;
    const out = createWriteStream(join(this.dir, id), {
      flags: 'wx',
      mode: 0o600,
    });
    try {
      await pipeline(
        source,
        async function* (chunks: AsyncIterable<Buffer>) {
          let head: Buffer | undefined = Buffer.alloc(0);
          for await (const chunk of chunks) {
            if (!head) {
              yield chunk;
              continue;
            }
            // The first chunk can be shorter than a signature.
            head = Buffer.concat([head, chunk]);
            if (head.length < HEAD_BYTES) continue;
            type = typeOf(head);
            yield head;
            head = undefined;
          }
          // Shorter than the longest signature, or empty.
          if (head) {
            type = typeOf(head);
            yield head;
          }
        },
        out,
      );
    } catch (error) {
      // Closed first: a file that is still being opened would appear after the remove.
      out.destroy();
      await finished(out).catch(() => {});
      await this.remove(id);
      throw error;
    }
    return { id, type: type!, size: out.bytesWritten };
  }

  /** No error when the file is already gone. */
  async remove(id: string) {
    await rm(join(this.dir, id), { force: true });
  }
}

function typeOf(head: Buffer): AttachmentType {
  const found = SIGNATURES.find(([, bytes]) =>
    head.subarray(0, bytes.length).equals(bytes),
  );
  if (!found)
    throw new UnsupportedMediaTypeException(
      'Only PNG, JPEG and PDF files are allowed',
    );
  return found[0];
}
