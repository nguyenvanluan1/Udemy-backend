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

/**
 * Controller API Giỏ hàng cho Học viên (Thành viên 4).
 * Tất cả endpoint đều yêu cầu đăng nhập JWT qua JwtAuthGuard.
 */
@Controller('cart')
@UseGuards(JwtAuthGuard)
export class CartController {
  constructor(private readonly cartService: CartService) {}

  /** Xem danh sách khóa học trong giỏ hàng và tổng tiền (tùy chọn ?maCode= để xem trước giảm giá). */
  @Get()
  getCart(@CurrentUser() user: AuthUser, @Query('maCode') maCode?: string) {
    return this.cartService.getCart(user.maNguoiDung, maCode);
  }

  /** Kiểm tra hợp lệ giỏ hàng trước khi chuyển sang bước thanh toán (GET). */
  @Get('validate')
  validateCartGet(
    @CurrentUser() user: AuthUser,
    @Query() query: ValidateCartDto,
  ) {
    return this.cartService.validateCart(user.maNguoiDung, query.maCode);
  }

  /** Kiểm tra hợp lệ giỏ hàng trước khi chuyển sang bước thanh toán (POST). */
  @Post('validate')
  validateCartPost(
    @CurrentUser() user: AuthUser,
    @Body() dto: ValidateCartDto,
  ) {
    return this.cartService.validateCart(user.maNguoiDung, dto.maCode);
  }

  /** Thêm một khóa học vào giỏ hàng. */
  @Post('items')
  addItem(@CurrentUser() user: AuthUser, @Body() dto: AddCartItemDto) {
    return this.cartService.addItem(user.maNguoiDung, dto.maKhoaHoc);
  }

  /** Xóa một khóa học khỏi giỏ theo maChiTietGioHang (hoặc fallback maKhoaHoc). */
  @Delete('items/:id')
  removeItem(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.cartService.removeItem(user.maNguoiDung, id);
  }

  /** Xóa một khóa học khỏi giỏ theo đúng maKhoaHoc. */
  @Delete('courses/:maKhoaHoc')
  removeCourse(
    @CurrentUser() user: AuthUser,
    @Param('maKhoaHoc', ParseIntPipe) maKhoaHoc: number,
  ) {
    return this.cartService.removeByCourseId(user.maNguoiDung, maKhoaHoc);
  }

  /** Xóa toàn bộ giỏ hàng của người dùng hiện tại. */
  @Delete()
  clearCart(@CurrentUser() user: AuthUser) {
    return this.cartService.clearCart(user.maNguoiDung);
  }
}
