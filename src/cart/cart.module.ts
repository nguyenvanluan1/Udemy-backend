import { Module } from '@nestjs/common';
import { CouponsModule } from '../coupons/coupons.module';
import { CartController } from './cart.controller';
import { CartService } from './cart.service';

/** Module Giỏ hàng (Thành viên 4), import CouponsModule để tính thử mã giảm giá. */
@Module({
  imports: [CouponsModule],
  controllers: [CartController],
  providers: [CartService],
  exports: [CartService],
})
export class CartModule {}
