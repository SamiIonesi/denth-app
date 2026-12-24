import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Auth } from '../common/decorators/auth.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthUser } from '../common/auth-user';
import {
  AdjustStockDto,
  CreateOrderDto,
  CreateStockItemDto,
  CreateSupplierDto,
  OrdersQueryDto,
  StockQueryDto,
  UpdateOrderStatusDto,
  UpdateStockItemDto,
  UpdateSupplierDto,
} from './dto/stock.dto';
import { OrdersService } from './orders.service';
import { StockService } from './stock.service';
import { SuppliersService } from './suppliers.service';

/** Stock management: only doctors and admins (assistants have no access). */
@ApiTags('stock')
@Controller('stock')
@Auth('DOCTOR', 'ADMIN')
export class StockController {
  constructor(private readonly stock: StockService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() q: StockQueryDto) {
    return this.stock.list(user, q);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateStockItemDto) {
    return this.stock.create(user, dto);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateStockItemDto,
  ) {
    return this.stock.update(user, id, dto);
  }

  @Patch(':id/adjust')
  adjust(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AdjustStockDto,
  ) {
    return this.stock.adjust(user, id, dto);
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.stock.remove(user, id);
  }
}

@ApiTags('suppliers')
@Controller('suppliers')
@Auth('DOCTOR', 'ADMIN')
export class SuppliersController {
  constructor(private readonly suppliers: SuppliersService) {}

  @Get()
  list() {
    return this.suppliers.list();
  }

  @Get(':id')
  get(@Param('id', ParseIntPipe) id: number) {
    return this.suppliers.get(id);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateSupplierDto) {
    return this.suppliers.create(user.userId, dto);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateSupplierDto,
  ) {
    return this.suppliers.update(user.userId, id, dto);
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.suppliers.remove(user.userId, id);
  }
}

@ApiTags('orders')
@Controller('orders')
@Auth('DOCTOR', 'ADMIN')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  /** Doctors only: the order is tied to the ordering doctor. */
  @Post()
  @Auth('DOCTOR')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateOrderDto) {
    return this.orders.create(user, dto);
  }

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() q: OrdersQueryDto) {
    return this.orders.list(user, q);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.orders.get(user, id);
  }

  @Patch(':id/status')
  status(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateOrderStatusDto,
  ) {
    return this.orders.advance(user, id, dto.status);
  }
}
