import { Module } from '@nestjs/common';
import { AdminReportsController } from './reports.controller';
import { ReportsService } from './reports.service';

/** Module Báo cáo Admin & Cấu hình hoa hồng (Thành viên 4). */
@Module({
  controllers: [AdminReportsController],
  providers: [ReportsService],
  exports: [ReportsService],
})
export class ReportsModule {}
