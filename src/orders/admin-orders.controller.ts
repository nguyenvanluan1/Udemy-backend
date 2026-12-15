import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { Roles } from '../common/auth/roles.decorator';
import { RolesGuard } from '../common/auth/roles.guard';
import { QueryOrderDto } from './dto/query-order.dto';
import { OrdersService } from './orders.service';

/**
 * Controller API quản lý Đơn hàng dành cho Admin (Thành viên 4, FR-27).
 */
@Controller('admin/orders')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('Admin')
export class AdminOrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  /** Danh sách toàn bộ đơn hàng có tìm kiếm mã đơn, lọc trạng thái và phân trang. */
  @Get()
  findAll(@Query() query: QueryOrderDto) {
    return this.ordersService.findAllAdmin(query);
  }

  /** Chi tiết một đơn hàng bất kỳ kèm thanh toán và yêu cầu hoàn tiền. */
  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.ordersService.findOneAdmin(id);
  }
}
