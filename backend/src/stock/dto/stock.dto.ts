import { PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  OrderStatus,
  StockItemCategory,
} from '../../../generated/prisma/client';
import { PaginationQueryDto } from '../../common/pagination';

export class CreateSupplierDto {
  @IsString() @IsNotEmpty() @MaxLength(150) name!: string;
  @IsString() @IsNotEmpty() @MaxLength(20) phoneNo!: string;
  @IsEmail() email!: string;
  @IsOptional() @IsString() @MaxLength(150) contactPerson?: string;
}
export class UpdateSupplierDto extends PartialType(CreateSupplierDto) {}

export class CreateStockItemDto {
  /** ADMIN must say which clinic; doctors always use their own. */
  @IsOptional() @Type(() => Number) @IsInt() clinicId?: number;
  @IsString() @IsNotEmpty() @MaxLength(150) name!: string;
  @IsEnum(StockItemCategory) category!: StockItemCategory;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) quantity?: number;
  @Type(() => Number) @IsInt() @Min(0) minimumQuantity!: number;
  @IsString() @IsNotEmpty() @MaxLength(20) unit!: string;
}

export class UpdateStockItemDto {
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(150) name?: string;
  @IsOptional() @IsEnum(StockItemCategory) category?: StockItemCategory;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) minimumQuantity?: number;
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(20) unit?: string;
}

/** Add (+) or consume (-) stock. */
export class AdjustStockDto {
  @Type(() => Number) @IsInt() delta!: number;
  @IsOptional() @IsString() @MaxLength(150) reason?: string;
}

export class StockQueryDto extends PaginationQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() clinicId?: number;
  @IsOptional() @IsEnum(StockItemCategory) category?: StockItemCategory;
  @IsOptional() @IsString() search?: string;
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  lowStock?: boolean;
}

export class OrderItemDto {
  @Type(() => Number) @IsInt() stockItemId!: number;
  @Type(() => Number) @IsInt() @Min(1) quantity!: number;
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  unitPrice!: number;
}

export class CreateOrderDto {
  @Type(() => Number) @IsInt() supplierId!: number;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => OrderItemDto)
  items!: OrderItemDto[];
}

export class UpdateOrderStatusDto {
  @IsEnum(OrderStatus) status!: OrderStatus;
}

export class OrdersQueryDto extends PaginationQueryDto {
  @IsOptional() @IsEnum(OrderStatus) status?: OrderStatus;
  @IsOptional() @Type(() => Number) @IsInt() supplierId?: number;
}
