'use client';

import { useState, useEffect } from 'react';

export default function Page() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const savedUser = localStorage.getItem('cbt_user');
    if (savedUser) window.location.href = '/index.html';
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      const result = await res.json();
      if (result.status === 'success') {
        const user = result.data;
        user.LogoUrl = 'https://lh3.googleusercontent.com/d/1Xodzo_BFLP1ueNOkb7Uefe3iVGKW924S';
        localStorage.setItem('cbt_user', JSON.stringify(user));
        window.location.href = '/index.html';
      } else {
        alert('Gagal Login: ' + result.msg);
      }
    } catch (err) {
      alert('Terjadi kesalahan jaringan atau server tidak merespons.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700;800&display=swap" rel="stylesheet" />
      <link href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css" rel="stylesheet" />
      <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css" rel="stylesheet" />

      <div style={{ fontFamily: "'Poppins', sans-serif", minHeight: '100vh', backgroundColor: '#ffffff' }} className="d-flex flex-column flex-lg-row">
        
        {/* PANEL KIRI: IDENTITAS AGIS PRIMARY SCHOOL (BIRU NAVY & CYAN LOGO) */}
        <div className="col-lg-7 d-flex flex-column justify-content-between p-4 p-md-5 text-white position-relative overflow-hidden" 
             style={{ background: 'linear-gradient(135deg, #153370 0%, #1d4ed8 65%, #0284c7 100%)' }}>
            
            {/* Ornamen Latar Belakang */}
            <div className="position-absolute top-0 start-0 w-100 h-100 opacity-25" 
                 style={{ backgroundImage: 'radial-gradient(circle at top right, #56c2cf 0%, transparent 45%), radial-gradient(circle at bottom left, #ffffff 0%, transparent 30%)', zIndex: 1 }}></div>

            <div className="position-relative" style={{ zIndex: 2 }}>
                {/* Header Logo & Judul */}
                <div className="d-flex align-items-center mb-5">
                    <img src="https://lh3.googleusercontent.com/d/1Xodzo_BFLP1ueNOkb7Uefe3iVGKW924S" alt="Logo AGIS Primary School" className="bg-white rounded-circle p-2 shadow-lg me-3" width="84" height="84" style={{ objectFit: 'contain', border: '3px solid #56c2cf' }} />
                    <div>
                        <h4 className="fw-bold mb-0" style={{ letterSpacing: '1px', color: '#56c2cf' }}>PORTAL LMS &amp; CBT</h4>
                        <p className="mb-0 fs-5 fw-semibold text-white">AGIS Primary School</p>
                    </div>
                </div>

                {/* Deskripsi Utama */}
                <h1 className="fw-bold mb-3" style={{ fontSize: '2.8rem', lineHeight: '1.2' }}>
                    AGIS Primary School <br/><span style={{ color: '#56c2cf' }}>To Be a Lifelong Learner</span>
                </h1>
                <p className="lead opacity-90 mb-5" style={{ fontSize: '1.05rem', lineHeight: '1.8' }}>
                    Platform pembelajaran digital dan evaluasi berbasis komputer untuk mendukung pembelajaran interaktif, jujur, dan terukur bagi seluruh siswa dan guru AGIS Primary School.
                </p>

                {/* Grid Fitur & Keunggulan */}
                <div className="row g-4 mt-2">
                    <div className="col-md-6">
                        <div className="d-flex align-items-start">
                            <div className="rounded-circle d-flex align-items-center justify-content-center shadow-sm flex-shrink-0" style={{ width: '45px', height: '45px', backgroundColor: '#56c2cf', color: '#0e2350' }}>
                                <i className="fas fa-book-open fs-5"></i>
                            </div>
                            <div className="ms-3">
                                <h6 className="fw-bold mb-1">Materi, Modul &amp; Tugas Interaktif</h6>
                                <p className="small opacity-75 mb-0">Akses modul belajar, video, serta tugas Quizizz dan Liveworksheets.</p>
                            </div>
                        </div>
                    </div>
                    <div className="col-md-6">
                        <div className="d-flex align-items-start">
                            <div className="rounded-circle d-flex align-items-center justify-content-center shadow-sm flex-shrink-0" style={{ width: '45px', height: '45px', backgroundColor: '#56c2cf', color: '#0e2350' }}>
                                <i className="fas fa-laptop-code fs-5"></i>
                            </div>
                            <div className="ms-3">
                                <h6 className="fw-bold mb-1">Computer Based Test (CBT)</h6>
                                <p className="small opacity-75 mb-0">Ujian online dengan auto-cache perangkat dan verifikasi database.</p>
                            </div>
                        </div>
                    </div>
                    <div className="col-md-6">
                        <div className="d-flex align-items-start">
                            <div className="rounded-circle d-flex align-items-center justify-content-center shadow-sm flex-shrink-0" style={{ width: '45px', height: '45px', backgroundColor: '#56c2cf', color: '#0e2350' }}>
                                <i className="fas fa-chart-line fs-5"></i>
                            </div>
                            <div className="ms-3">
                                <h6 className="fw-bold mb-1">Koreksi &amp; Rekap Nilai</h6>
                                <p className="small opacity-75 mb-0">Penilaian otomatis pilihan ganda dan koreksi manual soal uraian.</p>
                            </div>
                        </div>
                    </div>
                    <div className="col-md-6">
                        <div className="d-flex align-items-start">
                            <div className="rounded-circle d-flex align-items-center justify-content-center shadow-sm flex-shrink-0" style={{ width: '45px', height: '45px', backgroundColor: '#56c2cf', color: '#0e2350' }}>
                                <i className="fas fa-microscope fs-5"></i>
                            </div>
                            <div className="ms-3">
                                <h6 className="fw-bold mb-1">Analisis Butir Soal</h6>
                                <p className="small opacity-75 mb-0">Evaluasi tingkat kesukaran dan kelayakan butir soal per kelas.</p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Footer Kiri */}
            <div className="mt-5 mt-lg-auto pt-4 border-top border-light border-opacity-25 position-relative" style={{ zIndex: 2 }}>
                <p className="small mb-0 opacity-75"><i className="fas fa-shield-alt me-2"></i>Sistem Terenkripsi &amp; Aman | &copy; {new Date().getFullYear()} AGIS Primary School &bull; Belajar Inovasi</p>
            </div>
        </div>

        {/* PANEL KANAN: FORM LOGIN */}
        <div className="col-lg-5 d-flex align-items-center justify-content-center p-4 p-md-5 bg-white position-relative">
            <div className="w-100" style={{ maxWidth: '420px' }}>
                <div className="text-center mb-5">
                    <img src="https://lh3.googleusercontent.com/d/1Xodzo_BFLP1ueNOkb7Uefe3iVGKW924S" alt="Logo AGIS" width="76" height="76" className="mb-3 d-lg-none" style={{ objectFit: 'contain' }} />
                    <h2 className="fw-bold mb-2" style={{ color: '#153370' }}>Masuk Akun</h2>
                    <p className="text-muted">Gunakan Username / NISN dan Password yang terdaftar di AGIS Primary School.</p>
                </div>

                <form onSubmit={handleLogin}>
                    <div className="form-floating mb-3">
                        <input type="text" className="form-control bg-light border-0 shadow-sm" placeholder="Username / NISN" style={{ borderRadius: '12px' }} required value={username} onChange={(e) => setUsername(e.target.value)} />
                        <label className="text-muted"><i className="fas fa-user me-2"></i>Username / NISN</label>
                    </div>
                    
                    <div className="form-floating mb-4 position-relative">
                        <input type={showPassword ? "text" : "password"} className="form-control bg-light border-0 shadow-sm" placeholder="Password" style={{ borderRadius: '12px' }} required value={password} onChange={(e) => setPassword(e.target.value)} />
                        <label className="text-muted"><i className="fas fa-lock me-2"></i>Password</label>
                        <button type="button" className="btn position-absolute top-50 end-0 translate-middle-y me-2 text-muted border-0 bg-transparent" onClick={() => setShowPassword(!showPassword)}>
                            <i className={`fas ${showPassword ? 'fa-eye-slash' : 'fa-eye'}`}></i>
                        </button>
                    </div>

                    <button type="submit" disabled={loading} className="btn w-100 py-3 fw-bold shadow text-white" 
                            style={{ background: 'linear-gradient(90deg, #153370 0%, #1d4ed8 100%)', borderRadius: '12px', fontSize: '1.05rem', borderBottom: '3px solid #56c2cf' }}>
                        {loading ? (
                            <><i className="fas fa-spinner fa-spin me-2"></i> MEMPROSES...</>
                        ) : (
                            <><i className="fas fa-sign-in-alt me-2"></i> MASUK SEKARANG</>
                        )}
                    </button>
                </form>

                <div className="text-center mt-4">
                    <p className="small text-muted mb-0">Kendala masuk akun? <br/><span className="fw-bold" style={{ color: '#153370' }}>Hubungi Admin / Wali Kelas AGIS Primary School</span></p>
                </div>
            </div>
        </div>
      </div>
    </>
  );
}
