import { BadRequestException, ConflictException } from '@nestjs/common';
import { CouponsService } from '../coupons/coupons.service';
import type { PrismaService } from '../prisma/prisma.service';
import { CartService } from './cart.service';

describe('CartService', () => {
  function createCartMocks(options?: {
    courseStatus?: string;
    owned?: boolean;
    alreadyInCart?: boolean;
  }) {
    const course = {
      maKhoaHoc: 10,
      tenKhoaHoc: 'React + Next.js',
      duongDan: 'react-nextjs',
      moTaNgan: 'Short',
      anhBia: null,
      trinhDo: 'CoBan',
      trangThai: options?.courseStatus ?? 'DaDuyet',
      giaGoc: '400000.00',
      giaKhuyenMai: '250000.00',
    };

    const orm = {
      public: {
        KhoaHoc: {
          first: async () => course,
        },
        DangKyKhoaHoc: {
          where: () => ({
            first: async () =>
              options?.owned ? { maDangKy: 1, trangThai: 'DangHoc' } : null,
          }),
        },
        ChiTietGioHang: {
          where: () => ({
            first: async () =>
              options?.alreadyInCart ? { maChiTietGioHang: 9 } : null,
            include: () => ({
              orderBy: () => ({
                all: async () => [
                  {
                    maChiTietGioHang: 9,
                    maKhoaHoc: 10,
                    ngayThem: new Date(),
                    khoaHoc: { ...course, giangVien: null, danhMuc: null },
                  },
                ],
              }),
            }),
          }),
          create: async () => ({ maChiTietGioHang: 9 }),
        },
      },
    };

    const prismaMock = { db: { orm } } as unknown as PrismaService;
    const couponsService = new CouponsService(prismaMock);
    return new CartService(prismaMock, couponsService);
  }

  it('adds published course and returns updated cart totals', async () => {
    const service = createCartMocks();
    const res = await service.addItem(5, 10);

    expect(res.soLuong).toBe(1);
    expect(res.tongTienGoc).toBe(400000);
    expect(res.tongTienTamTinh).toBe(250000);
    expect(res.giamGiaKhoaHoc).toBe(150000);
  });

  it('rejects adding unpublished course', async () => {
    const service = createCartMocks({ courseStatus: 'BanNhap' });
    await expect(service.addItem(5, 10)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('rejects adding already owned course or duplicate cart item', async () => {
    const ownedService = createCartMocks({ owned: true });
    await expect(ownedService.addItem(5, 10)).rejects.toBeInstanceOf(
      ConflictException,
    );

    const dupService = createCartMocks({ alreadyInCart: true });
    await expect(dupService.addItem(5, 10)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });
});
