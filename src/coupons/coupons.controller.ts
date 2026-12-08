import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../common/auth/current-user.decorator';
import type { AuthUser } from '../common/auth/auth.types';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { Public } from '../common/auth/roles.decorator';
import { CouponsService } from './coupons.service';
import { ValidateCouponDto } from './dto/validate-coupon.dto';

@Controller('coupons')
@UseGuards(JwtAuthGuard)
export class CouponsController {
  constructor(private readonly couponsService: CouponsService) {}

  @Post('validate')
  validateCoupon(
    @CurrentUser() user: AuthUser,
    @Body() dto: ValidateCouponDto,
  ) {
    return this.couponsService.validateForUser(user.maNguoiDung, dto);
  }

  @Public()
  @Get('available')
  listAvailable() {
    return this.couponsService.listAvailable();
  }
}
