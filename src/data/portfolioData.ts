export type StationId =
  | 'overview'
  | 'workbench'
  | 'corkboard'
  | 'toolrack'
  | 'radio'
  | 'window'
  | 'windowLeft'
  | 'windowRight';

export interface PlaceholderEntry {
  title: string;
  meta: string;
  description: string;
  tags?: string[];
}

export interface ProjectItem {
  title: string;
  date: string;
  description: string;
  imageUrl: string;
  liveUrl?: string;
  liveLabel?: string;
  githubUrl?: string;
  technologies: string[];
  status: 'active' | 'discontinued';
}

export interface CertificationItem {
  title: string;
  issuer: string;
  date: string;
  imageUrl: string;
}

export interface SkillPinNote {
  id: string;
  title: string;
  shortTitle: string;
  meta: string;
  color: string;
  accent: string;
  summary: string;
  tags: string[];
  highlights: string[];
}

export interface ProfileCardData {
  name: string;
  callsign: string;
  role: string;
  badge: string;
  avatarUrl: string;
  resumeUrl: string;
  resumeFileName: string;
  email: string;
  phone: string;
  website: string;
  education: string;
}

export interface ContactConfig {
  formspreeId: string;
  email: string;
  githubUrl: string;
  githubHandle: string;
}

export interface StationContent {
  id: Exclude<StationId, 'overview'>;
  title: string;
  subtitle: string;
  hoverLabel: string;
  hoverSub: string;
  intro: string;
  footerLabel: string;
  profile?: ProfileCardData;
  projects?: ProjectItem[];
  certifications?: CertificationItem[];
  contact?: ContactConfig;
  entries?: PlaceholderEntry[];
  telemetry?: { label: string; value: string; tone?: 'normal' | 'alert' | 'ok' }[];
}

export const STATION_CONTENT: Record<Exclude<StationId, 'overview'>, StationContent> = {
  workbench: {
    id: 'workbench',
    title: 'Meja Dev & Lab Perbaikan PC',
    subtitle: '10 proyek desktop, web, dan AI',
    hoverLabel: 'Meja Dev & Lab PC',
    hoverSub: 'Dual Monitor, PC Terbuka & 10 Proyek · Klik untuk lihat',
    footerLabel: '10 Proyek Terarsip',
    intro:
      'Aplikasi desktop Windows, web, dan alat bantu browser yang saya buat untuk keperluan harian.',
    projects: [
      {
        title: 'In Game Tracker (IGT)',
        date: '2026-11-22',
        description:
          'Aplikasi Windows untuk mencatat koleksi game PC (Steam, Epic, Ubisoft, Xbox/Game Pass), jam main, FPS, 1% low, dan frametime. Pakai Win32 overlay lewat ETW/PresentMon tanpa injeksi DLL, plus fitur ekspor kartu benchmark 4K.',
        imageUrl: '/project/ingametracker.png',
        liveUrl: 'https://github.com/faaadelmr/ingametracker/releases/latest',
        liveLabel: 'Unduh Installer Windows',
        githubUrl: 'https://github.com/faaadelmr/ingametracker',
        technologies: ['Rust', 'TypeScript', 'Win32 Overlay', 'Windows ETW', 'C#'],
        status: 'active',
      },
      {
        title: 'ohmycode',
        date: '2026-04-24',
        description:
          'Workspace Git dan papan Kanban di browser yang jalan langsung dari terminal lewat npx ohmycode. Bisa cek perubahan dan commit Git, atur tugas ala VS Code, akses dari System Tray, pilih folder lokal OS, dan ganti dari 30+ tema.',
        imageUrl: '/project/ohmycode.png',
        liveUrl: 'https://www.npmjs.com/package/ohmycode',
        liveLabel: 'Buka di npm (v1.0.8)',
        technologies: ['Svelte 5', 'TypeScript', 'TailwindCSS 4', 'DaisyUI', 'Node.js CLI'],
        status: 'active',
      },
      {
        title: 'Lunga Resume',
        date: '2026-02-15',
        description:
          'Aplikasi pembuat CV ATS-friendly dengan pilihan template, pratinjau langsung, bantuan AI untuk merapikan isi tulisan, serta generator surat lamaran dan pengunduran diri.',
        imageUrl: '/project/lungaresume.png',
        liveUrl: 'https://lungaresume.vercel.app/',
        technologies: ['Next.js', 'TypeScript', 'React', 'TailwindCSS', 'AI'],
        status: 'active',
      },
      {
        title: 'BabynumTime',
        date: '2025-12-10',
        description:
          'Aplikasi untuk mencatat jadwal minum dan buang air besar bayi, dilengkapi fitur AI untuk membantu mengenali pola tangisan bayi.',
        imageUrl: '/project/babynumtime.png',
        liveUrl: 'https://babynum.vercel.app/',
        githubUrl: 'https://github.com/faaadelmr/BabynumTime.git',
        technologies: ['Next.js', 'TypeScript', 'TailwindCSS', 'Firebase'],
        status: 'active',
      },
      {
        title: 'Rekonmatch',
        date: '2025-10-09',
        description:
          'Alat bantu mencocokkan data Excel massal tanpa repot menulis rumus VLOOKUP atau MATCH. Tinggal unggah file, pilih kolom pencarian, lalu lihat hasilnya.',
        imageUrl: '/project/rekonmatch.png',
        liveUrl: 'https://rekonmatch.pages.dev/',
        githubUrl: 'https://github.com/faaadelmr/rekonmatch.git',
        technologies: ['Next.js', 'TypeScript', 'TailwindCSS'],
        status: 'active',
      },
      {
        title: 'bayarGess',
        date: '2025-07-09',
        description:
          'Aplikasi split bill pakai AI untuk membaca foto struk dan membagi rincian menu secara otomatis saat makan bareng teman.',
        imageUrl: '/project/bayargess.png',
        liveUrl: 'https://bayargess.vercel.app/',
        githubUrl: 'https://github.com/faaadelmr/bayarGess.git',
        technologies: ['Next.js', 'TypeScript', 'React', 'TailwindCSS'],
        status: 'active',
      },
      {
        title: 'PDF-adel',
        date: '2025-07-09',
        description:
          'Alat olah file PDF yang berjalan sepenuhnya di browser. File tidak pernah diunggah ke server, jadi aman untuk dokumen pribadi.',
        imageUrl: '/project/PDF-adel.png',
        liveUrl: 'https://pdf-adel.pages.dev/',
        githubUrl: 'https://github.com/faaadelmr/pdf-adel.git',
        technologies: ['Next.js', 'JavaScript', 'React', 'TailwindCSS'],
        status: 'active',
      },
      {
        title: 'Battle Party',
        date: '2025-08-01',
        description:
          'Aplikasi buat Kaum Mendang-Mending yang suka membandingkan spesifikasi dan harga HP atau laptop sebelum beli.',
        imageUrl: '/project/battleParty.png',
        liveUrl: 'https://battleparty.vercel.app/',
        githubUrl: 'https://github.com/faaadelmr/KaumMendangMending.git',
        technologies: ['Next.js', 'React', 'TailwindCSS'],
        status: 'discontinued',
      },
      {
        title: 'cewe(k)alcer',
        date: '2025-05-18',
        description:
          'Halaman kumpulan tautan afiliasi dengan QR Code yang mendukung 3 marketplace: Shopee, TikTok Shop, dan Tokopedia.',
        imageUrl: '/project/cewekalcer.png',
        liveUrl: 'https://cewekalcer.pages.dev/',
        technologies: ['Next.js', 'TypeScript', 'TailwindCSS'],
        status: 'discontinued',
      },
      {
        title: 'Tanma',
        date: '2024-12-08',
        description:
          'Aplikasi laporan klaim harian untuk Asuransi Reliance dengan fitur ekspor data dan grafik laporan. Di dalamnya juga ada notulen rapat, manajemen user, chat internal, alat PDF, dan split bill.',
        imageUrl: '/project/tanma.png',
        liveUrl: 'https://mentanma.cyou',
        githubUrl: 'https://github.com/faaadelmr/tanma',
        technologies: ['Laravel', 'PHP', 'MySQL', 'JavaScript', 'TailwindCSS'],
        status: 'discontinued',
      },
    ],
  },
  corkboard: {
    id: 'corkboard',
    title: 'Papan Profil & Resume',
    subtitle: 'Fadel Muhamad Rifai: perjalanan karier, pendidikan, dan Resume',
    hoverLabel: 'Papan Profil & Resume',
    hoverSub: 'Profil, Perjalanan Karier ISOmedik & Resume (PDF)',
    footerLabel: 'Berkas Profil & Resume',
    profile: {
      name: 'Fadel Muhamad Rifai, S.Kom',
      callsign: 'FADEL, bukan PADEL',
      role: 'IT Junior & Web Developer',
      badge: 'ISOmedik · Tangerang, Indonesia',
      avatarUrl: '/picture.jpg',
      resumeUrl: '/resume/ats.pdf',
      resumeFileName: 'CV-ATS-Fadel-Muhamad-Rifai.pdf',
      email: 'faaadelmr@outlook.co.id',
      phone: '085156630686',
      website: 'faaadelmr.dev',
      education: 'Sarjana Ilmu Komputer (S.Kom) · Universitas Dian Nusantara (Lulus 2026)',
    },
    intro:
      'Manusia yang antusias dengan website, game, PC, dan teknologi lainnya. Suka mempelajari teknologi baru serta membuat sesuatu yang mempermudah pekerjaan ataupun kegiatan sehari-hari. I use AI btw.',
    telemetry: [
      { label: 'Posisi Saat Ini', value: 'IT Junior · ISOmedik', tone: 'ok' },
      { label: 'Pendidikan', value: 'S.Kom UNDIRA · Lulus 2026', tone: 'ok' },
    ],
    entries: [
      {
        title: 'Dari Administrasi Klaim Hingga IT Junior',
        meta: 'NOV 2023 - SEKARANG',
        description:
          'Saya mulai bekerja di ISOmedik dari posisi non-IT sambil menyelesaikan kuliah Ilmu Komputer di Universitas Dian Nusantara hingga lulus S.Kom pada 2026. Awalnya mengurus administrasi klaim harian, lalu pindah ke rekonsiliasi keuangan rumah sakit. Dari pekerjaan itu saya mulai membuat alat bantu sendiri sampai akhirnya masuk ke tim IT sebagai IT Junior.',
      },
      {
        title: 'IT Junior, ISOmedik',
        meta: 'FEB 2026 - SEKARANG',
        description:
          'Menulis query SQL untuk kebutuhan operasional IT, membuat dashboard laporan internal, mempelajari VB.Net untuk merawat sistem pendukung, serta mengecek dan memperbaiki PC karyawan yang bermasalah.',
        tags: ['SQL', 'Dashboard', 'VB.Net', 'Troubleshooting PC'],
      },
      {
        title: 'Finance Reconcile, ISOmedik',
        meta: 'OKT 2025 - FEB 2026',
        description:
          'Mencocokkan data tagihan rumah sakit (RS) dengan transaksi internal perusahaan, mencari selisih data, dan merapikan laporan keuangan medis.',
        tags: ['Data Reconciliation', 'Advanced Excel', 'Laporan Medis'],
      },
      {
        title: 'Administration Claim, ISOmedik',
        meta: 'NOV 2023 - OKT 2025',
        description:
          'Mengurus klaim peserta mulai dari input data awal, scan dokumen, sampai pengarsipan agar berkas klaim rapi dan mudah dicari.',
        tags: ['Administrasi Klaim', 'Integritas Data', 'Operasional'],
      },
    ],
  },
  toolrack: {
    id: 'toolrack',
    title: 'Rak Server & Dinding Sertifikasi',
    subtitle: 'Tech stack harian dan 15 sertifikat Codepolitan',
    hoverLabel: 'Rak Server & Sertifikasi IT',
    hoverSub: 'Server SQL/App, Tech Stack & 15 Sertifikat Codepolitan',
    footerLabel: '15 Sertifikasi Terverifikasi',
    intro:
      'Teknologi yang biasa saya pakai untuk web, dashboard internal, olah data, dan perawatan PC, ditambah 15 sertifikat Codepolitan.',
    entries: [
      {
        title: 'Frontend & Web Interaktif',
        meta: 'CORE STACK',
        description:
          'Tampilan web responsif, aplikasi SPA/SSR, alat browser lokal, sampai halaman web 3D.',
        tags: ['Next.js', 'React', 'SvelteKit', 'TypeScript', 'JavaScript', 'TailwindCSS', 'Bootstrap', 'Babylon.js'],
      },
      {
        title: 'Backend, Data & IT Operations',
        meta: 'BACKEND & IT',
        description:
          'Query SQL dan database relasional, aplikasi Laravel/PHP, perawatan sistem VB.Net, rekonsiliasi Excel, serta perbaikan PC.',
        tags: ['Rust', 'SQL', 'VB.Net', 'Laravel', 'PHP (OOP)', 'Python', 'MySQL', 'Oracle SQL', 'Firebase', 'PC Repair'],
      },
    ],
    certifications: [
      {
        title: 'Konsep Dasar Pemrograman Berorientasi Objek di PHP',
        issuer: 'Codepolitan',
        date: '2025-05-03',
        imageUrl: '/certified/OOPPHP.jpg',
      },
      {
        title: 'Pemrograman PHP',
        issuer: 'Codepolitan',
        date: '2025-04-20',
        imageUrl: '/certified/PemrogramanPHP.jpg',
      },
      {
        title: 'JavaScript Dasar',
        issuer: 'Codepolitan',
        date: '2025-04-15',
        imageUrl: '/certified/JavaScriptDasar.jpg',
      },
      {
        title: 'Menggunakan Bootstrap Framework',
        issuer: 'Codepolitan',
        date: '2025-04-15',
        imageUrl: '/certified/MenggunakanBootstrapFramework.jpg',
      },
      {
        title: 'Laravel 6 Intermediate',
        issuer: 'Codepolitan',
        date: '2025-04-10',
        imageUrl: '/certified/Laravel6Intermediate.jpg',
      },
      {
        title: 'Laravel 8x Fundamental',
        issuer: 'Codepolitan',
        date: '2025-04-10',
        imageUrl: '/certified/Laravel8xFundamental.jpg',
      },
      {
        title: 'GIT untuk Pemula',
        issuer: 'Codepolitan',
        date: '2025-04-08',
        imageUrl: '/certified/GITuntukPemula.jpg',
      },
      {
        title: 'Mengenal Pemrograman Komputer',
        issuer: 'Codepolitan',
        date: '2025-04-08',
        imageUrl: '/certified/MengenalPemrogramanKomputer.jpg',
      },
      {
        title: 'Penggunaan Database MySQL pada Pemrograman PHP',
        issuer: 'Codepolitan',
        date: '2025-04-08',
        imageUrl: '/certified/PenggunaanDatabaseMySQLpadaPemrogramanPHP.jpg',
      },
      {
        title: 'ORACLE DATABASE PROGRAMMING WITH SQL',
        issuer: 'Codepolitan',
        date: '2023-12-18',
        imageUrl: '/certified/ORACLEDATABASEPROGRAMMINGWITHSQL.jpg',
      },
      {
        title: 'Python Essentials 1',
        issuer: 'Codepolitan',
        date: '2023-06-10',
        imageUrl: '/certified/PythonEssentials1.jpg',
      },
      {
        title: 'Python Essentials 2',
        issuer: 'Codepolitan',
        date: '2023-06-10',
        imageUrl: '/certified/PythonEssentials2.jpg',
      },
      {
        title: 'Oracle Database Design',
        issuer: 'Codepolitan',
        date: '2023-06-07',
        imageUrl: '/certified/OracleDatabaseDesign.jpg',
      },
      {
        title: 'HTML dan CSS',
        issuer: 'Codepolitan',
        date: '2022-04-15',
        imageUrl: '/certified/HTMLdanCSS.jpg',
      },
      {
        title: 'Laravel Development',
        issuer: 'Codepolitan',
        date: '2022-03-01',
        imageUrl: '/certified/LaravelDevelopment.jpg',
      },
    ],
  },
  radio: {
    id: 'radio',
    title: 'Stasiun Radio & Mesh Uplink',
    subtitle: 'Kirim pesan langsung atau hubungi lewat GitHub',
    hoverLabel: 'Radio & Uplink Router',
    hoverSub: 'Kirim Pesan Langsung & GitHub',
    footerLabel: 'Saluran Transmisi Aktif',
    intro:
      'Ada pertanyaan, mau diskusi proyek, atau tertarik kerja sama? Kirim pesan lewat formulir radio di bawah, nanti langsung masuk ke email saya.',
    telemetry: [
      { label: 'Frekuensi', value: '144.80 MHz', tone: 'ok' },
      { label: 'Status Sinyal', value: 'SIAP TERIMA', tone: 'ok' },
    ],
    contact: {
      formspreeId: 'myzpzqbk',
      email: 'faaadelmr@outlook.co.id',
      githubUrl: 'https://github.com/faaadelmr',
      githubHandle: '@faaadelmr',
    },
  },
  window: {
    id: 'window',
    title: 'Jendela Barikade Depan',
    subtitle: 'Pantau gerombolan zombi di halaman depan',
    hoverLabel: 'Jendela Barikade Depan',
    hoverSub: 'Intip gerombolan zombi di depan gubuk',
    footerLabel: 'Pemantauan Perimeter',
    intro:
      'Papan barikade masih menahan zombi yang berkeliaran di luar. Tekan F untuk menyalakan senter kalau mau melihat lebih jelas di kabut gelap.',
    telemetry: [
      { label: 'Zombi Terdeteksi', value: '22 Aktif', tone: 'alert' },
      { label: 'Ketahanan Barikade', value: '78% Aman', tone: 'ok' },
      { label: 'Jarak Terdekat', value: '1.8 meter', tone: 'alert' },
      { label: 'Daya Generator', value: 'Stabil', tone: 'ok' },
    ],
  },
  windowLeft: {
    id: 'windowLeft',
    title: 'Jendela Tirai Kiri',
    subtitle: 'Intip sisi barat gubuk lewat celah tirai',
    hoverLabel: 'Jendela Tirai Kiri',
    hoverSub: 'Intip sisi kiri gubuk di balik tirai',
    footerLabel: 'Perimeter Sisi Kiri',
    intro:
      'Tirai kain menutupi cahaya dari dalam supaya zombi yang lewat di sisi kiri tidak langsung melihat ke dalam.',
    telemetry: [
      { label: 'Sektor Pantau', value: 'Sisi Kiri', tone: 'normal' },
      { label: 'Status Barikade', value: 'Tertutup Tirai', tone: 'ok' },
    ],
  },
  windowRight: {
    id: 'windowRight',
    title: 'Jendela Tirai Kanan',
    subtitle: 'Intip sisi timur gubuk lewat celah tirai',
    hoverLabel: 'Jendela Tirai Kanan',
    hoverSub: 'Intip sisi kanan gubuk di balik tirai',
    footerLabel: 'Perimeter Sisi Kanan',
    intro:
      'Beberapa zombi lewat di balik kabut sisi kanan. Tekan F kalau mau menyalakan senter untuk melihat lebih jelas di balik celah papan.',
    telemetry: [
      { label: 'Sektor Pantau', value: 'Sisi Kanan', tone: 'normal' },
      { label: 'Status Barikade', value: 'Tertutup Tirai', tone: 'ok' },
    ],
  },
};

export const SKILL_PIN_NOTES: SkillPinNote[] = [
  {
    id: 'frontend',
    title: 'Frontend & Web Interaktif',
    shortTitle: 'FRONTEND\n& WEB UI',
    meta: 'CORE WEB STACK',
    color: '#e5cd74',
    accent: '#8a5a14',
    summary:
      'Membuat tampilan web responsif, aplikasi SPA/SSR, alat browser yang jalan lokal tanpa upload ke server, sampai halaman 3D interaktif.',
    tags: ['Next.js', 'React', 'Svelte 5', 'TypeScript', 'JavaScript', 'TailwindCSS', 'Bootstrap', 'Babylon.js'],
    highlights: [
      'Lunga Resume, BabynumTime, bayarGess, dan PDF-adel dibuat dengan Next.js + TypeScript',
      'Workspace Git + Kanban (ohmycode) dibangun pakai Svelte 5 dan Tailwind 4',
      'Portofolio 3D interaktif dengan Babylon.js dan model GLB',
    ],
  },
  {
    id: 'backend',
    title: 'Backend, SQL & Database',
    shortTitle: 'BACKEND\n& SQL DB',
    meta: 'DATABASE & SERVER',
    color: '#8ecae6',
    accent: '#185478',
    summary:
      'Merancang database relasional, menulis query SQL untuk operasional harian IT, dan membuat aplikasi web backend dengan Laravel serta PHP OOP.',
    tags: ['Oracle SQL', 'MySQL', 'SQL Query', 'Laravel', 'PHP (OOP)', 'Python', 'Firebase'],
    highlights: [
      'Menulis query SQL untuk operasional harian dan laporan data di ISOmedik',
      'Sertifikasi Oracle Database Design dan SQL Programming dari Codepolitan',
      'Membuat aplikasi laporan klaim harian (Tanma) dengan Laravel dan MySQL',
    ],
  },
  {
    id: 'desktop',
    title: 'Desktop, CLI & Sistem',
    shortTitle: 'DESKTOP\nRUST & VB',
    meta: 'NATIVE & TOOLING',
    color: '#e6aa70',
    accent: '#853c16',
    summary:
      'Membuat aplikasi desktop Windows dengan Rust, merilis paket CLI di npm, dan merawat sistem internal berbasis VB.Net.',
    tags: ['Rust', 'Win32 Overlay', 'Windows ETW', 'VB.Net', 'C#', 'Node.js CLI', 'Git'],
    highlights: [
      'In Game Tracker (IGT): pelacak FPS dan 1% low pakai Win32 overlay tanpa injeksi DLL',
      'Merilis paket CLI ohmycode di npm (npx ohmycode)',
      'Merawat dan mengembangkan sistem internal berbasis VB.Net di ISOmedik',
    ],
  },
  {
    id: 'itops',
    title: 'IT Support & Hardware PC',
    shortTitle: 'IT SUPPORT\n& PC LAB',
    meta: 'HARDWARE & OPS',
    color: '#9fd19c',
    accent: '#235c2a',
    summary:
      'Diagnosa, perbaikan, rakit, dan upgrade hardware maupun software PC karyawan saat ada kendala kerja.',
    tags: ['PC Repair', 'Hardware Diag', 'OS & Driver', 'LAN / Cat6', 'Troubleshooting', 'Maintenance'],
    highlights: [
      'Mengecek dan memperbaiki PC karyawan yang bermasalah di ISOmedik',
      'Upgrade SSD/RAM, instal ulang OS dan driver, serta cek kesehatan komponen',
      'Setup jaringan lokal, konfigurasi workstation, dan bantuan teknis harian',
    ],
  },
  {
    id: 'data_ai',
    title: 'Data, Dashboard & AI',
    shortTitle: 'DATA OPS\n& AI DEV',
    meta: 'ANALYTICS & AI',
    color: '#e3dac4',
    accent: '#634c33',
    summary:
      'Membuat dashboard laporan internal, mencocokkan data rekonsiliasi Excel dalam jumlah banyak, dan memakai AI di aplikasi buatan sendiri.',
    tags: ['Dashboard BI', 'Rekonsiliasi Data', 'Advanced Excel', 'AI OCR / LLM', 'Automation'],
    highlights: [
      'Pernah pegang langsung Admin Klaim dan Finance Reconcile RS di ISOmedik',
      'Membuat Rekonmatch untuk pencocokan file Excel massal tanpa rumus manual',
      'Integrasi AI di Lunga Resume, bayarGess (baca struk), dan BabynumTime',
    ],
  },
];
