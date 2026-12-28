import { NotFoundException } from '@nestjs/common';
import { createReadStream, existsSync } from 'fs';
import { unlink } from 'fs/promises';
import { join } from 'path';
import type { Readable } from 'stream';
import { DocumentStorage } from './document-storage';

/** Keeps files on the server's disk (fine locally; the disk is temporary on free hosts). */
export class LocalDocumentStorage extends DocumentStorage {
  constructor(private readonly dir: string) {
    super();
  }

  /** Multer already wrote the file into `dir` under its final name. */
  save(): Promise<void> {
    return Promise.resolve();
  }

  read(key: string): Promise<Readable> {
    const path = join(this.dir, key);
    if (!existsSync(path)) throw new NotFoundException('File is missing.');
    return Promise.resolve(createReadStream(path));
  }

  async remove(key: string): Promise<void> {
    await unlink(join(this.dir, key)).catch(() => undefined);
  }
}
