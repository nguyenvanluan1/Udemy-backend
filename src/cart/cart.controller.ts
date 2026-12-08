import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../common/auth/current-user.decorator';
import type { AuthUser } from '../common/auth/auth.types';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { CartService } from './cart.service';
import { AddCartItemDto } from './dto/add-cart-item.dto';
import { ValidateCartDto } from './dto/validate-cart.dto';

@Controller('cart')
@UseGuards(JwtAuthGuard)
export class CartController {
  constructor(private readonly cartService: CartService) {}

  // Xem giỏ hàng
  @Get()
  getCart(@CurrentUser() user: AuthUser, @Query('maCode') maCode?: string) {
    return this.cartService.getCart(user.maNguoiDung, maCode);
  }

  // Kiểm tra giỏ hàng trước khi thanh toán (FR-21)
  @Get('validate')
  validateCartGet(
    @CurrentUser() user: AuthUser,
    @Query() query: ValidateCartDto,
  ) {
    return this.cartService.validateCart(user.maNguoiDung, query.maCode);
  }

  @Post('validate')
  validateCartPost(
    @CurrentUser() user: AuthUser,
    @Body() dto: ValidateCartDto,
  ) {
    return this.cartService.validateCart(user.maNguoiDung, dto.maCode);
  }

  // Thêm khóa học vào giỏ
  @Post('items')
  addItem(@CurrentUser() user: AuthUser, @Body() dto: AddCartItemDto) {
    return this.cartService.addItem(user.maNguoiDung, dto.maKhoaHoc);
  }

  // Xóa một khóa học khỏi giỏ theo maChiTietGioHang (hoặc fallback maKhoaHoc)
  @Delete('items/:id')
  removeItem(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.cartService.removeItem(user.maNguoiDung, id);
  }

  // Xóa theo maKhoaHoc tường minh
  @Delete('courses/:maKhoaHoc')
  removeCourse(
    @CurrentUser() user: AuthUser,
    @Param('maKhoaHoc', ParseIntPipe) maKhoaHoc: number,
  ) {
    return this.cartService.removeByCourseId(user.maNguoiDung, maKhoaHoc);
  }

  // Xóa toàn bộ giỏ hàng
  @Delete()
  clearCart(@CurrentUser() user: AuthUser) {
    return this.cartService.clearCart(user.maNguoiDung);
  }
}
