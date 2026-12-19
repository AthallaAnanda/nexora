# NEXORA · Arsitektur MVP komersial

**Status dokumen — usulan desain greenfield, 19 Desember 2026.** Modular monolith dan DOKU merupakan keputusan awal. Go, React dan PostgreSQL merupakan rekomendasi untuk implementasi pertama. Dokumen ini menjelaskan sistem yang akan dibangun. Belum ada hasil benchmark atau pengujian sandbox.

Brand Owner perlu menelusuri perubahan tren sampai ke review, varian dan toko yang mendasarinya. Saat tim mengimpor data baru atau memperbaiki mapping, angka pada dashboard dan bukti yang dibuka harus tetap konsisten. Karena itu, unit publikasi NEXORA adalah satu **analysis run** yang sudah lolos validasi. Keputusan pengguna menyimpan referensi ke run tersebut.

[PRD v2.4](PRD-NEXORA.md) menjadi acuan kebutuhan produk dan acceptance criteria. [Rencana implementasi](RENCANA-IMPLEMENTASI-NEXORA.md) mengatur urutan pembangunan. [Page hierarchy](NEXORA-PAGE-HIERARCHY.md) memandu navigasi. PRD §10.1, §10.2, §12.1 dan Appendix B mengikuti desain ini. Gunakan Appendix B untuk kontrak domain tambahan saat menyusun OpenAPI.

## 1. Topologi dan keputusan teknologi

~~~text
Browser
   |
   v
HTTPS, satu origin
   |-- /                 --> dashboard statis React
   |-- /api/*            --> Go API <--> OIDC
   |-- /webhooks/doku    --> Go API <--> DOKU Checkout
                               |
                               | transaksi domain + enqueue
                               v
                     PostgreSQL + River
                               ^
                               | claim job, checkpoint, commit
                               |
                           Go worker --> provider AI, DOKU, sumber berizin

Browser -- URL sementara --> object storage privat <-- Go worker
                             metadata di PostgreSQL
~~~

Satu repository, satu Go module dan satu image backend. Jalankan **nexora api** dan **nexora worker** sebagai proses terpisah agar impor besar tidak menghabiskan kapasitas HTTP. Keduanya menggunakan versi kode dan skema yang kompatibel. Worker dapat ditambah per kelas pekerjaan tanpa memecah kepemilikan data.

| Komponen | Pilihan awal | Konsekuensi |
|---|---|---|
| Dashboard privat | React, TypeScript, Vite, React Router, TanStack Query dan Table, Apache ECharts | Hosting statis, pagination dan agregasi di server. Evaluasi SSR terpisah jika halaman publik membutuhkan SEO. |
| HTTP dan persistensi | Go, net/http, chi, pgx, sqlc, migrasi SQL berversi | Dua toolchain. Satu kontrak OpenAPI menghasilkan client TypeScript dan diuji di CI. |
| Data dan antrean | Managed PostgreSQL, River | Enqueue atomik dengan perubahan domain. Query analitik dan worker berbagi kapasitas database sehingga perlu batas koneksi. |
| File | Object storage kompatibel S3 | Impor, artefak dan ekspor memiliki masa simpan sendiri. Database menyimpan manifest dan checksum. |
| Integrasi | Adapter untuk OIDC, DOKU, model AI dan sumber data | Model domain tetap stabil ketika format provider berubah. |

## 2. Batas modul

~~~text
apps/web/                  route, feature, komponen dan generated client
contracts/openapi/         kontrak HTTP dan contoh payload
backend/cmd/nexora/        wiring, konfigurasi, mode api dan worker
backend/internal/          modul di tabel berikut
backend/migrations/        urutan migrasi lintas modul
backend/testdata/          fixture sintetis dan expected results
~~~

| Modul | Data yang boleh ditulis | Kontrak utama |
|---|---|---|
| identity | User, session, workspace, membership, task grant | ResolveAccess |
| catalog | Brand, produk, varian, toko, listing, mapping revision | ResolveListing, PublishMapping |
| ingestion | Source grant, manifest, import batch, record revision | FinalizeImport, ReadBatch |
| intelligence | Analysis run, fakta, aspek, segmen, agregat, Evidence | StartRun, GetOverview, GetEvidence |
| discovery | Indeks percakapan, intent, assignment, response history | SearchConversations, AssignTask |
| decisions | Opportunity, persetujuan, action, outcome review | ConfirmAction, ReviewOutcome |
| reporting | Report, jadwal, export manifest | RequestExport, AuthorizeDownload |
| billing | Invoice, attempt, inbox, subscription, entitlement | CreateCheckout, ApplyPayment, CheckEntitlement |
| platform | Pool, transaksi, adapter storage, telemetry, job runtime | Infrastruktur bersama tanpa aturan produk |

Setiap modul memiliki SQL dan migrasi untuk tabelnya. Modul lain memanggil interface Go milik penyedia atau membaca view yang dipublikasikan. Larang penggunaan langsung package query internal modul lain melalui struktur package dan pemeriksaan CI. Handler mengoordinasikan use case. Untuk operasi atomik, teruskan transaksi yang sama ke masing-masing modul. Hindari panggilan jaringan selama transaksi terbuka.

Aliran utama bergerak dari ingestion dan catalog ke intelligence, lalu ke discovery, decisions dan reporting. Perubahan mapping menjadwalkan run baru. Feedback pengguna menjadi input evaluasi berikutnya. Reporting membaca snapshot melalui kontrak read-only dan tidak menghitung ulang definisi metrik sendiri.

## 3. Tenant, izin dan data pelanggan

**Workspace adalah batas isolasi.** Satu workspace dapat memuat beberapa brand dan toko. Brand adalah unit analisis bisnis. Setiap tabel tenant membawa workspace_id. Gunakan foreign key komposit yang menyertakan workspace_id agar satu action tidak dapat menunjuk Evidence tenant lain.

1. Selesaikan login OIDC di backend. Gunakan cookie sesi HttpOnly, Secure dan SameSite, validasi CSRF untuk mutasi berbasis cookie serta cabut sesi saat logout.
2. Verifikasi membership aktif dari sesi dan workspace yang diminta. Terapkan izin Owner, Editor atau Viewer sesuai matriks PRD. Sales Admin hanya menerima akses ke tugas dan toko yang ditetapkan. Periksa entitlement fitur secara terpisah.
3. Buka transaksi dengan role aplikasi non-owner tanpa BYPASSRLS. Pasang konteks workspace secara lokal dengan set_config(..., true). Terapkan PostgreSQL row-level security untuk pembacaan dan penulisan. Konteks kosong harus menolak akses. Pisahkan role migrasi.
4. Worker memuat identitas job dari antrean internal, menetapkan konteks transaksi yang sama dan memeriksa ulang izin sumber serta cakupan tugas. Untuk webhook, petakan invoice melalui lookup terbatas setelah verifikasi signature. Abaikan klaim tenant dari payload eksternal.

Batasi file berdasarkan workspace dan object key acak. Periksa izin saat meminta upload, menyelesaikan impor dan menerbitkan URL unduh berumur pendek. Gunakan objek final immutable atau pin versi objek yang lolos validasi agar upload ulang tidak mengganti input run.

Simpan asal, tujuan penggunaan, masa retensi dan status izin setiap sumber. Saat izin dicabut, hentikan sinkronisasi, blokir bukti terkait, bersihkan cache dan indeks, lalu proses penghapusan turunan sesuai kebijakan sumber. Bangun ulang agregat terdampak. Riwayat keputusan boleh menyimpan penanda bukti tidak tersedia sejauh diizinkan. Jangan memulihkan teks yang sudah dihapus dari snapshot lama.

## 4. Dari impor ke dashboard

~~~text
Upload -> verifikasi -> staging -> mapping SKU -> input manifest
                            |                          |
                       baris invalid                   v
                       laporan error              analysis run
                                                       |
                                   fakta -> agregat -> validasi
                                                       |
                                              publish atomik
                                                       |
                                    Overview -> Evidence -> Action
~~~

### 4.1 Identitas dan pengulangan impor

- Mulai dari ekspor pelanggan dan sumber yang memiliki izin. Rekam source account, rentang waktu, zona waktu, checksum, schema version dan object version. Batasi ukuran file, jumlah baris dan format sebelum parsing penuh.
- Dedup file per workspace, sumber dan checksum. Dedup record lintas file dengan identitas eksternal dalam scope akun sumber. Perubahan isi membuat revisi. Jika identitas lemah, tandai untuk review dan simpan alasan pencocokan.
- Pisahkan produk, varian, listing dan toko. Simpan mapping revision serta waktu berlakunya. Tampilkan jumlah matched, ambiguous, unmatched dan rejected. Keluarkan baris ambigu dari metrik yang membutuhkan SKU sampai mapping dikonfirmasi.
- Simpan waktu kejadian dan waktu masuk secara terpisah. Simpan timestamp dalam UTC dan bentuk periode berdasarkan zona pelaporan brand, default Asia/Jakarta. Gunakan interval awal inklusif dan akhir eksklusif.

### 4.2 Publikasi konsisten

Untuk setiap scope analisis, simpan desired_generation dan active_run_id. Saat input berubah, naikkan generation dan enqueue job dalam satu transaksi. Manifest run mengikat batch revision, mapping revision, versi definisi metrik, taxonomy dan konfigurasi model. Retry memakai manifest yang sama.

Worker menulis hasil per run dalam batch, menyimpan checkpoint dan memvalidasi jumlah record, denominator, cakupan sumber dan referensi Evidence. Saat selesai, kunci baris scope dan periksa ulang generation serta izin. Dalam satu transaksi, tandai run valid dan pindahkan active_run_id hanya jika generation masih sesuai. Run lama yang selesai belakangan menjadi superseded. Jika run baru gagal, tampilkan hasil valid terakhir dengan waktu pembaruan dan status kegagalan. Jika belum ada hasil, tampilkan status pemrosesan atau error.

Overview mengembalikan run_id, periode, filter, coverage dan freshness. Semua drill-down, export dan action membawa run_id yang sama. Dashboard menawarkan refresh ketika run baru tersedia. Cache key mencakup workspace, scope izin, run dan filter. Bersihkan data lokal ketika user berganti workspace atau logout.

### 4.3 Consumer intelligence dan discovery

Hitung volume, rating, proporsi dan perbandingan periode dengan SQL pada grain yang terdokumentasi. Pisahkan jumlah unit terjual, review unik, komentar dan mention aspek. Simpan numerator, denominator dan ukuran sampel. Tampilkan data tidak tersedia untuk denominator nol. Catat konsentrasi kontribusi per video atau creator sebelum memberi label tren.

Klasifikasi bahasa Indonesia menyimpan kutipan pendukung, aspek, sentimen, confidence dan versi model. Batasi input AI pada bukti berizin, samarkan identitas yang tidak diperlukan dan perlakukan teks sumber sebagai data tak tepercaya. Validasi output terstruktur dan referensi bukti terhadap scope run. Jika validasi gagal, tampilkan metrik terverifikasi dan status ringkasan tidak tersedia.

Mulai pencarian dengan full-text search PostgreSQL, pg_trgm dan kamus alias lokal. Bandingkan dengan hybrid retrieval memakai pgvector pada query berlabel yang mencakup slang, typo, negasi dan niat beli implisit. Ukur precision@k, recall@k dan latency. DISC-01 memerlukan pencarian makna yang lulus evaluasi. Terapkan filter izin sebelum mengembalikan hasil. Buying Intent menghasilkan kandidat untuk ditinjau manusia. Simpan assignment dan feedback tanpa otomatis menghubungi calon customer.

## 5. Kontrak HTTP dan background jobs

Route berikut merupakan usulan awal. Semua route dalam tabel relatif terhadap /api/workspaces/{workspaceId} kecuali webhook.

| Method dan path | Hasil dan aturan |
|---|---|
| POST /imports | Buat manifest dan URL upload sementara |
| POST /imports/{id}/finalize | 202 dengan job_id setelah enqueue tersimpan |
| GET /jobs/{id} | Status domain, progress, error yang aman dan referensi hasil |
| POST /analysis-runs | 202 dengan run_id dan job_id untuk scope yang valid |
| GET /overview | Snapshot aktif atau run yang dipilih beserta metadata |
| GET /evidence | Wajib run_id dan scope metrik, pagination berbasis cursor |
| GET /conversations | Query, filter intent, toko dan cursor sesuai izin |
| POST /actions | Simpan keputusan, owner, Evidence dan run_id |
| POST /actions/{id}/reviews | Catat hasil untuk action yang sama |
| POST /exports | 202 dengan job_id dan snapshot terkunci |
| POST /billing/checkout | Invoice serta status pembuatan checkout atau URL yang masih berlaku |
| POST /webhooks/doku | Endpoint publik di root, autentikasi signature provider |

Untuk mutasi yang dapat diulang, simpan Idempotency-Key bersama workspace, aktor, operasi, hash payload dan referensi hasil. Payload berbeda dengan key yang sama menghasilkan HTTP 409. Gunakan unique constraint domain sebagai perlindungan tambahan. Poll status dengan backoff dan hentikan saat terminal. Kembalikan error code stabil, request_id dan detail yang aman.

Pisahkan antrean billing, ingestion, analysis dan reporting. Cadangkan kapasitas billing, batasi concurrency per tenant dan provider, serta ukur waktu tunggu. Asumsikan job bisa berjalan lebih dari sekali. Gunakan checkpoint dan unique key per tahap. Retry timeout, 429 dan gangguan sementara dengan exponential backoff dan jitter. Kesalahan format atau izin membutuhkan koreksi. Setelah retry habis, simpan alasan dan sediakan replay terkontrol dengan audit trail.

River menyimpan job bersama transaksi domain. Tambahkan transactional outbox ketika event perlu dikirim ke sistem eksternal dengan pelacakan pengiriman tersendiri. Untuk side effect eksternal yang timeout, cek status provider sebelum mengulang.

## 6. Pembayaran DOKU dan entitlement

Usulan MVP menggunakan DOKU Checkout hosted non-SNAP dengan satu invoice per periode dan renewal manual. Auto-debit menunggu keputusan produk. Pisahkan invoice, payment attempt, periode subscription dan hak akses fitur.

~~~text
Owner -> API -> invoice + attempt -> DOKU Checkout -> halaman pembayaran
                                                        |
Browser kembali -> GET status invoice                    |
                                                        v
DOKU -> signature check -> inbox + River job -> worker billing
                                                   |
                         cek status bila perlu <---+
                                                   v
                            invoice paid + grant periode + audit
~~~

1. Verifikasi izin billing. Tentukan nominal dan mata uang di server. Kunci identitas invoice per subscription dan periode. Commit attempt sebelum memanggil DOKU. Jika request timeout, simpan status unknown dan lakukan rekonsiliasi sebelum membuat attempt baru.
2. Redirect browser hanya memicu pembacaan status. Pada webhook, gunakan raw body, header dan request target sesuai kontrak signature DOKU. Tolak signature invalid. Simpan notifikasi terverifikasi dan job secara atomik sebelum memberi respons sukses. Duplikat yang sudah tersimpan dapat diakui kembali.
3. Worker mencocokkan merchant, invoice, nominal, mata uang dan status transaksi. Kunci invoice. Untuk pembayaran sukses yang cocok, catat settlement dan grant periode tepat satu kali dalam transaksi yang sama. Gunakan unique key per subscription dan periode. Dua pembayaran sukses untuk periode yang sama masuk review bila transaksi berbeda.
4. Pada Checkout, FAILED dapat terjadi saat buyer berganti metode. Pertahankan invoice terbuka sampai ada status final yang sesuai. Event lama tidak boleh menurunkan status paid. Tahan selisih nominal, pembayaran terlambat dan konflik status untuk review.
5. Rekonsiliasi berkala memeriksa attempt unknown atau pending melalui Check Status sesuai batas provider. Catat sumber verifikasi. Jalur manual BIL-08 membutuhkan petugas berwenang, alasan dan bukti serta memakai operasi grant yang sama. Konfirmasi kebijakan persetujuan manual sebelum produksi.

Rujukan DOKU untuk implementasi dan pengujian meliputi [Backend Integration](https://developers.doku.com/accept-payments/doku-checkout/integration-guide/backend-integration), [Notification Best Practice](https://developers.doku.com/get-started-with-doku-api/notification/best-practice), [Check Status](https://developers.doku.com/get-started-with-doku-api/check-status-api/non-snap) dan [Simulation](https://developers.doku.com/accept-payments/doku-checkout/integration-guide/simulate-payment-and-notification).

## 7. Pengukuran produk dan operasional

Turunkan **Brands Taking Evidence-Based Action** dari action terkonfirmasi yang memenuhi kriteria PRD dan memiliki Evidence valid. Hitung brand aktual unik dalam jendela 28 hari. Dedup lintas workspace melalui identitas brand pilot yang dikelola internal. Keluarkan fixture dan akun internal. Simpan waktu kejadian dan versi definisi agar perhitungan bisa diaudit.

Mulai kalender pilot pada waktu yang lebih akhir antara pembayaran terverifikasi dan aktivasi workspace. Uji target H28 sebesar 4 dari 6 brand. Untuk H56, cari 3 dari 6 brand dengan eksekusi dan review pada action yang sama serta renewal terverifikasi. Pisahkan akses laporan GTM dan CRM internal dari dashboard pelanggan.

Gunakan OpenTelemetry dan log terstruktur dengan request_id, job_id, run_id atau invoice_id. Hindari payload mentah, cookie, secret dan teks percakapan dalam log. Pantau p95 Overview, waktu tunggu job tertua, kegagalan run, freshness, saturasi pool, biaya panggilan AI per run dan invoice yang belum cocok. Kaitkan alert dengan tindakan berikut.

| Gejala | Tindakan awal |
|---|---|
| Overview lambat saat impor | Periksa query plan, lock dan pool. Kurangi concurrency impor lalu uji ulang. |
| Run terlambat atau AI gagal | Periksa antrean dan provider, pertahankan snapshot valid, replay tahap gagal. |
| Webhook tertunda | Periksa inbox dan proses rekonsiliasi dari invoice yang tersimpan. |
| Dugaan kebocoran tenant | Blokir jalur akses terdampak, cabut sesi atau grant terkait dan audit akses objek. |

## 8. Deployment dan evolusi

Pisahkan development, staging dan production beserta database, bucket, secret dan kredensial DOKU. Mulai dari satu region yang memenuhi kebutuhan data pilot. Jalankan migrasi sekali lewat release job. Tambah schema kompatibel, deploy worker yang memahami payload lama dan baru, lalu API dan web. Hapus schema lama setelah backfill selesai dan antrean lama kosong. Rollback aplikasi harus tetap bisa membaca data yang sudah ditulis.

Sebelum menerima data pelanggan, tetapkan target kehilangan data dan waktu pemulihan bersama pemilik operasional. Aktifkan backup dan point-in-time recovery. Latih restore di lingkungan terisolasi dengan egress provider nonaktif. Cocokkan manifest dengan objek, terapkan kembali pencabutan izin dan rekonsiliasi pembayaran sebelum mengaktifkan worker.

| Teknologi yang ditunda | Bukti yang memicu evaluasi | Langkah pertama |
|---|---|---|
| Redis | Query identik masih mendominasi latency setelah agregasi dan indexing, atau rate limit lintas instance membutuhkan counter bersama | Uji cache per run dengan scope izin, TTL dan invalidasi saat akses dicabut. |
| Kafka atau Redpanda | Beberapa consumer independen perlu replay historis dengan offset sendiri dan backlog berkelanjutan melampaui kapasitas River yang terukur | Uji satu aliran event dari outbox serta ukur lag, replay dan beban operasional. |
| Database analitik khusus | Scan historis tetap mengganggu transaksi setelah tuning dan pembatasan worker | Replikasi satu read model dan bandingkan hasil serta freshness. |
| Service Python | Model lokal memerlukan runtime atau scaling GPU tersendiri | Pertahankan kontrak adapter dan pisahkan inference. |

Jumlah user saja tidak menentukan kebutuhan Redis atau Kafka. Gunakan hasil load test dan telemetry pilot untuk menilai dampak pada target produk.

## 9. Verifikasi sebelum pilot

| Skenario | Kriteria lulus |
|---|---|
| Alur pertama | Login → workspace → impor → mapping → run → Overview → Evidence. Fixture Serum A menunjukkan 70 unit, 11 review dan rating 3,7. Overview data siap tampil dalam ≤3 detik pada fixture PRD. |
| Tren terkonsentrasi | Fixture parfum berubah dari 12/200 ke 36/300. Setelah video dominan dikeluarkan hasilnya 12/200. UI menjelaskan ketergantungan pada video tersebut. |
| Retry dan concurrency | Upload identik, crash setelah checkpoint dan dua run selesai terbalik tidak menggandakan fakta atau mengganti snapshot yang lebih baru. |
| Isolasi | Uji dua workspace, koneksi pool yang dipakai ulang, ID tebakan, Sales Admin di luar toko, export dan worker setelah izin dicabut. Semua jalur menolak akses di luar scope. |
| AI dan pencarian | Uji query Indonesia berlabel, bukti di luar scope, output tanpa kutipan dan timeout provider. Klaim tanpa dukungan tidak dipublikasikan. |
| DOKU sandbox | Uji sukses, signature salah, webhook ganda, urutan terbalik, pergantian metode, redirect tanpa webhook, nominal berbeda dan rekonsiliasi. Grant maksimal satu per periode. |
| Pemulihan | Restore backup, verifikasi checksum, replay job tertunda dan pastikan tidak ada efek pembayaran ganda. |

CI menjalankan unit test aturan domain, integration test dengan PostgreSQL dan River nyata, pemeriksaan migrasi dan kontrak OpenAPI, serta browser test untuk alur pertama. Catat volume fixture, concurrency, kondisi cache dan persentil latency dalam laporan benchmark.

**Urutan pembangunan.** Bangun alur pertama dan uji sandbox DOKU sejak awal. Lanjutkan ke action dan review, discovery, reporting serta pengukuran pilot. Sebelum go-live, putuskan provider OIDC dan AI, izin serta retensi setiap sumber, kapasitas pilot, metode DOKU aktif, aturan pembayaran terlambat, refund dan persetujuan manual.
