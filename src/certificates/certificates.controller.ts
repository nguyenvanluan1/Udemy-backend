import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Request,
  UseGuards,
} from '@nestjs/common';

import { CertificatesService } from './certificates.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

interface AuthenticatedRequest {
  user: {
    maNguoiDung: number;
  };
}

@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class CertificatesController {
  constructor(private readonly certificatesService: CertificatesService) {}

  // GET /certificates/my
  // Lấy danh sách chứng chỉ của học viên đang đăng nhập.
  @Get('certificates/my')
  @Roles('HocVien')
  getMyCertificates(@Request() req: AuthenticatedRequest) {
    return this.certificatesService.getMyCertificates(req.user.maNguoiDung);
  }

  // GET /courses/:id/certificate
  // Lấy chứng chỉ của học viên theo khóa học.
  @Get('courses/:id/certificate')
  @Roles('HocVien')
  getCourseCertificate(
    @Param('id', ParseIntPipe) courseId: number,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.certificatesService.getCourseCertificate(
      req.user.maNguoiDung,
      courseId,
    );
  }
}
