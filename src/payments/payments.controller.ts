import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { CurrentUser } from '../common/auth/current-user.decorator';
import type { AuthUser } from '../common/auth/auth.types';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { Roles } from '../common/auth/roles.decorator';
import { RolesGuard } from '../common/auth/roles.guard';
import {
  CreateVnpayPaymentDto,
  MockVnpayIpnDto,
} from './dto/create-vnpay-payment.dto';
import { QueryPaymentDto } from './dto/query-payment.dto';
import { PaymentsService } from './payments.service';

/**
 * Controller API Thanh toán VNPay & Lịch sử giao dịch cho Học viên (Thành viên 4).
 */
@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  /** Tạo link thanh toán VNPay cho đơn hàng đang ChoThanhToan (yêu cầu đăng nhập). */
  @Post('vnpay/create')
  @UseGuards(JwtAuthGuard)
  createVnpayPayment(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateVnpayPaymentDto,
    @Req() req: Request,
  ) {
    const forwarded = req.headers['x-forwarded-for'];
    const rawIp =
      (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : null) ??
      req.ip ??
      req.socket.remoteAddress ??
      '127.0.0.1';

    return this.paymentsService.createVnpayPayment(
      user.maNguoiDung,
      dto,
      rawIp.replace('::ffff:', ''),
    );
  }

  /**
   * URL nhận người dùng quay về sau khi thanh toán trên cổng VNPay (GET /payments/vnpay/return).
   * Chỉ kiểm tra chữ ký và chuyển hướng về Frontend hoặc trả JSON kết quả.
   */
  @Get('vnpay/return')
  async vnpayReturn(
    @Query() query: Record<string, unknown>,
    @Res() res: Response,
  ) {
    const result = await this.paymentsService.handleVnpayReturn(query);

    if ('redirectUrl' in result && result.redirectUrl) {
      return res.redirect(result.redirectUrl);
    }

    return res.json(result);
  }

  /**
   * URL IPN server-to-server để VNPay thông báo kết quả giao dịch (GET /payments/vnpay/ipn).
   * Đây là nơi chính thức chốt đơn hàng và cấp quyền học.
   */
  @Get('vnpay/ipn')
  vnpayIpn(@Query() query: Record<string, unknown>) {
    return this.paymentsService.handleVnpayIpn(query);
  }

  /** Endpoint giả lập IPN ở môi trường dev localhost khi bật ENABLE_VNPAY_MOCK=true. */
  @Post('vnpay/mock-ipn')
  @UseGuards(JwtAuthGuard)
  mockVnpayIpn(
    @CurrentUser() user: AuthUser,
    @Body() dto: MockVnpayIpnDto,
  ) {
    return this.paymentsService.simulateVnpayIpnForDev(
      user.maNguoiDung,
      dto.maGiaoDich,
      dto.success ?? true,
    );
  }

  /** Học viên xem lịch sử giao dịch thanh toán của mình (FR-33). */
  @Get('history')
  @UseGuards(JwtAuthGuard)
  getMyPaymentHistory(
    @CurrentUser() user: AuthUser,
    @Query() query: QueryPaymentDto,
  ) {
    return this.paymentsService.getMyPaymentHistory(user.maNguoiDung, query);
  }

  /** Tra cứu trạng thái một giao dịch theo maGiaoDich (dùng ở trang kết quả Frontend). */
  @Get('status/:maGiaoDich')
  @UseGuards(JwtAuthGuard)
  getPaymentStatus(
    @CurrentUser() user: AuthUser,
    @Param('maGiaoDich') maGiaoDich: string,
  ) {
    return this.paymentsService.getPaymentStatus(
      user.maNguoiDung,
      String(user.vaiTro),
      maGiaoDich,
    );
  }
}

/**
 * Controller API quản lý Giao dịch thanh toán dành riêng cho Admin (Thành viên 4).
 */
@Controller('admin/payments')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('Admin')
export class AdminPaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  /** Admin xem toàn bộ danh sách giao dịch thanh toán có lọc và phân trang. */
  @Get()
  findAll(@Query() query: QueryPaymentDto) {
    return this.paymentsService.getAllPaymentsAdmin(query);
  }
}
