import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { db } from './db';

@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  readonly db = db;

  async onModuleInit() {
    const client = this.db as unknown as {
      $connect?: () => Promise<void>;
      close?: () => Promise<void>;
    };
    if (typeof client.$connect === 'function') {
      await client.$connect();
    }
    console.log('Prisma db ready for udemy_db');
  }

  async onModuleDestroy() {
    const client = this.db as unknown as {
      $disconnect?: () => Promise<void>;
      close?: () => Promise<void>;
    };
    if (typeof client.$disconnect === 'function') {
      await client.$disconnect();
    } else if (typeof client.close === 'function') {
      await client.close();
    }
  }
}
