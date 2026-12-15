/** Tên vai trò chuẩn hóa dùng để phân quyền trên toàn bộ API Thành viên 4. */
export type RoleName = 'Student' | 'Instructor' | 'Admin';

export type AnyRoleName = RoleName | (string & {});

/** Thông tin người dùng đã xác thực được gắn vào request (req.user). */
export interface AuthUser {
  maNguoiDung: number;
  email?: string;
  hoTen?: string;
  vaiTro: AnyRoleName;
}

/**
 * Bảng ánh xạ giữa tên vai trò trong database của Thành viên 3 (HocVien, GiangVien, Admin)
 * và tên vai trò chuẩn tiếng Anh (Student, Instructor, Admin) để kiểm tra quyền đồng nhất.
 */
const ROLE_ALIASES: Record<string, RoleName> = {
  student: 'Student',
  hocvien: 'Student',
  'hoc vien': 'Student',
  'học viên': 'Student',
  instructor: 'Instructor',
  giangvien: 'Instructor',
  'giang vien': 'Instructor',
  'giảng viên': 'Instructor',
  teacher: 'Instructor',
  admin: 'Admin',
  quantrivien: 'Admin',
  'quan tri vien': 'Admin',
  'quản trị viên': 'Admin',
};

/** Chuẩn hóa tên vai trò từ DB hoặc JWT về dạng Student | Instructor | Admin. */
export function normalizeRoleName(raw?: string | null): AnyRoleName {
  if (!raw) {
    return 'Student';
  }
  const key = raw.trim().toLowerCase();
  return ROLE_ALIASES[key] ?? raw.trim();
}
