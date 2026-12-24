import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
} from 'class-validator';
import { AuditLogAction, Prisma } from '../../generated/prisma/client';
import { Auth } from '../common/decorators/auth.decorator';
import { PaginationQueryDto, pageArgs, paged } from '../common/pagination';
import { PrismaService } from '../prisma/prisma.service';

class AuditQueryDto extends PaginationQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() userId?: number;
  @IsOptional() @IsString() entity?: string;
  @IsOptional() @Type(() => Number) @IsInt() entityId?: number;
  @IsOptional() @IsEnum(AuditLogAction) action?: AuditLogAction;
  @IsOptional() @IsISO8601() from?: string;
  @IsOptional() @IsISO8601() to?: string;
}

@ApiTags('audit')
@Controller('audit')
export class AuditController {
  constructor(private readonly prisma: PrismaService) {}

  /** Browse the audit trail (admin only). */
  @Get()
  @Auth('ADMIN')
  async list(@Query() q: AuditQueryDto) {
    const where: Prisma.AuditLogWhereInput = {
      userId: q.userId,
      affectedEntity: q.entity,
      affectedEntityId: q.entityId,
      action: q.action,
      timestamp: {
        gte: q.from ? new Date(q.from) : undefined,
        lte: q.to ? new Date(q.to) : undefined,
      },
    };
    const [data, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { timestamp: 'desc' },
        ...pageArgs(q),
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    return paged(data, total, q);
  }
}
