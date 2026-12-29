import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { R2Service } from './r2.service';
import { CertificatesService } from '../certificates/certificates.service';

@Injectable()
export class VodService {
  constructor(
    @InjectQueue('video-processing')
    private readonly videoQueue: Queue,
    private readonly prisma: PrismaService,
    private readonly r2Service: R2Service,
    private readonly certificatesService: CertificatesService,
  ) {}
  // Kiểm tra bài học có thuộc khóa học của giảng viên không
  private async getOwnedLesson(lessonId: number, userId: number) {
    const lesson = await this.prisma.db.orm.public.BaiHoc.where({
      maBaiHoc: lessonId,
    }).first();

    if (!lesson) {
      throw new NotFoundException('Không tìm thấy bài học');
    }

    const chapter = await this.prisma.db.orm.public.ChuongHoc.where({
      maChuongHoc: lesson.maChuongHoc,
    }).first();

    if (!chapter) {
      throw new NotFoundException('Không tìm thấy chương học');
    }

    const course = await this.prisma.db.orm.public.KhoaHoc.where({
      maKhoaHoc: chapter.maKhoaHoc,
    }).first();

    if (!course) {
      throw new NotFoundException('Không tìm thấy khóa học');
    }

    if (course.maGiangVien !== userId) {
      throw new ForbiddenException('Bạn không có quyền quản lý bài học này');
    }

    return lesson;
  }
  // Tạo URL upload và lưu đường dẫn video gốc vào database
  async createUploadUrl(lessonId: number, userId: number) {
    const lesson = await this.getOwnedLesson(lessonId, userId);

    if (lesson.loaiBaiHoc !== 'Video') {
      throw new BadRequestException('Bài học này không phải video');
    }

    const result = await this.r2Service.createUploadUrl(lessonId);

    await this.prisma.db.orm.public.BaiHoc.where({
      maBaiHoc: lessonId,
    }).update({
      khoaVideoGoc: result.rawKey,
      duongDanHLS: null,
      trangThaiVideo: null,
    });

    return {
      success: true,
      lessonId,
      uploadUrl: result.uploadUrl,
      rawKey: result.rawKey,
      method: result.method,
      contentType: result.contentType,
      expiresIn: result.expiresIn,
    };
  }
  // Kiểm tra file và đưa video vào hàng đợi xử lý
  async processVideo(lessonId: number, userId: number) {
    const lesson = await this.getOwnedLesson(lessonId, userId);

    if (lesson.loaiBaiHoc !== 'Video') {
      throw new BadRequestException('Bài học này không phải video');
    }

    if (!lesson.khoaVideoGoc) {
      throw new BadRequestException('Bài học chưa có đường dẫn video gốc');
    }

    const fileExists = await this.r2Service.checkFileExists(
      lesson.khoaVideoGoc,
    );

    if (!fileExists) {
      throw new BadRequestException('Video chưa được upload lên R2 thành công');
    }

    const job = await this.videoQueue.add('process-video', {
      lessonId,
    });

    return {
      success: true,
      message: 'Video đã được đưa vào hàng đợi xử lý',
      jobId: job.id,
      lessonId,
    };
  }

  // Kiểm tra quyền và lấy thông tin phát video
  async getPlaybackInfo(lessonId: number, userId: number) {
    const lesson = await this.prisma.db.orm.public.BaiHoc.where({
      maBaiHoc: lessonId,
    }).first();

    if (!lesson) {
      throw new NotFoundException('Không tìm thấy bài học');
    }

    if (lesson.loaiBaiHoc !== 'Video') {
      throw new BadRequestException('Bài học này không phải video');
    }

    const chapter = await this.prisma.db.orm.public.ChuongHoc.where({
      maChuongHoc: lesson.maChuongHoc,
    }).first();

    if (!chapter) {
      throw new NotFoundException('Không tìm thấy chương học');
    }

    const course = await this.prisma.db.orm.public.KhoaHoc.where({
      maKhoaHoc: chapter.maKhoaHoc,
    }).first();

    if (!course) {
      throw new NotFoundException('Không tìm thấy khóa học');
    }

    // Kiểm tra người xem có phải giảng viên sở hữu khóa học không
    const isOwner = course.maGiangVien === userId;

    // Giảng viên sở hữu khóa học và bài học xem thử không cần đăng ký
    if (!isOwner && !lesson.laBaiHocXemThu) {
      const activeRegistration =
        await this.prisma.db.orm.public.DangKyKhoaHoc.where({
          maNguoiDung: userId,
          maKhoaHoc: chapter.maKhoaHoc,
          trangThai: 'DangHoc',
        }).first();

      const completedRegistration = activeRegistration
        ? null
        : await this.prisma.db.orm.public.DangKyKhoaHoc.where({
            maNguoiDung: userId,
            maKhoaHoc: chapter.maKhoaHoc,
            trangThai: 'HoanThanh',
          }).first();

      if (!activeRegistration && !completedRegistration) {
        throw new ForbiddenException('Bạn chưa đăng ký khóa học này');
      }
    }

    if (lesson.trangThaiVideo !== 'READY' || !lesson.duongDanHLS) {
      throw new BadRequestException('Video chưa sẵn sàng');
    }

    // Không lấy tiến độ học viên khi giảng viên xem trước
    const progress = isOwner
      ? null
      : await this.prisma.db.orm.public.TienDoBaiHoc.where({
          maNguoiDung: userId,
          maBaiHoc: lessonId,
        }).first();

    return {
      success: true,
      lessonId: lesson.maBaiHoc,
      lessonName: lesson.tenBaiHoc,
      duration: lesson.thoiLuongGiay,
      videoStatus: lesson.trangThaiVideo,
      isOwner,
      playbackUrl: `/vod/lessons/${lessonId}/hls/master.m3u8`,
      progress: {
        lastPositionSec: progress?.viTriXemCuoi ?? 0,
        percentWatched: progress?.phanTramDaXem ?? 0,
        completed: progress?.daHoanThanh ?? false,
      },
    };
  }

  // Đọc playlist hoặc segment HLS trực tiếp từ R2
  async getHlsFile(lessonId: number, userId: number, fileName: string) {
    // Kiểm tra JWT, quyền đăng ký và trạng thái video
    await this.getPlaybackInfo(lessonId, userId);

    // Chỉ cho phép các file HLS hợp lệ
    const isPlaylist = /^(master|variant_[0-2])\.m3u8$/.test(fileName);
    const isSegment = /^segment_[0-2]_\d+\.ts$/.test(fileName);

    if (!isPlaylist && !isSegment) {
      throw new BadRequestException('Tên file HLS không hợp lệ');
    }

    const lesson = await this.prisma.db.orm.public.BaiHoc.where({
      maBaiHoc: lessonId,
    }).first();

    if (!lesson || !lesson.duongDanHLS) {
      throw new NotFoundException('Không tìm thấy đường dẫn HLS');
    }

    const hlsPrefix = lesson.duongDanHLS.substring(
      0,
      lesson.duongDanHLS.lastIndexOf('/'),
    );

    const fileKey = `${hlsPrefix}/${fileName}`;

    // Đọc segment dạng nhị phân từ R2
    if (isSegment) {
      const content = await this.r2Service.getFileBuffer(fileKey);

      return {
        type: 'segment' as const,
        content,
      };
    }

    // Đọc nội dung playlist từ R2
    const originalContent = await this.r2Service.getFileText(fileKey);

    // Thay đường dẫn playlist/segment thành API backend
    const rewrittenContent = originalContent
      .split(/\r?\n/)
      .map((line) => {
        const trimmedLine = line.trim();

        if (!trimmedLine || trimmedLine.startsWith('#')) {
          return line;
        }

        const reference = trimmedLine.split('?')[0];

        if (!/^(variant_[0-2]\.m3u8|segment_[0-2]_\d+\.ts)$/.test(reference)) {
          throw new BadRequestException(
            'Playlist chứa đường dẫn file không hợp lệ',
          );
        }

        return `/vod/lessons/${lessonId}/hls/${reference}`;
      })
      .join('\n');

    return {
      type: 'playlist' as const,
      content: rewrittenContent,
    };
  }

  // Lưu tiến độ xem video
  async updateProgress(
    lessonId: number,
    userId: number,
    currentTime: number,
    clientDuration: number,
  ) {
    // Kiểm tra quyền xem bài học
    const playback = await this.getPlaybackInfo(lessonId, userId);

    // Giảng viên xem trước không lưu tiến độ học viên
    if (playback.isOwner) {
      return {
        success: true,
        skipped: true,
        message: 'Giảng viên xem trước không lưu tiến độ học viên',
        lessonId,
      };
    }

    // Ưu tiên thời lượng thực tế trong database
    const duration = Number(playback.duration || clientDuration);

    if (duration <= 0) {
      throw new BadRequestException('Thời lượng video không hợp lệ');
    }

    // Không cho thời gian xem vượt quá thời lượng video
    const safeCurrentTime = Math.min(currentTime, duration);

    const percentWatched = Math.min(
      100,
      Math.round((safeCurrentTime / duration) * 100),
    );

    // Lấy tiến độ hiện tại của học viên.
    const existingProgress = await this.prisma.db.orm.public.TienDoBaiHoc.where(
      {
        maNguoiDung: userId,
        maBaiHoc: lessonId,
      },
    ).first();

    // Khi đã hoàn thành thì giữ trạng thái hoàn thành,
    // không cho những lần cập nhật sau làm mất trạng thái này.
    const completed =
      existingProgress?.daHoanThanh === true || percentWatched >= 90;

    const now = new Date();

    const progressData = {
      viTriXemCuoi: Math.floor(safeCurrentTime),
      phanTramDaXem: percentWatched,
      daHoanThanh: completed,
      ngayHoanThanh: completed
        ? (existingProgress?.ngayHoanThanh ?? now)
        : null,
    };

    if (existingProgress) {
      await this.prisma.db.orm.public.TienDoBaiHoc.where({
        maNguoiDung: userId,
        maBaiHoc: lessonId,
      }).update(progressData);
    } else {
      await this.prisma.db.orm.public.TienDoBaiHoc.create({
        maNguoiDung: userId,
        maBaiHoc: lessonId,
        ...progressData,
      });
    }

    // Nếu video đã hoàn thành, kiểm tra điều kiện cấp chứng chỉ.
    let certificate = null;

    if (completed) {
      const lesson = await this.prisma.db.orm.public.BaiHoc.where({
        maBaiHoc: lessonId,
      }).first();

      if (!lesson) {
        throw new NotFoundException('Không tìm thấy bài học');
      }

      const chapter = await this.prisma.db.orm.public.ChuongHoc.where({
        maChuongHoc: lesson.maChuongHoc,
      }).first();

      if (!chapter) {
        throw new NotFoundException('Không tìm thấy chương học');
      }

      certificate = await this.certificatesService.issueIfEligible(
        userId,
        chapter.maKhoaHoc,
      );
    }

    return {
      success: true,
      lessonId,
      lastPositionSec: progressData.viTriXemCuoi,
      watchedPercent: progressData.phanTramDaXem,
      isCompleted: progressData.daHoanThanh,
      certificate,
    };
  }
}
