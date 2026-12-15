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
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { Roles } from '../common/auth/roles.decorator';
import { RolesGuard } from '../common/auth/roles.guard';
import { CouponsService } from './coupons.service';
import { CreateCouponDto } from './dto/create-coupon.dto';
import { QueryCouponDto } from './dto/query-coupon.dto';
import { UpdateCouponDto } from './dto/update-coupon.dto';

/**
 * Controller CRUD Mã giảm giá dành riêng cho Quản trị viên (Admin - Thành viên 4).
 */
@Controller('admin/coupons')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('Admin')
export class AdminCouponsController {
  constructor(private readonly couponsService: CouponsService) {}

  /** Danh sách mã giảm giá (tìm kiếm, lọc trạng thái, phân trang). */
  @Get()
  findAll(@Query() query: QueryCouponDto) {
    return this.couponsService.findAllAdmin(query);
  }

  /** Xem chi tiết một mã giảm giá. */
  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.couponsService.findOneAdmin(id);
  }

  /** Tạo mới mã giảm giá. */
  @Post()
  create(@Body() dto: CreateCouponDto) {
    return this.couponsService.create(dto);
  }

  /** Cập nhật thông tin hoặc bật/tắt mã giảm giá. */
  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCouponDto,
  ) {
    return this.couponsService.update(id, dto);
  }

  /** Xóa mã giảm giá chưa phát sinh đơn hàng. */
  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.couponsService.remove(id);
  }
}
