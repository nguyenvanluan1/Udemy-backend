import { Global, Module } from '@nestjs/common';
import { CommissionService } from './commission.service';

/** Module toàn cục quản lý tỷ lệ hoa hồng nền tảng (Thành viên 4). */
@Global()
@Module({
  providers: [CommissionService],
  exports: [CommissionService],
})
export class CommissionModule {}
