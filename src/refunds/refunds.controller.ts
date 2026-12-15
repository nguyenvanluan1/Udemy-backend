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
import { Roles } from '../common/auth/roles.decorator';
import { RolesGuard } from '../common/auth/roles.guard';
import {
  CreateRefundDto,
  ProcessRefundDto,
  QueryRefundDto,
} from './dto/refund.dto';
import { RefundsService } from './refunds.service';

/**
 * Controller API Yêu cầu hoàn tiền dành cho Học viên (Thành viên 4, FR-34).
 */
@Controller('refunds')
@UseGuards(JwtAuthGuard)
export class RefundsController {
  constructor(private readonly refundsService: RefundsService) {}

  /** Học viên gửi yêu cầu hoàn tiền cho một đơn hàng đã thanh toán. */
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateRefundDto) {
    return this.refundsService.createRefundRequest(user.maNguoiDung, dto);
  }

  /** Học viên xem danh sách các yêu cầu hoàn tiền của mình. */
  @Get()
  findMyRefunds(
    @CurrentUser() user: AuthUser,
    @Query() query: QueryRefundDto,
  ) {
    return this.refundsService.findMyRefunds(user.maNguoiDung, query);
  }

  /** Học viên xem chi tiết một yêu cầu hoàn tiền của mình. */
  @Get(':id')
  findOne(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.refundsService.findOneForUser(
      user.maNguoiDung,
      String(user.vaiTro),
      id,
    );
  }
}

/**
 * Controller API quản lý & xét duyệt Hoàn tiền dành cho Admin (Thành viên 4, FR-35).
 */
@Controller('admin/refunds')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('Admin')
export class AdminRefundsController {
  constructor(private readonly refundsService: RefundsService) {}

  /** Admin xem toàn bộ danh sách yêu cầu hoàn tiền. */
  @Get()
  findAll(@Query() query: QueryRefundDto) {
    return this.refundsService.findAllAdmin(query);
  }

  /** Admin duyệt (CHAP_NHAN) hoặc từ chối (TU_CHOI) yêu cầu hoàn tiền. */
  @Patch(':id')
  process(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ProcessRefundDto,
  ) {
    return this.refundsService.processRefund(id, dto);
  }
}
