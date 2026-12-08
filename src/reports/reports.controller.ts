import { Body, Controller, Get, Patch, Query, UseGuards } from '@nestjs/common';
import { CommissionService } from '../commission/commission.service';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { Roles } from '../common/auth/roles.decorator';
import { RolesGuard } from '../common/auth/roles.guard';
import {
  QueryRevenueReportDto,
  UpdateCommissionDto,
} from './dto/reports.dto';
import { ReportsService } from './reports.service';

@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('Admin')
export class AdminReportsController {
  constructor(
    private readonly reportsService: ReportsService,
    private readonly commissionService: CommissionService,
  ) {}

  @Get('reports/revenue')
  getRevenueReport(@Query() query: QueryRevenueReportDto) {
    return this.reportsService.getRevenueReport(query);
  }

  @Get('reports/transactions')
  getTransactionReport(@Query() query: QueryRevenueReportDto) {
    return this.reportsService.getTransactionReport(query);
  }

  @Get('settings/commission')
  getCommission() {
    return this.commissionService.getCommissionConfig();
  }

  @Patch('settings/commission')
  updateCommission(@Body() dto: UpdateCommissionDto) {
    return this.commissionService.updateCommissionRate(dto.tyLeHoaHong);
  }
}
