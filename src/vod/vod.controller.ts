import {
  Controller,
  Post,
  Param,
  ParseIntPipe,
  Get,
  UseGuards,
  Req,
  Res,
  Body,
} from '@nestjs/common';

import type { Response } from 'express';

import { VodService } from './vod.service';
import { R2Service } from './r2.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { UpdateProgressDto } from './dto/update-progress.dto';

@Controller('vod')
export class VodController {
  constructor(
    private readonly vodService: VodService,
    private readonly r2Service: R2Service,
  ) {}

  // Kiểm tra kết nối R2
  @Get('test-r2')
  async testR2() {
    return this.r2Service.testConnection();
  }

  // Lấy thông tin phát video
  @Get('lessons/:lessonId/playback')
  @UseGuards(JwtAuthGuard)
  async getPlaybackInfo(
    @Param('lessonId', ParseIntPipe) lessonId: number,
    @Req() req: any,
  ) {
    return this.vodService.getPlaybackInfo(lessonId, req.user.maNguoiDung);
  }

  // Lấy playlist HLS hoặc trả segment trực tiếp từ backend
  @Get('lessons/:lessonId/hls/:fileName')
  @UseGuards(JwtAuthGuard)
  async getHlsFile(
    @Param('lessonId', ParseIntPipe) lessonId: number,
    @Param('fileName') fileName: string,
    @Req() req: any,
    @Res() res: Response,
  ) {
    const result = await this.vodService.getHlsFile(
      lessonId,
      req.user.maNguoiDung,
      fileName,
    );

    res.setHeader('Cache-Control', 'private, no-store');

    if (result.type === 'segment') {
      res.setHeader('Content-Type', 'video/mp2t');
      res.setHeader('Content-Length', result.content.length);

      return res.send(result.content);
    }

    res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');

    return res.send(result.content);
  }

  // Tạo URL upload video - chỉ Giảng viên sở hữu khóa học
  @Post('lessons/:lessonId/upload-url')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('GiangVien')
  async createUploadUrl(
    @Param('lessonId', ParseIntPipe) lessonId: number,
    @Req() req: any,
  ) {
    return this.vodService.createUploadUrl(lessonId, req.user.maNguoiDung);
  }

  // Đưa video vào hàng đợi xử lý - chỉ Giảng viên/Admin
  @Post('lessons/:lessonId/process')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('GiangVien')
  async processVideo(
    @Param('lessonId', ParseIntPipe) lessonId: number,
    @Req() req: any,
  ) {
    return this.vodService.processVideo(lessonId, req.user.maNguoiDung);
  }

  // Lưu tiến độ xem video
  @Post('lessons/:lessonId/progress')
  @UseGuards(JwtAuthGuard)
  async updateProgress(
    @Param('lessonId', ParseIntPipe) lessonId: number,
    @Body() dto: UpdateProgressDto,
    @Req() req: any,
  ) {
    return this.vodService.updateProgress(
      lessonId,
      req.user.maNguoiDung,
      dto.currentTime,
      dto.duration,
    );
  }
}
