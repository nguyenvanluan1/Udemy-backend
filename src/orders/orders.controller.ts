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

/**
 * Controller API Đơn hàng dành cho Học viên (Thành viên 4).
 */
@Controller('orders')
@UseGuards(JwtAuthGuard)
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  /** Tạo đơn hàng mới từ giỏ hàng hoặc danh sách khóa học chọn mua. */
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateOrderDto) {
    return this.ordersService.createOrder(user.maNguoiDung, dto);
  }

  /** Lấy lịch sử đơn hàng của học viên đang đăng nhập. */
  @Get()
  findMyOrders(@CurrentUser() user: AuthUser, @Query() query: QueryOrderDto) {
    return this.ordersService.findMyOrders(user.maNguoiDung, query);
  }

  /** Lấy chi tiết đơn hàng theo mã đơn hàng dạng chuỗi (maDonHangCode). */
  @Get('code/:code')
  findByCode(@CurrentUser() user: AuthUser, @Param('code') code: string) {
    return this.ordersService.findByCodeForUser(
      user.maNguoiDung,
      String(user.vaiTro),
      code,
    );
  }

  /** Lấy chi tiết đơn hàng theo ID số (maDonHang). */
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

  /** Học viên hủy đơn hàng khi đơn đang ở trạng thái ChoThanhToan. */
  @Patch(':id/cancel')
  cancel(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.ordersService.cancelOrder(user.maNguoiDung, id);
  }
}
