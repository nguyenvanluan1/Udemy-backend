import { ConflictException } from '@nestjs/common';
import { CommissionService } from '../commission/commission.service';
import { CouponsService } from '../coupons/coupons.service';
import type { PrismaService } from '../prisma/prisma.service';
import { OrdersService } from './orders.service';

describe('OrdersService', () => {
  function createOrdersMocks(options?: {
    ownedEnrollment?: boolean;
    coursePrice?: string;
    promoPrice?: string | null;
  }) {
    const courses = [
      {
        maKhoaHoc: 1,
        maGiangVien: 9,
        tenKhoaHoc: 'NestJS Masterclass',
        giaGoc: options?.coursePrice ?? '500000.00',
        giaKhuyenMai:
          options?.promoPrice !== undefined ? options.promoPrice : '300000.00',
        trangThai: 'DaDuyet',
      },
    ];

    const createdOrders: any[] = [];
    const createdDetails: any[] = [];
    const createdEnrollments: any[] = [];

    const orm = {
      public: {
        ChiTietGioHang: {
          where: () => ({
            all: async () => [{ maKhoaHoc: 1 }],
            where: () => ({ deleteAndCount: async () => 1 }),
          }),
        },
        KhoaHoc: {
          where: () => ({
            all: async () => courses,
          }),
        },
        DangKyKhoaHoc: {
          where: () => ({
            where: () => ({
              all: async () =>
                options?.ownedEnrollment
                  ? [{ maDangKy: 1, maKhoaHoc: 1, trangThai: 'DangHoc' }]
                  : [],
            }),
          }),
          create: async (data: any) => {
            createdEnrollments.push(data);
            return data;
          },
        },
        DonHang: {
          create: async (data: any) => {
            const row = { maDonHang: 100, ngayTao: new Date(), ...data };
            createdOrders.push(row);
            return row;
          },
        },
        ChiTietDonHang: {
          createAll: async (rows: any[]) => {
            const saved = rows.map((r, i) => ({
              maChiTietDonHang: 200 + i,
              ...r,
            }));
            createdDetails.push(...saved);
            return saved;
          },
        },
        ThuNhapGiangVien: {
          create: async (data: any) => data,
        },
      },
    };

    const prismaMock = {
      db: {
        orm,
        transaction: async (fn: (tx: { orm: typeof orm }) => Promise<unknown>) =>
          fn({ orm }),
      },
    } as unknown as PrismaService;

    const couponsService = new CouponsService(prismaMock);
    const commissionService = new CommissionService();
    const service = new OrdersService(
      prismaMock,
      couponsService,
      commissionService,
    );

    return { service, createdOrders, createdDetails, createdEnrollments };
  }

  it('creates order with authoritative DB price and clears cart', async () => {
    const { service, createdOrders, createdDetails } = createOrdersMocks();
    const res = await service.createOrder(5, {});

    expect(createdOrders[0].tongTienGoc).toBe('300000.00');
    expect(createdOrders[0].tongThanhToan).toBe('300000.00');
    expect(createdOrders[0].trangThai).toBe('ChoThanhToan');
    expect(createdDetails[0].tenKhoaHocTaiThoiDiemMua).toBe(
      'NestJS Masterclass',
    );
    expect(res.tongThanhToan).toBe(300000);
  });

  it('rejects creating order for already owned course', async () => {
    const { service } = createOrdersMocks({ ownedEnrollment: true });
    await expect(service.createOrder(5, {})).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('auto-completes free 0 VND order and creates enrollment immediately', async () => {
    const { service, createdOrders, createdEnrollments } = createOrdersMocks({
      coursePrice: '0.00',
      promoPrice: null,
    });
    const res = await service.createOrder(5, {});

    expect(createdOrders[0].trangThai).toBe('DaThanhToan');
    expect(createdEnrollments).toEqual([
      { maNguoiDung: 5, maKhoaHoc: 1, trangThai: 'DangHoc' },
    ]);
    expect(res.trangThai).toBe('DaThanhToan');
  });
});
