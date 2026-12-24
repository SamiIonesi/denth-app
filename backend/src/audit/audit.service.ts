import { Injectable, Logger } from '@nestjs/common';
import { AuditLogAction, Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface AuditEntry {
  userId?: number | null;
  action: AuditLogAction;
  entity: string;
  entityId: number;
  oldValue?: unknown;
  newValue?: unknown;
}

/** Turns Decimals/Dates into plain JSON so they can be stored in JSONB. */
function toJson(
  value: unknown,
): Prisma.InputJsonValue | typeof Prisma.JsonNull {
  if (value === undefined || value === null) return Prisma.JsonNull;
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

/**
 * Writes the audit trail (who changed which record, old and new values).
 * Pass a transaction client as `db` to make the audit row atomic with
 * the change itself.
 */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async log(entry: AuditEntry, db: Prisma.TransactionClient = this.prisma) {
    try {
      await db.auditLog.create({
        data: {
          userId: entry.userId ?? null,
          action: entry.action,
          affectedEntity: entry.entity,
          affectedEntityId: entry.entityId,
          oldValue: toJson(entry.oldValue),
          newValue: toJson(entry.newValue),
        },
      });
    } catch (error) {
      // Inside a transaction a failure must abort the change.
      if (db !== this.prisma) throw error;
      this.logger.error(`Audit write failed: ${String(error)}`);
    }
  }
}
