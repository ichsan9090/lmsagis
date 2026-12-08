export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { turso } from '../../../lib/turso';
import jwt from 'jsonwebtoken';

const AGIS_LOGO = 'https://lh3.googleusercontent.com/d/1Xodzo_BFLP1ueNOkb7Uefe3iVGKW924S';

export async function POST(req) {
  try {
    const { username, password } = await req.json();
    const cleanUser = String(username || '').trim();
    const cleanPass = String(password || '');

    if (!cleanUser || !cleanPass) {
      return NextResponse.json({ status: 'error', msg: 'Username dan Password wajib diisi!' });
    }

    const result = await turso.execute({
      sql: "SELECT * FROM Users WHERE LOWER(TRIM(COALESCE(Username, username))) = LOWER(TRIM(?)) AND COALESCE(Password, password) = ?",
      args: [cleanUser, cleanPass]
    });

    if (result.rows.length > 0) {
      // Deteksi dini jika ada akun username ganda di database
      if (result.rows.length > 1) {
        return NextResponse.json({
          status: 'error',
          msg: `Terdeteksi Username ganda (${cleanUser}) di database! Mohon hubungi Admin untuk perbaikan data.`
        });
      }

      const user = result.rows[0];
      const userId = user.ID || user.id;
      const userRole = user.Role || user.role || 'siswa';

      const token = jwt.sign(
        { id: userId, role: userRole },
        process.env.JWT_SECRET || 'rahasia_super_aman_cbt_123',
        { expiresIn: '8h' }
      );

      return NextResponse.json({
        status: 'success',
        data: user,
        token: token,
        logo: AGIS_LOGO
      });
    }

    return NextResponse.json({ status: 'error', msg: 'Username atau Password salah!' });
  } catch (error) {
    console.error("API Login Error:", error);
    return NextResponse.json({ status: 'error', msg: error.message }, { status: 500 });
  }
}
