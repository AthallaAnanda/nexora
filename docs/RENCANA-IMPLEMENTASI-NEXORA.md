# NEXORA · Rencana implementasi dari nol

**Usulan arsitektur untuk MVP komersial** · [PRD v2.4](PRD-NEXORA.md) §3–7, §9–11 dan Appendix A–C. Keputusan awal dari pengguna adalah modular monolith dan DOKU. Pilihan teknologi lain di bawah adalah rekomendasi untuk diuji sebelum dikunci. Stack inti mengikuti [arsitektur NEXORA](architecture.md) dan PRD §10.1.

## 1. Keputusan teknis

**Gunakan Go untuk backend, React dan TypeScript untuk dashboard, PostgreSQL untuk data operasional dan analisis awal.** Gunakan satu aplikasi backend modular dengan dua jenis proses dari build yang sama. API melayani permintaan cepat. Worker menjalankan impor, analisis, pemantauan, laporan dan rekonsiliasi pembayaran.

| Kebutuhan produk | Pilihan awal | Alasan dan batas |
|---|---|---|
| Dashboard privat dengan tabel lebar, filter URL, drawer, grafik dan navigasi bolak-balik | React SPA, TypeScript, Vite, React Router, TanStack Query dan Table, Apache ECharts | Simpan filter yang bisa dibagikan di URL dan cache hasil berdasarkan workspace, run dan scope. Halaman publik untuk SEO dapat memakai rendering statis secara terpisah bila dibutuhkan. |
| API, webhook dan job yang banyak menunggu database atau provider | Go, net/http, chi, pgx, sqlc, migrasi SQL berversi | Batas concurrency per provider dan per tenant, timeout dan cancellation eksplisit. Jika tim hanya berpengalaman TypeScript, NestJS adalah alternatif dengan biaya belajar lebih rendah. Pilih setelah tim mencoba satu alur nyata. |
| Konsistensi SKU, akses, keputusan dan pembayaran | PostgreSQL, foreign key, unique constraint, transaksi dan row-level security | Mulai dari tabel fakta dan agregat per run. Ukur query plan dan beban tulis sebelum memisahkan database analitik. |
| Pekerjaan asinkron yang harus tahan retry | River dengan PostgreSQL, satu antrean per kelas kerja | Enqueue dalam transaksi yang sama dengan data sumber. Pisahkan kapasitas billing dari analisis panjang. Ukur umur job tertua, retry dan penggunaan koneksi. |
| Ekspor pelanggan dan histori impor | Object storage kompatibel S3, bucket privat | Upload terbatas, validasi format, checksum, retensi dan izin unduh sementara. Simpan metadata serta lineage di PostgreSQL. |
| Pencarian percakapan Indonesia dan AI | PostgreSQL full-text search, pg_trgm, kamus alias lokal, adapter model via API | Buat baseline keyword lalu uji semantic retrieval dengan pgvector pada data berlabel. Sertakan pencarian makna sebelum DISC-01 dinyatakan lulus. Pisahkan layanan Python jika tim perlu menjalankan model sendiri. |
| Login dan akses | OIDC terkelola, session cookie HttpOnly dan Secure, pemeriksaan CSRF | NEXORA mengelola membership dan izin per tugas. Validasi tenant dari sesi dan keanggotaan aktif pada setiap request. |
| Operasional | Container, managed PostgreSQL, object storage, log terstruktur, OpenTelemetry | Satu region awal sesuai kebutuhan data pilot. Siapkan backup, pemulihan, alert dan rollback sebelum data pelanggan masuk. |

**Pertimbangan bahasa.** Go sesuai untuk orkestrasi I/O dan layanan jangka panjang. Query analitik tetap perlu diuji dengan data realistis. Pilihan Go membawa dua toolchain. Gunakan kontrak OpenAPI tunggal untuk menghasilkan client TypeScript dan mendeteksi perubahan kontrak di CI. Jika SSR menjadi kebutuhan utama dashboard atau kompetensi tim sangat berbeda, catat ulang keputusan sebelum memperbanyak layar.

## 2. Struktur modular monolith

    apps/web/                    Dashboard baru
    backend/cmd/nexora/          Entrypoint dengan mode api dan worker
    backend/internal/
      identity/                  Sesi, workspace, membership, izin tugas
      catalog/                   Brand, produk, varian, toko, listing dan revisi mapping
      ingestion/                 Izin sumber, file, batch, normalisasi, deduplikasi
      intelligence/              Fakta, klasifikasi, tren, segmen, Evidence dan agregat
      discovery/                 Pencarian, Buying Intent, antrean dan jawaban
      decisions/                 Peluang, persetujuan, tindakan dan evaluasi
      reporting/                 Saved views, jadwal, alert dan ekspor
      billing/                   Subscription, invoice, checkout, DOKU dan hak layanan
      platform/                  Database, queue, observability dan konfigurasi
    contracts/                   OpenAPI, contoh payload dan fixture
    deploy/                      Container, migrasi, konfigurasi lingkungan

- Satu repository dan satu database. Setiap modul menjadi pemilik tunggal perubahan tabelnya. Modul lain memanggil fungsi aplikasi melalui kontrak Go. Definisikan query lintas modul lewat read model yang disetujui pemilik data.
- Gunakan transaksi lokal untuk perubahan yang harus atomik. Kirim pekerjaan lanjutan melalui antrean transaksional. Asumsikan job dapat dijalankan ulang. Terapkan idempotensi melalui unique key bisnis.
- Pisahkan model akses anggota dari entitlement langganan. Pengguna harus memenuhi keduanya. Pada request dan worker, set konteks tenant dalam transaksi, gunakan role database terbatas dan cek ulang izin sebelum menerbitkan hasil. Batasi petugas respons pada toko dan tugas yang diizinkan.
- Deploy web statis dan API pada origin yang sama melalui reverse proxy. API dan worker menggunakan image dan migrasi yang sama. Mulai dengan satu instance masing-masing, kemudian sesuaikan dari hasil pengukuran.

## 3. Alur yang menentukan desain

**Data ke keputusan.** Upload ekspor berizin → validasi dan pratinjau baris ditolak → rekonsiliasi dua toko → konfirmasi SKU ambigu → simpan versi input → antrekan Analysis Job → terbitkan Analysis Run → buka Evidence → simpan dan evaluasi tindakan. Jalankan filter di server. Untuk status job gunakan polling dengan jeda bertambah dan hentikan saat selesai.

Identitas item sumber memuat workspace, koneksi dan ID asal. Impor berulang tidak menggandakan fakta. Koreksi membuat revisi baru. Analisis mengikat revisi katalog, periode, sumber, konfigurasi, serta versi model. Publikasikan agregat dan bukti bersama secara atomik. Jika AI gagal, tampilkan hasil hitung yang tersedia beserta statusnya. Jika akses sumber dicabut, hentikan proses terkait dan cegah cache atau tautan lama membuka bukti.

**AI dan pencarian.** Lakukan klasifikasi per item yang berubah. Simpan label aspek, status ambigu, ID bukti, versi dan koreksi manusia. SQL menghasilkan angka. Model menyusun penjelasan berdasarkan data yang sudah difilter. Tolak referensi di luar scope dan angka yang tidak cocok. Ask AI menggunakan operasi baca yang diizinkan. Verifikasi negasi, slang, pertanyaan campuran, giveaway dan bundel dengan sampel yang dipisahkan dari data penyetelan.

**Risiko data utama.** Pastikan ada contoh ekspor dua toko yang benar-benar memuat listing, SKU, ulasan dan basis unit terjual serta satu sumber percakapan yang diizinkan. Bila field terpisah, uji kemampuan menggabungkan ID. Tampilkan Data Coverage per sumber. Riset kategori tanpa toko tetap mengikuti hak akses data pasar.

## 4. DOKU dan subscription

Rekomendasi pertama adalah **DOKU Checkout hosted dengan pembayaran per invoice**. NEXORA mengelola periode layanan dan mengirim pengingat renewal. Pelanggan menyelesaikan pembayaran berikutnya melalui checkout baru. Auto-debit merupakan keputusan lanjutan setelah merchant, metode, persetujuan pelanggan dan mekanisme pembatalan terverifikasi. [DOKU Checkout](https://developers.doku.com/accept-payments/doku-checkout) · [Recurring pada E-Wallet SNAP](https://developers.doku.com/accept-payments/direct-api/snap/integration-guide/e-wallet)

1. Owner meminta checkout melalui POST /api/workspaces/{id}/billing/checkout. Server menentukan invoice, nominal sesuai penawaran yang disetujui, mata uang dan periode. Simpan invoice serta payment attempt sebelum memanggil gateway. Gunakan referensi yang unik per lingkungan. Request berulang dengan kunci sama mengembalikan attempt yang sama.
2. Adapter menandatangani request sesuai panduan Checkout. Arahkan pengguna ke payment URL yang dikembalikan DOKU. Halaman kembali membaca status dari API NEXORA. Redirect browser tidak mengaktifkan akses. [Backend Integration](https://developers.doku.com/accept-payments/doku-checkout/integration-guide/backend-integration)
3. POST /webhooks/doku menerima notifikasi server. Verifikasi signature atas payload dan header sesuai kontrak integrasi, identitas merchant dan referensi invoice. Turunkan tenant dari referensi internal. Cocokkan nominal dan mata uang sesuai field yang tersedia. Simpan event valid secara durable sebelum memberi respons sukses. Karantina ketidaksesuaian dan jangan beri akses.
4. Worker mengunci invoice, memeriksa hasil dan mencatat pembayaran valid tepat sekali. Pada Checkout, abaikan FAILED sebagai pemicu penutupan invoice karena pelanggan dapat mencoba metode lain. Cegah event lama menurunkan status paid. [Notification Best Practice](https://developers.doku.com/get-started-with-doku-api/notification/best-practice)
5. Dalam satu transaksi, catat pembayaran, grant periode unik per subscription dan perbarui entitlement. Pisahkan pembayaran pertama dan renewal. Untuk BIL-08, pertahankan audit verifikasi petugas internal. Jika verifikasi manual masih wajib, tandai pembayaran sebagai menunggu verifikasi sampai petugas menyetujuinya. Hak Owner workspace tidak memberi akses verifikasi internal.
6. Rekonsiliasi timeout, status tertunda dan webhook yang hilang lewat Check Status sesuai ketentuan DOKU. Pembayaran kedua untuk periode yang sama masuk daftar pemeriksaan. Uji expiry, pembayaran terlambat, refund serta pencabutan akses sesuai kebijakan layanan yang disepakati. [Check Status Non-SNAP](https://developers.doku.com/get-started-with-doku-api/check-status-api/non-snap)

**Syarat sandbox.** Pisahkan secret dan data per lingkungan. Uji sukses, salah signature, nominal berbeda, redirect tanpa webhook, retry konkuren, FAILED lalu SUCCESS, timeout setelah create checkout, dan dua pembayaran untuk satu periode. Pastikan satu periode efektif, pembayaran pertama tidak masuk renewal, dan log bebas secret serta data pembayaran sensitif. [Simulate Payment and Notification](https://developers.doku.com/accept-payments/doku-checkout/integration-guide/simulate-payment-and-notification)

## 5. Urutan implementasi

Tahap adalah urutan dependensi. Durasi bergantung pada kapasitas tim dan kesiapan sumber. Selesaikan tiap tahap melalui UI, API, penyimpanan dan pengujian yang relevan.

| Tahap | Pekerjaan dan referensi PRD | Kriteria selesai |
|---|---|---|
| 0 · Validasi | Ambil sampel berizin, uji mapping manual, cek sandbox DOKU dan pilih provider identitas serta AI. | Matriks sumber, contoh kontrak, daftar izin dan keputusan stack tercatat. Fixture terpisah dapat dipakai saat akses produksi diproses. |
| 1 · Fondasi | Setup Go, web baru, CI, migrasi, OIDC, workspace, role, audit dan antrean. CAT-05, CAT-12. | Login dua workspace, akses silang ditolak lewat API dan job, session dan cache terisolasi. |
| 2 · Alur pertama | CAT, COM, SL. Impor ulang, SKU mapping, Products, Overview dan Evidence untuk Serum A. Mulai sandbox DOKU setelah identity siap. | 70 unit, 11 ulasan, rating 3,7. Uji 1/20 ke 4/20 dengan sumber asli. Overview ≤3 detik pada fixture yang diproses. |
| 3 · Intelligence | CI, TRD, OPP, SEG, AI. Tren, perbandingan, Opportunity Matrix, Analysis Library dan Ask AI. | Skenario parfum 6% → 12% → 6% setelah video dominan dikeluarkan. Tanpa data yang memadai, tahan klaim. Uji klasifikasi sesuai §9.7. |
| 4 · Tindak lanjut | DISC, AI-06, AI-10, AI-14–17. Antrean, status respons, approval, pelaksanaan, evaluasi, alert dan laporan. | Tugas dua admin konsisten, jawaban 09.12 tercatat 09.40 tetap menghasilkan 12 menit sejak 09.00. Koreksi tanggal memicu evaluasi ulang. |
| 5 · Komersial | BIL-01–08, DOKU Checkout, rekonsiliasi, entitlement, penggunaan, event GTM dan dashboard internal. | Replay webhook tidak memperpanjang akses dua kali. North Star dan renewal cocok dengan Appendix C. |
| 6 · Pilot | Uji beban, pemulihan backup, rotasi secret, pencabutan izin, retensi, pelatihan dan dukungan. | Semua Must Have yang berlaku lolos, dua impor nyata, sumber dan merchant produksi siap. Aktifkan dua brand awal lalu perluas ke enam sesuai §13. |

**Backlog pertama.** Buat satu alur berjalan dari login → pilih workspace → impor fixture → lihat hasil pemetaan → antrekan analisis → tampilkan metrik → buka bukti. Gunakan kontrak Appendix B sebelum membangun layar lain. Uji kegagalan impor, retry worker dan akses workspace kedua sejak awal. Secara terpisah, validasi satu checkout sandbox sampai webhook dan rekonsiliasi agar risiko pembayaran diketahui dini.

## 6. Keputusan yang masih terbuka

- Kompetensi tim dan ketersediaan waktu menentukan estimasi sprint. Ukur throughput pada alur pertama sebelum menjanjikan tanggal produksi. Kalender GTM 90 hari mengikuti kesiapan pilot pada §11.
- Pastikan metode pembayaran DOKU aktif, batas checkout, kebijakan pembayaran terlambat, refund dan apakah petugas masih perlu mengesahkan pembayaran otomatis. Uji sandbox sebelum memakai kredensial produksi.
- Tentukan kapasitas melalui sampel nyata. Pisahkan worker berat jika antrean melampaui jadwal pembaruan. Pertimbangkan search engine atau penyimpanan analitik khusus hanya setelah pengukuran menunjukkan PostgreSQL menghambat target.
- Gunakan §10.1, §10.2, §12.1 dan Appendix B sebagai acuan untuk kontrak OpenAPI.
