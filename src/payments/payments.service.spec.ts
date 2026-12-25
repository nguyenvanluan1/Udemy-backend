import { CommissionService } from '../commission/commission.service';
import type { PrismaService } from '../prisma/prisma.service';
import { PaymentsService } from './payments.service';

describe('PaymentsService (VNPay)', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      VNPAY_TMN_CODE: 'HF7HALLP',
      VNPAY_HASH_SECRET: 'HNQKCCVJCDEGEEDIQZXXYXVQSQQDXCJG',
      VNPAY_URL: 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html',
      VNPAY_RETURN_URL: 'http://localhost:3001/payments/vnpay/return',
    };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  function createServiceWithMocks(overrides?: {
    order?: any;
    payment?: any;
    details?: any[];
    existingEnrollment?: any;
    existingIncome?: any;
  }) {
    const order = overrides?.order ?? {
      maDonHang: 10,
      maNguoiDung: 5,
      maDonHangCode: 'EDU20261211ABC',
      tongTienGoc: '500000.00',
      soTienGiam: '0.00',
      tongThanhToan: '500000.00',
      trangThai: 'ChoThanhToan',
    };

    const payment = overrides?.payment ?? {
      maThanhToan: 77,
      maDonHang: 10,
      congThanhToan: 'VNPAY',
      maGiaoDich: 'EDU123456',
      maThamChieuNhaCungCap: null,
      soTien: '500000.00',
      donViTienTe: 'VND',
      trangThai: 'ChoXuLy',
    };

    const details = overrides?.details ?? [
      {
        maChiTietDonHang: 101,
        maDonHang: 10,
        maKhoaHoc: 20,
        maGiangVien: 3,
        thanhTien: '500000.00',
      },
    ];

    const paymentUpdates: any[] = [];
    const orderUpdates: any[] = [];
    const enrollmentCreates: any[] = [];
    const enrollmentUpdates: any[] = [];
    const incomeCreates: any[] = [];
    const cartDeletes: number[] = [];

    const makeOrm = () => ({
      public: {
        DonHang: {
          first: async () => order,
          where: () => ({
            first: async () => order,
            forUpdate: () => ({ first: async () => order }),
            update: async (data: any) => {
              orderUpdates.push(data);
              Object.assign(order, data);
              return { ...order };
            },
          }),
        },
        ThanhToan: {
          create: async (data: any) => ({
            maThanhToan: 88,
            ...data,
          }),
          where: () => ({
            first: async () => payment,
            forUpdate: () => ({ first: async () => payment }),
            include: () => ({
              first: async () => ({ ...payment, donHang: order }),
            }),
            update: async (data: any) => {
              paymentUpdates.push(data);
              Object.assign(payment, data);
              return { ...payment };
            },
            updateAndCount: async () => 1,
          }),
        },
        ChiTietDonHang: {
          where: () => ({
            all: async () => details,
          }),
        },
        DangKyKhoaHoc: {
          where: () => ({
            forUpdate: () => ({
              first: async () => overrides?.existingEnrollment ?? null,
            }),
            update: async (data: any) => {
              enrollmentUpdates.push(data);
              return data;
            },
          }),
          create: async (data: any) => {
            enrollmentCreates.push(data);
            return data;
          },
        },
        ThuNhapGiangVien: {
          where: () => ({
            first: async () => overrides?.existingIncome ?? null,
          }),
          create: async (data: any) => {
            incomeCreates.push(data);
            return data;
          },
        },
        ChiTietGioHang: {
          where: () => ({
            where: () => ({
              deleteAndCount: async () => {
                cartDeletes.push(1);
                return 1;
              },
            }),
          }),
        },
      },
    });

    const orm = makeOrm();
    const prismaMock = {
      db: {
        orm,
        transaction: async (fn: (tx: { orm: typeof orm }) => Promise<unknown>) =>
          fn({ orm }),
      },
    } as unknown as PrismaService;

    const commissionService = new CommissionService();
    const service = new PaymentsService(prismaMock, commissionService);

    return {
      service,
      paymentUpdates,
      orderUpdates,
      enrollmentCreates,
      enrollmentUpdates,
      incomeCreates,
      cartDeletes,
    };
  }

  it('creates a validly signed VNPay payment URL', async () => {
    const { service } = createServiceWithMocks();
    const result = await service.createVnpayPayment(
      5,
      { maDonHangCode: 'EDU20261211ABC' },
      '127.0.0.1',
    );

    expect(result.paymentUrl).toContain(
      'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?',
    );
    expect(result.urlThanhToan).toBe(result.paymentUrl);
    expect(result.soTien).toBe(500000);

    const parsedUrl = new URL(result.paymentUrl);
    const queryObj: Record<string, string> = {};
    parsedUrl.searchParams.forEach((v, k) => {
      queryObj[k] = v;
    });

    expect(service.verifySignature(queryObj)).toBe(true);
  });

  it('rejects IPN with invalid signature (RspCode 97)', async () => {
    const { service, enrollmentCreates } = createServiceWithMocks();
    const res = await service.handleVnpayIpn({
      vnp_TxnRef: 'EDU123456',
      vnp_Amount: '50000000',
      vnp_ResponseCode: '00',
      vnp_TransactionStatus: '00',
      vnp_SecureHash: 'deadbeef',
    });

    expect(res).toEqual({ RspCode: '97', Message: 'Invalid signature' });
    expect(enrollmentCreates).toHaveLength(0);
  });

  it('rejects IPN with mismatched amount (RspCode 04)', async () => {
    const { service, enrollmentCreates } = createServiceWithMocks();
    const params = {
      vnp_TxnRef: 'EDU123456',
      vnp_Amount: '10000000',
      vnp_ResponseCode: '00',
      vnp_TransactionStatus: '00',
      vnp_TransactionNo: '999999',
    };
    const vnp_SecureHash = service.signVnpayParams(
      params,
      process.env['VNPAY_HASH_SECRET']!,
    );

    const res = await service.handleVnpayIpn({ ...params, vnp_SecureHash });
    expect(res).toEqual({ RspCode: '04', Message: 'Invalid amount' });
    expect(enrollmentCreates).toHaveLength(0);
  });

  it('confirms valid IPN, activates enrollment, and records instructor earnings', async () => {
    const {
      service,
      paymentUpdates,
      orderUpdates,
      enrollmentCreates,
      incomeCreates,
    } = createServiceWithMocks();

    const params = {
      vnp_TxnRef: 'EDU123456',
      vnp_Amount: '50000000',
      vnp_ResponseCode: '00',
      vnp_TransactionStatus: '00',
      vnp_TransactionNo: '14567890',
    };
    const vnp_SecureHash = service.signVnpayParams(
      params,
      process.env['VNPAY_HASH_SECRET']!,
    );

    const res = await service.handleVnpayIpn({ ...params, vnp_SecureHash });

    expect(res).toEqual({ RspCode: '00', Message: 'Confirm Success' });
    expect(paymentUpdates[0]).toMatchObject({
      trangThai: 'ThanhCong',
      maThamChieuNhaCungCap: '14567890',
    });
    expect(orderUpdates[0]).toMatchObject({ trangThai: 'DaThanhToan' });
    expect(enrollmentCreates).toEqual([
      { maNguoiDung: 5, maKhoaHoc: 20, trangThai: 'DangHoc' },
    ]);
    expect(incomeCreates).toHaveLength(1);
    expect(incomeCreates[0]).toMatchObject({
      maChiTietDonHang: 101,
      maGiangVien: 3,
      doanhThuGoc: '500000.00',
      trangThai: 'DaGhiNhan',
    });
  });

  it('is idempotent when IPN is called again on already processed payment (RspCode 02)', async () => {
    const { service, enrollmentCreates } = createServiceWithMocks({
      payment: {
        maThanhToan: 77,
        maDonHang: 10,
        congThanhToan: 'VNPAY',
        maGiaoDich: 'EDU123456',
        soTien: '500000.00',
        trangThai: 'ThanhCong',
      },
    });

    const params = {
      vnp_TxnRef: 'EDU123456',
      vnp_Amount: '50000000',
      vnp_ResponseCode: '00',
      vnp_TransactionStatus: '00',
      vnp_TransactionNo: '14567890',
    };
    const vnp_SecureHash = service.signVnpayParams(
      params,
      process.env['VNPAY_HASH_SECRET']!,
    );

    const res = await service.handleVnpayIpn({ ...params, vnp_SecureHash });
    expect(res).toEqual({ RspCode: '02', Message: 'Order already confirmed' });
    expect(enrollmentCreates).toHaveLength(0);
  });

  it('marks payment cancelled/failed without granting enrollment when VNPay fails', async () => {
    const { service, paymentUpdates, orderUpdates, enrollmentCreates, cartDeletes } =
      createServiceWithMocks();

    const params = {
      vnp_TxnRef: 'EDU123456',
      vnp_Amount: '50000000',
      vnp_ResponseCode: '24',
      vnp_TransactionStatus: '02',
      vnp_TransactionNo: '0',
    };
    const vnp_SecureHash = service.signVnpayParams(
      params,
      process.env['VNPAY_HASH_SECRET']!,
    );

    const res = await service.handleVnpayIpn({ ...params, vnp_SecureHash });
    expect(res).toEqual({ RspCode: '00', Message: 'Confirm Success' });
    expect(paymentUpdates[0]).toMatchObject({ trangThai: 'DaHuy' });
    expect(orderUpdates).toHaveLength(0);
    expect(enrollmentCreates).toHaveLength(0);
    expect(cartDeletes).toHaveLength(0);
  });

  it('handleVnpayReturn verifies signature, confirms order idempotently, and prevents duplicate IPN processing', async () => {
    delete process.env['FRONTEND_URL'];
    const { service, paymentUpdates, orderUpdates, enrollmentCreates, incomeCreates, cartDeletes } =
      createServiceWithMocks();

    const params = {
      vnp_TxnRef: 'EDU123456',
      vnp_Amount: '50000000',
      vnp_ResponseCode: '00',
      vnp_TransactionStatus: '00',
      vnp_TransactionNo: '77788899',
    };
    const vnp_SecureHash = service.signVnpayParams(
      params,
      process.env['VNPAY_HASH_SECRET']!,
    );

    const returnRes = await service.handleVnpayReturn({ ...params, vnp_SecureHash });
    expect(returnRes).toMatchObject({
      verified: true,
      success: true,
      status: 'success',
      maDonHangCode: 'EDU20261211ABC',
      trangThaiThanhToan: 'ThanhCong',
      trangThaiDonHang: 'DaThanhToan',
    });
    expect(paymentUpdates).toHaveLength(1);
    expect(orderUpdates).toHaveLength(1);
    expect(enrollmentCreates).toHaveLength(1);
    expect(incomeCreates).toHaveLength(1);
    expect(cartDeletes).toHaveLength(1);

    // Calling IPN afterwards must be idempotent and not duplicate enrollment or income
    const ipnRes = await service.handleVnpayIpn({ ...params, vnp_SecureHash });
    expect(ipnRes).toEqual({ RspCode: '02', Message: 'Order already confirmed' });
    expect(enrollmentCreates).toHaveLength(1);
    expect(incomeCreates).toHaveLength(1);
    expect(cartDeletes).toHaveLength(1);
  });

  it('handleVnpayReturn rejects invalid signature and does not modify DB state', async () => {
    delete process.env['FRONTEND_URL'];
    const { service, paymentUpdates, orderUpdates, enrollmentCreates } =
      createServiceWithMocks();

    const res = await service.handleVnpayReturn({
      vnp_TxnRef: 'EDU123456',
      vnp_Amount: '50000000',
      vnp_ResponseCode: '00',
      vnp_TransactionStatus: '00',
      vnp_SecureHash: 'bad_signature',
    });

    expect(res).toMatchObject({
      verified: false,
      success: false,
      status: 'invalid_signature',
    });
    expect(paymentUpdates).toHaveLength(0);
    expect(orderUpdates).toHaveLength(0);
    expect(enrollmentCreates).toHaveLength(0);
  });
});
