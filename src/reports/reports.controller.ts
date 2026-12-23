import { Body, Controller, Get, Patch, Query, UseGuards } from '@nestjs/common';
import { CommissionService } from '../commission/commission.service';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { Roles } from '../common/auth/roles.decorator';
import { RolesGuard } from '../common/auth/roles.guard';
import { QueryRevenueReportDto, UpdateCommissionDto } from './dto/reports.dto';
import { ReportsService } from './reports.service';

/**
 * Controller API Báo cáo doanh thu & Cấu hình hoa hồng dành cho Admin (Thành viên 4, FR-37, FR-39).
 */
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('Admin')
export class AdminReportsController {
  constructor(
    private readonly reportsService: ReportsService,
    private readonly commissionService: CommissionService,
  ) {}

  /** Báo cáo doanh thu tổng hợp, theo thời gian, khóa học và giảng viên. */
  @Get('reports/revenue')
  getRevenueReport(@Query() query: QueryRevenueReportDto) {
    return this.reportsService.getRevenueReport(query);
  }

  /** Thống kê giao dịch thanh toán theo trạng thái và cổng thanh toán. */
  @Get('reports/transactions')
  getTransactionReport(@Query() query: QueryRevenueReportDto) {
    return this.reportsService.getTransactionReport(query);
  }

  /** Xem tỷ lệ hoa hồng nền tảng đang áp dụng. */
  @Get('settings/commission')
  getCommission() {
    return this.commissionService.getCommissionConfig();
  }
  // xem nguoi dung
  @Get('reports/users-summary')
  getUserSummary() {
    return this.reportsService.getUserSummary();
  }

  /** Cập nhật tỷ lệ hoa hồng nền tảng (%). */
  @Patch('settings/commission')
  updateCommission(@Body() dto: UpdateCommissionDto) {
    return this.commissionService.updateCommissionRate(dto.tyLeHoaHong);
  }
}
