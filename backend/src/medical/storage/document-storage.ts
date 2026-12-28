import type { Readable } from 'stream';

/**
 * Where uploaded medical documents are kept. Multer first writes each upload to UPLOAD_DIR
 * (a temporary place); the storage then keeps it under `key` and removes the temporary copy.
 */
export abstract class DocumentStorage {
  /** Stores the file at `tempPath` under `key`. */
  abstract save(tempPath: string, key: string): Promise<void>;
  /** Streams the stored file; throws NotFoundException when it does not exist. */
  abstract read(key: string): Promise<Readable>;
  /** Deletes the stored file; a missing file is not an error. */
  abstract remove(key: string): Promise<void>;
}
