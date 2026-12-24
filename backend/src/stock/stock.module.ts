import { Module } from '@nestjs/common';
import { OrdersService } from './orders.service';
import {
  OrdersController,
  StockController,
  SuppliersController,
} from './stock.controller';
import { StockService } from './stock.service';
import { SuppliersService } from './suppliers.service';

@Module({
  controllers: [StockController, SuppliersController, OrdersController],
  providers: [StockService, SuppliersService, OrdersService],
})
export class StockModule {}
