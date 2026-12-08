export type RoleName = 'Student' | 'Instructor' | 'Admin';

export interface AuthUser {
  maNguoiDung: number;
  email?: string;
  hoTen?: string;
  vaiTro: RoleName | string;
}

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

export function normalizeRoleName(raw?: string | null): RoleName | string {
  if (!raw) {
    return 'Student';
  }
  const key = raw.trim().toLowerCase();
  return ROLE_ALIASES[key] ?? raw.trim();
}
