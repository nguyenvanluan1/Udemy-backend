import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../common/auth/current-user.decorator';
import type { AuthUser } from '../common/auth/auth.types';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { Public } from '../common/auth/roles.decorator';
import { CouponsService } from './coupons.service';
import { ValidateCouponDto } from './dto/validate-coupon.dto';

/**
 * Controller API Mã giảm giá dành cho Học viên / Công khai (Thành viên 4).
 */
@Controller('coupons')
@UseGuards(JwtAuthGuard)
export class CouponsController {
  constructor(private readonly couponsService: CouponsService) {}

  /** Kiểm tra và tính số tiền giảm khi áp dụng mã coupon (yêu cầu đăng nhập). */
  @Post('validate')
  validateCoupon(
    @CurrentUser() user: AuthUser,
    @Body() dto: ValidateCouponDto,
  ) {
    return this.couponsService.validateForUser(user.maNguoiDung, dto);
  }

  /** Lấy danh sách các mã giảm giá đang còn hiệu lực (công khai cho Frontend hiển thị). */
  @Public()
  @Get('available')
  listAvailable() {
    return this.couponsService.listAvailable();
  }
}
