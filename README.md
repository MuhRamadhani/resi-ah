# Resi AH

Dashboard internal operasional **Resi AH** untuk memvalidasi resi pembayaran, mengelola data payment dari WhatsApp, mengatur whitelist, mencocokkan transaksi otomatis, dan mengekspor laporan PDF.

## Fitur Utama

- **Dashboard Validasi**: Pantau status resi (Pending, Approved, Rejected), indikator hasil OCR (`OCR`, `OCR AI`, `Gagal OCR`, `Belum OCR`), filter duplikat lintas grup, serta **Export PDF** (`Export Pending` / `Export Approved`) otomatis tanpa duplikat.
- **Payment & Whitelist WA**: Parsing otomatis pesan payment dari WhatsApp, sortir nominal/status, edit inline tag member & note, lihat teks asli dengan animasi, serta pencarian & manajemen Whitelist (`500k+` / `<500k`) dan toggle Auto-Approved Note.
- **Auto Match & Transaksi**: Unggah bukti mutasi/transaksi, pencocokan otomatis (OCR), dan ringkasan riwayat transaksi harian.
- **Laporan Bulanan & Grup**: Rekap performa bulanan, pembuatan grup WhatsApp massal, manajemen penyimpanan, daftar blokir, koneksi WA, dan pengaturan notifikasi.
- **Tampilan Nyaman & Responsif**: Dukungan Light/Dark Mode, **Custom Tema Warna** (preset & color picker), mode layar penuh (Fullscreen), serta navigasi bawah khusus untuk perangkat mobile.

## Teknologi

- React 18 + Vite + TypeScript
- Tailwind CSS + Framer Motion
- Supabase (Auth, PostgreSQL, Realtime, Edge Functions)
- jsPDF & jsPDF-AutoTable untuk export PDF

## Konfigurasi Lingkungan

Salin file `.env.example` menjadi `.env` lalu isi kredensial proyek Anda:

```env
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<anon-publishable-key>
```

> Jangan pernah menyimpan `service_role` key atau kredensial rahasia di sisi client atau di repositori publik.

## Menjalankan Secara Lokal

```bash
npm install
npm run dev
```

Untuk membangun versi produksi:

```bash
npm run build
npm run preview
```

## Keamanan

- Seluruh halaman admin dilindungi oleh pemeriksaan sesi login dan verifikasi peran admin (`user_roles`).
- Tidak ada secret key yang disimpan di kode frontend; seluruh akses hak tinggi dilakukan melalui backend/Edge Functions.
- Untuk lingkungan produksi, pastikan kebijakan Row Level Security (RLS) aktif pada seluruh tabel database dan konfigurasi domain CORS pada Edge Functions dibatasi sesuai domain aplikasi Anda.
