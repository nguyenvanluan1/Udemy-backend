import { Module } from '@nestjs/common';
import { InstructorEarningsController } from './earnings.controller';
import { EarningsService } from './earnings.service';

/** Module Doanh thu giảng viên (Thành viên 4). */
@Module({
  controllers: [InstructorEarningsController],
  providers: [EarningsService],
  exports: [EarningsService],
})
export class EarningsModule {}
