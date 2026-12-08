'use client';

import { useState, useEffect } from 'react';

const AGIS_LOGO = 'https://lh3.googleusercontent.com/d/1Xodzo_BFLP1ueNOkb7Uefe3iVGKW924S';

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
        body: JSON.stringify({ username: username.trim(), password })
      });
      const result = await res.json();
      if (result.status === 'success') {
        const user = result.data;
        user.LogoUrl = result.logo || AGIS_LOGO;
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
        
        {/* PANEL KIRI: BRANDING AGIS PRIMARY SCHOOL */}
        <div className="col-lg-7 d-flex flex-column justify-content-between p-4 p-md-5 text-white position-relative overflow-hidden" 
             style={{ background: 'linear-gradient(135deg, #064e3b 0%, #115e32 100%)' }}>
            
            <div className="position-absolute top-0 start-0 w-100 h-100 opacity-25" 
                 style={{ backgroundImage: 'radial-gradient(circle at top right, #d4af37 0%, transparent 40%), radial-gradient(circle at bottom left, #ffffff 0%, transparent 30%)', zIndex: 1 }}></div>

            <div className="position-relative" style={{ zIndex: 2 }}>
                <div className="d-flex align-items-center mb-5">
                    <img src={AGIS_LOGO} alt="Logo AGIS Primary School" className="bg-white rounded-circle p-1 shadow-lg me-3" width="82" height="82" style={{ objectFit: 'contain' }} />
                    <div>
                        <h4 className="fw-bold mb-0 text-warning" style={{ letterSpacing: '1px' }}>AGIS PRIMARY SCHOOL</h4>
                        <p className="mb-0 fs-6 fst-italic opacity-90">To Be a Lifelong Learner</p>
                    </div>
                </div>

                <h1 className="fw-bold mb-3" style={{ fontSize: '2.8rem', lineHeight: '1.2' }}>
                    Learning Management System <br/><span className="text-warning">AGIS Primary School</span>
                </h1>
                <p className="lead opacity-75 mb-5 w-lg-85" style={{ fontSize: '1.05rem', lineHeight: '1.8' }}>
                    Platform pembelajaran dan evaluasi digital terpadu untuk mendukung semangat <strong>To Be a Lifelong Learner</strong> melalui akses modul interaktif, ujian berbasis komputer yang aman, serta analisis pencapaian belajar secara akurat.
                </p>

                <div className="row g-4 mt-2">
                    <div className="col-md-6">
                        <div className="d-flex align-items-start">
                            <div className="bg-warning text-dark rounded-circle d-flex align-items-center justify-content-center shadow-sm flex-shrink-0" style={{ width: '45px', height: '45px' }}>
                                <i className="fas fa-book-open fs-5"></i>
                            </div>
                            <div className="ms-3">
                                <h6 className="fw-bold mb-1">Materi & Tugas Interaktif</h6>
                                <p className="small opacity-75 mb-0">Akses modul, video, PDF, serta tugas Quizizz, Liveworksheets, dan platform edukasi lainnya.</p>
                            </div>
                        </div>
                    </div>
                    <div className="col-md-6">
                        <div className="d-flex align-items-start">
                            <div className="bg-warning text-dark rounded-circle d-flex align-items-center justify-content-center shadow-sm flex-shrink-0" style={{ width: '45px', height: '45px' }}>
                                <i className="fas fa-laptop-code fs-5"></i>
                            </div>
                            <div className="ms-3">
                                <h6 className="fw-bold mb-1">CBT Aman & Cache Perangkat</h6>
                                <p className="small opacity-75 mb-0">Jawaban tersimpan otomatis di perangkat dan terverifikasi masuk ke database saat dikirim.</p>
                            </div>
                        </div>
                    </div>
                    <div className="col-md-6">
                        <div className="d-flex align-items-start">
                            <div className="bg-warning text-dark rounded-circle d-flex align-items-center justify-content-center shadow-sm flex-shrink-0" style={{ width: '45px', height: '45px' }}>
                                <i className="fas fa-pen-nib fs-5"></i>
                            </div>
                            <div className="ms-3">
                                <h6 className="fw-bold mb-1">Koreksi Uraian & Objektif</h6>
                                <p className="small opacity-75 mb-0">Penilaian otomatis soal objektif serta koreksi manual transparan untuk soal uraian/essay.</p>
                            </div>
                        </div>
                    </div>
                    <div className="col-md-6">
                        <div className="d-flex align-items-start">
                            <div className="bg-warning text-dark rounded-circle d-flex align-items-center justify-content-center shadow-sm flex-shrink-0" style={{ width: '45px', height: '45px' }}>
                                <i className="fas fa-chart-pie fs-5"></i>
                            </div>
                            <div className="ms-3">
                                <h6 className="fw-bold mb-1">Analisis Butir Soal</h6>
                                <p className="small opacity-75 mb-0">Evaluasi tingkat kesukaran dan kelayakan setiap soal per kelas secara otomatis.</p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <div className="mt-5 mt-lg-auto pt-4 border-top border-light border-opacity-25 position-relative" style={{ zIndex: 2 }}>
                <p className="small mb-0 opacity-75">
                    <i className="fas fa-shield-alt me-2"></i>&copy; {new Date().getFullYear()} AGIS Primary School — <em>To Be a Lifelong Learner</em>
                </p>
            </div>
        </div>

        {/* PANEL KANAN: FORM LOGIN */}
        <div className="col-lg-5 d-flex align-items-center justify-content-center p-4 p-md-5 bg-white position-relative">
            <div className="w-100" style={{ maxWidth: '420px' }}>
                <div className="text-center mb-4">
                    <img src={AGIS_LOGO} alt="AGIS Primary School" className="mb-3 rounded-circle shadow-sm d-lg-none" width="70" height="70" style={{ objectFit: 'contain' }} />
                    <h2 className="fw-bold text-dark mb-1">Masuk Akun</h2>
                    <p className="text-muted small">AGIS Primary School — <em>To Be a Lifelong Learner</em></p>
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
                            style={{ background: '#d4af37', borderRadius: '12px', fontSize: '1.1rem', transition: 'all 0.3s' }}>
                        {loading ? (
                            <><i className="fas fa-spinner fa-spin me-2"></i> MEMPROSES...</>
                        ) : (
                            <><i className="fas fa-sign-in-alt me-2"></i> MASUK SEKARANG</>
                        )}
                    </button>
                </form>

                <div className="text-center mt-4">
                    <p className="small text-muted mb-0">Lupa password atau kendala login? <br/><span className="text-success fw-bold">Hubungi Admin / Wali Kelas AGIS Primary School</span></p>
                </div>
            </div>
        </div>
      </div>
    </>
  );
}
