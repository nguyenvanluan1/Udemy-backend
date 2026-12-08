import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../common/auth/current-user.decorator';
import type { AuthUser } from '../common/auth/auth.types';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { CreateOrderDto } from './dto/create-order.dto';
import { QueryOrderDto } from './dto/query-order.dto';
import { OrdersService } from './orders.service';

@Controller('orders')
@UseGuards(JwtAuthGuard)
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateOrderDto) {
    return this.ordersService.createOrder(user.maNguoiDung, dto);
  }

  @Get()
  findMyOrders(@CurrentUser() user: AuthUser, @Query() query: QueryOrderDto) {
    return this.ordersService.findMyOrders(user.maNguoiDung, query);
  }

  @Get('code/:code')
  findByCode(@CurrentUser() user: AuthUser, @Param('code') code: string) {
    return this.ordersService.findByCodeForUser(
      user.maNguoiDung,
      String(user.vaiTro),
      code,
    );
  }

  @Get(':id')
  findOne(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.ordersService.findOneForUser(
      user.maNguoiDung,
      String(user.vaiTro),
      id,
    );
  }

  @Patch(':id/cancel')
  cancel(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.ordersService.cancelOrder(user.maNguoiDung, id);
  }
}
