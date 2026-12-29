import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';

import { VodController } from './vod.controller';
import { VodService } from './vod.service';
import { R2Service } from './r2.service';
import { VideoProcessor } from './processors/video.processor';

import { PrismaModule } from '../prisma/prisma.module';
import { CertificatesModule } from '../certificates/certificates.module';

@Module({
  imports: [
    PrismaModule,
    CertificatesModule,
    BullModule.registerQueue({
      name: 'video-processing',
    }),
  ],
  controllers: [VodController],
  providers: [VodService, R2Service, VideoProcessor],
  exports: [R2Service],
})
export class VodModule {}
