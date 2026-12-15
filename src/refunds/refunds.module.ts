import { Module } from '@nestjs/common';
import {
  AdminRefundsController,
  RefundsController,
} from './refunds.controller';
import { RefundsService } from './refunds.service';

/** Module Hoàn tiền (Thành viên 4). */
@Module({
  controllers: [RefundsController, AdminRefundsController],
  providers: [RefundsService],
  exports: [RefundsService],
})
export class RefundsModule {}
