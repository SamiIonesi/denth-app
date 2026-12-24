import { Injectable, NotFoundException } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateSupplierDto, UpdateSupplierDto } from './dto/stock.dto';

@Injectable()
export class SuppliersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  list() {
    return this.prisma.supplier.findMany({ orderBy: { name: 'asc' } });
  }

  async get(id: number) {
    const supplier = await this.prisma.supplier.findUnique({ where: { id } });
    if (!supplier) throw new NotFoundException('Supplier not found.');
    return supplier;
  }

  async create(userId: number, dto: CreateSupplierDto) {
    const supplier = await this.prisma.supplier.create({ data: dto });
    await this.audit.log({
      userId,
      action: 'CREATE',
      entity: 'Supplier',
      entityId: supplier.id,
      newValue: supplier,
    });
    return supplier;
  }

  async update(userId: number, id: number, dto: UpdateSupplierDto) {
    const before = await this.get(id);
    const supplier = await this.prisma.supplier.update({
      where: { id },
      data: dto,
    });
    await this.audit.log({
      userId,
      action: 'UPDATE',
      entity: 'Supplier',
      entityId: id,
      oldValue: before,
      newValue: supplier,
    });
    return supplier;
  }

  /** 409 if orders reference the supplier. */
  async remove(userId: number, id: number) {
    const before = await this.get(id);
    await this.prisma.supplier.delete({ where: { id } });
    await this.audit.log({
      userId,
      action: 'DELETE',
      entity: 'Supplier',
      entityId: id,
      oldValue: before,
    });
    return { message: 'Supplier deleted.' };
  }
}
