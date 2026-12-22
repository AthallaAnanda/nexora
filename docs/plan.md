# NEXORA — Master Development Plan

Target pengembangan mencakup seluruh PRD v2.4, sinkronisasi API otomatis tujuh platform, dashboard internal, dan kesiapan produksi. Rencana ini mengembangkan [Rencana Implementasi](RENCANA-IMPLEMENTASI-NEXORA.md) menjadi 13 tahap development dan dua tahap lanjutan.

## Baseline repository

Baseline pada branch main, commit 16c9ad7. React, TypeScript, Vite, Tailwind, TanStack Query dan Table, serta ECharts sudah tersedia. Shell Crisp Cool Neutral, kelima belas menu pelanggan, enam tab Product Detail, Evidence Drawer, Ask AI, dan Billing sudah memiliki tampilan. Halaman, respons AI, data, peran, dan pembayaran masih menggunakan simulasi atau state lokal. TypeScript dan build produksi web lulus. QA interaksi browser masih perlu dilakukan.

Backend Go, PostgreSQL, OpenAPI, autentikasi dan RBAC aktual, ingestion, sinkronisasi, analytics, dashboard internal, test suite otomatis, CI/CD, dan deployment belum tersedia. Gunakan kembali frontend yang ada dan ganti fixture per modul. Mock Serum A membagi 70 unit menjadi 42 dan 28 dari dua SKU. Fixture acuan Appendix A memakai empat SKU dengan 24, 16, 20, dan 10 unit.

## Cakupan dan arsitektur

Seluruh **82 requirement** Bab 7 dari [PRD v2.4](PRD-NEXORA.md) masuk backlog, termasuk Must Have, Should Have, dan Could Have. Aktivasi fitur bersyarat mengikuti ketersediaan kolom, izin, dan validasi sumber.

| Domain | Requirement | Jumlah |
|---|---|---:|
| Workspace dan katalog | CAT-01–13 | 13 |
| Social listening | SL-01–13 | 13 |
| Segmentasi | SEG-01–02 | 2 |
| Customer Discovery | DISC-01–04 | 4 |
| Commerce | COM-01–13 | 13 |
| Kompetitor | CI-01–08 | 8 |
| Tren | TRD-01–02 | 2 |
| Peluang | OPP-01–02 | 2 |
| AI, dashboard, dan Decisions | AI-01–17 | 17 |
| Billing | BIL-01–08 | 8 |

| Platform wajib | Target sinkronisasi otomatis |
|---|---|
| Shopee | Toko, katalog, listing, SKU, varian, unit terjual, transaksi, dan review |
| TikTok Shop | Toko, katalog, penjualan, review, dan hubungan produk dengan konten jika tersedia |
| Tokopedia | Toko, katalog, listing, penjualan, dan review |
| TikTok | Video, komentar, balasan, akun, engagement, keyword, hashtag, kreator, dan kompetitor |
| Instagram | Konten, komentar, balasan, akun, engagement, hashtag, dan kompetitor |
| X | Post, balasan, percakapan, akun, pencarian keyword, dan engagement |
| YouTube | Video, channel, komentar, balasan, pencarian, dan engagement |

Gunakan API langsung atau API penyedia data berlisensi dengan cakupan setara. Target sosial mencakup market research, social listening, Customer Discovery, dan pemantauan kompetitor sesuai PRD. Verifikasi hak komersial, histori, field, biaya, dan kemampuan pencarian sejak Tahap 0. Kekurangan akses wajib menghalangi rilis komersial.

Pertahankan frontend dan design system yang ada. Gunakan modular monolith Go dengan chi, pgx, sqlc, PostgreSQL RLS, River, serta storage privat kompatibel S3. API dan worker berjalan sebagai dua proses dari build yang sama. Pakai OpenAPI untuk menghasilkan client TypeScript dan TanStack Query untuk integrasi web. Pencarian memakai PostgreSQL full-text search, pg_trgm, dan pgvector. OIDC, AI, embedding, email, storage, dan hosting dapat dikonfigurasi melalui adapter. Gunakan DOKU Checkout hosted non-SNAP, OpenTelemetry, log terstruktur, Docker Compose lokal, serta staging dan produksi terpisah. Lihat [Arsitektur](architecture.md).

## Tahap development

### 0 — Audit repo dan validasi integrasi

Lacak kebutuhan melalui [matriks requirement](requirement-matrix.md) dan akses aktual melalui [validasi sumber](source-access.md).

- Petakan 82 requirement ke halaman, API, data, dan pengujian. Audit tombol, filter, formulir, serta state simulasi pada desktop, tablet, dan mobile.
- Selaraskan fixture Luma, Serum A, Cleanser C, Serum B, dan Parfum Mini dengan Appendix A–C.
- Catat autentikasi, akses, field, histori, pagination, retensi, biaya, rate limit, dan jalur sinkronisasi tiap platform. Verifikasi opsi API langsung dan penyedia berlisensi.
- Validasi OIDC, AI, embedding, email, storage, hosting, dan sandbox DOKU. Tetapkan kontrak sumber dan kebijakan data pelanggan.

**Lulus** jika setiap requirement punya tahap dan pengujian serta setiap platform punya matriks kemampuan dan status akses. Pengembangan dengan fixture dapat berjalan sambil menunggu persetujuan akses eksternal.

### 1 — Fondasi engineering

- Inisialisasi Go, mode nexora api dan nexora worker, migrasi SQL, sqlc, transaksi, dan River. Siapkan Docker Compose dengan PostgreSQL, storage, OIDC lokal, dan email pengujian.
- Bangun OpenAPI berdasarkan Appendix B, client TypeScript, pagination, sorting, validasi, format error, dan idempotensi. Tambahkan konfigurasi lingkungan, health checks, audit, event produk, dan observability.
- Siapkan CI untuk build, typecheck, migrasi, validasi kontrak, Go testing, Vitest, pengujian PostgreSQL, dan Playwright.

**Lulus** jika web, API, worker, database, dan storage berjalan lokal serta retry job menghasilkan satu perubahan efektif.

### 2 — Identitas, workspace, dan otorisasi

- Implementasikan login/logout OIDC, sesi dan pencabutannya, CSRF, onboarding, workspace switcher, brand, undangan, dan pengelolaan anggota.
- Terapkan CAT-05 dan CAT-12. Owner, Editor, Viewer, serta grant Sales Admin mengikuti PRD §3. Batasi Sales Admin pada tugas dan toko yang ditetapkan.
- Terapkan workspace_id, composite FK, dan RLS dengan role aplikasi non-owner tanpa BYPASSRLS. Periksa izin pada API, worker, Evidence, ekspor, storage, dan AI.
- Hubungkan Settings → Workspace, Brands, dan Members. Isolasi workspace simulasi. Mulai uji DOKU dan autentikasi konektor secara paralel.

**Lulus** jika dua workspace tetap terisolasi melalui navigasi, ID langsung, cache, worker, dan tautan lama.

### 3 — Katalog dan konfigurasi monitoring

- Implementasikan CAT-01–13, SL-01, SL-07, dan CI-01 pada Products, Listings, Monitored Assets, serta konfigurasi Competitors.
- Kelola master product, kategori, varian, alias, toko, listing, SKU mapping, keyword, hashtag, akun, aturan monitoring, dan produk pembanding.
- Tangani mapping matched, ambiguous, unmatched, dan rejected. Periksa ukuran, jumlah isi, bundel, tester, dan konsentrasi. Simpan revisi, koreksi, histori, dan konfirmasi penghapusan. Periksa kuota saat aktivasi objek.

**Lulus** jika katalog lintas toko dapat dikelola dari UI, perubahan bertahan setelah reload, dan run lama masih membuka versi asalnya.

### 4 — Ingestion dan sinkronisasi otomatis

Impor CSV melalui API mencakup izin per toko, unggah privat, validasi River, pratinjau, unduhan baris bermasalah, konfirmasi revisi dataset, deduplikasi lintas berkas, snapshot total toko dengan pengecekan izin, serta koreksi mapping SKU yang dapat dipulihkan dan dipakai lintas impor. UI Integrations untuk alur CSV sudah terhubung ke API dan diuji dari browser. Konektor feed terstandardisasi sudah mendukung izin per akun, Sync now, jadwal, status sinkronisasi, checkpoint, dan revisi record. Integrations menampilkan status konfigurasi ketujuh platform. Adapter langsung atau penyedia berlisensi, cakupan data tiap kanal, serta dua siklus API nyata masih dalam cakupan tahap ini.

Adapter X, Brandwatch, Meltwater, TikTok Display, media, komentar, dan balasan Instagram, detail pesanan Shopee/TikTok Shop/Tokopedia dan ulasan per listing Shopee, komentar dan balasan YouTube, serta sinkronisasi retur dan refund Shopee, TikTok Shop, dan Tokopedia sudah memiliki implementasi awal. Profil tanpa kredensial tetap terlihat dan belum aktif. Hasil sinkronisasi diterbitkan setelah siklus selesai. Pilot sosial dapat memakai CSV TikTok/X untuk akun yang diizinkan dan kurasi tautan terpisah. Validasi TikTok Social MCP Indonesia, agregat neto lintas pesanan, verifikasi sumber ulasan TikTok Shop/Tokopedia, serta rekonsiliasi dengan akun nyata masih tertunda.

- Implementasikan DATA-01–02, COM-03, COM-09, dan kontrak sumber PRD §4 dan §9. Buat alur izin sumber, kredensial, impor file berizin, pratinjau, laporan baris gagal, normalisasi, checksum, deduplikasi, provenance, dan revisi.
- Bangun kontrak konektor bersama untuk otorisasi, capability, initial backfill, sync inkremental, checkpoint, cursor, retry, token refresh, rate limit, status kesehatan, dan pencabutan akses. Simpan snapshot per tipe data. Pakai jadwal yang dapat dikonfigurasi, webhook bila tersedia, dan rekonsiliasi berkala.
- Implementasikan Shopee, TikTok Shop, Tokopedia, TikTok, Instagram, X, dan YouTube. Hubungkan Integrations untuk connect, reconnect, disconnect, sync now, status izin, coverage, freshness, dan pemulihan kegagalan.

**Lulus** jika ketujuh platform masing-masing melewati dua siklus API aktual yang direkonsiliasi. Uji overlap, duplikasi, token kedaluwarsa, dan pencabutan izin.

Pengujian API aktual ditunda sampai akses provider tersedia. Pengembangan dan pengujian alur dengan data simulasi tetap berjalan. Integrations menyediakan pratinjau hingga 20 ulasan terakhir yang diterbitkan per profil ulasan yang didukung.

Adapter feed ulasan TikTok Shop dan Tokopedia sudah diuji dengan sumber simulasi untuk kedua kanal. Adapter memvalidasi kanal dan ID listing sebelum publikasi serta mengosongkan detail ulasan yang disembunyikan. Aktivasi nyata menunggu API seller yang terverifikasi atau feed berlisensi dengan cakupan setara. [Validasi akses ulasan](source-access.md#ulasan-tiktok-shop-dan-tokopedia)

Sinkronisasi katalog TikTok Shop dan Tokopedia melalui Partner Center sudah diuji dengan respons simulasi. Produk dan SKU masuk sebagai snapshot sumber dengan status per kanal. Profil detail per produk menyimpan deskripsi, atribut, dan SKU serta harga dan stok yang tersedia dalam konteks TikTok Shop. Pemetaan ID listing Tokopedia untuk ulasan, harga dan stok Tokopedia, serta pencocokan dengan katalog master masih tertunda. [Konfigurasi katalog](../backend/README.md#katalog-tiktok-shop-dan-tokopedia)

Sinkronisasi katalog Shopee mengambil daftar listing, detail produk, dan detail varian bila tersedia. Snapshot mencakup deskripsi, atribut, harga, dan stok tersedia dari Shopee. Perubahan harga atau stok tanpa perubahan pada daftar produk serta rekonsiliasi dengan akun seller Indonesia masih perlu diverifikasi. [Konfigurasi katalog Shopee](../backend/README.md#katalog-shopee)

Integrations menyediakan pencarian bukti transaksi per ID pesanan dari adapter marketplace langsung. Owner dapat memeriksa status, SKU, jumlah dipesan, pembatalan terkonfirmasi, dan kasus retur atau refund dari akun yang sama. Akses rincian untuk Editor menunggu implementasi grant transaksi khusus. Unit neto untuk item yang tidak dibatalkan masih memerlukan verifikasi retur fisik dan cakupan sinkronisasi.

Integrations menampilkan jumlah rekaman terbit dan waktu pembaruan per stream dari generasi aktif. Adapter YouTube menambah pencarian video, channel, dan statistik. Instagram menambah Recent Media per hashtag. X menambah profil akun publik. Mount `token_file` mendukung pergantian token tanpa restart. Status kelulusan dipantau pada [bukti dua siklus API aktual](source-access.md#bukti-kelulusan-tahap-4).

### 5 — Analysis run, Overview, dan Evidence

Alur inti Tahap 5 tersedia di workspace login melalui **Overview**. Owner dan Editor dapat membuat atau membatalkan run. Worker River menghitung hasil dari revisi penjualan CSV yang telah dikonfirmasi, ulasan marketplace yang terbit, dan Social CSV yang cocok dengan aturan aktif. Overview, By Product, By Store, Product Detail, dan Conversation Explorer memakai hasil dan bukti run yang sama. Run memakai versi deterministik SQL dan menyimpan referensi dataset, katalog, serta aturan. Riwayat tetap menunjuk snapshot asal dan akses bukti diperiksa kembali setelah izin sumber berubah.

Fixture integrasi PostgreSQL memverifikasi 40 unit Shopee dan 30 unit TikTok Shop dari empat SKU, 11 ulasan dengan rating 3,7, 1/20 → 4/20, serta deduplikasi revisi. Uji browser mencakup alur impor, Overview, Product Detail, dan pencabutan izin. Unit dari CSV tetap diberi label sebagai unit yang dilaporkan CSV. Agregasi order/neto dari provider dan klasifikasi sentimen dengan model diteruskan di tahap commerce analytics dan AI sesuai cakupan tahap berikutnya.


- Implementasikan SL-02–08, COM-01–09, AI-03–04, dan AI-07–08. Ikat tiap run pada revisi dataset, katalog, aturan, periode, dan model. Hitung agregat di SQL dan publikasikan bersama Evidence secara atomik.
- Tangani retry, pembatalan, job konkuren, dan run lama yang selesai terlambat. Gunakan hasil valid terakhir saat run baru gagal.
- Hubungkan Overview, Products, By Store, Product Detail, Evidence Drawer, dan Conversation Explorer ke API. Ambil run aktif dari backend. Pertahankan filter URL, tanggal kustom, timezone, data mode, scope bukti, dan pemulihan fokus serta posisi gulir. Lengkapi state loading, empty, stale, partial, dan akses dicabut.

**Lulus** jika Serum A mencapai 40 unit Shopee dan 30 unit TikTok Shop dari empat SKU, 11 review, rating 3,7, dan keluhan 1/20 → 4/20 atau +15 poin persentase. Impor ulang mempertahankan angka. Overview tampil dalam ≤3 detik pada fixture yang sudah diproses.

### 6 — Social listening dan commerce analytics

Social Stream dan Review Stream di workspace login membaca snapshot Evidence yang sama dengan Overview. Pengguna dapat memilih run, memfilter platform dan teks, serta mengurutkan hasil sebelum pagination. Social Stream menampilkan aturan yang cocok, tipe konten, akun sumber, dan ID konten induk jika tersedia. Review Stream menampilkan distribusi serta rata-rata rating dalam cakupan filter, dan dapat dibuka dari Product Detail dengan produk serta run yang sama. Server menyembunyikan snapshot ketika izin bukti yang mendasarinya dicabut. Run lama menampilkan metadata yang sudah tersimpan ketika run dibuat.

Analysis run juga menangkap mention dari adapter native X, TikTok Display, Instagram, dan YouTube setelah siklus sinkronisasi selesai. Rekaman API dan Social CSV dengan ID platform yang sama dihitung sekali. Social Stream menampilkan dan mengurutkan metrik suka, komentar atau balasan, bagikan atau repost, serta tayangan sesuai field yang tersedia. Snapshot kehilangan akses saat koneksi dicabut atau provider menolak otorisasi. Retry parsial belum membuka kembali akses.

Adapter `licensed_social` memasukkan konten dari feed yang memenuhi kontrak NEXORA ke analysis run. ID asli platform dipakai untuk deduplikasi dengan API native dan Social CSV. Social Stream menampilkan akun, induk, utas, dan jumlah pengikut jika dilaporkan bersama rekaman. Migrasi 037 mencegah snapshot terbit sebelum penarikan konten terlihat kembali ketika provider menerbitkan ulang konten. Cakupan aktual keempat platform dan adapter feed tetap menunggu rekonsiliasi dengan akun berizin. [Kontrak feed](../backend/README.md#feed-sosial-berlisensi)

Run baru setelah migrasi 038 dapat mengambil profil publik X dan YouTube yang sudah tersinkron berdasarkan ID penulis. Social Stream menampilkan nama, handle X, waktu observasi, serta pengikut atau subscriber jika tersedia. Perubahan izin profil dapat menyembunyikan informasi profil sambil mempertahankan mention yang masih berizin. [Konfigurasi profil sosial](../backend/README.md#pencarian-dan-profil-sosial)

Social Stream menampilkan kontribusi semua utas yang dapat ditelusuri pada periode run, periode pembanding, atau keduanya. Pangsa setiap utas memakai seluruh mention dalam cakupan filter sebagai pembagi, termasuk yang tidak memiliki ID utas. Pengguna dapat memilih satu utas untuk membuka rekaman pendukung. Untuk Social CSV, rantai komentar dan balasan perlu mencapai post dalam generasi izin serta akun yang sama. Run baru setelah migrasi 033 menyimpan ID utas jika tersedia.

Run baru setelah migrasi 044 menyimpan atribusi kreator dan kampanye ketika feed berlisensi mengirim ID eksplisit. Social Stream memisahkan kelompok berdasarkan platform dan profil sumber serta memakai seluruh mention dalam cakupan filter sebagai pembagi. Pemilihan kreator atau kampanye membuka mention pendukung pada run yang sama. Atribusi aktual dan ketersediaan bukti afiliasi masih perlu divalidasi dengan provider. [Kontrak feed](../backend/README.md#feed-sosial-berlisensi)

Overview workspace menampilkan pesanan marketplace tersinkron, pembatalan penuh, dan kasus retur atau refund untuk Owner. Evidence menyimpan ID, status, waktu, profil, serta revisi sumber pada run yang sama. Pesanan dikelompokkan berdasarkan tanggal pembuatan dalam zona waktu workspace. Kasus hanya ditautkan pada pesanan dari akun dan kanal yang sama. Nominal mengikuti data kasus dan belum dipakai untuk menghitung pembayaran refund atau unit neto. Ringkasan menampilkan cakupan pesanan berstatus dan hanya menghitung pembatalan penuh ketika status pesanan menyatakan CANCELLED.

Snapshot transaksi juga menyimpan rincian item dan revisi pemetaan katalog. Profil order dapat mengikat akun marketplace ke toko melalui konfigurasi catalog_store_id. Pemetaan mensyaratkan toko aktif di workspace dan kanal yang sama, ID listing eksternal yang cocok, serta SKU yang sama. Katalog baru tidak mengubah run lama. Owner dapat membuka pesanan dari Product Detail atau rincian toko. Cakupan produk hanya memakai item yang terpetakan ke produk tersebut. Run setelah migrasi 036 juga menyimpan item kasus retur atau refund yang terhubung ke item pesanan. Partner Center memakai referensi baris pesanan. Shopee memakai kecocokan listing dan atribut varian atau SKU yang tersedia, dengan satu kandidat pada pesanan asal. Kecocokan yang ambigu tetap terlihat pada kasus di cakupan pesanan atau toko. Cakupan produk menyembunyikan nominal seluruh kasus dan menampilkan nominal per item dari sumber jika tersedia.

Cakupan profil publik kanal lain dan rekonsiliasi retur fisik masih bagian dari Tahap 6. Penghitungan ulang tren setelah mengeluarkan utas terbesar tetap mengikuti Tahap 7.

Migrasi 039 menambahkan bukti pengiriman balik Shopee untuk profil `returns` yang mengaktifkan `reverse_tracking`. Overview dan rincian produk atau toko menampilkan waktu paket sampai ke seller pada kasus yang memenuhi syarat. Snapshot menampilkan unit neto nol untuk pembatalan terkonfirmasi. Jumlah unit yang diterima per SKU, cakupan logistik di luar pembaruan daftar retur, dan verifikasi dengan akun seller Indonesia masih tertunda. [Konfigurasi konektor](../backend/README.md#retur-dan-refund-marketplace)

Migrasi 040 menambahkan rekonsiliasi unit neto per item dari feed berizin yang mengirim hitungan pemenuhan dan penerimaan retur fisik. Run mencocokkan profil pesanan, ID baris, SKU, jumlah dipesan, dan cutoff. Rincian item menyimpan referensi bukti dan revisi feed. Overview dan rincian produk atau toko menampilkan total neto ketika seluruh cakupan memiliki bukti, atau subtotal item tercakup jika bukti masih parsial. Ringkasan mengikuti run serta filter produk dan toko. Rekonsiliasi terhadap ledger aktual masih tertunda. [Kontrak rekonsiliasi](../backend/README.md#rekonsiliasi-unit-per-item)

Customer Voice di workspace login menampilkan tema per produk dari run yang sama. Aturan frasa bahasa Indonesia versi pertama menyimpan label pada setiap kutipan dan menangani pemisah antarklausa serta negasi yang umum. Beberapa tema dapat muncul pada satu kutipan, dengan hitungan mention dan ulasan tetap terpisah. Tema motivasi harga, keluhan kemasan, keengganan membeli, permintaan varian, dan niat retur membuka bukti pada produk serta periode yang sama. Product Detail menyediakan tautan ke tema produknya. Run lama mempertahankan hasil awal, dan run baru diperlukan untuk mendapatkan tema. Validasi klasifikasi model, koreksi manusia, dan pengukuran macro-F1 tetap mengikuti Tahap 8.

Migrasi 041 menambahkan pemeriksaan informasi listing untuk ulasan Shopee yang dapat diatribusikan ke satu akun seller, toko, dan ID listing. Customer Voice menampilkan pertanyaan ukuran berulang, snapshot judul, deskripsi, atribut, serta saran uji judul jika ukuran SKU satuan didukung bukti. Migrasi 042 menambahkan topik cara pakai dan komposisi. Migrasi 043 menghubungkan snapshot Partner Center TikTok Shop dan Tokopedia ke feed ulasan berizin melalui pemetaan ID produk, ID listing eksternal, dan toko yang dikonfigurasi. Product Detail dan Review Stream menyediakan tautan dengan cakupan run yang sama. Pemetaan dan data yang diterbitkan masih perlu direkonsiliasi pada akun seller aktual. [Konfigurasi pemeriksaan listing](../backend/README.md#pemeriksaan-informasi-listing)

- Selesaikan SL-01–13 dan COM-01–13. Hubungkan Social Stream, Review Stream, Customer Voice, dan tab Feedback pada Product Detail. Dukung filter, sorting, kolom, pagination server, profil, konteks post induk, engagement, distribusi bintang, dan reviewer tersamarkan.
- Hitung tema, sentimen per aspek, motivasi, kontribusi thread, kreator, dan kampanye sesuai bukti. Pisahkan koreksi manusia dari teks asli.
- Telusuri unit sampai SKU serta order, pembatalan, retur, dan refund jika transaksi mendukungnya. Periksa judul, deskripsi, dan atribut listing terhadap kebutuhan pelanggan.

**Lulus** jika seluruh metrik dapat ditelusuri ke pembilang, pembagi, periode, dan sumber. UI membedakan nol, nilai kosong, dan data yang izinnya dicabut.

### 7 — Market intelligence dan Opportunity Discovery

Market Trends di workspace login memakai snapshot run Market atau Combined. Topik berupa frasa literal pada teks mention. Pengguna dapat membatasi sampel menurut platform dan aturan monitoring yang aktif saat capture. Pangsa mengikuti seluruh mention pada sampel yang dipilih. Dua periode memakai durasi dan zona waktu run yang sama. Snapshot menghitung ulang jumlah topik dan total sampel pada kedua periode setelah utas dominan periode run dikeluarkan. Perubahan persentase ditahan saat himpunan sumber teramati berbeda. Fixture Parfum Mini memverifikasi 12/200 → 36/300 dan 12/200 setelah Video V dikeluarkan. [Fixture PostgreSQL](../backend/internal/analysis/trends_test.go)

Migrasi 045 menambahkan benchmark percakapan ke Product Detail dan Competitors. Run Market atau Combined menyimpan produk pembanding, revisi, dan pilihan default selama capture. Pengguna dapat meninjau pembanding sementara serta membuka bukti volume, sinyal sentimen, dan tema per produk. Mention ambigu dikeluarkan dari benchmark. Klaim perbandingan langsung memerlukan kategori dan cakupan sumber teramati yang sama. [Fixture PostgreSQL](../backend/internal/analysis/benchmark_test.go)

Migrasi 046 menangkap observasi listing manual untuk produk sendiri dan kompetitor. Benchmark menampilkan marketplace, varian, kemasan, harga normal, harga promo, rating, waktu, dan rujukan sumber yang tersedia. Harga per satuan memerlukan kategori, marketplace, tanggal pengamatan di zona waktu run, dan detail kemasan yang setara. Fixture browser mencakup harga 10 ml, bundel 2 × 10 ml, dan promo tanpa ukuran. [Cara mencatat observasi](../backend/README.md#benchmark-listing)

Migrasi 047 menambahkan label kebutuhan dan aspek ukuran berbasis frasa. Audience Insights menampilkan percakapan unik, kutipan, dan irisan kelompok. Opportunity Matrix menyajikan permintaan eksplisit ukuran mini dari percakapan serta kepuasan ukuran dari ulasan produk pada run Combined. Fixture memverifikasi 36/300 percakapan, 48/60 ulasan aspek, dan kepuasan berstatus Insufficient Data jika label aspek kosong. Saat dibuka dari Market Trends, matriks membawa run, aturan sampel, dan pengecualian utas. [Fixture PostgreSQL](../backend/internal/analysis/needs_test.go)

Migrasi 048 menambahkan pemeriksaan katalog pada Opportunity Discovery untuk produk dan ukuran target dalam ml. Snapshot menyimpan toko aktif dan pemetaan SKU. Lima status katalog menentukan apakah tim perlu memeriksa impor, mengonfirmasi varian, meninjau listing yang cocok, atau menjalankan uji minat setelah kelengkapan dikonfirmasi. Owner dan Editor dapat mencatat alasan, menyimpan filter ke Monitor List, dan mengembalikan peluang ke review. [Fixture PostgreSQL](../backend/internal/analysis/opportunity_test.go)

Migrasi 049 menghubungkan segmen pembelian ulang dengan pesanan native dan feed referensi pelanggan berizin. Run Business atau Combined menghitung pesanan unik per toko dan sumber. Owner dapat memeriksa cakupan pengaitan serta bukti pesanan tanpa membuka referensi pelanggan dari feed. Aktivasi aktual menunggu feed berizin. [Kontrak feed](../backend/README.md#segmen-pembelian-ulang)

Migrasi 050 mengurutkan peluang yang disimpan pada satu run dalam daftar Ready to test dan Monitor List. Urutan memakai sumber bukti independen, SKU terkonfirmasi, estimasi upaya dari tim, dan waktu bukti terbaru. Utas bersama dihitung sekali. Peluang dengan bukti yang terkonsentrasi pada satu utas tetap dalam Monitor List. Perubahan urutan manual dan pengembalian ke urutan otomatis menyimpan alasan dalam riwayat review. [Fixture PostgreSQL](../backend/internal/analysis/opportunity_priorities_test.go)

- Selesaikan CI-01–08, TRD-01–02, OPP-01–02, dan SEG-01–02. Hubungkan Market Trends, Competitors, Benchmark, Audience Insights, dan Opportunity Discovery.
- Bandingkan jumlah serta pangsa, konsentrasi utas, produk dengan cakupan setara, dan harga per satuan yang valid. Dukung pembanding sementara dan default tersimpan.
- Dukung riset tanpa toko, segmentasi kebutuhan serta pembelian berulang dengan ID transaksi berizin. Opportunity Matrix menampilkan dua sampel, bukti penyanggah, dan status data. Terapkan lima status katalog, aturan prioritas, Ready to test, Monitor list, serta histori perubahan.

**Lulus** jika Parfum Mini menghasilkan 6% → 12% → 6% setelah video dominan dikeluarkan. Bundel tetap terpisah dari satuan dan klaim ditahan saat bukti kurang.

### 8 — AI Insights, Analysis Library, dan Ask AI

Migrasi 051 menambahkan Analysis Library dan Saved Results ke workspace login. Product Complaints, Competitor Comparison, dan Variant Opportunities menghitung metrik berbasis aturan SQL dari run yang sudah selesai. Pengguna dapat meninjau periode efektif dan filter serta membuka bukti pembilang dan pembagi. Hasil tersimpan mempertahankan laporan, versi metode, dan konfigurasi awal. Pencabutan izin sumber menutup akses laporan dan bukti. [Uji API dan PostgreSQL](../backend/internal/identity/analysis_insights_test.go)

Migrasi 052 menambahkan pratinjau periode 7, 28, dan 90 hari penuh terakhir, pembuatan run dari Analysis Library, pembatalan dan retry snapshot, serta kuota bulanan workspace. Job aktif mencadangkan slot. Pembatalan dan kegagalan melepaskannya. Publikasi yang berhasil mencatat satu pemakaian. [Uji API dan PostgreSQL](../backend/internal/identity/analysis_lifecycle_test.go)

Ask AI tersedia dari pratinjau dan Saved Results di workspace login. Panel membawa run, periode, dan konfigurasi laporan. Pengguna dapat mengubah konteks produk, pembanding, kanal, atau toko di panel. Pertanyaan lanjutan memakai fokus sebelumnya selama konteks sama. Provider OpenAI opsional mengklasifikasikan fokus pertanyaan melalui keluaran terstruktur. Metrik dan Evidence tetap berasal dari SQL, termasuk ketika provider gagal. [Konfigurasi dan alur fallback](../backend/README.md#ask-ai)

Migrasi 053 menambahkan job klasifikasi opsional untuk sentimen, topik, aspek, dan kebutuhan di Analysis Library. Pemilik mengonfirmasi pengiriman teks ke provider per run. Job menyimpan versi dan progres, dengan hitungan SQL serta tautan Evidence pada tiap label setelah selesai. Evaluator macro-F1 tersedia. Uji kualitas masih menunggu minimal 60 mention held-out berlabel manusia. [Konfigurasi klasifikasi](../backend/README.md#klasifikasi-model) · [Protokol evaluasi](../backend/README.md#evaluasi-sentimen)

- Implementasikan AI-01–05, AI-07–09, dan AI-11–13. Klasifikasikan sentimen, topik, aspek, dan kebutuhan bahasa Indonesia. Simpan versi model, prompt, taxonomy, serta konfigurasi. Gunakan SQL untuk angka dan validasi klaim terhadap Evidence dalam scope yang sama.
- Bangun Product Complaints, Competitor Comparison, Variant Opportunities, Saved Results, periode relatif dengan tanggal efektif, kuota, batal, dan retry.
- Ask AI mewarisi konteks run, mendukung konteks @ dan pertanyaan lanjutan. Perubahan filter tetap di panel. Tampilkan Observation, Hypothesis, dan Suggested Test. Saat provider gagal, metrik valid tetap dapat dibuka.

**Lulus** jika macro-F1 ≥0,75 pada minimal 60 mention berlabel di luar data tuning. Semua klaim angka sesuai bukti. Uji slang, typo, negasi, konteks campuran, dan pemulihan tanpa mengulang ingestion.

### 9 — Customer Discovery dan Sales Admin

Customer Discovery di workspace login membaca percakapan dari run Market Data atau Both yang masih berizin. Pencarian kata kunci dan alias bahasa Indonesia menyediakan interpretasi filter yang dapat diedit, alasan Buying Intent, dan kandidat SKU dari katalog snapshot. Migrasi 054 menyimpan koreksi intent lintas snapshot untuk identitas sumber yang sama. Revisi usang menghasilkan HTTP 409. [Uji PostgreSQL](../backend/internal/identity/discovery_test.go) · [Uji browser](../apps/web/tests/browser/discovery.spec.ts)

Migrasi 055 menghubungkan Assignment Status ke Sales Admin Inbox. Owner mengelola grant toko. Owner dan Editor menugaskan atau mengalihkan percakapan ke petugas berizin. Petugas membuka percakapan dan SKU publik pada toko tugas. Pengalihan atau pencabutan akses menutup tautan lama bagi petugas terkait. [Uji PostgreSQL](../backend/internal/identity/sales_inbox_test.go) · [Uji browser](../apps/web/tests/browser/sales-inbox.spec.ts)

Migrasi 056 mencatat respons manusia pertama dari inbox dan menyelesaikan tugas dalam transaksi yang sama. Owner atau Editor dapat memverifikasi rujukan manual. Customer Discovery menampilkan First Response dan Unanswered 24h untuk tugas yang terhubung ke snapshot, dengan respons belum terverifikasi dilaporkan terpisah. [Panduan dan cakupan metrik](../backend/README.md#respons-manusia-pertama) · [Uji browser](../apps/web/tests/browser/first-response.spec.ts)

Migrasi 057 menambahkan catatan internal dan @mention pada tugas Customer Discovery dan Sales Admin Inbox. Penerima memiliki status baca sendiri. Akses mengikuti penugasan, grant toko, dan izin sumber. [Alur catatan](../backend/README.md#catatan-internal-dan-mention) · [Uji browser](../apps/web/tests/browser/discovery-notes.spec.ts)

Migrasi 058 menambahkan pencarian hybrid berbasis pgvector. Owner dapat mengindeks snapshot dengan persetujuan pemrosesan teks, sementara pengguna dapat membandingkan mode hybrid dan kata kunci pada filter yang sama. Evaluator offline mencatat precision@20, recall terhadap sampel yang dinilai, hasil yang terlewat, dan latensi. [Konfigurasi dan alur audit](../backend/README.md#pencarian-semantik-customer-discovery)

Migrasi 059 menambahkan sinkronisasi respons manusia dari feed sosial berlisensi yang mengirim bukti eksplisit. Balasan dicocokkan dengan ID pertanyaan, akun penjawab, toko, dan generasi izin. Metrik memisahkan bukti manual dan provider. [Kontrak sinkronisasi balasan](../backend/README.md#sinkronisasi-balasan-provider) · [Uji PostgreSQL](../backend/internal/identity/discovery_provider_reply_test.go)

Audit relevansi dengan data berlabel aktual dan verifikasi feed produksi masih terbuka.

- Implementasikan DISC-01–04, CAT-12, dan SEARCH-01–02. Gabungkan baseline keyword, kamus alias lokal, dan semantic retrieval berbasis pgvector. Tampilkan interpretasi filter yang dapat diedit serta alasan Buying Intent, status tugas, dan kandidat SKU.
- Hubungkan inbox tiga panel, assignment, pengalihan layanan, koreksi intent, catatan internal, dan @mention. Deduplikasi jawaban manusia pertama, pisahkan waktu jawab dan pencatatan, serta verifikasi rujukan. Sinkronkan respons jika platform mendukungnya.
- Ukur First Response dan Unanswered 24h. Jawaban dilakukan di sumber asli dan petugas menindaklanjuti melalui antarmuka berizin.

**Lulus** jika dua admin melihat status bersama dan revisi basi mendapat HTTP 409. Pertanyaan pukul 09.00, jawaban 09.12, dan catatan 09.40 menghasilkan 12 menit. Audit 20 hasil teratas dan sampel yang terlewat terhadap baseline keyword.

### 10 — Decisions, reporting, dan automation

Migrasi 060 menambahkan Decisions pada workspace login. Owner dan Editor dapat membuat usulan dari Saved Results atau prioritas peluang tersimpan, memilih indikator, menunjuk petugas, dan menetapkan Review Date. Keputusan menyimpan baseline dan bukti dari snapshot awal. Owner menyetujui, mengalihkan, menunda, melanjutkan, atau membatalkan. Owner atau petugas yang ditunjuk dapat mencatat pelaksanaan dan koreksi. Riwayat mencatat tiap perubahan. Catatan pelaksanaan menyimpan hari penuh pertama dalam zona waktu snapshot. [Uji PostgreSQL](../backend/internal/identity/decisions_test.go) · [Uji browser](../apps/web/tests/browser/decisions.spec.ts)

Migrasi 061 menambahkan evaluasi keputusan dari snapshot tindak lanjut. Owner memilih periode penuh dengan durasi baseline yang sama. Nexora memeriksa definisi indikator, aturan, dan cakupan sumber sebelum menyimpan hasil dan membuka bukti dari kedua periode. Koreksi pelaksanaan menandai evaluasi lama untuk dihitung ulang. [Panduan evaluasi Decisions](../backend/README.md#evaluasi-hasil-keputusan)

Migrasi 062 menambahkan Reports pada workspace login. Pratinjau dan ekspor CSV memakai snapshot Business atau Both serta filter produk dan toko yang sama. Saved views pribadi menyimpan snapshot dan filter untuk dibuka lintas sesi. Ekspor berjalan melalui River dan memeriksa izin pemohon serta sumber saat diminta, diproses, dan diunduh. [Panduan Reports](../backend/README.md#reports)

Migrasi 063 menambahkan jadwal harian dan mingguan untuk pemantauan. Owner dapat memilih produk, kanal, ambang, zona waktu, dan penerima, lalu melihat pratinjau, menjeda jadwal, atau membatalkan pemeriksaan yang masih antre. Worker River mencatat riwayat, mengirim notifikasi dalam aplikasi ketika ambang baru tercapai, dan memberi status sinkronisasi saat sumber terlambat. [Panduan pemantauan](../backend/README.md#pemantauan-terjadwal)

Migrasi 064 menautkan snapshot Market otomatis ke pemeriksaan ketika tidak ada hasil sebanding yang bisa dipakai dan sumber siap. Worker memakai pipeline Analysis Library dan kuota workspace. Jeda, pembatalan, atau pencabutan izin Owner mencegah publikasi yang belum selesai dan melepaskan reservasi. [Uji PostgreSQL](../backend/internal/identity/monitors_test.go)

Migrasi 065 menambahkan email opsional untuk setiap jadwal. Worker memakai alamat OIDC terverifikasi dan memeriksa kembali izin pembuat, penerima, serta bukti sebelum mengirim. Email memuat alasan dan tautan ke notifikasi yang bisa dibuka setelah masuk. Riwayat membedakan pesan yang diterima server email dan pengiriman yang belum dapat dikonfirmasi. [Panduan email pemantauan](../backend/README.md#email-pemantauan)

Migrasi 066 menambahkan pengingat dalam aplikasi untuk tugas Sales Admin yang belum dijawab selama 24 jam, keputusan terlaksana yang belum dievaluasi saat Review Date, dan kuota analisis saat mencapai 80% atau habis. Worker memeriksa kelayakan saat membuat pengingat. API memeriksanya kembali saat pengingat dibuka atau ditandai dibaca. Pengingat renewal menunggu data periode langganan dari Tahap 11. [Panduan pengingat workspace](../backend/README.md#pengingat-workspace)

- Implementasikan AI-06, AI-10, dan AI-14–17. Simpan peluang, bukti, baseline, indikator, pemilik, dan Review Date. Hubungkan usulan, persetujuan Owner, penugasan, pelaksanaan, penundaan, pembatalan, dan evaluasi pada tindakan yang sama.
- Simpan waktu efektif serta rujukan. Koreksi menandai evaluasi untuk dihitung ulang. Keluarkan hari pelaksanaan parsial dan tahan penilaian bila cakupan berubah.
- Hubungkan saved views, ekspor CSV per snapshot, pemicu, jadwal, riwayat pengiriman, notifikasi dalam aplikasi dan email, serta pengingat tugas, evaluasi, kuota, dan renewal. Terapkan pause, resume, cancel, deduplikasi, dan cek izin pembuat serta penerima saat pengiriman.

**Lulus** jika alur peluang → keputusan → pelaksanaan → evaluasi → laporan bekerja lintas sesi. Sumber kedaluwarsa hanya memberi status sinkronisasi dan pembatalan sebelum publikasi mencegah pengiriman.

### 11 — Billing dan subscription

Migrasi 067 menambahkan Pricing untuk Starter, Growth, dan Scale dengan kapasitas usulan, serta Settings → Billing pada workspace login. Owner dapat melihat periode akses, penawaran yang disetujui, kapasitas efektif, dan selisih pemakaian terhadap penawaran. Periode pilot yang diprovisi petugas mengendalikan kuota katalog, kursi anggota, dan reservasi analisis. Penawaran berbayar menunggu grant periode dari alur verifikasi pembayaran. Pengingat renewal membaca periode berlangganan yang sudah diberi grant. [Panduan penawaran dan kuota](../backend/README.md#pricing-dan-billing-workspace)

Migrasi 068 menghubungkan invoice, percobaan DOKU Checkout, dan riwayat notifikasi untuk workspace simulasi. Worker mengesahkan pembayaran melalui Check Status dan memberi akses satu kali setelah data transaksi cocok dengan invoice. Owner dapat membaca hasil dan meminta pemeriksaan ulang dari Settings → Billing. [Panduan DOKU Checkout sandbox](../backend/README.md#doku-checkout-sandbox)

Migrasi 069 menambahkan pemeriksaan invoice dan verifikasi oleh petugas internal di workspace simulasi. Jalur manual menyimpan bukti dan identitas petugas melalui operasi pemberian akses yang sama dengan rekonsiliasi otomatis. Uji akun DOKU sandbox, siklus perubahan paket, dan kebijakan penagihan untuk produksi masih terbuka. [Panduan verifikasi manual](../backend/README.md#verifikasi-manual-invoice-sandbox)

- Selesaikan BIL-01–08. Buat Pricing Starter, Growth, dan Scale, penawaran per workspace, kuota per unit, usage ledger, entitlement, meter sidebar dan Settings → Billing, add-on, upgrade, downgrade, pembatalan, serta pengelolaan histori sesuai izin dan retensi.
- Implementasikan DOKU Checkout hosted non-SNAP, invoice per periode, payment attempt, pembayaran awal, dan renewal manual. Redirect hanya membaca status. Verifikasi webhook sebelum menyimpan event, cocokkan pembayaran, dan rekonsiliasi lewat Check Status. Sediakan audit, penanganan konflik, dan verifikasi manual dengan izin petugas internal.
- Kunci harga, aturan pembayaran terlambat, refund, dan persetujuan manual sebelum aktivasi produksi.

**Lulus** jika duplikasi webhook, event terbalik, dan retry tidak menggandakan grant periode. Dua aktivasi konkuren dengan satu slot tersisa menghasilkan satu keberhasilan. Retry run menghasilkan maksimal satu debit. Pembayaran awal dan renewal tercatat sesuai definisi masing-masing.

### 12 — Dashboard internal dan kesiapan produksi

- Buat area /internal dengan izin tim internal, React dan API Go yang sama, serta agregat PostgreSQL. Bangun Acquisition Funnel, Pilot Progress, North Star, Health, Pilot Outcome, dan Renewal Rate.
- Sediakan input atau impor prospek, atribusi first-touch, koreksi event, filter cohort, penelusuran ID, histori perhitungan, dan pembatasan data aktual serta simulasi. Hubungkan event produk dari tahap awal.
- Jalankan QA terhadap 15 menu, enam tab Product Detail, dan dashboard internal pada desktop, tablet, mobile, serta keyboard. Audit kontrol simulasi, uji tujuh konektor aktual, load test API dan worker, dan optimasi berdasarkan pengukuran.
- Siapkan pipeline staging dan produksi, migrasi kompatibel dan rollback, monitoring, backup, point-in-time recovery, latihan restore, rotasi secret, dan runbook. Uji isolasi, pencabutan izin, retensi, dan penghapusan termasuk indeks serta konteks AI.

**Lulus** jika Appendix C dan [spesifikasi penerimaan](SPESIFIKASI-NEXORA-v2.md) yang berlaku lulus, tujuh integrasi otomatis terverifikasi, serta pemulihan backup dan kesiapan menerima pelanggan berbayar terbukti.

## Dependensi dan kriteria selesai

Tahap 0 dan fondasi dapat berjalan bersama. Setelah identitas, mulai katalog, konektor, serta sandbox DOKU secara paralel. Analytics dapat memakai fixture berversi segera setelah kontrak ingestion siap, tanpa menunggu seluruh konektor aktual. Market Intelligence, AI, dan Discovery memakai fondasi data yang sama. Decisions dan reporting menghubungkan hasil ketiganya. Billing menyelesaikan jalur dari sandbox dan kuota, lalu semua modul bertemu di QA produksi.

Per tahap, tetapkan acceptance criteria, perbarui OpenAPI, migrasi dan domain, sambungkan API serta worker ke UI, lengkapi state pemulihan, jalankan pengujian, lalu perbarui matriks dan handover. Struktur tujuan memakai apps/web, backend/cmd/nexora, backend/internal, backend/migrations, backend/testdata, contracts/openapi, dan deploy. Modul backend mengikuti batas platform, identity, catalog, ingestion, intelligence, discovery, decisions, reporting, dan billing.

Rilis mensyaratkan 82/82 requirement terlacak ke implementasi dan pengujian, dengan kondisi data dan dependensi eksternal tercatat. Seluruh 15 menu, enam tab Product Detail, enam modul internal, dan tujuh konektor harus berfungsi. Snapshot run harus konsisten antara metrik, Evidence, AI, laporan, dan tindakan. Verifikasi OIDC aktual, aturan akses, akurasi AI, target Overview ≤3 detik, DOKU, kuota, deployment, monitoring, backup, dan recovery.

## Tahap setelah development

### 13 — Paid pilot dan validasi bisnis

Mulai dengan dua brand lalu perluas menjadi enam sesuai PRD §13. Ukur sejak aktivasi masing-masing brand.

| Milestone | Target |
|---|---|
| H7 | 6/6 brand memiliki data siap |
| H10 | Minimal lima brand membuka Evidence |
| H14 | Minimal 4/6 brand menghemat waktu keputusan ≥30% |
| H28 | Minimal 4/6 brand menjalankan tindakan berbasis bukti |
| Minggu keempat | Median waktu respons turun 25% tanpa kenaikan proporsi pertanyaan tidak terjawab |
| H56 | Minimal 3/6 brand menjalankan dan meninjau tindakan yang sama serta membayar renewal terverifikasi |

Tinjau biaya data, AI, infrastruktur, dukungan, dan kesediaan membayar. Ambil keputusan go, iterate, atau hold setelah cohort matang dan hasil terverifikasi.

### 14 — Ekspansi dan advanced intelligence

Berdasarkan hasil pilot, perluas konektor dan kategori, perdalam pemantauan harga dan promosi, lalu pertimbangkan forecasting, agen peluncuran produk, kualitas dan kreator, percakapan AI lintas kategori, serta otomatisasi langganan. Evaluasi Redis, database analitik khusus, atau layanan inference terpisah berdasarkan pengukuran.

Mulai dari matriks requirement, validasi akses tujuh platform, penyelarasan fixture, Docker, OpenAPI, dan fondasi Go. Tetapkan estimasi kalender setelah Tahap 0 mengonfirmasi kapasitas pengembangan dan akses provider. Kalender pilot delapan minggu dimulai setelah produk memenuhi persyaratan produksi.
