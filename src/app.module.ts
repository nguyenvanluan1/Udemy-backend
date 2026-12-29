import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { BullModule } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';
import { VodModule } from './vod/vod.module';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { AuthCommonModule } from './common/auth/auth-common.module';
import { CommissionModule } from './commission/commission.module';

import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { CategoriesModule } from './categories/categories.module';
import { CartModule } from './cart/cart.module';
import { CouponsModule } from './coupons/coupons.module';
import { OrdersModule } from './orders/orders.module';
import { PaymentsModule } from './payments/payments.module';
import { RefundsModule } from './refunds/refunds.module';
import { EarningsModule } from './earnings/earnings.module';
import { ReportsModule } from './reports/reports.module';
import { CoursesModule } from './courses/courses.module';
import { SectionsModule } from './sections/sections.module';
import { LessonsModule } from './lessons/lessons.module';
import { ReviewsModule } from './reviews/reviews.module';
import { CertificatesModule } from './certificates/certificates.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),

    BullModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        connection: {
          host: configService.get<string>('REDIS_HOST'),
          port: Number(configService.get<string>('REDIS_PORT')),
          username: configService.get<string>('REDIS_USERNAME'),
          password: configService.get<string>('REDIS_PASSWORD'),
        },
      }),
    }),

    PrismaModule,
    AuthCommonModule,
    CommissionModule,
    AuthModule,
    UsersModule,
    CategoriesModule,
    CouponsModule,
    CartModule,
    OrdersModule,
    PaymentsModule,
    RefundsModule,
    EarningsModule,
    ReportsModule,
    
    CoursesModule,
    SectionsModule,
    LessonsModule,
    ReviewsModule,
    CertificatesModule,
    VodModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
