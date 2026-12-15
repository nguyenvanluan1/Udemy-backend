import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';
import { R2Service } from '../r2.service';
import { spawn } from 'child_process';
import { randomUUID } from 'crypto';
import { tmpdir } from 'os';
import { join, extname } from 'path';
import { mkdir, readdir, rm } from 'fs/promises';

@Processor('video-processing')
export class VideoProcessor extends WorkerHost {
  constructor(
    private readonly prisma: PrismaService,
    private readonly r2Service: R2Service,
  ) {
    super();
  }

  async process(job: Job<{ lessonId: number }>): Promise<any> {
    const { lessonId } = job.data;

    const lesson = await this.prisma.db.orm.public.BaiHoc.where({
      maBaiHoc: lessonId,
    }).first();

    if (!lesson) {
      throw new Error(`Không tìm thấy bài học ${lessonId}`);
    }

    if (!lesson.khoaVideoGoc) {
      throw new Error(`Bài học ${lessonId} chưa có video gốc trên R2`);
    }

    const rawKey = lesson.khoaVideoGoc;
    const hlsPrefix = `videos/hls/${lessonId}`;
    const tempDir = join(tmpdir(), 'udemy-vod', `${lessonId}-${randomUUID()}`);
    const inputPath = join(tempDir, 'input.mp4');
    const outputDir = join(tempDir, 'output');

    try {
      await this.prisma.db.orm.public.BaiHoc.where({
        maBaiHoc: lessonId,
      }).update({
        trangThaiVideo: 'PROCESSING',
      });

      await mkdir(outputDir, { recursive: true });

      console.log(`Đang tải video bài học ${lessonId} từ R2...`);

      await this.r2Service.downloadFile(rawKey, inputPath);

      console.log(`Bắt đầu FFmpeg cho bài học ${lessonId}...`);

      await this.runFFmpeg(inputPath, outputDir);

      const files = await readdir(outputDir);

      for (const file of files) {
        const localPath = join(outputDir, file);
        const extension = extname(file).toLowerCase();

        const contentType =
          extension === '.m3u8'
            ? 'application/vnd.apple.mpegurl'
            : extension === '.ts'
              ? 'video/mp2t'
              : 'application/octet-stream';

        await this.r2Service.uploadFile(
          localPath,
          `${hlsPrefix}/${file}`,
          contentType,
        );

        console.log(`Đã upload: ${hlsPrefix}/${file}`);
      }

      await this.prisma.db.orm.public.BaiHoc.where({
        maBaiHoc: lessonId,
      }).update({
        duongDanHLS: `${hlsPrefix}/master.m3u8`,
        trangThaiVideo: 'READY',
      });

      console.log(`Xử lý video bài học ${lessonId} thành công`);

      return {
        success: true,
        lessonId,
        hlsPath: `${hlsPrefix}/master.m3u8`,
      };
    } catch (error) {
      await this.prisma.db.orm.public.BaiHoc.where({
        maBaiHoc: lessonId,
      }).update({
        trangThaiVideo: 'FAILED',
      });

      console.error(`Lỗi xử lý video bài học ${lessonId}:`, error);

      throw error;
    } finally {
      await rm(tempDir, {
        recursive: true,
        force: true,
      });
    }
  }

  private runFFmpeg(inputPath: string, outputDir: string): Promise<void> {
    const filter = [
      '[0:v]split=3[v1][v2][v3]',
      '[v1]scale=854:480:force_original_aspect_ratio=decrease,pad=854:480:(ow-iw)/2:(oh-ih)/2[v480]',
      '[v2]scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2[v720]',
      '[v3]scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2[v1080]',
    ].join(';');

    const args = [
      '-y',
      '-i',
      inputPath,
      '-filter_complex',
      filter,

      '-map',
      '[v480]',
      '-map',
      '0:a:0',
      '-map',
      '[v720]',
      '-map',
      '0:a:0',
      '-map',
      '[v1080]',
      '-map',
      '0:a:0',

      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '23',

      '-c:a',
      'aac',
      '-ac',
      '2',
      '-b:a',
      '128k',

      '-g',
      '144',
      '-keyint_min',
      '144',
      '-sc_threshold',
      '0',

      '-f',
      'hls',
      '-hls_time',
      '6',
      '-hls_playlist_type',
      'vod',
      '-hls_flags',
      'independent_segments',

      '-hls_segment_filename',
      join(outputDir, 'segment_%v_%03d.ts'),

      '-master_pl_name',
      'master.m3u8',
      '-var_stream_map',
      'v:0,a:0 v:1,a:1 v:2,a:2',

      join(outputDir, 'variant_%v.m3u8'),
    ];

    return new Promise((resolve, reject) => {
      const ffmpegPath = process.env.FFMPEG_PATH || 'ffmpeg';

      const ffmpeg = spawn(ffmpegPath, args, {
        windowsHide: true,
      });

      let errorOutput = '';

      ffmpeg.stderr.on('data', (data: Buffer) => {
        errorOutput += data.toString();

        if (errorOutput.length > 10000) {
          errorOutput = errorOutput.slice(-10000);
        }
      });

      ffmpeg.on('error', (error) => {
        reject(new Error(`Không thể chạy FFmpeg: ${error.message}`));
      });

      ffmpeg.on('close', (code) => {
        if (code === 0) {
          resolve();
        } else {
          reject(
            new Error(`FFmpeg thất bại (exit code ${code}): ${errorOutput}`),
          );
        }
      });
    });
  }
}
