import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../common/auth/current-user.decorator';
import type { AuthUser } from '../common/auth/auth.types';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { Roles } from '../common/auth/roles.decorator';
import { RolesGuard } from '../common/auth/roles.guard';
import { QueryEarningsDto } from './dto/query-earnings.dto';
import { EarningsService } from './earnings.service';

@Controller('instructor/earnings')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('Instructor', 'Admin')
export class InstructorEarningsController {
  constructor(private readonly earningsService: EarningsService) {}

  @Get()
  getEarnings(
    @CurrentUser() user: AuthUser,
    @Query() query: QueryEarningsDto,
  ) {
    const targetInstructorId =
      user.vaiTro === 'Admin' && query.maGiangVien
        ? query.maGiangVien
        : user.maNguoiDung;
    return this.earningsService.getInstructorEarnings(
      targetInstructorId,
      query,
    );
  }
}
