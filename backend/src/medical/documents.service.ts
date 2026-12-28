import {
  BadRequestException,
  Injectable,
  NotFoundException,
  StreamableFile,
} from '@nestjs/common';
import { existsSync, mkdirSync } from 'fs';
import { open, unlink } from 'fs/promises';
import { join } from 'path';
import { MedicalDocumentType } from '../../generated/prisma/client';
import { AuditService } from '../audit/audit.service';
import { ActorService } from '../common/actor.service';
import { AuthUser } from '../common/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { MedicalAccessService } from './medical-access.service';
import { DocumentStorage } from './storage/document-storage';
import { TreatmentsService } from './treatments.service';

/** Uploaded files live OUTSIDE any public folder; only this service serves them. */
export const UPLOAD_DIR =
  process.env.UPLOAD_DIR ?? join(process.cwd(), 'uploads');
if (!existsSync(UPLOAD_DIR)) mkdirSync(UPLOAD_DIR, { recursive: true });

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export const ALLOWED_MIME: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/png': '.png',
  'image/jpeg': '.jpg',
};

/** Checks the first bytes of the file, not just the declared MIME type. */
async function matchesMagicBytes(path: string, mime: string): Promise<boolean> {
  const handle = await open(path, 'r');
  try {
    const buf = Buffer.alloc(8);
    await handle.read(buf, 0, 8, 0);
    if (mime === 'application/pdf')
      return buf.subarray(0, 4).toString() === '%PDF';
    if (mime === 'image/png') {
      return buf
        .subarray(0, 8)
        .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    }
    if (mime === 'image/jpeg') {
      return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    }
    return false;
  } finally {
    await handle.close();
  }
}

@Injectable()
export class DocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly actors: ActorService,
    private readonly access: MedicalAccessService,
    private readonly treatments: TreatmentsService,
    private readonly audit: AuditService,
    private readonly storage: DocumentStorage,
  ) {}

  async upload(
    user: AuthUser,
    treatmentIdRaw: string,
    typeRaw: string,
    file: Express.Multer.File | undefined,
  ) {
    if (!file) throw new BadRequestException('A file is required.');

    try {
      const treatmentId = Number(treatmentIdRaw);
      if (!Number.isInteger(treatmentId) || treatmentId < 1) {
        throw new BadRequestException('Invalid treatment id.');
      }
      if (
        !Object.values(MedicalDocumentType).includes(
          typeRaw as MedicalDocumentType,
        )
      ) {
        throw new BadRequestException(
          `type must be one of: ${Object.values(MedicalDocumentType).join(', ')}`,
        );
      }
      const type = typeRaw as MedicalDocumentType;
      const actor = await this.actors.resolve(user);
      const treatment = await this.treatments.load(treatmentId);
      await this.access.assertPatientAccess(
        actor,
        treatment.medicalRecord.patientId,
        true,
      );
      if (!(await matchesMagicBytes(file.path, file.mimetype))) {
        throw new BadRequestException('File content does not match its type.');
      }

      await this.storage.save(file.path, file.filename);
      const document = await this.prisma.medicalDocument
        .create({
          data: {
            treatmentId,
            uploadedById: user.userId,
            type,
            filePath: file.filename,
          },
        })
        .catch(async (error) => {
          await this.storage.remove(file.filename);
          throw error;
        });
      await this.audit.log({
        userId: user.userId,
        action: 'CREATE',
        entity: 'MedicalDocument',
        entityId: document.id,
        newValue: { treatmentId, type, size: file.size },
      });
      return document;
    } catch (error) {
      // Do not keep rejected uploads on disk.
      await unlink(file.path).catch(() => undefined);
      throw error;
    }
  }

  async list(user: AuthUser, treatmentId: number) {
    const actor = await this.actors.resolve(user);
    const treatment = await this.treatments.load(treatmentId);
    await this.access.assertPatientAccess(
      actor,
      treatment.medicalRecord.patientId,
    );
    return treatment.medicalDocuments;
  }

  async download(user: AuthUser, id: number) {
    const actor = await this.actors.resolve(user);
    const document = await this.findDocument(id);
    await this.access.assertPatientAccess(
      actor,
      document.treatment.medicalRecord.patientId,
    );

    const stream = await this.storage.read(document.filePath);
    const ext = document.filePath.slice(document.filePath.lastIndexOf('.'));
    const mime =
      Object.entries(ALLOWED_MIME).find(([, e]) => e === ext)?.[0] ??
      'application/octet-stream';
    return {
      stream: new StreamableFile(stream),
      mime,
      filename: `document-${document.id}${ext}`,
    };
  }

  async remove(user: AuthUser, id: number) {
    const actor = await this.actors.resolve(user);
    const document = await this.findDocument(id);
    await this.access.assertPatientAccess(
      actor,
      document.treatment.medicalRecord.patientId,
      true,
    );

    await this.prisma.medicalDocument.delete({ where: { id } });
    await this.storage.remove(document.filePath);
    await this.audit.log({
      userId: user.userId,
      action: 'DELETE',
      entity: 'MedicalDocument',
      entityId: id,
      oldValue: { treatmentId: document.treatmentId, type: document.type },
    });
    return { message: 'Document deleted.' };
  }

  private async findDocument(id: number) {
    const document = await this.prisma.medicalDocument.findUnique({
      where: { id },
      include: {
        treatment: {
          select: { medicalRecord: { select: { patientId: true } } },
        },
      },
    });
    if (!document) throw new NotFoundException('Document not found.');
    return document;
  }
}
