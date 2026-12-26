import type { Readable } from 'node:stream';
import type { AttachmentType } from '@repo/schemas';

/** What `AttachmentFiles` stored: the file is complete and its type is known. */
export interface StoredFile {
  id: string;
  type: AttachmentType;
  size: number;
}

/** The files of the attachments, in one flat folder. A file is named by the id of its row. */
export class AttachmentFiles {
  private readonly dir: string;
  constructor(dir: string) {
    this.dir = dir;
  }

  async save(source: Readable): Promise<StoredFile> {
    source.resume();
    return { id: '', type: undefined as never, size: 0 };
  }
}
