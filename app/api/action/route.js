export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { turso } from '../../../lib/turso';
import crypto from 'crypto';

const AGIS_LOGO = 'https://lh3.googleusercontent.com/d/1Xodzo_BFLP1ueNOkb7Uefe3iVGKW924S';

function generateUniqueId(prefix) {
  return `${prefix}-${crypto.randomUUID().replace(/-/g, '').slice(0, 14).toUpperCase()}`;
}

function shuffleArray(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Helper: Cek keberadaan soal isian/uraian & hitung jumlah PG yang benar saja
function computePgStats(detailStr, examQuestions = []) {
  let detailArr = [];
  try { detailArr = JSON.parse(detailStr || '[]'); } catch (e) { detailArr = []; }
  if (!Array.isArray(detailArr)) detailArr = [];

  const isManualType = (t) => {
    const up = String(t || '').trim().toUpperCase();
    return up.includes('URAIAN') || up.includes('ESSAY') || up.includes('ISIAN');
  };

  const hasUraian =
    examQuestions.some(q => isManualType(q.Tipe || q.tipe)) ||
    detailArr.some(d => isManualType(d.t));

  let pgBenar = 0;

  detailArr.forEach(item => {
    const matchedQ = examQuestions.find(
      q => (item.qid && String(q.QID || q.qid) === String(item.qid)) ||
           Number(q.Nomor || q.nomor) === Number(item.i)
    );
    const tipe = String(item.t || (matchedQ ? (matchedQ.Tipe || matchedQ.tipe) : '')).trim().toUpperCase();
    if (!tipe.startsWith('PG')) return; // Hanya tipe PG saja (PGS, PGK, PGKK)

    const skor = Number(item.s || 0);
    const maks = Number(item.m || (matchedQ ? (matchedQ.Skor || matchedQ.skor) : 0));

    if (tipe === 'PGS') {
      if (skor > 0) pgBenar++;
    } else {
      if (skor > 0 && (maks === 0 || skor >= maks * 0.99)) pgBenar++;
    }
  });

  return { hasUraian, pgBenar };
}
let schemaColumnsReady = false;

async function ensureCategoryColumns() {
  if (schemaColumnsReady) return;
  try {
    const examCols = await turso.execute("PRAGMA table_info(Exams)");
    const hasJenisUjian = examCols.rows.some(
      c => String(c.name || '').toLowerCase() === 'jenisujian'
    );
    if (!hasJenisUjian) {
      await turso.execute("ALTER TABLE Exams ADD COLUMN JenisUjian TEXT DEFAULT ''");
    }

    const matCols = await turso.execute("PRAGMA table_info(Materials)");
    const hasJenisMateri = matCols.rows.some(
      c => String(c.name || '').toLowerCase() === 'jenismateri'
    );
    if (!hasJenisMateri) {
      await turso.execute("ALTER TABLE Materials ADD COLUMN JenisMateri TEXT DEFAULT ''");
    }
    schemaColumnsReady = true;
  } catch (e) {
    if (String(e.message || '').toLowerCase().includes('duplicate column')) {
      schemaColumnsReady = true;
    } else {
      console.error('Schema migration warning:', e.message);
    }
  }
}
export async function POST(req) {
  try {
    await ensureCategoryColumns();
    const { action, args } = await req.json();

    // ==========================================
    // 0. AUDIT DETEKSI DINI DUPLIKAT & RESET CACHE
    // ==========================================
    if (action === 'checkSystemDuplicates' || action === 'checkDatabaseDuplicates') {
      const dupUserId = await turso.execute(
        "SELECT COALESCE(ID, id) AS val, COUNT(*) AS cnt FROM Users GROUP BY COALESCE(ID, id) HAVING COUNT(*) > 1"
      );
      const dupUsername = await turso.execute(
        "SELECT LOWER(TRIM(COALESCE(Username, username))) AS val, COUNT(*) AS cnt FROM Users GROUP BY LOWER(TRIM(COALESCE(Username, username))) HAVING COUNT(*) > 1"
      );
      const dupExamId = await turso.execute(
        "SELECT COALESCE(ExamID, examid) AS val, COUNT(*) AS cnt FROM Exams GROUP BY COALESCE(ExamID, examid) HAVING COUNT(*) > 1"
      );
      const dupQid = await turso.execute(
        "SELECT COALESCE(QID, qid) AS val, COUNT(*) AS cnt FROM Questions GROUP BY COALESCE(QID, qid) HAVING COUNT(*) > 1"
      );

      const report = {
        userIds: dupUserId.rows.map(r => ({ value: r.val, count: Number(r.cnt) })),
        usernames: dupUsername.rows.map(r => ({ value: r.val, count: Number(r.cnt) })),
        examIds: dupExamId.rows.map(r => ({ value: r.val, count: Number(r.cnt) })),
        questionIds: dupQid.rows.map(r => ({ value: r.val, count: Number(r.cnt) }))
      };

      const duplicates = [
        ...report.userIds.map(x => ({ type: 'UserID Ganda', value: x.value, detail: `Ditemukan ${x.count} data dengan UserID sama` })),
        ...report.usernames.map(x => ({ type: 'Username Ganda', value: x.value, detail: `Ditemukan ${x.count} akun dengan Username sama` })),
        ...report.examIds.map(x => ({ type: 'ExamID Ganda', value: x.value, detail: `Ditemukan ${x.count} ujian dengan ExamID sama` })),
        ...report.questionIds.map(x => ({ type: 'ID Soal (QID) Ganda', value: x.value, detail: `Ditemukan ${x.count} soal dengan QID sama` }))
      ];

      return NextResponse.json({
        status: 'success',
        hasDuplicates: duplicates.length > 0,
        totalIssues: duplicates.length,
        duplicates,
        report
      });
    }

    if (action === 'sysResetCache') {
      return NextResponse.json({ status: 'success', msg: 'Cache sistem berhasil disegarkan!' });
    }

    // ==========================================
    // 1. MANAJEMEN USER (RINGKAS & ANTI-DUPLIKAT)
    // ==========================================
    if (action === 'adminBatchSaveUsers') {
      const usersArr = args[0] || [];
      let inserted = 0;
      let skippedDuplicates = [];

      const existingUsers = await turso.execute("SELECT LOWER(TRIM(COALESCE(Username, username))) AS uname FROM Users");
      const existingSet = new Set(existingUsers.rows.map(r => r.uname));

      for (let u of usersArr) {
        const cleanUsername = String(u.Username || '').trim();
        const lowerUname = cleanUsername.toLowerCase();

        if (!cleanUsername) continue;
        if (existingSet.has(lowerUname)) {
          skippedDuplicates.push(cleanUsername);
          continue;
        }

        const id = generateUniqueId('USR');
        await turso.execute({
          sql: `INSERT INTO Users (ID, Nama, Username, Password, Role, Sekolah, Kelas, Foto) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
            id,
            String(u.Nama || '-').trim(),
            cleanUsername,
            String(u.Password || '123456'),
            String(u.Role || 'siswa').trim().toLowerCase(),
            String(u.Sekolah || 'AGIS Primary School').trim(),
            String(u.Kelas || '-').trim(),
            u.Foto || ''
          ]
        });

        existingSet.add(lowerUname);
        inserted++;
      }

      let msg = `${inserted} data peserta berhasil ditambahkan.`;
      if (skippedDuplicates.length > 0) {
        msg += ` Peringatan: ${skippedDuplicates.length} username ganda dilewati (${skippedDuplicates.slice(0, 5).join(', ')}${skippedDuplicates.length > 5 ? ', ...' : ''}).`;
      }

      return NextResponse.json({ status: 'success', msg, inserted, skippedDuplicates });
    }

    if (action === 'adminManageUser') {
      const mode = args[0];
      const d = args[1] || {};

      if (mode === 'save') {
        const isUpdate = Boolean(d.id && String(d.id).trim() !== '');
        const id = isUpdate ? String(d.id).trim() : generateUniqueId('USR');
        const cleanUsername = String(d.username || '').trim();

        if (!cleanUsername || !d.nama || !d.password) {
          return NextResponse.json({ status: 'error', msg: 'Username / NISN, Password, dan Nama Lengkap wajib diisi!' });
        }

        const cekDupUser = await turso.execute({
          sql: "SELECT COALESCE(ID, id) AS ID, COALESCE(Nama, nama) AS Nama FROM Users WHERE LOWER(TRIM(COALESCE(Username, username))) = LOWER(TRIM(?)) AND COALESCE(ID, id) != ?",
          args: [cleanUsername, id]
        });
        if (cekDupUser.rows.length > 0) {
          return NextResponse.json({
            status: 'error',
            duplicateType: 'username',
            msg: `DUPLIKAT TERDETEKSI! Username "${cleanUsername}" sudah digunakan oleh ${cekDupUser.rows[0].Nama} (ID: ${cekDupUser.rows[0].ID}).`
          });
        }

        const cekId = await turso.execute({
          sql: "SELECT COALESCE(ID, id) AS ID FROM Users WHERE ID = ? OR id = ?",
          args: [id, id]
        });

        const safeArgs = [
          String(d.nama).trim(),
          cleanUsername,
          String(d.password),
          String(d.role || 'siswa').trim().toLowerCase(),
          String(d.sekolah || 'AGIS Primary School').trim(),
          String(d.kelas || '-').trim(),
          d.foto || ''
        ];

        if (isUpdate && cekId.rows.length > 0) {
          await turso.execute({
            sql: `UPDATE Users SET Nama=?, Username=?, Password=?, Role=?, Sekolah=?, Kelas=?, Foto=? WHERE ID=? OR id=?`,
            args: [...safeArgs, id, id]
          });
        } else {
          if (!isUpdate && cekId.rows.length > 0) {
            return NextResponse.json({
              status: 'error',
              duplicateType: 'userid',
              msg: `DUPLIKAT TERDETEKSI! User ID "${id}" sudah ada di database.`
            });
          }
          await turso.execute({
            sql: `INSERT INTO Users (ID, Nama, Username, Password, Role, Sekolah, Kelas, Foto) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            args: [id, ...safeArgs]
          });
        }
        return NextResponse.json({ status: 'success', id, msg: 'Data peserta berhasil disimpan!' });
      } else if (mode === 'delete') {
        await turso.execute({ sql: "DELETE FROM Users WHERE ID = ? OR id = ?", args: [d.id, d.id] });
        return NextResponse.json({ status: 'success', msg: 'Data peserta berhasil dihapus!' });
      }
    }

    if (action === 'adminBulkUploadPhotos') {
      const photos = args[0] || [];
      let updated = 0;
      for (const p of photos) {
        const res = await turso.execute({
          sql: "UPDATE Users SET Foto = ? WHERE LOWER(TRIM(COALESCE(Username, username))) = LOWER(TRIM(?))",
          args: [p.b64, p.username]
        });
        if (res.rowsAffected > 0) updated++;
      }
      return NextResponse.json({ status: 'success', msg: `${updated} foto peserta berhasil diperbarui!` });
    }

    if (action === 'getUserList') {
      const [role, , sekolah, kelas] = args;
      let sql = "SELECT * FROM Users";
      let pArgs = [];
      if (String(role).toLowerCase() === 'guru') {
        sql += " WHERE (LOWER(TRIM(COALESCE(Sekolah, sekolah))) = LOWER(TRIM(?)))";
        pArgs.push(sekolah || 'AGIS Primary School');
        if (kelas && kelas !== '-' && String(kelas).toLowerCase() !== 'all') {
          sql += " AND (LOWER(TRIM(COALESCE(Kelas, kelas))) = LOWER(TRIM(?)))";
          pArgs.push(kelas);
        }
      }
      const users = await turso.execute({ sql, args: pArgs });
      return NextResponse.json({ status: 'success', data: users.rows });
    }

    // ==========================================
    // 2. DASHBOARD & DATA UTAMA (+ PG BENAR UNTUK SOAL ISIAN/URAIAN)
    // ==========================================
    if (action === 'getDashboardData') {
      const [role, userId, kelas, sekolah] = args;
      const cleanRole = String(role || '').trim().toLowerCase();
      let output = { logo: AGIS_LOGO };

      if (cleanRole === 'admin' || cleanRole === 'guru') {
        let exams, materials;
        if (cleanRole === 'guru') {
          exams = await turso.execute({
            sql: "SELECT * FROM Exams WHERE LOWER(COALESCE(Mapel, mapel)) != 'survey' AND (PembuatID = ? OR pembuatid = ?)",
            args: [userId, userId]
          });
          materials = await turso.execute({
            sql: "SELECT * FROM Materials WHERE PembuatID = ? OR pembuatid = ?",
            args: [userId, userId]
          });
        } else {
          exams = await turso.execute("SELECT * FROM Exams WHERE LOWER(COALESCE(Mapel, mapel)) != 'survey'");
          materials = await turso.execute("SELECT * FROM Materials");
        }

        let sqlUsers = cleanRole === 'guru'
          ? "SELECT * FROM Users WHERE LOWER(COALESCE(Role, role)) = 'siswa' AND LOWER(TRIM(COALESCE(Sekolah, sekolah))) = LOWER(TRIM(?))"
          : "SELECT * FROM Users WHERE LOWER(COALESCE(Role, role)) = 'siswa'";
        let pArgsUsers = cleanRole === 'guru' ? [sekolah || 'AGIS Primary School'] : [];
        let users = await turso.execute({ sql: sqlUsers, args: pArgsUsers });

        output.exams = exams.rows;
        output.materials = materials.rows;
        output.stats = {
          totalSiswa: users.rows.length,
          totalUjian: exams.rows.length,
          totalMateri: materials.rows.length
        };
      } else if (cleanRole === 'siswa') {
        const exams = await turso.execute("SELECT * FROM Exams WHERE LOWER(COALESCE(Mapel, mapel)) != 'survey'");
        const history = await turso.execute({
          sql: `SELECT COALESCE(r.ResultID, r.resultid) as ResultID,
                       COALESCE(r.ExamID, r.examid) as ExamID,
                       COALESCE(r.WaktuSubmit, r.waktusubmit) as WaktuSubmit,
                       COALESCE(r.TotalNilai, r.totalnilai) as Nilai,
                       COALESCE(r.Detail, r.detail) as Detail,
                       COALESCE(e.Judul, e.judul) as Judul,
                       COALESCE(e.Mapel, e.mapel) as Mapel,
                       COALESCE(e.AllowDownloadR, e.allowdownloadr) as AllowDownloadR,
                       COALESCE(e.AllowDownloadQ, e.allowdownloadq) as AllowDownloadQ,
                       COALESCE(e.ShowStats, e.showstats) as ShowStats,
                       COALESCE(r.Pelanggaran, r.pelanggaran) as Pelanggaran
                FROM Results r
                JOIN Exams e ON (r.ExamID = e.ExamID OR r.examid = e.examid)
                WHERE (r.SiswaID = ? OR r.siswaid = ?) AND LOWER(COALESCE(e.Mapel, e.mapel)) != 'survey'
                ORDER BY r.rowid DESC`,
          args: [userId, userId]
        });

        const finishCountMap = {};
        history.rows.forEach(h => {
          const eid = String(h.ExamID);
          finishCountMap[eid] = (finishCountMap[eid] || 0) + 1;
        });

        const myKelas = String(kelas || '').trim().toLowerCase();

        output.availableExams = exams.rows
          .filter(e => {
            const statusValid = (e.Status || e.status) === 'Aktif' || !(e.Status || e.status);
            const targetKelas = String(e.TargetKelas || e.targetkelas || '').toLowerCase();
            const kelasList = targetKelas.split(',').map(k => k.trim());
            const kelasValid =
              kelasList.includes(myKelas) ||
              targetKelas.includes('all') ||
              targetKelas.includes('semua');
            return statusValid && kelasValid;
          })
          .map(e => {
            const eid = String(e.ExamID || e.examid);
            const limitTries = Number(e.LimitTries || e.limittries || 1);
            const doneCount = finishCountMap[eid] || 0;
            return { ...e, IsFinished: doneCount >= limitTries };
          });

        const materials = await turso.execute("SELECT * FROM Materials");
        output.materials = materials.rows.filter(m => {
          const targetKelas = String(m.TargetKelas || m.targetkelas || '').toLowerCase();
          const kelasList = targetKelas.split(',').map(k => k.trim());
          return (
            kelasList.includes(myKelas) ||
            targetKelas.includes('all') ||
            targetKelas.includes('semua') ||
            targetKelas === ''
          );
        });

        // Ambil metadata soal per ujian untuk mendeteksi soal Uraian/Isian & menghitung PG Benar
        const allQsRes = await turso.execute(
          "SELECT COALESCE(QID, qid) as QID, COALESCE(ExamID, examid) as ExamID, COALESCE(Nomor, nomor) as Nomor, COALESCE(Tipe, tipe) as Tipe, COALESCE(Skor, skor) as Skor FROM Questions"
        );
        const qsByExam = {};
        allQsRes.rows.forEach(q => {
          const eid = String(q.ExamID);
          if (!qsByExam[eid]) qsByExam[eid] = [];
          qsByExam[eid].push(q);
        });

        output.history = history.rows.map(row => {
          const examQs = qsByExam[String(row.ExamID)] || [];
          const { hasUraian, pgBenar } = computePgStats(row.Detail, examQs);
          return {
            ...row,
            hasUraian,
            pgBenar
          };
        });
      }

      return NextResponse.json({ status: 'success', data: output });
    }

    // ==========================================
    // 3. MANAJEMEN MATERI & MODUL (+ LINK TUGAS EKSTERNAL)
    // ==========================================
    if (action === 'adminSaveMaterial') {
      const d = args[0];
      const isUpdate = Boolean(d.matId && String(d.matId).trim() !== '');
      const id = isUpdate ? String(d.matId).trim() : generateUniqueId('MAT');
      const dateNow = new Date().toISOString().split('T')[0];
      const jenisMateri = String(d.jenisMateri || d.jenis || '').trim();

      const cek = await turso.execute({ sql: "SELECT MatID FROM Materials WHERE MatID = ? OR matid = ?", args: [id, id] });
      if (isUpdate && cek.rows.length > 0) {
        await turso.execute({
          sql: "UPDATE Materials SET Judul=?, Mapel=?, TargetKelas=?, Tipe=?, JenisMateri=?, Konten=? WHERE MatID=? OR matid=?",
          args: [d.judul, d.mapel, d.kelas, d.tipe, jenisMateri, d.konten, id, id]
        });
      } else {
        await turso.execute({
          sql: "INSERT INTO Materials (MatID, Mapel, TargetKelas, Judul, Tipe, JenisMateri, Konten, Tanggal, PembuatID) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
          args: [id, d.mapel, d.kelas, d.judul, d.tipe, jenisMateri, d.konten, dateNow, d.userId]
        });
      }
      return NextResponse.json({ status: 'success', msg: 'Materi / Modul berhasil disimpan!' });
    }

    if (action === 'adminDeleteMaterial') {
      await turso.execute({ sql: "DELETE FROM Materials WHERE MatID = ? OR matid = ?", args: [args[0], args[0]] });
      return NextResponse.json({ status: 'success', msg: 'Materi dihapus!' });
    }

    // ==========================================
    // 4. MANAJEMEN UJIAN & SOAL (ANTI-DUPLIKAT)
    // ==========================================
    if (action === 'adminSaveExam') {
      const d = args[0];
      const isUpdate = Boolean(d.examId && String(d.examId).trim() !== '');
      const id = isUpdate ? String(d.examId).trim() : generateUniqueId('EXM');
      const jenisUjian = String(d.jenisUjian || d.jenis || '').trim();

      const cek = await turso.execute({ sql: "SELECT ExamID FROM Exams WHERE ExamID = ? OR examid = ?", args: [id, id] });
      if (isUpdate && cek.rows.length > 0) {
        await turso.execute({
          sql: "UPDATE Exams SET Judul=?, Mapel=?, JenisUjian=?, TargetKelas=?, Durasi=?, Token=?, StartDate=?, EndDate=?, LimitTries=?, ShowStats=?, RandomQ=?, AllowDownloadQ=?, AllowDownloadR=? WHERE ExamID=? OR examid=?",
          args: [d.judul, d.mapel, jenisUjian, d.targetKelas, d.durasi, d.token || '', d.start, d.end, d.limit || 1, d.showStats, d.randomQ, d.dlSoal, d.dlHasil, id, id]
        });
      } else {
        if (!isUpdate && cek.rows.length > 0) {
          return NextResponse.json({ status: 'error', msg: `DUPLIKAT TERDETEKSI! ExamID "${id}" sudah terdaftar.` });
        }
        await turso.execute({
          sql: "INSERT INTO Exams (ExamID, Judul, Mapel, JenisUjian, TargetKelas, Durasi, Token, StartDate, EndDate, LimitTries, ShowStats, RandomQ, AllowDownloadQ, AllowDownloadR, Status, PembuatID) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Aktif', ?)",
          args: [id, d.judul, d.mapel, jenisUjian, d.targetKelas, d.durasi, d.token || '', d.start, d.end, d.limit || 1, d.showStats, d.randomQ, d.dlSoal, d.dlHasil, d.userId]
        });
      }
      return NextResponse.json({ status: 'success', examId: id, msg: 'Jadwal Ujian berhasil disimpan!' });
    }

    if (action === 'adminDeleteExam') {
      await turso.execute({ sql: "DELETE FROM Exams WHERE ExamID = ? OR examid = ?", args: [args[0], args[0]] });
      return NextResponse.json({ status: 'success', msg: 'Jadwal dihapus!' });
    }

    if (action === 'getExamQuestions' || action === 'getSiswaSoal') {
      const qs = await turso.execute({
        sql: "SELECT * FROM Questions WHERE ExamID = ? OR examid = ? ORDER BY CAST(COALESCE(Nomor, nomor) AS INTEGER) ASC",
        args: [args[0], args[0]]
      });
      if (action === 'getSiswaSoal') return NextResponse.json({ status: 'success', data: qs.rows });
      return NextResponse.json(qs.rows);
    }

    if (action === 'adminSaveSingleQuestion') {
      const eid = args[0];
      const d = args[1];
      const userId = args[2];
      const isNew = !d.id || String(d.id).startsWith('NEW_');
      const id = isNew ? generateUniqueId('QID') : String(d.id).trim();

      const cek = await turso.execute({ sql: "SELECT QID FROM Questions WHERE QID = ? OR qid = ?", args: [id, id] });
      if (!isNew && cek.rows.length > 0) {
        await turso.execute({
          sql: "UPDATE Questions SET Tipe=?, Pertanyaan=?, Options=?, Key=?, Skor=?, Nomor=? WHERE QID=? OR qid=?",
          args: [d.type, d.text, JSON.stringify(d.options), JSON.stringify(d.key), Number(d.score) || 0, Number(d.num) || 1, id, id]
        });
      } else {
        if (cek.rows.length > 0) {
          return NextResponse.json({ status: 'error', msg: `DUPLIKAT TERDETEKSI! ID Soal "${id}" sudah ada di database.` });
        }
        await turso.execute({
          sql: "INSERT INTO Questions (QID, ExamID, Tipe, Pertanyaan, Options, Key, Skor, Nomor, PembuatID) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
          args: [id, eid, d.type, d.text, JSON.stringify(d.options), JSON.stringify(d.key), Number(d.score) || 0, Number(d.num) || 1, userId]
        });
      }
      return NextResponse.json({ status: 'success', id: id, msg: 'Soal tersimpan!' });
    }

    if (action === 'adminBatchSaveQuestions') {
      const [eid, questionsArr, userId] = args;
      if (!Array.isArray(questionsArr) || questionsArr.length === 0) {
        return NextResponse.json({ status: 'error', msg: 'Data soal kosong atau tidak valid.' });
      }
      for (let i = 0; i < questionsArr.length; i++) {
        const q = questionsArr[i];
        const id = generateUniqueId('QID');
        await turso.execute({
          sql: "INSERT INTO Questions (QID, ExamID, Tipe, Pertanyaan, Options, Key, Skor, Nomor, PembuatID) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
          args: [
            id,
            eid,
            q.type || 'PGS',
            q.text || '',
            JSON.stringify(Array.isArray(q.options) ? q.options : []),
            JSON.stringify(Array.isArray(q.key) ? q.key : []),
            Number(q.score) || 10,
            Number(q.num) || (i + 1),
            userId || 'admin'
          ]
        });
      }
      return NextResponse.json({ status: 'success', msg: `${questionsArr.length} soal berhasil diimport dengan ID Soal unik!` });
    }

    if (action === 'adminDeleteQuestion') {
      await turso.execute({ sql: "DELETE FROM Questions WHERE QID = ? OR qid = ?", args: [args[0], args[0]] });
      return NextResponse.json({ status: 'success' });
    }

    // ==========================================
    // 5. KOREKSI JAWABAN & EDIT NILAI MANUAL (URAIAN / ALL)
    // ==========================================
    if (action === 'getResultDetailForGrading') {
      const rid = args[0];
      const resRow = await turso.execute({
        sql: `SELECT COALESCE(r.ResultID, r.resultid) AS ResultID,
                     COALESCE(r.ExamID, r.examid) AS ExamID,
                     COALESCE(r.SiswaID, r.siswaid) AS SiswaID,
                     COALESCE(r.TotalNilai, r.totalnilai) AS TotalNilai,
                     COALESCE(r.Detail, r.detail) AS Detail,
                     COALESCE(r.WaktuSubmit, r.waktusubmit) AS WaktuSubmit,
                     COALESCE(u.Nama, u.nama) AS NamaSiswa,
                     COALESCE(u.Kelas, u.kelas) AS KelasSiswa,
                     COALESCE(e.Judul, e.judul) AS JudulUjian,
                     COALESCE(e.Mapel, e.mapel) AS Mapel
              FROM Results r
              LEFT JOIN Users u ON (r.SiswaID = u.ID OR r.siswaid = u.id)
              LEFT JOIN Exams e ON (r.ExamID = e.ExamID OR r.examid = e.examid)
              WHERE r.ResultID = ? OR r.resultid = ?`,
        args: [rid, rid]
      });

      if (resRow.rows.length === 0) {
        return NextResponse.json({ status: 'error', msg: 'Data hasil ujian tidak ditemukan.' });
      }

      const resultData = resRow.rows[0];
      const qs = await turso.execute({
        sql: "SELECT * FROM Questions WHERE ExamID = ? OR examid = ? ORDER BY CAST(COALESCE(Nomor, nomor) AS INTEGER) ASC",
        args: [resultData.ExamID, resultData.ExamID]
      });

      return NextResponse.json({
        status: 'success',
        data: { result: resultData, questions: qs.rows }
      });
    }

    if (action === 'adminSaveManualGrading') {
      const [rid, updatedDetailArr, finalScore100] = args;
      const numericScore = Math.round((Number(finalScore100) || 0) * 100) / 100;
      const updateRes = await turso.execute({
        sql: "UPDATE Results SET TotalNilai = ?, Detail = ? WHERE ResultID = ? OR resultid = ?",
        args: [numericScore, JSON.stringify(updatedDetailArr || []), rid, rid]
      });

      if (updateRes.rowsAffected === 0) {
        return NextResponse.json({ status: 'error', msg: 'Gagal memperbarui database: Data hasil tidak ditemukan.' });
      }
      return NextResponse.json({ status: 'success', msg: `Koreksi tersimpan! Nilai akhir diperbarui menjadi ${numericScore}.` });
    }

    if (action === 'adminUpdateResultScore') {
      const [rid, newScore, updatedDetail] = args;
      const numericScore = Math.round((Number(newScore) || 0) * 100) / 100;
      if (updatedDetail !== undefined && updatedDetail !== null) {
        const detailStr = typeof updatedDetail === 'string' ? updatedDetail : JSON.stringify(updatedDetail);
        await turso.execute({
          sql: "UPDATE Results SET TotalNilai = ?, Detail = ? WHERE ResultID = ? OR resultid = ?",
          args: [numericScore, detailStr, rid, rid]
        });
      } else {
        await turso.execute({
          sql: "UPDATE Results SET TotalNilai = ? WHERE ResultID = ? OR resultid = ?",
          args: [numericScore, rid, rid]
        });
      }
      return NextResponse.json({ status: 'success', msg: `Koreksi & nilai baru (${numericScore}) berhasil disimpan!` });
    }

    // ==========================================
    // 6. ANALISIS BUTIR SOAL (SINKRON DENGAN index.html)
    // ==========================================
    if (action === 'getItemAnalysisData' || action === 'getItemAnalysis') {
      const [examId, kelasFilter, role, sekolah] = args;
      if (!examId) return NextResponse.json({ status: 'error', msg: 'Pilih ujian terlebih dahulu.' });

      const examRes = await turso.execute({ sql: "SELECT * FROM Exams WHERE ExamID = ? OR examid = ?", args: [examId, examId] });
      const qsRes = await turso.execute({
        sql: "SELECT * FROM Questions WHERE ExamID = ? OR examid = ? ORDER BY CAST(COALESCE(Nomor, nomor) AS INTEGER) ASC",
        args: [examId, examId]
      });

      let sqlRes = `SELECT COALESCE(r.ResultID, r.resultid) AS ResultID,
                           COALESCE(r.Detail, r.detail) AS Detail,
                           COALESCE(r.TotalNilai, r.totalnilai) AS TotalNilai,
                           COALESCE(u.Nama, u.nama) AS NamaSiswa,
                           COALESCE(u.Kelas, u.kelas) AS KelasSiswa
                    FROM Results r
                    LEFT JOIN Users u ON (r.SiswaID = u.ID OR r.siswaid = u.id)
                    WHERE (r.ExamID = ? OR r.examid = ?)`;
      let pArgs = [examId, examId];

      if (role && String(role).toLowerCase() === 'guru' && sekolah) {
        sqlRes += " AND LOWER(TRIM(COALESCE(u.Sekolah, u.sekolah))) = LOWER(TRIM(?))";
        pArgs.push(sekolah);
      }
      if (kelasFilter && kelasFilter !== 'ALL' && String(kelasFilter).trim() !== '') {
        sqlRes += " AND LOWER(TRIM(COALESCE(u.Kelas, u.kelas))) = LOWER(TRIM(?))";
        pArgs.push(kelasFilter);
      }

      const resultsRes = await turso.execute({ sql: sqlRes, args: pArgs });
      const totalPeserta = resultsRes.rows.length;

      const allKelasRes = await turso.execute({
        sql: `SELECT DISTINCT COALESCE(u.Kelas, u.kelas) AS Kelas
              FROM Results r
              JOIN Users u ON (r.SiswaID = u.ID OR r.siswaid = u.id)
              WHERE (r.ExamID = ? OR r.examid = ?)`,
        args: [examId, examId]
      });
      const availableClasses = allKelasRes.rows.map(r => r.Kelas).filter(k => k && k !== '-').sort();

      const parsedResults = resultsRes.rows.map(r => {
        let det = [];
        try { det = JSON.parse(r.Detail || '[]'); } catch (e) { det = []; }
        return { ...r, parsedDetail: det };
      });

      const items = qsRes.rows.map((q, idx) => {
        const qid = q.QID || q.qid;
        const nomor = Number(q.Nomor || q.nomor || idx + 1);
        const tipe = q.Tipe || q.tipe || 'PGS';
        const maxSkor = Number(q.Skor || q.skor || 10);
        const pertanyaan = q.Pertanyaan || q.pertanyaan || '';
        const cuplikan = String(pertanyaan).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 95) || '-';

        let benar = 0;
        let salah = 0;
        let sumSkor = 0;

        parsedResults.forEach(pr => {
          const entry = pr.parsedDetail.find(
            d => (d.qid && String(d.qid) === String(qid)) || (!d.qid && Number(d.i) === nomor)
          );
          const got = entry ? Number(entry.s || 0) : 0;
          sumSkor += got;

          const threshold = tipe === 'PGS' ? maxSkor * 0.99 : maxSkor * 0.7;
          if (maxSkor > 0 && got >= threshold) benar++;
          else salah++;
        });

        const indeksP = totalPeserta > 0 ? benar / totalPeserta : 0;
        const indeksPRounded = Math.round(indeksP * 100) / 100;
        const persenBenar = Math.round(indeksP * 1000) / 10;
        const avgSkor = totalPeserta > 0 ? Math.round((sumSkor / totalPeserta) * 100) / 100 : 0;

        let kesukaran = 'Belum Ada Data';
        let kelayakan = 'Belum Ada Data';
        let catatan = '-';

        if (totalPeserta > 0) {
          if (indeksP > 0.70) kesukaran = 'Mudah';
          else if (indeksP >= 0.30) kesukaran = 'Sedang';
          else kesukaran = 'Sulit';

          if (indeksP >= 0.30 && indeksP <= 0.70) {
            kelayakan = 'Layak';
            catatan = 'Soal proporsional, baik untuk dipertahankan.';
          } else if ((indeksP >= 0.15 && indeksP < 0.30) || (indeksP > 0.70 && indeksP <= 0.85)) {
            kelayakan = 'Layak';
            catatan = indeksP > 0.70 ? 'Cenderung mudah, dapat dipertahankan.' : 'Cenderung sulit, periksa kejelasan soal.';
          } else {
            kelayakan = 'Tidak Layak';
            catatan = indeksP > 0.85 ? 'Terlalu mudah (>85% benar), disarankan revisi/ganti.' : 'Terlalu sulit (<15% benar), cek kunci atau revisi soal.';
          }
        }

        return {
          // Format lowercase untuk index.html
          nomor,
          tipe,
          cuplikan,
          benar,
          salah,
          indeksP: indeksPRounded,
          kesukaran,
          kelayakan,
          catatan,
          // Format PascalCase (kompatibilitas mundur)
          QID: qid,
          Nomor: nomor,
          Tipe: tipe,
          Pertanyaan: pertanyaan,
          SkorMaks: maxSkor,
          TotalPeserta: totalPeserta,
          Benar: benar,
          Salah: salah,
          PersenBenar: persenBenar,
          IndeksP: indeksPRounded,
          RataSkor: avgSkor,
          TingkatKesukaran: kesukaran,
          Kelayakan: kelayakan,
          Catatan: catatan
        };
      });

      return NextResponse.json({
        status: 'success',
        classes: availableClasses,
        totalPeserta,
        items,
        data: {
          exam: examRes.rows[0] || {},
          totalPeserta,
          availableClasses,
          items
        }
      });
    }

    // ==========================================
    // 7. EKSEKUSI CBT & VERIFIED SUBMIT
    // ==========================================
    if (action === 'getExamPack') {
      const eid = args[0];
      const uid = args[1];

      const examInfo = await turso.execute({ sql: "SELECT * FROM Exams WHERE ExamID=? OR examid=?", args: [eid, eid] });
      if (examInfo.rows.length === 0) {
        return NextResponse.json({ status: 'error', msg: 'Ujian tidak ditemukan.' });
      }
      const ex = examInfo.rows[0];
      const limitTries = Number(ex.LimitTries || ex.limittries || 1);

      const history = await turso.execute({
        sql: "SELECT ResultID FROM Results WHERE (ExamID=? OR examid=?) AND (SiswaID=? OR siswaid=?)",
        args: [eid, eid, uid, uid]
      });
      if (history.rows.length >= limitTries) {
        return NextResponse.json({ status: 'error', msg: 'Anda sudah mencapai batas pengerjaan ujian ini.' });
      }

      const qs = await turso.execute({
        sql: "SELECT * FROM Questions WHERE ExamID=? OR examid=? ORDER BY CAST(COALESCE(Nomor, nomor) AS INTEGER) ASC",
        args: [eid, eid]
      });

      let cleanQ = qs.rows.map(q => {
        const tipe = q.Tipe || q.tipe;
        let extra = [];
        if (tipe === 'Menjodohkan') {
          try { extra = shuffleArray(JSON.parse(q.Key || q.key || '[]')); } catch (e) { extra = []; }
        }
        return {
          QID: q.QID || q.qid,
          Tipe: tipe,
          Pertanyaan: q.Pertanyaan || q.pertanyaan,
          Options: q.Options || q.options,
          Nomor: q.Nomor || q.nomor,
          Extra: extra
        };
      });

      if ((ex.RandomQ || ex.randomq) === 'Yes') {
        cleanQ = shuffleArray(cleanQ);
      }

      return NextResponse.json({
        status: 'success',
        data: cleanQ,
        duration: ex.Durasi || ex.durasi,
        judul: ex.Judul || ex.judul,
        token: ex.Token || ex.token
      });
    }

    if (action === 'submitExam') {
      const uid = args[0];
      const eid = args[1];
      const answers = args[2] || [];
      const violations = Number(args[3] || 0);

      if (!uid || !eid) {
        return NextResponse.json({ status: 'error', verified: false, msg: 'Identitas siswa atau ujian tidak valid.' });
      }

      const examRes = await turso.execute({ sql: "SELECT LimitTries, limittries FROM Exams WHERE ExamID=? OR examid=?", args: [eid, eid] });
      const limitTries = examRes.rows.length > 0 ? Number(examRes.rows[0].LimitTries || examRes.rows[0].limittries || 1) : 1;

      const existingRes = await turso.execute({
        sql: "SELECT COALESCE(ResultID, resultid) AS ResultID FROM Results WHERE (ExamID=? OR examid=?) AND (SiswaID=? OR siswaid=?)",
        args: [eid, eid, uid, uid]
      });
      if (existingRes.rows.length >= limitTries) {
        return NextResponse.json({
          status: 'success',
          verified: true,
          resultId: existingRes.rows[0].ResultID,
          msg: 'Jawaban Anda sudah tercatat aman sebelumnya di database.'
        });
      }

      let rawTotalScore = 0;
      let detailLog = [];
      let maxPossibleTotalScore = 0;

      const qs = await turso.execute({
        sql: "SELECT * FROM Questions WHERE ExamID=? OR examid=? ORDER BY CAST(COALESCE(Nomor, nomor) AS INTEGER) ASC",
        args: [eid, eid]
      });

      qs.rows.forEach(q => {
        const qid = q.QID || q.qid;
        const maxSkor = Number(q.Skor || q.skor) || 0;
        maxPossibleTotalScore += maxSkor;
        const type = q.Tipe || q.tipe || 'PGS';
        const nomor = q.Nomor || q.nomor;

        const ansObj = answers.find(a => String(a.qid) === String(qid));
        const ansVal = ansObj ? ansObj.answer : null;

        let keys = [];
        try { keys = JSON.parse((q.Key || q.key) || '[]'); } catch (e) { keys = []; }

        let scoreEarned = 0;
        if (ansVal !== null && ansVal !== undefined) {
          if (type === 'PGK') {
            if (Array.isArray(ansVal)) {
              const correctSelected = ansVal.filter(val => keys.includes(val)).length;
              const wrongSelected = ansVal.filter(val => !keys.includes(val)).length;
              if (keys.length > 0) {
                let partial = (correctSelected - wrongSelected) / keys.length;
                if (partial < 0) partial = 0;
                scoreEarned = partial * maxSkor;
              }
            }
          } else if (type === 'PGKK') {
            if (Array.isArray(ansVal)) {
              let correctMatch = 0;
              ansVal.forEach((val, idx) => { if (val && val === keys[idx]) correctMatch++; });
              if (keys.length > 0) scoreEarned = (correctMatch / keys.length) * maxSkor;
            }
          } else if (type === 'PGS') {
            if (keys.map(k => String(k).trim()).includes(String(ansVal).trim())) scoreEarned = maxSkor;
          } else if (type === 'Menjodohkan') {
            if (Array.isArray(ansVal) && keys.length > 0) {
              let correctPairs = 0;
              ansVal.forEach((val, idx) => {
                if (val !== null && val !== undefined && String(val).trim() === String(keys[idx] || '').trim()) {
                  correctPairs++;
                }
              });
              scoreEarned = (correctPairs / keys.length) * maxSkor;
            }
          } else if (type === 'Uraian') {
            const studentTxt = String(ansVal).toLowerCase();
            const cleanKeys = keys.map(k => String(k).trim().toLowerCase()).filter(Boolean);
            if (cleanKeys.length > 0 && studentTxt.trim() !== '') {
              const hit = cleanKeys.filter(kw => studentTxt.includes(kw)).length;
              scoreEarned = (hit / cleanKeys.length) * maxSkor;
            } else {
              scoreEarned = 0;
            }
          }
        }

        scoreEarned = Math.round(scoreEarned * 100) / 100;
        rawTotalScore += scoreEarned;
        detailLog.push({
          qid: qid,
          i: nomor,
          s: scoreEarned,
          m: maxSkor,
          t: type,
          a: ansVal !== null && ansVal !== undefined ? ansVal : ''
        });
      });

      let finalScore100 = maxPossibleTotalScore > 0 ? (rawTotalScore / maxPossibleTotalScore) * 100 : 0;
      finalScore100 = Math.round(finalScore100 * 100) / 100;

      const waktu = new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' });
      const resultId = generateUniqueId('RES');

      await turso.execute({
        sql: "INSERT INTO Results (ResultID, SiswaID, ExamID, TotalNilai, Detail, Pelanggaran, WaktuSubmit) VALUES (?, ?, ?, ?, ?, ?, ?)",
        args: [resultId, uid, eid, finalScore100, JSON.stringify(detailLog), violations > 0 ? `Pelanggaran: ${violations}x` : '-', waktu]
      });

      const verify = await turso.execute({
        sql: "SELECT COALESCE(ResultID, resultid) AS ResultID, COALESCE(TotalNilai, totalnilai) AS TotalNilai FROM Results WHERE (ResultID = ? OR resultid = ?) AND (SiswaID = ? OR siswaid = ?) AND (ExamID = ? OR examid = ?)",
        args: [resultId, resultId, uid, uid, eid, eid]
      });

      if (verify.rows.length === 0) {
        return NextResponse.json({
          status: 'error',
          verified: false,
          msg: 'Verifikasi gagal: Jawaban belum tercatat di database. Silakan klik Kirim Ulang.'
        });
      }

      return NextResponse.json({
        status: 'success',
        verified: true,
        resultId: verify.rows[0].ResultID,
        msg: 'Jawaban terverifikasi tersimpan aman di database!'
      });
    }

    if (action === 'getRecapList') {
      const [role, , sekolah] = args;
      let sql = `SELECT COALESCE(r.ResultID, r.resultid) as ResultID,
                        COALESCE(r.ExamID, r.examid) as ExamID,
                        COALESCE(r.TotalNilai, r.totalnilai) as TotalNilai,
                        COALESCE(r.WaktuSubmit, r.waktusubmit) as WaktuSubmit,
                        COALESCE(r.Detail, r.detail) as Detail,
                        COALESCE(u.Nama, u.nama) as NamaSiswa,
                        COALESCE(u.Kelas, u.kelas) as KelasSiswa,
                        COALESCE(u.Sekolah, u.sekolah) as SekolahSiswa,
                        COALESCE(e.Judul, e.judul) as JudulUjian,
                        COALESCE(e.Mapel, e.mapel) as Mapel,
                        COALESCE(e.JenisUjian, '') as JenisUjian,
                        COALESCE(e.ShowStats, e.showstats) as ShowStats
                 FROM Results r
                 LEFT JOIN Users u ON (r.SiswaID = u.ID OR r.siswaid = u.id)
                 LEFT JOIN Exams e ON (r.ExamID = e.ExamID OR r.examid = e.examid)
                 WHERE 1=1`;
      let pArgs = [];
      if (String(role).toLowerCase() === 'guru') {
        sql += ` AND LOWER(TRIM(COALESCE(u.Sekolah, u.sekolah))) = LOWER(TRIM(?))`;
        pArgs.push(sekolah || 'AGIS Primary School');
      }
      sql += ` ORDER BY r.rowid DESC`;
      const results = await turso.execute({ sql, args: pArgs });

      // Lampirkan juga hasUraian & pgBenar pada Rekap Hasil Ujian
      const allQsRes = await turso.execute(
        "SELECT COALESCE(QID, qid) as QID, COALESCE(ExamID, examid) as ExamID, COALESCE(Nomor, nomor) as Nomor, COALESCE(Tipe, tipe) as Tipe, COALESCE(Skor, skor) as Skor FROM Questions"
      );
      const qsByExam = {};
      allQsRes.rows.forEach(q => {
        const eid = String(q.ExamID);
        if (!qsByExam[eid]) qsByExam[eid] = [];
        qsByExam[eid].push(q);
      });

      const enriched = results.rows.map(row => {
        const examQs = qsByExam[String(row.ExamID)] || [];
        const { hasUraian, pgBenar } = computePgStats(row.Detail, examQs);
        return { ...row, hasUraian, pgBenar };
      });

      return NextResponse.json({ status: 'success', data: enriched });
    }

    if (action === 'adminDeleteResult') {
      await turso.execute({ sql: "DELETE FROM Results WHERE ResultID=? OR resultid=?", args: [args[0], args[0]] });
      return NextResponse.json({ status: 'success', msg: 'Hasil ujian berhasil dihapus!' });
    }

    if (action === 'updateClientProgress') {
      return NextResponse.json({ status: 'success' });
    }

    return NextResponse.json({ status: 'success', data: [] });
  } catch (error) {
    console.error("API Action Error:", error);
    return NextResponse.json({ status: 'error', verified: false, msg: error.message }, { status: 500 });
  }
}
