# NEXORA — Product Requirements Document

**Baseline implementasi** · branch `frontend-redesign`, commit `a01b681` beserta perubahan lokal Overview, shell, stream, dan desain yang diperiksa saat penyusunan.

**Jenis dokumen** · spesifikasi perilaku yang teramati pada kode dan kontrak di repositori.

**Acuan produk sebelumnya** · [PRD awal](PRD-NEXORA.md), [spesifikasi v2.4](SPESIFIKASI-NEXORA-v2.md), dan [matriks requirement awal](requirement-matrix.md).

## Isi dokumen

- [Produk, peran, dan definisi metrik](#1-produk-dan-ruang-lingkup)
- [Workspace dan navigasi](#21-workspace-dan-navigasi) · [Katalog dan monitoring](#22-katalog-dan-cakupan-monitoring) · [Integrations](#23-integrations-dan-penerimaan-data)
- [Run, Overview, dan streams](#24-run-overview-produk-dan-streams) · [Analisis dan peluang](#25-analisis-pasar-pelanggan-dan-peluang) · [AI dan keputusan](#26-deskripsi-ai-dan-keputusan)
- [Customer Discovery dan Sales Admin](#27-customer-discovery-dan-sales-admin) · [Reports dan pengingat](#28-reports-pemantauan-dan-pengingat) · [Billing](#29-pricing-dan-billing) · [Demo](#210-penjelajahan-demo-dengan-fixture)
- [Sumber dan operasi](#3-lampiran-sumber-dan-ketentuan-operasional) · [Verifikasi](#4-verifikasi-dan-batas-kesiapan) · [Rute](#5-lampiran-rute-dan-fungsi-layar) · [Indeks API](#6-lampiran-kontrak-api)
- [Ketersediaan data](#7-panduan-api-dan-ketersediaan-data) · [Detail endpoint](#8-referensi-request-dan-respons-per-endpoint) · [Kamus skema](#9-kamus-skema-api)

## 1. Produk dan ruang lingkup

Nexora membantu tim e-commerce dan marketing memahami percakapan publik, ulasan marketplace, serta penjualan toko dalam satu workspace. Tim menautkan katalog dengan sumber yang diizinkan, membuat hasil analisis dengan periode tetap, lalu menelusuri bukti sebelum mengambil keputusan. Tim operasional dapat meneruskan percakapan berniat beli kepada petugas toko, memantau waktu respons, dan meninjau hasil tindakan.

| Tahap perjalanan | Hasil bagi pengguna | Cerita |
|---|---|---|
| Masuk dan siapkan ruang kerja | Workspace, role, toko, katalog, SKU, aturan pantau, serta kompetitor siap ditautkan | A01–B07 |
| Sambungkan data | Tim bisa membedakan status sumber, memperbaiki impor, serta memeriksa cakupan | C01–C09 |
| Buat dan baca hasil | Anggota membuka analisis per scope dan menelusuri angka ke bukti | D01–E10 |
| Pilih dan ukur tindakan | Tim menyimpan hasil, membuat keputusan, serta membandingkan baseline dengan hasil tindak lanjut | F01–F06 |
| Tangani percakapan | Tim mencari intent, menugaskan petugas, dan memeriksa respons manusia pertama | G01–G08 |
| Laporkan dan pantau | Tim membuka laporan, ekspor, notifikasi, dan pengingat | H01–H05 |
| Kelola akses berbayar | Owner meninjau kapasitas, periode akses, dan invoice sandbox | I01–I04 |
| Jelajahi contoh | Pengguna mencoba UI dengan data yang diberi label simulasi | A05–A06, D04, J01–J07 |

### 1.1 Arti label implementasi

| Label | Kondisi |
|---|---|
| Login | Layar terhubung ke API workspace. Isinya bisa berasal dari dataset workspace simulasi atau sumber berizin sesuai data dan konfigurasi workspace. |
| Demo | Aplikasi fixture tanpa login. State, badge hitungan, contoh kuota, dan angka di layar berasal dari fixture atau perubahan lokal selama simulasi. |
| Bergantung sumber | Tersedia ketika profil, kredensial, izin, dan data sumber yang sesuai aktif. |
| Worker atau layanan | Memerlukan proses worker River, storage, konfigurasi provider, atau jalur operator sesuai cerita. |
| Sandbox | Integrasi pembayaran pengujian. Prasyarat dan batas ada di bagian Billing. |

Pemetaan 1:1 memakai ID cerita untuk perilaku yang dapat diperiksa. Satu layar dapat memuat beberapa cerita, dan satu cerita dapat digunakan lewat beberapa layar. Lampiran rute menunjukkan permukaan UI yang memuatnya. Lampiran API menutup seluruh operasi pada OpenAPI. Urutan sumber saat ada perbedaan adalah rute dan komponen yang dipakai, implementasi backend dan kontrak, lalu dokumentasi atau desain historis. Tautan UI pada setiap cerita menunjuk komponen yang dirender. Rujukan desain umum tersedia di [kanvas Nexora](../design/Nexora.pen) dan [panduan desain](DESIGN.md).

### 1.2 Pengguna dan batas akses

| Peran | Hak utama | Kondisi akses |
|---|---|---|
| Owner | Kelola anggota, izin sumber, katalog, run, keputusan, jadwal, ekspor, dan Billing | Detail transaksi serta Customer Segments berizin. Persetujuan pemrosesan OpenAI serta pengaturan email pemantauan ada di role ini. |
| Editor | Kelola katalog dan aturan, jalankan sinkronisasi manual, unggah CSV berizin, kelola Analysis Library, koreksi intent dan penugasan, buat usulan serta simpan tampilan | Ekspor memerlukan izin Owner. Tindakan terhadap keputusan mengikuti status dan penugasan. |
| Viewer | Baca katalog dan hasil yang tersedia untuk keanggotaannya | Akses transaksi terbatas. Jika Viewer memiliki grant Sales Admin, akses petugas melalui inbox mengikuti tugas dan toko. |
| Sales Admin | Buka tugas yang ditugaskan, buka sumber asli, tulis catatan, dan catat jawaban manusia | Grant melekat ke Viewer dan toko. Akses bergantung pada membership, grant, assignment, dan sumber aktif. |
| Operator/verifikator internal | Terbitkan penawaran atau verifikasi invoice sandbox melalui CLI sesuai role basis data | Peran operator penawaran dan verifikator dipisahkan. |
| Pengunjung | Buka Pricing dan demo pada build yang menyediakan mode demo | Workspace API memerlukan autentikasi dan izin. |

Keanggotaan workspace, akses sumber, dan generasi otorisasi diperiksa saat data dibaca dan saat job menerbitkan hasil. Kode undangan berbasis email terverifikasi. Ekspor dan job yang sudah selesai tetap mengikuti izin saat dibuka kembali. [Arsitektur](architecture.md) · [Panduan backend](../backend/README.md).

### 1.3 Cara membaca angka

| Data atau metrik | Definisi yang dipakai |
|---|---|
| Market Data | Percakapan dan bukti pasar berizin yang tertangkap pada scope run. Aturan dan kompatibilitas sumber mengikuti snapshot. |
| My Business Data | Bukti bisnis workspace yang tersedia, termasuk baris CSV, ulasan, atau transaksi native berizin. |
| Both | Membuka konteks pasar dan bisnis dalam run yang sama. Setiap metrik tetap memakai sumber serta pembaginya sendiri. |
| Periode | Preset run memakai hari penuh sampai kemarin dalam zona waktu workspace. Demo Streams memakai tanggal fixture 19 Desember 2026 WIB. |
| Mention dan pangsa topik | Mention terdeduplikasi sesuai identitas sumber. Pangsa topik membagi mention topik dengan seluruh mention pada sampel setelah filter. |
| Unit CSV | Jumlah unit yang dilaporkan pada baris penjualan valid sesuai snapshot. Order, pembatalan, retur, dan unit neto memiliki bukti serta definisi tersendiri. |
| Rating dan jumlah ulasan | Rating rata-rata memakai ulasan berbintang. Jumlah ulasan bisa memasukkan ulasan tanpa rating. |
| Neto | Kuantitas terpenuhi dikurangi retur fisik yang terverifikasi per item. Pembatalan terkonfirmasi bernilai nol. Cakupan parsial memakai subtotal bukti yang ada. |
| First Response | Median waktu pertanyaan sampai jawaban manusia pertama yang terverifikasi untuk tugas yang tercakup. |
| Nol dan data kosong | Nilai nol dipertahankan ketika teramati. Data, ukuran sampel, dan metrik yang belum tersedia ditandai sesuai konteks layar. |

## 2. User stories dan kriteria penerimaan

Setiap cerita memuat tujuan persona, konteks layar atau komponen, dan empat hingga enam kondisi yang dapat diperiksa. Kriteria merujuk pada perilaku implementasi dan prasyarat yang tercantum pada labelnya.


### 2.1 Workspace dan navigasi

<a id="a01"></a>

#### A01 — Masuk, pilih workspace, dan keluar

**Cerita.** Sebagai anggota, saya ingin masuk dan memilih workspace saya agar bisa membuka data yang berhak saya lihat.

**Konteks.** Login. [Rujukan layar dan interaksi](../apps/web/src/features/workspace/WorkspaceEntry.tsx).

**Kriteria penerimaan**

1. Halaman masuk memakai Keycloak/OIDC. Setelah masuk, tautan halaman awal dapat dipulihkan pada origin yang sama.
2. Login HTTP lokal mengarahkan alias host ke origin konfigurasi sebelum membuat cookie. Callback browser yang tidak valid kembali ke layar masuk, dan klien JSON menerima INVALID_LOGIN.
3. Pemilih menampilkan workspace yang tersedia untuk akun tersebut dan perpindahan membawa ID workspace pada URL.
4. Workspace yang tidak dikenal atau tanpa akses menampilkan kegagalan akses. Pemilih memungkinkan pengguna kembali ke workspace yang tersedia.
5. Sign out mengakhiri sesi dan membersihkan cache terkait akun. Jika gagal, aplikasi menampilkan pesan coba lagi.

<a id="a02"></a>

#### A02 — Buat dan buka workspace

**Cerita.** Sebagai pengguna yang sudah masuk, saya ingin membuat workspace agar tim punya tempat bekerja.

**Konteks.** Login. [Rujukan layar dan interaksi](../apps/web/src/features/workspace/WorkspaceEntry.tsx).

**Kriteria penerimaan**

1. Nama valid membuat workspace dan membership Owner dalam satu transaksi, dengan zona waktu awal Asia/Jakarta.
2. Pengiriman ulang dengan ID permintaan yang sama menggunakan workspace yang sudah dibuat.
3. Halaman workspace menampilkan role, zona waktu, jenis data, dan pemakaian katalog.
4. Workspace baru bisa dibuka dari pemilih serta menyediakan jalur ke pengaturan sumber dan katalog.

<a id="a03"></a>

#### A03 — Buat, terima, dan batalkan undangan

**Cerita.** Sebagai Owner dan penerima undangan, saya ingin bergabung ke workspace dengan email yang diundang agar akses tim bisa dikendalikan.

**Konteks.** Login. [Rujukan layar dan interaksi](../apps/web/src/features/workspace/WorkspaceInvitations.tsx).

**Kriteria penerimaan**

1. Owner membuat undangan Editor atau Viewer untuk email tertentu dan mendapat kode yang tampil saat pembuatan.
2. Kode berlaku tujuh hari dan dibagikan oleh Owner. Aplikasi menampilkan status undangan.
3. Penerima masuk dengan email terverifikasi yang cocok lalu memasukkan kode. Membership dan pemakaian kode tersimpan bersama.
4. Undangan tertunda dapat dibatalkan. Kode tak valid, kedaluwarsa, telah dipakai, atau dibatalkan ditolak.
5. Kapasitas anggota periode aktif diterapkan ketika undangan diterima.

<a id="a04"></a>

#### A04 — Kelola anggota aktif dan grant toko

**Cerita.** Sebagai Owner, saya ingin mengatur role dan jangkauan petugas agar anggota hanya membuka pekerjaan yang sesuai.

**Konteks.** Login. [Rujukan layar dan interaksi](../apps/web/src/features/workspace/WorkspaceMembers.tsx).

**Kriteria penerimaan**

1. Owner melihat daftar anggota, mengubah Editor dan Viewer, serta mencabut membership. Akses pengelolaan Owner tetap tersedia.
2. Owner memberi atau mencabut grant Sales Admin pada Viewer untuk toko aktif.
3. Viewer ber-grant membuka alur tugas terpisah, dengan daftar tugas terbatas pada penugasan dan grant yang berlaku.
4. Pencabutan membership atau grant, serta perubahan role menjadi Editor, berlaku pada permintaan tugas berikutnya.

<a id="a05"></a>

#### A05 — Navigasi demo dan shell workspace login

**Cerita.** Sebagai anggota atau penjelajah demo, saya ingin menemukan halaman dan mengetahui posisi saya agar mudah berpindah tugas.

**Konteks.** Demo + Login. [Rujukan layar dan interaksi](../apps/web/src/components/layout/AppShell.tsx).

**Kriteria penerimaan**

1. Demo menampilkan enam grup dan 15 menu. Pencarian sidebar menyaring menu, menampilkan kondisi tanpa hasil, dan membuka halaman terpilih dengan scope yang dipertahankan.
2. Sidebar demo punya mode ringkas di desktop dan menu dialog di perangkat sempit. Halaman aktif ditandai dan breadcrumb mengikuti halaman.
3. Banner demo menandai data simulasi, dapat ditutup, dan mengikuti preferensi reduced motion.
4. Workspace login memakai pemilih workspace, breadcrumb, navigasi workspace, serta Sign out. Menu Billing hanya muncul bagi Owner.
5. Workspace login dengan dataset simulasi menampilkan badge Simulated. Build produksi memakai login secara default, dengan pilihan build demo melalui konfigurasi.

<a id="a06"></a>

#### A06 — Scope demo dan toolbar Overview

**Cerita.** Sebagai penjelajah demo, saya ingin memilih jenis data dan periode agar angka dan bukti sesuai dengan konteks yang saya pilih.

**Konteks.** Demo. [Rujukan layar dan interaksi](../apps/web/src/components/layout/GlobalFilterBar.tsx).

**Kriteria penerimaan**

1. Overview menyediakan Market Data, My Business Data, dan Both. Periode yang tersedia adalah 7, 28, dan 90 hari.
2. Nilai awal adalah Both, 28 hari, Asia/Jakarta, ws-demo dan aurora-beauty. Mode serta periode yang tidak valid kembali ke nilai awal.
3. Tautan berscope mempertahankan parameter workspace, brand, mode, period, tz, product, platform, dan store. Parameter eksplisit pada tujuan diutamakan.
4. Toolbar menampilkan kontrol sesuai halaman dan pintasan Analysis Library dari Overview. Kontrol mode dapat dipakai dengan keyboard.
5. Stream demo menyaring tanggal hingga 19 Desember 2026 WIB secara inklusif dan menampilkan tanggal acuan pada kontrol periode.

### 2.2 Katalog dan cakupan monitoring

<a id="b01"></a>

#### B01 — Kelola toko

**Cerita.** Sebagai Owner atau Editor, saya ingin mencatat dan memperbarui toko agar listing dan data bisa ditautkan ke kanal yang benar.

**Konteks.** Login. [Rujukan layar dan interaksi](../apps/web/src/features/stores/CatalogStores.tsx).

**Kriteria penerimaan**

1. Form membuat toko dan memungkinkan perubahan nama maupun platform sesuai validasi API.
2. Toko dapat dijeda, diaktifkan kembali, atau diarsipkan. Viewer dapat membaca daftar sesuai akses katalog.
3. Arsip mengeluarkan toko dari daftar aktif dan mempertahankan ID historis. Relasi listing aktif ikut diarsipkan.
4. Mutasi memakai revisi agar halaman lama tidak menimpa perubahan terbaru. Jeda membebaskan slot toko aktif.

<a id="b02"></a>

#### B02 — Kelola brand, produk, dan varian

**Cerita.** Sebagai Owner atau Editor, saya ingin menyusun identitas produk agar SKU dari toko berbeda dapat dibaca bersama.

**Konteks.** Login. [Rujukan layar dan interaksi](../apps/web/src/features/catalog/CatalogProducts.tsx).

**Kriteria penerimaan**

1. Pengguna dapat membuat brand, menambah produk pada brand dengan kategori dan alias, lalu membuat varian bernama.
2. Nama produk aktif unik dalam satu brand. Data yang tersimpan dapat dibuka kembali melalui katalog.
3. Perubahan identitas mempertahankan ID produk dan varian. Riwayat revisi produk menyimpan identitas yang dipakai hasil lama.
4. Arsip produk mengarsipkan listing aktif dan aturan yang menargetkan produk tersebut. Viewer hanya membaca.

<a id="b03"></a>

#### B03 — Petakan listing dan SKU

**Cerita.** Sebagai Owner atau Editor, saya ingin menghubungkan SKU toko dengan varian agar hasil penjualan masuk ke produk yang sesuai.

**Konteks.** Login. [Rujukan layar dan interaksi](../apps/web/src/features/catalog/CatalogListings.tsx).

**Kriteria penerimaan**

1. Listing mengikat varian ke toko aktif atau dijeda dengan SKU dan ID listing eksternal opsional.
2. SKU aktif unik dalam satu toko. SKU yang sama dapat dipakai pada toko berbeda.
3. Pemetaan dapat ditambah, diubah, dan diarsipkan sesuai revisi.
4. Impor dan analisis mempertahankan rujukan revisi yang dipakai saat snapshot dibuat.

<a id="b04"></a>

#### B04 — Isi kemasan dan periksa kesetaraan varian

**Cerita.** Sebagai Owner atau Editor, saya ingin membandingkan ukuran, isi, dan bentuk kemasan agar pilihan pembanding masuk akal.

**Konteks.** Login. [Rujukan layar dan interaksi](../apps/web/src/features/catalog/VariantPackaging.tsx).

**Kriteria penerimaan**

1. Varian dapat menyimpan jumlah per unit, ml/g/unit, jumlah isi per kemasan, konsentrasi, dan status tester.
2. Nilai desimal setara seperti 10.0 ml dan 10 ml dianggap sama. Satuan, isi, konsentrasi, serta tester dapat membedakan hasil.
3. Varian lama tetap bisa dipetakan. Perbandingan dengan detail yang belum cukup menghasilkan Insufficient packaging data.
4. Koreksi mempertahankan ID varian dan revisi lama. Hasil pembanding hanya informatif.

<a id="b05"></a>

#### B05 — Kelola aturan dan target monitoring

**Cerita.** Sebagai Owner atau Editor, saya ingin memantau istilah dan akun yang relevan agar analisis menerima percakapan yang tepat.

**Konteks.** Login. [Rujukan layar dan interaksi](../apps/web/src/features/monitoring/MonitoringRules.tsx).

**Kriteria penerimaan**

1. Aturan keyword, hashtag, atau akun sosial mengikat satu platform dan satu brand dengan produk opsional.
2. Owner atau Editor bisa membuat, mengubah, menjeda, mengaktifkan, dan mengarsipkan aturan. Viewer membaca daftar dan target.
3. Aturan tersimpan dapat diberi target profil kompetitor atau produk aktifnya. Target arsip ditandai dan perlu dikeluarkan sebelum daftar disimpan kembali.
4. Perubahan aturan serta target memakai revisi. Run baru menangkap aturan aktif beserta konteks yang berlaku.

<a id="b06"></a>

#### B06 — Kelola kompetitor dan pembanding default

**Cerita.** Sebagai anggota workspace, saya ingin memilih produk sejenis agar hasil benchmark memakai pembanding yang jelas.

**Konteks.** Login. [Rujukan layar dan interaksi](../apps/web/src/features/competitors/CatalogCompetitors.tsx).

**Kriteria penerimaan**

1. Owner dan Editor dapat membuat profil brand atau toko kompetitor, menambahkan produk pembanding, dan mengarsipkan produk pembanding.
2. Anggota dengan akses katalog dapat mencoba pembanding sementara. Owner atau Editor dapat menyimpan satu default per produk sendiri.
3. Penggantian sementara tidak menimpa default. Default yang diarsipkan meminta pilihan pengganti.
4. Run lama mempertahankan ID, revisi, dan default yang tertangkap saat run dibuat.

<a id="b07"></a>

#### B07 — Lihat pemakaian dan batas katalog

**Cerita.** Sebagai anggota workspace, saya ingin melihat slot terpakai agar penambahan aset dapat direncanakan.

**Konteks.** Login. [Rujukan layar dan interaksi](../apps/web/src/features/catalog/CatalogUsage.tsx).

**Kriteria penerimaan**

1. Pemakaian berasal dari katalog aktif. Unit tanpa batas terkonfigurasi tetap menampilkan pemakaian.
2. Keyword atau hashtag yang sama lintas platform atau target memakai satu slot per jenis istilah. Akun sosial mengikuti platform dan identitas handle yang tersimpan.
3. Mutasi yang menambah penggunaan melewati batas dibatalkan dengan QUOTA_EXCEEDED beserta unit, pemakaian, dan kapasitas.
4. Operasi bersamaan menjaga batas yang sama. Kapasitas aktif dari Billing dipakai saat tersedia.

### 2.3 Integrations dan penerimaan data

<a id="c01"></a>

#### C01 — Otorisasi, sinkronkan, dan cabut sumber

**Cerita.** Sebagai Owner atau Editor, saya ingin memeriksa koneksi dan sinkronisasi agar saya tahu kapan data dapat dipakai.

**Konteks.** Login · bergantung sumber. [Rujukan layar dan interaksi](../apps/web/src/features/integrations/SourceConnections.tsx).

**Kriteria penerimaan**

1. Integrations menampilkan tujuh platform dan profil deployment yang terkait workspace, termasuk profil yang perlu konfigurasi.
2. Owner mengaktifkan atau mencabut akses. Owner atau Editor bisa memilih Sync now. Jadwal standar 60 menit dan interval 0 berarti manual.
3. Sync coverage menampilkan hitungan per stream dan waktu sumber. Nol baru berlaku setelah siklus sukses yang menghasilkan nol.
4. Perubahan cakupan utama meminta otorisasi ulang. Penolakan autentikasi menahan jadwal hingga percobaan manual berhasil atau koneksi diaktifkan kembali.
5. Pencabutan menyembunyikan data generasi lama dan menghentikan publikasi dari pekerjaan yang masih berjalan.

<a id="c02"></a>

#### C02 — Ambil dan terbitkan data dari adapter

**Cerita.** Sebagai operator integrasi, saya ingin memasukkan data native atau feed yang diizinkan agar run memakai rekaman yang konsisten.

**Konteks.** Layanan · bergantung sumber. [Rujukan layar dan interaksi](../apps/web/src/features/integrations/SourceConnections.tsx).

**Kriteria penerimaan**

1. Profil terikat pada workspace, akun, kanal, dan stream. Backfill pertama diikuti sinkronisasi inkremental melalui cursor dan checkpoint.
2. Rekaman memakai ID sumber stabil dan waktu pembaruan. Rekaman lebih lama diabaikan dan revisi baru disimpan saat isi berubah.
3. Checkpoint serta data satu siklus terbit setelah semua halaman selesai. Kegagalan parsial menjaga hasil terbit sebelumnya sesuai izin aktif.
4. Adapter memakai matriks cakupan pada bab Lampiran sumber. Nilai yang tidak diberi provider tetap kosong dan kanal dipertahankan.
5. Penanda penarikan menyembunyikan detail sumber serta membatasi snapshot lama yang memakainya.

<a id="c03"></a>

#### C03 — Unggah dan validasi CSV penjualan

**Cerita.** Sebagai Owner atau Editor, saya ingin meninjau CSV harian sebelum datanya masuk laporan.

**Konteks.** Login · storage dan worker. [Rujukan layar dan interaksi](../apps/web/src/features/integrations/SalesImportDetail.tsx).

**Kriteria penerimaan**

1. Owner memberi izin CSV per toko. Unggah memakai toko aktif serta tanggal inklusif, ukuran, dan checksum berkas.
2. CSV UTF-8 maksimal 2 MiB dan 10.000 baris memakai source_row_id, business_date, sku, units_sold. Kuantitas menerima bilangan bulat 0 sampai 2.147.483.647.
3. Formulir unggah privat berlaku lima menit. Worker memeriksa berkas, ukuran, dan checksum sebelum validasi isi.
4. Pratinjau menampilkan sampai 20 baris. Issue CSV memuat nomor baris dan kode masalah. Duplikat setelah ID valid pertama ditolak dan SKU belum terpetakan ditandai.
5. Minimal satu baris valid menghasilkan preview_ready. Berkas tanpa baris valid berstatus rejected, sedangkan kegagalan unggah atau pembacaan memungkinkan unggah ulang.

<a id="c04"></a>

#### C04 — Konfirmasi dan baca revisi dataset penjualan

**Cerita.** Sebagai Owner atau Editor, saya ingin menerbitkan baris valid agar laporan memakai versi data yang dapat diperiksa.

**Konteks.** Login. [Rujukan layar dan interaksi](../apps/web/src/features/integrations/SalesImportDetail.tsx).

**Kriteria penerimaan**

1. Konfirmasi menyimpan baris valid dengan identitas sumber, nomor baris, dan revisi pemetaan.
2. Ringkasan membedakan baris baru, koreksi, duplikat, ditolak, dan belum terpetakan. Baris tanpa mapping masih masuk total toko.
3. Baris sumber yang sama pada toko dan generasi izin yang sama dihitung sekali. Koreksi nilai menerbitkan revisi baru.
4. Konfirmasi ulang mengembalikan revisi yang sama. Snapshot menerapkan izin sumber saat dibuka.

<a id="c05"></a>

#### C05 — Koreksi SKU setelah impor

**Cerita.** Sebagai Owner atau Editor, saya ingin mengalihkan SKU impor ke listing yang benar agar total produk akurat.

**Konteks.** Login. [Rujukan layar dan interaksi](../apps/web/src/features/integrations/SalesSKUMapping.tsx).

**Kriteria penerimaan**

1. Koreksi hanya berlaku untuk SKU pada baris valid dan listing aktif di toko yang sama.
2. Riwayat menampilkan sampai 20 entri dengan pelaku, waktu, dan impor asal.
3. Pengguna dapat memulihkan revisi tertentu atau memilih revisi 0 untuk memakai mapping katalog. Pemulihan mencatat revisi baru.
4. Pratinjau impor terbuka diperbarui. Konfirmasi dengan mapping lama meminta review pratinjau baru melalui SKU_MAPPING_CHANGED.
5. Dataset terkonfirmasi menyimpan pemetaan yang berlaku saat konfirmasi.

<a id="c06"></a>

#### C06 — Impor CSV sosial

**Cerita.** Sebagai Owner atau Editor, saya ingin memasukkan ekspor akun sosial agar percakapan bisa masuk analisis pilot.

**Konteks.** Login · sumber berizin. [Rujukan layar dan interaksi](../apps/web/src/features/integrations/SocialCSV.tsx).

**Kriteria penerimaan**

1. Owner memberi izin per platform dan akun. Pengunggah memilih CSV UTF-8 maksimum 2 MiB dengan akun yang sama pada semua baris.
2. Baris memuat account, source_id, content_type, published_at, text, source_url, parent_id. Tipe yang didukung adalah post, comment, dan reply.
3. Komentar dan balasan memerlukan ID induk. Pengguna dapat meninjau hasil, mengunduh laporan baris gagal, dan mengonfirmasi baris valid.
4. Deduplikasi memakai identitas sumber, akun, dan ID asli. Pencabutan izin menyembunyikan rekaman dan batch generasi lama.
5. Mention yang cocok aturan masuk run. Kontribusi utas CSV memakai rantai yang mencapai post induk pada akun dan generasi izin yang sama.

<a id="c07"></a>

#### C07 — Kelola tautan kurasi

**Cerita.** Sebagai Owner atau Editor, saya ingin menyimpan permalink dengan catatan agar tim bisa kembali ke referensi pilihan.

**Konteks.** Login. [Rujukan layar dan interaksi](../apps/web/src/features/integrations/SocialReferences.tsx).

**Kriteria penerimaan**

1. Daftar referensi tampil di Integrations untuk workspace terpilih.
2. Pengelola membuat dan menghapus referensi sosial sesuai izin.
3. Referensi memuat permalink dan catatan analis yang dapat diperiksa kembali.
4. Koleksi kurasi tersimpan terpisah. Konten URL tidak diambil dan tautan tidak menambah mention pada run.

<a id="c08"></a>

#### C08 — Tinjau ulasan tersinkron

**Cerita.** Sebagai anggota workspace berizin, saya ingin memeriksa hasil penyedia ulasan agar atribusi kanal dan listing dapat diperiksa.

**Konteks.** Login · bergantung sumber. [Rujukan layar dan interaksi](../apps/web/src/features/integrations/SourceReviewPreview.tsx).

**Kriteria penerimaan**

1. Pratinjau tersedia pada profil ulasan aktif setelah siklus pertama. Daftar menampilkan hingga 20 rekaman terbaru menurut waktu publikasi.
2. Kanal asal, ID ulasan, ID listing, waktu publikasi, dan hidden wajib dari feed. Rating 1–5, teks, varian, pembelian terverifikasi, dan visibilitas dapat tersedia.
3. Rating di luar rentang disisihkan sehingga teks yang masih valid bisa dipakai. Penarikan menyisakan penanda ID listing dan waktu.
4. Feed yang dicabut kehilangan pratinjau untuk generasi tersebut. Adapter mempertahankan label anonim atau tersamarkan dan tidak menyimpan profil pribadi reviewer.

<a id="c09"></a>

#### C09 — Cari rincian pesanan tersinkron

**Cerita.** Sebagai Owner, saya ingin membuka satu pesanan dan kasusnya agar saya dapat memeriksa bukti transaksi.

**Konteks.** Login · bergantung sumber. [Rujukan layar dan interaksi](../apps/web/src/features/integrations/OrderEvidence.tsx).

**Kriteria penerimaan**

1. Look up a synced order memakai ID pesanan dan profil yang dipilih pada generasi aktif.
2. Kasus dipasangkan menurut ID pesanan, akun, dan kanal. Kasus pengajuan ulang mempertahankan rujukan sebelumnya jika tersedia.
3. Detail menampilkan status dan item yang tersedia, serta nominal dan mata uang kasus. Pembatalan terkonfirmasi menunjukkan nol unit neto.
4. Rincian transaksi dalam jalur ini terbatas pada Owner. Pencabutan sumber menutup bukti terkait.

### 2.4 Run, Overview, produk, dan streams

<a id="d01"></a>

#### D01 — Buat run dengan tanggal efektif

**Cerita.** Sebagai Owner atau Editor, saya ingin menetapkan jenis data dan tanggal agar periode yang dianalisis jelas.

**Konteks.** Login · worker. [Rujukan layar dan interaksi](../apps/web/src/features/analysisRuns/AnalysisRunControls.tsx).

**Kriteria penerimaan**

1. Analysis Library menyediakan Market Data, My Business Data, dan Both, serta preset 7, 28, atau 90 hari dan rentang kustom.
2. Preset memakai hari kalender penuh sampai kemarin pada zona waktu workspace. Tanggal kustom menyimpan kedua batas inklusif.
3. Pratinjau menampilkan tanggal efektif. Jika resolusi tanggal berubah sebelum pengajuan, pengguna perlu meninjau tanggal baru.
4. Pengajuan mengambil snapshot bukti beserta revisi terkait. Run baru mengikuti izin sumber dan cakupan yang sah.

<a id="d02"></a>

#### D02 — Pantau, batalkan, dan ulangi run

**Cerita.** Sebagai Owner atau Editor, saya ingin mengelola pekerjaan analisis agar percobaan gagal bisa dipulihkan tanpa hitung ganda.

**Konteks.** Login · worker. [Rujukan layar dan interaksi](../apps/web/src/features/insights/WorkspaceInsights.tsx).

**Kriteria penerimaan**

1. Library menampilkan antre, berjalan, selesai, gagal, atau batal sesuai keadaan. Hasil terbit bersama agregat setelah pekerjaan selesai.
2. Job antre atau jalan memakai satu reservasi. Terbit mengubah reservasi menjadi pemakaian. Gagal atau batal melepas reservasi.
3. Run yang sah latest dipilih menurut urutan pengajuan pada cakupannya. Pengulangan pengiriman transport memakai ID pengajuan yang sama.
4. Pekerjaan antre atau jalan dapat dibatalkan. Run gagal dapat diulang pada ID, tanggal, dan bukti yang sama selama izin masih berlaku.
5. Retry menaikkan nomor percobaan dan memakai kuota bulan percobaan. Pekerjaan lama tidak bisa menerbitkan hasil untuk percobaan yang baru.

<a id="d03"></a>

#### D03 — Overview berbasis hasil yang tersedia

**Cerita.** Sebagai anggota workspace, saya ingin melihat ringkasan hasil yang ada dan langkah berikutnya agar saya bisa mulai bekerja dari data yang tepat.

**Konteks.** Login. [Rujukan layar dan interaksi](../apps/web/src/features/analysisRuns/AnalysisOverview.tsx).

**Kriteria penerimaan**

1. Overview membuka hasil yang tersedia pada scope yang relevan. Viewer dengan hasil Market yang tersedia bisa mulai dari hasil tersebut.
2. Hasil menampilkan periode dan zona waktu. Ringkasan berisi Mention, Ulasan, dan Unit CSV sesuai rekaman yang tersedia, dengan tautan ke bukti masing-masing.
3. Hasil review-only menampilkan rating dan pembaginya tanpa kartu Unit CSV. Jika baris penjualan ada dengan total nol, kartu tetap menampilkan angka nol.
4. Aktivitas harian menampilkan tanggal yang memiliki rekaman. Sampai tiga tema pelanggan menautkan ke Customer Voice pada scope run yang sama.
5. Keadaan tanpa hasil menawarkan langkah setup kepada pengelola dan akses ke Analysis Library sesuai role.

<a id="d04"></a>

#### D04 — Overview dan tren simulasi

**Cerita.** Sebagai penjelajah demo, saya ingin memeriksa contoh ringkasan dan trennya agar memahami alur kerja sebelum menghubungkan sumber.

**Konteks.** Demo. [Rujukan layar dan interaksi](../apps/web/src/features/overview/OverviewPage.tsx).

**Kriteria penerimaan**

1. Market Data menampilkan metrik pasar dan Both menampilkan kelompok pasar serta bisnis. My Business Data menampilkan kelompok bisnis.
2. Kartu metrik memiliki nilai dan konteks perubahan yang berasal dari fixture. Aksi bukti memakai konteks kartu yang dipilih.
3. Grafik tren muncul pada Market Data dan Both, dengan tampilan grafik atau tabel serta satuan Count atau Percentage sesuai seri.
4. Daftar Priority Products pada Both memberi akses ke halaman produk. Toolbar memberi akses ke Analysis Library dan Ask AI demo.

<a id="d05"></a>

#### D05 — Products, By store, dan Product Detail

**Cerita.** Sebagai anggota workspace, saya ingin membuka hasil per produk atau toko agar bisa menelusuri kontribusi ke angka ringkasan.

**Konteks.** Login. [Rujukan layar dan interaksi](../apps/web/src/features/analysisRuns/AnalysisOverview.tsx).

**Kriteria penerimaan**

1. Products membuka pengelolaan katalog dan tautan ke hasil Produk dan toko pada Overview.
2. Hasil dapat berpindah antara Produk dan Toko. Baris menampilkan rekaman dan Unit CSV saat ada baris penjualan.
3. Detail produk dan detail toko membawa konteks run dan filter yang sesuai ke Evidence. Produk terpetakan dapat ditelusuri ke Review Stream atau Benchmark.
4. Unit CSV berasal dari kuantitas impor. SKU yang belum terpetakan masih masuk agregat toko dan tidak ditambahkan ke produk tertentu.
5. Akses bukti transaksi native dalam hasil dibatasi pada Owner sesuai scope.

<a id="d06"></a>

#### D06 — Telusuri pesanan, retur, dan unit neto

**Cerita.** Sebagai Owner, saya ingin memisahkan penjualan CSV, pembatalan, retur, dan unit neto agar tindakan memakai definisi yang tepat.

**Konteks.** Login · bergantung sumber. [Rujukan layar dan interaksi](../apps/web/src/features/analysisRuns/AnalysisCommerce.tsx).

**Kriteria penerimaan**

1. Snapshot menampilkan pesanan, pembatalan penuh, kasus retur/refund, dan bukti paket sampai sesuai sumber. Pesanan dihitung berbeda menurut identitas akun dan kanal.
2. Item dipetakan ke varian dengan toko, listing, dan SKU yang cocok. Pemetaan ambigu tetap dapat diperiksa sebagai item tanpa produk.
3. Kasus mencatat status, rujukan, mata uang, dan nominal yang dilaporkan. Nominal kasus dipisah dari unit dan kuantitas pengajuan dipisah dari retur fisik.
4. Unit neto memakai jumlah terpenuhi dikurangi retur fisik terverifikasi per item pada cutoff yang mencakup revisi pesanan. Pembatalan terkonfirmasi bernilai nol.
5. Total neto tersedia ketika semua item dalam scope didukung bukti. Cakupan parsial menampilkan subtotal, cakupan item, pesanan tanpa rincian jika ada, dan rentang cutoff.
6. Pencabutan rekonsiliasi menyembunyikan bukti neto yang terkait. Pesanan native yang masih berizin tetap tersedia.

<a id="d07"></a>

#### D07 — Buka Evidence dari hasil run

**Cerita.** Sebagai anggota workspace berizin, saya ingin membuka baris, kutipan, atau sumber asli agar saya bisa memeriksa angka agregat.

**Konteks.** Login. [Rujukan layar dan interaksi](../apps/web/src/features/analysisRuns/AnalysisEvidence.tsx).

**Kriteria penerimaan**

1. Jenis bukti mengikuti grup yang dibuka, seperti penjualan, ulasan, dan mention. Permintaan memakai run dan filter yang relevan.
2. Rincian menampilkan rujukan, waktu, kanal, serta metadata produk, toko, varian, atau sumber jika tersedia.
3. Filter teks, kanal, toko, produk, dan urutan yang tersedia diterapkan di server sebelum pagination.
4. Hasil membedakan memuat, tidak ada rekaman, kegagalan, dan akses yang telah ditarik.
5. Server memeriksa izin saat bukti dibuka kembali dari run, hasil tersimpan, laporan, atau keputusan.

<a id="d08"></a>

#### D08 — Social Stream dan kontribusi percakapan

**Cerita.** Sebagai analis, saya ingin menelusuri posting dan komentar agar saya bisa menilai konteks di balik sebuah tren.

**Konteks.** Login · bergantung sumber. [Rujukan layar dan interaksi](../apps/web/src/features/streams/AnalysisStream.tsx).

**Kriteria penerimaan**

1. Stream memakai run Market atau Both. Pengguna dapat menyaring dan mengurutkan mention menurut opsi yang tersedia sebelum pagination.
2. Rekaman dapat memuat tipe post, komentar atau balasan, aturan yang cocok, penulis, induk, utas, waktu, permalink, dan metrik engagement.
3. Nilai nol dibedakan dari angka yang tidak tersedia. Profil X atau YouTube yang sesuai dapat menambah nama publik, handle, waktu observasi, dan pengikut atau subscriber.
4. Kontribusi kreator dan kampanye tampil terpisah menurut platform, profil, dan ID eksplisit. Pangsa membagi jumlah kelompok dengan mention pada filter aktif.
5. Kelompok membuka bukti dari run dan filter yang sama. Penarikan profil bisa menahan metadata profil sementara konten yang masih berizin tetap dibuka.

<a id="d09"></a>

#### D09 — Review Stream dan ringkasan rating

**Cerita.** Sebagai analis, saya ingin memeriksa ulasan marketplace agar perubahan rating dan keluhan bisa ditelusuri.

**Konteks.** Login · bergantung sumber. [Rujukan layar dan interaksi](../apps/web/src/features/streams/AnalysisStream.tsx).

**Kriteria penerimaan**

1. Stream memakai run Business atau Both dari tautan langsung atau konteks Product Detail.
2. Filter yang tersedia, termasuk rating, teks, platform, dan scope produk, diterapkan pada daftar serta ringkasan hasil yang terkait.
3. Rata-rata rating memakai ulasan yang memiliki bintang. Jumlah ulasan dan cakupan rating dapat dibedakan.
4. Ulasan menampilkan isi, waktu, listing, rating dan varian jika ada. Ulasan tanpa varian tetap dapat berkontribusi pada ringkasan produk.
5. Rekaman tersembunyi dan sumber yang kehilangan izin dikeluarkan sesuai aturan snapshot.

### 2.5 Analisis pasar, pelanggan, dan peluang

<a id="e01"></a>

#### E01 — Market Trends dan utas dominan

**Cerita.** Sebagai analis, saya ingin membandingkan topik pada dua periode agar lonjakan dari satu utas dapat diperiksa.

**Konteks.** Login. [Rujukan layar dan interaksi](../apps/web/src/features/analysisRuns/WorkspaceMarketTrends.tsx).

**Kriteria penerimaan**

1. Run Market atau Both mencocokkan frasa literal tanpa membedakan huruf besar kecil terhadap sampel yang mengikuti aturan dan filter.
2. Pangsa menggunakan semua mention sampel, termasuk mention yang tidak menyebut topik. Periode sebelumnya berdurasi sama dan berakhir sehari sebelum awal run.
3. Perubahan ditampilkan ketika kedua periode memakai himpunan sumber teramati dan generasi izin yang sama.
4. Utas dominan ditentukan dari jumlah mention topik. Mengeluarkannya menghitung ulang pembilang, pembagi, dan bukti kedua periode menurut platform dan ID utas.
5. Jumlah kampanye yang tersedia membantu meninjau konteks promosi bersama bukti.

<a id="e02"></a>

#### E02 — Customer Voice dan tema aspek

**Cerita.** Sebagai analis, saya ingin melihat alasan membeli, hambatan, dan permintaan varian agar bisa memilih masalah yang layak ditindaklanjuti.

**Konteks.** Login. [Rujukan layar dan interaksi](../apps/web/src/features/analysisRuns/WorkspaceCustomerVoice.tsx).

**Kriteria penerimaan**

1. Tema dan sinyal sentimen memakai mention atau ulasan menurut mode serta filter produk dan kanal.
2. Aspek memisahkan kategori seperti motivasi membeli, alasan menghindari, ukuran, dan variasi produk sesuai label pada snapshot.
3. Satu rekaman dapat punya lebih dari satu label. Pengguna bisa membuka kutipan pendukung dan jumlah pada scope yang sama.
4. Tema keluhan retur berada di bukti percakapan. Hitungan retur transaksi memakai bukti marketplace.

<a id="e03"></a>

#### E03 — Periksa pertanyaan berulang pada listing

**Cerita.** Sebagai analis, saya ingin melihat informasi listing yang memicu pertanyaan agar bisa mengusulkan koreksi yang dapat diuji.

**Konteks.** Login · bergantung sumber. [Rujukan layar dan interaksi](../apps/web/src/features/analysisRuns/ListingChecks.tsx).

**Kriteria penerimaan**

1. Run Business atau Both mengangkat topik ukuran, cara pakai, atau komposisi jika minimal dua ulasan pada listing menanyakan topik yang sama.
2. Hasil menampilkan jumlah ulasan unik per topik, hingga tiga kutipan, judul, deskripsi, atribut terkait, dan waktu snapshot jika tersedia.
3. Saran uji judul muncul saat SKU satuan cocok, ukuran ml/g ada pada deskripsi atau atribut, dan judul belum memuat ukuran.
4. Cara pakai dan komposisi membandingkan teks atribut dengan deskripsi setelah normalisasi. Bukti konten yang kurang mengarahkan ke pemeriksaan manual.
5. Partner Center memakai pemetaan listing, profil ulasan, toko, dan kanal yang cocok. Pencabutan sumber menahan hasil terkait.

<a id="e04"></a>

#### E04 — Benchmark percakapan kompetitor

**Cerita.** Sebagai analis, saya ingin membandingkan persepsi dua produk sejenis agar perbedaan cakupan tidak saya salah artikan.

**Konteks.** Login. [Rujukan layar dan interaksi](../apps/web/src/features/analysisRuns/WorkspaceBenchmark.tsx).

**Kriteria penerimaan**

1. Run Market atau Both memakai produk, pembanding, default, dan aturan yang tersimpan di snapshot.
2. Volume, sinyal sentimen, dan bukti per tema mengikuti periode dan filter platform. Mention atribusi ganda serta target kompetitor tingkat brand saja disisihkan.
3. Perbandingan langsung memerlukan kategori sama dan himpunan sumber teramati beserta generasi izin yang sama.
4. Perbedaan cakupan ditampilkan bersama data tiap produk. Pilihan pembanding sementara berlaku pada tampilan saat itu.

<a id="e05"></a>

#### E05 — Catat dan bandingkan observasi listing

**Cerita.** Sebagai Owner atau Editor, saya ingin mencatat harga dan atribut pembanding agar harga per satuan dihitung pada kondisi yang setara.

**Konteks.** Login. [Rujukan layar dan interaksi](../apps/web/src/features/analysisRuns/BenchmarkListings.tsx).

**Kriteria penerimaan**

1. Observasi menerima produk sendiri atau pembanding, marketplace, varian, waktu, rujukan, harga normal atau promo dalam IDR, rating, serta kemasan bila tersedia.
2. Run Market atau Both menyimpan observasi terakhir per hari untuk produk, marketplace, rujukan dan varian. Viewer dapat membaca bukti tersimpan.
3. Harga per satuan memerlukan jenis harga yang sama, kategori dan marketplace sama, hari pengamatan sama, serta kemasan yang setara.
4. Listing yang belum memenuhi syarat tetap memperlihatkan harga dan rating yang tersedia pada bukti.

<a id="e06"></a>

#### E06 — Conversation Needs dan irisan kebutuhan

**Cerita.** Sebagai analis, saya ingin mengetahui kebutuhan yang muncul bersama agar segmen percakapan tidak dihitung ganda.

**Konteks.** Login. [Rujukan layar dan interaksi](../apps/web/src/features/analysisRuns/WorkspaceNeeds.tsx).

**Kriteria penerimaan**

1. Audience Insights memakai run Market atau Both untuk kebutuhan mencoba, perjalanan, anggaran, dan hadiah.
2. Hitungan memakai percakapan unik pada setiap kelompok. Kutipan dapat masuk lebih dari satu kelompok.
3. Irisan mengikuti filter produk, platform, aturan, dan pengecualian utas yang sama.
4. Memilih kelompok atau irisan membuka bukti yang mendukung angka pada sampel terpilih.

<a id="e07"></a>

#### E07 — Customer Segments untuk pembelian ulang

**Cerita.** Sebagai Owner, saya ingin melihat pembelian ulang dari transaksi berizin agar saya bisa menilai jangkauan segmen.

**Konteks.** Login · feed berizin. [Rujukan layar dan interaksi](../apps/web/src/features/analysisRuns/WorkspacePurchaseCohorts.tsx).

**Kriteria penerimaan**

1. Feed identitas pseudonim diikat ke profil pesanan native pada toko dan platform yang sama. Bukti menghubungkan pesanan yang valid tanpa menampilkan identitas pelanggan mentah.
2. Run Business atau Both memakai pesanan selesai atau terkirim yang terdeduplikasi serta dibuat dalam periode.
3. Pembelian ulang memerlukan minimal dua pesanan dari pelanggan yang sama pada toko dan sumber yang sama.
4. Tampilan menampilkan cakupan pesanan ber-ID serta bukti berupa referensi pesanan dan nomor kelompok lokal.
5. Pencabutan izin atau perubahan revisi identitas membatasi snapshot lama. Run baru mengambil bukti yang masih tersedia.

<a id="e08"></a>

#### E08 — Baca Opportunity Matrix

**Cerita.** Sebagai analis, saya ingin menilai permintaan ukuran mini dan kepuasan ukuran agar sinyal pasar bisa dibahas dengan bukti.

**Konteks.** Login. [Rujukan layar dan interaksi](../apps/web/src/features/analysisRuns/WorkspaceNeeds.tsx).

**Kriteria penerimaan**

1. Permintaan mini memakai semua percakapan dari sampel terpilih pada Market atau Both.
2. Kepuasan ukuran memakai ulasan terpetakan untuk produk pada Both. Pembilang berisi ulasan positif ukuran dan pembagi mencakup ulasan aspek ukuran positif, negatif, dan netral.
3. Ulasan dengan sinyal positif sekaligus negatif tampil pada bukti konflik.
4. Insufficient Data mempertahankan angka sampel percakapan ketika pembagi ulasan kosong. Matriks menampilkan angka deskriptif.

<a id="e09"></a>

#### E09 — Periksa SKU peluang dan simpan Monitor List

**Cerita.** Sebagai Owner atau Editor, saya ingin menentukan apakah ukuran yang diminta sudah dijual agar usulan tindakan sesuai kelengkapan katalog.

**Konteks.** Login. [Rujukan layar dan interaksi](../apps/web/src/features/analysisRuns/OpportunityCatalog.tsx).

**Kriteria penerimaan**

1. Pemeriksaan memakai produk dan ukuran satuan ml serta snapshot toko aktif, listing dan varian.
2. Toko dengan profil katalog memerlukan listing aktif pada referensi yang cocok. Gagal impor, hilang izin, cakupan kosong, atau SKU ambigu membatasi kesimpulan.
3. Ukuran sama pada bundel atau tester perlu pemeriksaan varian. Kecocokan SKU satuan dengan permintaan memberi saran memeriksa informasi listing.
4. Uji minat ditawarkan setelah kelengkapan toko dan listing dikonfirmasi untuk produk serta ukuran pada run itu dan kandidat cocok memang tidak ditemukan.
5. Monitor List menyimpan alasan dan filter sehingga peluang dapat dibuka kembali pada konteks yang sama.

<a id="e10"></a>

#### E10 — Urutkan prioritas peluang

**Cerita.** Sebagai Owner atau Editor, saya ingin membuat daftar peluang yang dapat ditinjau tim agar urutan dan alasannya bisa dilacak.

**Konteks.** Login. [Rujukan layar dan interaksi](../apps/web/src/features/analysisRuns/OpportunityPriorityLists.tsx).

**Kriteria penerimaan**

1. Peluang dengan produk dan ukuran ditambahkan bersama estimasi upaya dan alasan. Monitor List tetap membawa filter serta alasannya.
2. Urutan otomatis memakai sumber independen, SKU cocok, upaya dari rendah ke tinggi, lalu bukti terbaru.
3. Utas yang sama dari beberapa profil dihitung sekali. Bukti yang terkonsentrasi pada satu utas tetap berada di Monitor List.
4. Pindah ke urutan teratas dan kembali ke urutan otomatis mencatat alasan pada riwayat. Peluang tersimpan menyediakan jalur menuju usulan keputusan.

### 2.6 Deskripsi AI dan keputusan

<a id="f01"></a>

#### F01 — Pratinjau dan simpan hasil analisis

**Cerita.** Sebagai Owner atau Editor, saya ingin menyimpan laporan dengan bukti agar tim bisa membukanya lagi lintas sesi.

**Konteks.** Login. [Rujukan layar dan interaksi](../apps/web/src/features/insights/WorkspaceInsights.tsx).

**Kriteria penerimaan**

1. Analysis Library menyediakan Product Complaints, Competitor Comparison, dan Variant Opportunities dari run selesai dengan mode yang sesuai.
2. Product Complaints dapat memakai mention dan/atau ulasan. Dua template lainnya memakai Market atau Both.
3. Pratinjau membawa produk, kanal, pembanding atau toko yang relevan, dengan periode dan zona waktu snapshot.
4. Server menghitung ulang menurut parameter simpan dan menyimpan versi serta rujukan bukti. Anggota dapat membuka Saved Results selama sumber masih berizin.
5. Setelah izin dicabut, daftar dapat menampilkan status ketersediaan sambil menutup hasil dan bukti terdampak.

<a id="f02"></a>

#### F02 — Tanya Ask AI tentang hasil

**Cerita.** Sebagai anggota workspace, saya ingin menanyakan temuan agar saya mendapat penjelasan dan tindakan yang dapat diperiksa.

**Konteks.** Login · provider opsional. [Rujukan layar dan interaksi](../apps/web/src/features/insights/WorkspaceAskPanel.tsx).

**Kriteria penerimaan**

1. Panel dari pratinjau atau Saved Results mewarisi konteks run. Kontrol @ Konteks mengubah filter pertanyaan berikutnya di panel.
2. Pertanyaan lanjutan mengikuti fokus sebelumnya selama konteks sama. Sesi panel tidak disimpan ke basis data.
3. Jawaban menampilkan Observation, Hypothesis, Suggested Test, dan tautan bukti sesuai fokus serta template.
4. Provider opsional menerima pertanyaan, nama template, dan fokus sebelumnya untuk memilih fokus dengan keluaran terstruktur.
5. Jika provider tidak tersedia atau gagal, aturan lokal memilih fokus. Angka dan bukti memakai data Nexora dengan pemeriksaan izin sebelum jawaban dikirim.

<a id="f03"></a>

#### F03 — Klasifikasi konten dengan model

**Cerita.** Sebagai Owner, saya ingin mengklasifikasikan teks berdasarkan model yang diketahui agar analisis label dan bukti bisa ditinjau.

**Konteks.** Login · provider opsional dan worker. [Rujukan layar dan interaksi](../apps/web/src/features/insights/WorkspaceClassification.tsx).

**Kriteria penerimaan**

1. Owner memberi konfirmasi izin pemrosesan OpenAI sebelum mulai atau ulang job pada run yang selesai.
2. Job mengirim teks, jenis sumber, dan nomor urut lokal per batch dengan penyimpanan provider dinonaktifkan. Teks kosong dan lebih dari 4.000 karakter dilewati.
3. Job menampilkan progres dan menyimpan model, versi prompt, taksonomi, dan konfigurasi. Hasil label membuka Evidence terkait.
4. Hasil terbit setelah seluruh sampel selesai. Retry melanjutkan dari batch tersimpan dengan model dan versi yang sama.
5. Pratinjau SQL dan hasil berizin tetap bisa dipakai saat klasifikasi gagal. Penggantian model atau versi memakai run baru.

<a id="f04"></a>

#### F04 — Usulkan keputusan berlandaskan bukti

**Cerita.** Sebagai Owner atau Editor, saya ingin menetapkan tindakan, penanggung jawab, dan tanggal review agar usulan bisa ditindaklanjuti.

**Konteks.** Login. [Rujukan layar dan interaksi](../apps/web/src/features/decisions/WorkspaceDecisions.tsx).

**Kriteria penerimaan**

1. Usulan dibuka dari Saved Results atau peluang yang sudah disimpan sebagai prioritas.
2. Form menyimpan indikator yang memiliki data, penanggung jawab, Review Date, periode efektif, dan rujukan bukti baseline.
3. Tab Decisions menampilkan catatan tersimpan dan jalur ke sumber dan histori selama izin masih berlaku.
4. Owner dapat meninjau dan menyetujui usulan. Izin server diberlakukan pada perubahan dan pembacaan bukti.

<a id="f05"></a>

#### F05 — Kelola status, pelaksanaan, dan koreksi

**Cerita.** Sebagai Owner atau penanggung jawab, saya ingin mencatat kapan tindakan benar-benar berjalan agar tim bisa mengevaluasi periode yang tepat.

**Konteks.** Login. [Rujukan layar dan interaksi](../apps/web/src/features/decisions/DecisionActions.tsx).

**Kriteria penerimaan**

1. Owner dapat mengelola penugasan, penundaan, kelanjutan, atau pembatalan sesuai status keputusan.
2. Owner dan penanggung jawab yang ditunjuk dapat mencatat listing, waktu efektif, dan rujukan pelaksanaan.
3. Sistem menyimpan hari penuh pertama menurut zona waktu snapshot.
4. Perubahan menggunakan revisi terbaru. HTTP 409 meminta pemuatan ulang saat revisi sudah berubah.
5. Koreksi muncul pada riwayat dan menandai evaluasi pelaksanaan sebelumnya untuk dihitung ulang.

<a id="f06"></a>

#### F06 — Evaluasi hasil keputusan

**Cerita.** Sebagai Owner, saya ingin membandingkan baseline dengan periode sesudah pelaksanaan agar dapat menilai hasil tindakan.

**Konteks.** Login. [Rujukan layar dan interaksi](../apps/web/src/features/decisions/DecisionEvaluation.tsx).

**Kriteria penerimaan**

1. Evaluasi memakai run tindak lanjut yang sudah selesai dengan durasi baseline yang sama. Awalnya pada atau setelah hari penuh pertama.
2. Validasi mencocokkan jenis analisis, zona waktu, mode, versi metode, aturan pemantauan, dan sumber teramati pada indikator.
3. Hasil yang sebanding menampilkan nilai kedua periode, selisih, dan bukti yang dapat dibuka sesuai izin.
4. Hasil menyimpan keputusan, revisi pelaksanaan, run tindak lanjut, dan peninjau.
5. Perubahan cakupan atau bukti yang belum cukup memberikan alasan dan menahan hasil perbandingan baru.

### 2.7 Customer Discovery dan Sales Admin

<a id="g01"></a>

#### G01 — Cari percakapan berniat beli

**Cerita.** Sebagai analis, saya ingin mencari percakapan dengan istilah yang biasa dipakai orang agar menemukan pertanyaan yang relevan.

**Konteks.** Login. [Rujukan layar dan interaksi](../apps/web/src/features/discovery/WorkspaceDiscovery.tsx).

**Kriteria penerimaan**

1. Gunakan run Market atau Both. Kueri dapat mengisi istilah, rentang tanggal, dan pengecualian. Frasa waktu relatif berpatokan pada akhir snapshot.
2. Rentang tetap dibatasi periode run. Pengguna dapat mengubah kanal, tanggal, kategori, status tugas, dan pengecualian berbasis koma.
3. Mode Kata kunci saja dan Kata kunci dan alias dapat dibandingkan dengan filter yang sama. Hasil membuka percakapan dan kandidat SKU dari pemetaan serta katalog snapshot.
4. Promosi dan permintaan selesai atau batal disembunyikan secara default. Sinyal masalah pesanan masuk kategori layanan.

<a id="g02"></a>

#### G02 — Koreksi Buying Intent

**Cerita.** Sebagai Owner atau Editor, saya ingin memperbaiki kategori percakapan agar antrean relevan untuk tim.

**Konteks.** Login. [Rujukan layar dan interaksi](../apps/web/src/features/discovery/WorkspaceDiscovery.tsx).

**Kriteria penerimaan**

1. Detail menunjukkan label intent yang sedang berlaku dan menyediakan opsi koreksi serta alasan.
2. Koreksi tersimpan untuk identitas sumber dan generasi izin yang sama pada snapshot lain yang relevan.
3. Form lama dapat menerima HTTP 409 dan memuat revisi terbaru untuk diperiksa.
4. Daftar dan filter memakai label koreksi yang berlaku serta pemeriksaan izin aktif.

<a id="g03"></a>

#### G03 — Bangun indeks dan gunakan pencarian makna

**Cerita.** Sebagai Owner dan analis, saya ingin menemukan ungkapan dengan maksud serupa agar pencarian tidak bergantung pada istilah yang sama.

**Konteks.** Login · provider opsional dan worker. [Rujukan layar dan interaksi](../apps/web/src/features/discovery/DiscoverySemanticIndex.tsx).

**Kriteria penerimaan**

1. Owner mengonfirmasi izin pengiriman teks sebelum membuat indeks pada run Market atau Both. pgvector dan model embedding menjadi prasyarat hybrid.
2. Job memproses mention yang memenuhi syarat, melewati teks kosong atau di atas 2.000 karakter, dan mendukung kelanjutan batch pada versi sama.
3. Mode Kata kunci dan makna menggabungkan alias serta cosine similarity pada ambang awal 0,45. Embedding kueri memakai istilah pencarian.
4. Filter sumber, tanggal, kanal, intent, pengecualian, dan tugas tetap berlaku. Jika provider atau indeks tidak siap, pencarian kembali ke keyword dan alias.

<a id="g04"></a>

#### G04 — Tugaskan atau alihkan percakapan

**Cerita.** Sebagai Owner atau Editor, saya ingin mengirim pertanyaan ke petugas dan toko yang tepat agar permintaan pelanggan ditangani.

**Konteks.** Login. [Rujukan layar dan interaksi](../apps/web/src/features/discovery/DiscoveryAssignment.tsx).

**Kriteria penerimaan**

1. Assignment Status menawarkan petugas aktif dengan grant toko yang sesuai. Percakapan terikat toko hanya dapat ditugaskan ke petugas toko tersebut.
2. Percakapan tanpa toko dapat diikat secara eksplisit ke toko dan petugas berizin.
3. Pengalihan mempertahankan ID tugas serta catatan dan menaikkan revisi. Revisi usang ditolak dengan HTTP 409.
4. Tugas dengan akses petugas yang hilang terlihat melalui Perlu dialihkan. Mengaktifkan grant kembali tetap memerlukan penugasan ulang.

<a id="g05"></a>

#### G05 — Baca pekerjaan di Sales Admin Inbox

**Cerita.** Sebagai Sales Admin, saya ingin membuka tugas saya dan sumber aslinya agar bisa menjawab pelanggan pada platform asal.

**Konteks.** Login. [Rujukan layar dan interaksi](../apps/web/src/features/discovery/SalesInbox.tsx).

**Kriteria penerimaan**

1. Inbox tersedia dari halaman Workspaces dan /sales-inbox setelah masuk.
2. Daftar dan detail terbatas pada assignment serta toko dengan grant aktif. Detail menampilkan percakapan dan kandidat SKU yang boleh dibuka.
3. Buka sumber asli mengarah ke platform asal. Pengiriman jawaban dilakukan oleh petugas di platform tersebut.
4. Pencabutan sumber, grant atau membership menutup akses yang terkait pada permintaan berikutnya.

<a id="g06"></a>

#### G06 — Catat dan verifikasi respons manusia pertama

**Cerita.** Sebagai Sales Admin dan pemeriksa, saya ingin mencatat jawaban yang telah dikirim agar waktu layanan bisa diperiksa dari bukti.

**Konteks.** Login. [Rujukan layar dan interaksi](../apps/web/src/features/discovery/DiscoveryResponses.tsx).

**Kriteria penerimaan**

1. Petugas memasukkan tautan atau ID balasan dengan waktu jawaban jika tersedia. Membuka sumber atau membuat assignment belum mencatat respons.
2. Sistem menolak waktu sebelum pertanyaan atau setelah waktu server, dan mencatat pelaku serta waktu pencatatan. Tugas selesai bersamaan dengan pencatatan.
3. Rujukan yang sama pada sumber dan generasi sama tidak dapat dipakai untuk catatan lain. Retry identik memakai catatan yang telah ada.
4. Owner atau Editor memeriksa rujukan dan waktu pada sumber, lalu menyimpan verifikasi. Respons tanpa salah satu waktu tetap tercatat sebagai belum terverifikasi.

<a id="g07"></a>

#### G07 — Sinkronkan bukti balasan dan baca metrik layanan

**Cerita.** Sebagai Owner atau Editor, saya ingin melihat waktu respons pertama dan tugas yang melewati 24 jam agar bisa meninjau layanan.

**Konteks.** Login · feed opsional. [Rujukan layar dan interaksi](../apps/web/src/features/discovery/DiscoveryResponses.tsx).

**Kriteria penerimaan**

1. Feed balasan harus terikat ke toko, akun penjawab, dan generasi izin yang sama. Bukti memerlukan balasan manusia dengan teks, waktu terbit, dan parent_id pertanyaan.
2. Balasan terverifikasi paling awal dipilih setelah siklus terbit. Jika bukti manual juga valid, waktu paling awal digunakan. Penarikan menghitung ulang dari bukti yang tersisa.
3. First Response adalah median selang pertanyaan ke jawaban manusia pertama yang terverifikasi pada tugas terkait snapshot.
4. Unanswered 24h memakai tugas yang sudah berumur 24 jam dan punya waktu pertanyaan. Jawaban yang dikirim lewat tenggat dihitung terlambat.
5. Ringkasan memisahkan bukti manual dan provider, respons belum terverifikasi, dan tugas tanpa waktu pertanyaan.

<a id="g08"></a>

#### G08 — Tulis catatan internal dan @mention

**Cerita.** Sebagai Owner, Editor, atau Sales Admin yang ditugaskan, saya ingin menyampaikan konteks tugas kepada rekan berizin agar bisa berkoordinasi.

**Konteks.** Login. [Rujukan layar dan interaksi](../apps/web/src/features/discovery/DiscoveryTaskNotes.tsx).

**Kriteria penerimaan**

1. Catatan melekat pada tugas dan dapat dibuka dari Customer Discovery atau Sales Admin Inbox sesuai izin.
2. @ Sebut anggota hanya menawarkan penerima yang masih dapat membuka tugas. Catatan dan mention disimpan bersama.
3. Mention untuk saya menampilkan sampai 20 hasil dengan prioritas belum dibaca. Membuka catatan menandai baca hanya untuk penerima itu.
4. Pengalihan mempertahankan catatan dan menutup akses petugas lama. Pencabutan izin sumber menutup catatan terkait.

### 2.8 Reports, pemantauan, dan pengingat

<a id="h01"></a>

#### H01 — Bandingkan toko dan simpan tampilan

**Cerita.** Sebagai anggota workspace, saya ingin membandingkan toko pada snapshot dan filter yang sama agar laporan bisa dibuka kembali.

**Konteks.** Login. [Rujukan layar dan interaksi](../apps/web/src/features/reports/WorkspaceReports.tsx).

**Kriteria penerimaan**

1. Store comparison menerima run Business atau Both, dengan filter produk dan toko.
2. Tabel memakai periode efektif, zona waktu, unit CSV, rata-rata rating, jumlah ulasan, dan hitungan sentimen berdasarkan bintang.
3. Rating memakai ulasan berbintang dan jumlah ulasan juga mencakup ulasan tanpa bintang.
4. Owner atau Editor dapat menyimpan tampilan pribadi serta membuka atau menghapusnya. Tampilan menyimpan run dan filter.

<a id="h02"></a>

#### H02 — Ekspor perbandingan toko ke CSV

**Cerita.** Sebagai Owner atau Editor berizin, saya ingin mengunduh hasil agregat agar dapat membagikan data yang berhak saya ekspor.

**Konteks.** Login · worker. [Rujukan layar dan interaksi](../apps/web/src/features/reports/ReportExport.tsx).

**Kriteria penerimaan**

1. Owner dapat membuat ekspor dan mengatur izin ekspor Editor.
2. Ekspor memakai snapshot dan filter laporan. API menerima dan mengembalikan ID job untuk dipantau.
3. Worker menghasilkan CSV agregat sesuai tabel. Pemohon dapat mengunduh saat job selesai dan akses berlaku.
4. Pencabutan izin ekspor atau akses sumber membatasi unduhan, termasuk file yang telah selesai.

<a id="h03"></a>

#### H03 — Atur jadwal pemantauan

**Cerita.** Sebagai Owner, saya ingin menetapkan indikator, ambang, jadwal, dan penerima agar perubahan bisa diketahui tanpa pemeriksaan manual.

**Konteks.** Login · worker. [Rujukan layar dan interaksi](../apps/web/src/features/reports/MonitorSchedules.tsx).

**Kriteria penerimaan**

1. Form memilih produk, kanal, indikator, ambang, jadwal lokal, dan penerima aktif. Pratinjau memvalidasi serta menampilkan tiga waktu berikutnya.
2. Owner dapat menjeda atau melanjutkan jadwal dan membuka riwayat pemeriksaan.
3. Pemeriksaan memakai snapshot Market atau Both dengan durasi 7 atau 28 hari, berakhir sehari sebelum pemeriksaan di zona waktu workspace.
4. Jika snapshot belum ada dan sumber siap, worker membuat run Market. Run mencadangkan lalu memakai kuota saat terbit.
5. Jeda atau pembatalan pemeriksaan menghentikan snapshot otomatis yang masih antre atau berjalan dan melepas reservasi. Run terbit bisa dibuka dari Library.

<a id="h04"></a>

#### H04 — Terima notifikasi pemantauan dan email

**Cerita.** Sebagai penerima aktif, saya ingin membaca alasan notifikasi dan bukti agar tahu apakah perubahan perlu ditindaklanjuti.

**Konteks.** Login · SMTP opsional. [Rujukan layar dan interaksi](../apps/web/src/features/reports/MonitorInbox.tsx).

**Kriteria penerimaan**

1. Ambang menghasilkan satu notifikasi per kejadian dan penerima. Data valid di bawah ambang mengaktifkan kembali pemicu.
2. Data terlambat menghasilkan notifikasi status sinkronisasi hingga kembali valid. Notifikasi bisa ditandai baca dan membuka Evidence selama izin berlaku.
3. Owner bisa mengaktifkan email per jadwal saat SMTP siap. Worker memeriksa alamat OIDC terverifikasi, izin, jadwal, serta bukti.
4. Email memuat alasan dan tautan ke aplikasi. Riwayat membedakan antre, diproses, diterima server, dilewati, gagal, dan belum terkonfirmasi.
5. Email dengan penerimaan yang belum dapat dipastikan setelah pengiriman isi tidak dikirim ulang secara otomatis.

<a id="h05"></a>

#### H05 — Terima pengingat tugas, keputusan, kuota, dan renewal

**Cerita.** Sebagai anggota berizin, saya ingin melihat hal yang perlu saya tindak lanjuti agar tenggat tidak terlewat.

**Konteks.** Login · worker. [Rujukan layar dan interaksi](../apps/web/src/features/reminders/ReminderInbox.tsx).

**Kriteria penerimaan**

1. Petugas menerima pengingat tugas yang belum dijawab 24 jam sejak waktu pertanyaan. Jawaban, pengalihan, atau hilang akses menghentikan pengingat lama.
2. Keputusan terlaksana yang mencapai Review Date muncul bagi penerima berizin hingga evaluasi dengan bukti tersedia. Koreksi dapat memulai pengingat revisi baru.
3. Owner menerima pengingat ketika pemakaian ditambah reservasi mencapai 80% atau habis. Pengingat menyesuaikan saat penggunaan turun.
4. Owner menerima pengingat tujuh hari kalender sebelum langganan berakhir sampai grant periode penerus tersedia. Pilot dan penawaran belum efektif tidak memicu renewal.
5. Pengingat di aplikasi menyimpan status baca per penerima dan menaut ke tugas, keputusan, kuota, atau billing yang sesuai.

### 2.9 Pricing dan Billing

<a id="i01"></a>

#### I01 — Lihat paket dan pratinjau penawaran workspace

**Cerita.** Sebagai calon pelanggan atau Owner, saya ingin memahami kapasitas paket dan penawaran aktual agar bisa menyiapkan kebutuhan tim.

**Konteks.** Login + rute Pricing. [Rujukan layar dan interaksi](../apps/web/src/features/billing/PricingPage.tsx).

**Kriteria penerimaan**

1. Pricing membuka kapasitas usulan Starter, Growth, dan Scale, dengan contoh unit lintas kanal.
2. Billing Owner menampilkan penawaran yang disetujui, periode, kapasitas, pemakaian aktual, dan kapasitas yang perlu disesuaikan.
3. Harga usulan publik masih menunggu validasi komersial. Penawaran dapat menampilkan nominal rupiah yang disetujui petugas.
4. Billing menampilkan informasi berdasarkan workspace terpilih. Hak membaca Billing workspace terbatas pada Owner.

<a id="i02"></a>

#### I02 — Terbitkan penawaran dan terapkan akses periode

**Cerita.** Sebagai operator billing, saya ingin menerbitkan periode dan batas yang disepakati agar workspace menerima akses yang sesuai.

**Konteks.** Layanan · CLI petugas. [Rujukan layar dan interaksi](../apps/web/src/features/billing/WorkspaceBilling.tsx).

**Kriteria penerimaan**

1. Petugas berizin menerbitkan penawaran dengan workspace, referensi unik, tier, jenis, waktu mulai dan akhir, serta batas per satuan.
2. Pilot memberi akses untuk periode yang ditetapkan. Subscription memerlukan harga IDR positif dan grant dari pembayaran terverifikasi.
3. Referensi berulang dengan detail sama mengembalikan penawaran yang sama. Detail yang berubah untuk referensi itu ditolak.
4. Periode akses tidak tumpang tindih. Batas aktif mengatur aktivasi katalog, penerimaan undangan dan reservasi run.
5. Workspace yang belum punya periode efektif memakai batas lama yang telah dikonfigurasi. Setelah periode terakhir berakhir, aktivasi dan reservasi baru menunggu periode efektif berikutnya.

<a id="i03"></a>

#### I03 — Checkout hosted dan status invoice

**Cerita.** Sebagai Owner workspace simulasi, saya ingin membuka checkout untuk penawaran yang disetujui agar pembayaran dapat diperiksa.

**Konteks.** Login · DOKU sandbox. [Rujukan layar dan interaksi](../apps/web/src/features/billing/BillingPayments.tsx).

**Kriteria penerimaan**

1. Owner membuat checkout untuk penawaran subscription yang memenuhi syarat. Worker menyiapkan tautan hosted untuk invoice.
2. Riwayat Billing menampilkan status invoice setelah redirect. Owner dapat memicu Check Status dari invoice.
3. Webhook valid dicatat satu kali dan menjadwalkan rekonsiliasi. Akses diberikan sekali setelah status pembayaran, referensi, nominal IDR, dan waktu cocok.
4. FAILED atau otorisasi kartu tanpa capture tidak melunasi invoice. Checkout baru menunggu konfirmasi bahwa checkout sebelumnya kedaluwarsa.
5. Konflik periode, nominal, pembayaran ganda atau terlambat, dan refund mengarahkan invoice ke peninjauan.

<a id="i04"></a>

#### I04 — Periksa dan verifikasi pembayaran secara manual

**Cerita.** Sebagai verifikator billing, saya ingin mencocokkan invoice dengan bukti merchant agar akses dapat diberikan ketika pemeriksaan otomatis belum menyelesaikannya.

**Konteks.** Sandbox · CLI petugas. [Rujukan layar dan interaksi](../apps/web/src/features/billing/BillingPayments.tsx).

**Kriteria penerimaan**

1. Petugas dengan role verifikator terpisah memeriksa invoice dan mencocokkan referensi serta nominal dengan dashboard merchant sandbox.
2. Persetujuan mencatat petugas, alasan, referensi bukti, nominal, waktu bayar, dan status sebelumnya.
3. Persetujuan harus cocok dengan percobaan checkout terakhir, berada dalam batas waktu, dan bebas konflik periode. Laporan refund menahan persetujuan.
4. Invoice, audit, dan grant tersimpan bersama. Permintaan identik dari petugas yang sama memakai verifikasi yang telah tercatat.

### 2.10 Penjelajahan demo dengan fixture

<a id="j01"></a>

#### J01 — Telusuri katalog dan enam tab Product Detail

**Cerita.** Sebagai penjelajah demo, saya ingin membuka contoh produk dan toko agar memahami hubungan penjualan, listing, dan feedback.

**Konteks.** Demo. [Rujukan layar dan interaksi](../apps/web/src/features/products/ProductDetailPage.tsx).

**Kriteria penerimaan**

1. Products menampilkan By product dan By store, pencarian master product, filter yang tersedia, dan formulir Add master product dengan data lokal.
2. By store membuka produk dalam toko terpilih. Tautan ke detail membawa filter toko yang relevan.
3. Detail memiliki Overview, Stores, Listings, Feedback, Benchmark, dan AI Insights. Stores menampilkan perbandingan dan akses ulasan per toko.
4. Listings menunjukkan SKU, ukuran, judul, atribut, dan mapping. Feedback berisi Summary, Reviews, dan Social.
5. Benchmark menampilkan sampel aspek dan AI Insights menampilkan Observation, Hypothesis, serta Suggested Test pada contoh run.

<a id="j02"></a>

#### J02 — Coba analisis tren, audiens, tema, dan kompetitor

**Cerita.** Sebagai penjelajah demo, saya ingin meninjau sample percakapan dari beberapa sudut agar memahami hasil yang bisa dibuka.

**Konteks.** Demo. [Rujukan layar dan interaksi](../apps/web/src/features/analysis/MarketTrendsPage.tsx).

**Kriteria penerimaan**

1. Market Trends memperlihatkan jumlah, pangsa, perubahan dan konsentrasi utas, dengan contoh pemeriksaan utas dominan.
2. Audience Insights menyediakan Conversation Needs serta Customer Segments dengan contoh Daily units only dan Licensed tx IDs connected.
3. Customer Voice menampilkan tema lintas produk, pembagian sentimen, dan View Evidence.
4. Competitors memungkinkan memilih pembanding dan membuka bukti tema sesuai contoh cakupan yang ditampilkan.

<a id="j03"></a>

#### J03 — Coba Opportunity Discovery

**Cerita.** Sebagai penjelajah demo, saya ingin meninjau contoh peluang agar dapat membedakan peluang yang siap diuji dan yang perlu dipantau.

**Konteks.** Demo. [Rujukan layar dan interaksi](../apps/web/src/features/opportunities/OpportunitiesPage.tsx).

**Kriteria penerimaan**

1. Matriks menunjukkan permintaan dan kepuasan berdasarkan fixture.
2. Filter status katalog memperbarui peluang yang tampil.
3. Ready to test dan Monitor list menampilkan hitungan menurut filter yang aktif.
4. Rincian peluang menunjukkan bukti dan konteks status SKU dalam dataset contoh.

<a id="j04"></a>

#### J04 — Coba pencarian dan penugasan Customer Discovery

**Cerita.** Sebagai penjelajah demo, saya ingin melihat alur pencarian dan penanganan percakapan tanpa akun sumber.

**Konteks.** Demo. [Rujukan layar dan interaksi](../apps/web/src/features/discovery/CustomerDiscoveryPage.tsx).

**Kriteria penerimaan**

1. Tampilan dapat berpindah antara Owner/Editor dan contoh Sales Admin Toko A.
2. Pencarian menampilkan percakapan contoh dengan label intent dan kandidat SKU.
3. Assignment Status memperlihatkan keadaan tugas dan konteks tindak lanjut contoh.
4. Detail menyediakan catatan internal pada alur demo. Perubahan simulasi berlaku di state layar sesuai kontrol.

<a id="j05"></a>

#### J05 — Filter Social Stream dan Review Stream contoh

**Cerita.** Sebagai penjelajah demo, saya ingin menyaring aktivitas sosial dan ulasan untuk memahami cara mengakses sumber.

**Konteks.** Demo. [Rujukan layar dan interaksi](../apps/web/src/features/streams/SocialStreamPage.tsx).

**Kriteria penerimaan**

1. Social Stream menampilkan aktivitas, filter platform serta sentimen, pilihan All atau Replies, dan pengurutan daftar.
2. Review Stream memfilter produk, toko, dan rating, menampilkan distribusi bintang, serta aksi View Evidence.
3. Filter waktu memakai tanggal acuan demo. Ulasan tanpa hasil menampilkan keadaan kosong setelah filter.
4. Bukti dan angka memakai fixture per layar. Metrik yang sumbernya tidak memberi nilai ditandai terpisah dari nol.

<a id="j06"></a>

#### J06 — Coba Evidence Drawer, Ask AI, dan Analysis Library

**Cerita.** Sebagai penjelajah demo, saya ingin membuka bukti, bertanya, dan mencoba penyimpanan hasil agar memahami alur dari ringkasan ke keputusan.

**Konteks.** Demo. [Rujukan layar dan interaksi](../apps/web/src/components/overlays/AskAiSidePanel.tsx).

**Kriteria penerimaan**

1. Evidence Drawer membuka contoh rekaman dari kartu atau daftar yang dipilih dan memiliki kontrol untuk menutup dan kembali.
2. Ask AI dapat dibuka dari shell dan membawa konteks halaman serta scope. Jawaban contoh mempunyai bagian observasi, hipotesis, dan saran uji.
3. AI Insights menyediakan Analysis Library, Saved Results, dan Decisions dengan state simulasi yang berlaku pada alur demo.
4. Aksi demo menampilkan hasil serta perubahan state sesuai kontrol. Data dan jawaban demo berasal dari implementasi fixture.

<a id="j07"></a>

#### J07 — Tinjau pengelolaan aset, Integrations, Reports, dan Settings

**Cerita.** Sebagai penjelajah demo, saya ingin melihat contoh konfigurasi workspace dan laporan agar memahami pilihan yang tersedia.

**Konteks.** Demo. [Rujukan layar dan interaksi](../apps/web/src/features/settings/SettingsPage.tsx).

**Kriteria penerimaan**

1. Monitored Assets menyediakan Keywords, Hashtags, Social accounts, dan Stores dengan variasi tampilan Owner/Editor dan Viewer.
2. Integrations menampilkan kartu platform dengan status koneksi fixture. Reports memperlihatkan preview Store comparison, jadwal, alert, dan delivery history.
3. Settings menyediakan Workspace, Brands, Members, Notifications, dan Billing; Members memiliki Active, Invited, dan contoh izin Sales Admin.
4. Billing demo menampilkan Pilot Pro, pemakaian, pratinjau state renewal DOKU dan Past invoices. Penawaran serta invoice workspace diproses melalui jalur login.


## 3. Lampiran sumber dan ketentuan operasional

| Sumber atau profil | Cakupan yang dapat dijalankan dengan akses yang sesuai | Batas penting |
|---|---|---|
| Shopee | Katalog dan model, harga dan stok teramati, pesanan detail, ulasan per listing, retur dan refund, logistik balik opsional | Histori ulasan mengikuti API sumber. Perubahan stok dan harga tanpa perubahan listing perlu diverifikasi terpisah. Bukti paket sampai berada di tingkat kasus. |
| TikTok Shop dan Tokopedia | Katalog Partner Center per kanal, profil detail produk, pesanan dan retur per kanal, ulasan melalui feed berizin | Kanal dipertahankan. Harga dan stok Tokopedia yang belum terverifikasi tetap kosong. Informasi ulasan perlu akun atau penyedia berlisensi dan pemetaan ID listing. |
| X | Pencarian post, profil akun publik, serta feed berizin jika tersedia | Profil protected disimpan sebagai penanda tanpa detail profil. Histori dan cakupan percakapan mengikuti paket akses. |
| TikTok | TikTok Display untuk video akun berizin, serta feed berlisensi untuk stream yang dicakup kontrak | Cakupan pencarian pasar, komentar, dan balasan mengikuti hak penyedia. |
| Instagram | Post, komentar, dan balasan pada media berizin, serta Recent Media untuk hashtag melalui akun profesional | Akses akun, scope aplikasi, dan cakupan histori mengikuti izin. |
| YouTube | Pencarian video, post dan statistik, profil channel, komentar dan balasan | Pencarian manual secara bawaan. Statistik yang tidak diberi atau disembunyikan tetap kosong. |
| Brandwatch dan Meltwater | Adapter post melalui project/query atau Saved Search | Feed beratribusi tambahan perlu diterjemahkan ke kontrak Nexora sesuai izin. |
| Feed umum dan feed sosial berlisensi | Feed per akun. Profil sosial dapat memasok post, komentar, balasan, hashtag, dan search dengan ID platform asli | Komentar/balasan perlu ID induk. Atribusi kreator dan kampanye memakai ID yang diberikan sumber. Penarikan memakai revisi yang lebih baru. |
| Feed rekonsiliasi dan identitas pembelian | Bukti neto per item dan referensi pelanggan pseudonim untuk pesanan native | Profil terikat ke profil orders dengan workspace, akun, dan kanal yang cocok. Bukti pembelian ulang dibatasi per toko. |
| CSV penjualan, CSV sosial, tautan kurasi | Jalur pilot dengan izin toko atau akun dan data ekspor yang sudah dinormalisasi | Format, validasi dan cakupan pada C03–C07. Tautan kurasi menyediakan referensi manual. |

Seluruh kanal masih tercatat **0 dari 2 siklus aktual yang direkonsiliasi** dalam repositori. Aktivasi bergantung pada izin akun, kontrak pemrosesan, field yang tersedia, dan rekonsiliasi angka dengan sumber. [Status akses sumber](source-access.md) · [Konfigurasi adapter dan kontrak feed](../backend/README.md#sinkronisasi-api-sumber).

### 3.1 Kapasitas publik yang diusulkan

| Satuan | Starter | Growth | Scale |
|---|---:|---:|---:|
| Brand | 1 | 1 | 5 |
| Produk | 25 | 100 | 300 |
| Toko | 2 | 5 | 15 |
| Istilah monitoring | 10 | 30 | 100 |
| Akun sosial | 4 | 12 | 35 |
| Kompetitor | 3 | 8 | 20 |
| Produk kompetitor | 10 | 35 | 100 |
| Anggota | 3 | 10 | 30 |
| Analysis run | 20 | 50 | 150 |

Kapasitas usulan dipublikasikan lewat Pricing. Kuota efektif mengikuti penawaran workspace yang mendapat akses untuk periode terkait, termasuk aturan transisi saat periode berakhir. [Definisi paket](../backend/internal/platform/migrations/067_workspace_billing.sql) · [Panduan Billing](../backend/README.md#pricing-dan-billing-workspace).

### 3.2 Invarian dan pemulihan

| Kondisi | Perilaku |
|---|---|
| Workspace berubah | Dataset, kueri, dan tindakan mengikuti workspace serta akun yang berizin. |
| Snapshot dibuka ulang | Tanggal, zona waktu, versi, dan bukti yang tertangkap saat pembuatan dipertahankan. Akses bukti tetap mengikuti izin saat dibuka. |
| CSV, webhook, job, atau perintah dikirim ulang | Operasi yang memiliki identitas permintaan atau sumber tetap memakai identitas itu. Versi baru muncul untuk perubahan yang sah. |
| Revisi formulir berubah | Operasi ber-revisi menolak perubahan usang dan meminta pemuatan ulang. Perubahan SKU setelah pratinjau meminta konfirmasi ulang. |
| Koneksi atau provider gagal | Koneksi menampilkan statusnya. Siklus parsial tidak menerbitkan checkpoint. Ask AI memakai fallback lokal dan pencarian hybrid dapat memakai kata kunci serta alias. |
| Klasifikasi, indeks, atau report export berjalan | UI menampilkan status dan hasil hanya ketika siap menurut kontrak masing-masing. Cakupan akses diperiksa lagi sebelum publikasi atau pengunduhan. |
| Sumber atau izin ditarik | Bukti yang terdampak disembunyikan atau perhitungan turun ke cakupan yang masih valid sesuai jenis data. |
| Kontrol demo dibuka di layar sempit | Menu dapat dibuka melalui tombol navigasi. Kontrol periode serta mode tetap dapat dipakai dengan keyboard, dan animasi banner menghormati reduced motion. |

## 4. Verifikasi dan batas kesiapan

| Alur | Bukti di repositori |
|---|---|
| Login, anggota, pemilihan workspace, toko, katalog, aturan, dan shell | [Tes browser identitas](../apps/web/tests/browser/identity.spec.ts), [workspace](../apps/web/tests/browser/workspace-entry.spec.ts), [navigasi](../apps/web/tests/browser/navigation.spec.ts), [layout](../apps/web/tests/browser/page-layout.spec.ts), [pemulihan login](../backend/internal/identity/http_login_test.go) |
| Impor CSV, bukti order dan sosial | [Sales integrations](../apps/web/tests/browser/sales-integrations.spec.ts), [order evidence](../apps/web/tests/browser/order-evidence.spec.ts), [licensed social](../apps/web/tests/browser/licensed-social.spec.ts), [uji feed ulasan](../backend/internal/connectors/marketplace_reviews_test.go) |
| Run, Overview, benchmark, kebutuhan, tren, listing, dan segmen | [Overview](../apps/web/tests/browser/workspace-overview.spec.ts), [run lifecycle](../apps/web/tests/browser/analysis-lifecycle.spec.ts), [benchmark](../apps/web/tests/browser/benchmark.spec.ts), [needs](../apps/web/tests/browser/needs.spec.ts), [trends](../apps/web/tests/browser/market-trends.spec.ts), [listing](../apps/web/tests/browser/listing-checks.spec.ts), [cohorts](../apps/web/tests/browser/purchase-cohorts.spec.ts) |
| Hasil tersimpan, klasifikasi, dan keputusan | [Insights](../apps/web/tests/browser/insights.spec.ts), [keputusan](../apps/web/tests/browser/decisions.spec.ts), [klasifikasi](../backend/internal/analysis/classification_test.go), [peluang](../backend/internal/analysis/opportunity_priorities_test.go) |
| Discovery, assignment, inbox, respons, catatan, dan makna | [Discovery](../apps/web/tests/browser/discovery.spec.ts), [Inbox](../apps/web/tests/browser/sales-inbox.spec.ts), [respons manual](../apps/web/tests/browser/first-response.spec.ts), [respons provider](../apps/web/tests/browser/provider-first-response.spec.ts), [catatan](../apps/web/tests/browser/discovery-notes.spec.ts), [semantic search](../apps/web/tests/browser/discovery-semantic.spec.ts) |
| Laporan, jadwal, pengingat, dan Billing | [Reports](../apps/web/tests/browser/reports.spec.ts), [monitor](../apps/web/tests/browser/monitors.spec.ts), [email](../backend/internal/monitoring/email_job_test.go), [pengingat](../backend/internal/identity/reminders_test.go), [billing browser](../apps/web/tests/browser/billing.spec.ts), [DOKU](../backend/internal/identity/doku_billing_test.go), [verifikasi manual](../backend/internal/billing/manual_verification_test.go) |

Tabel menunjuk skenario yang tersedia untuk verifikasi. Penyusunan PRD memeriksa kode, kontrak, dan berkas tes. Kelulusan runtime, performa, serta integrasi aktual memerlukan hasil eksekusi terpisah.

| Area | Bukti atau keputusan yang masih diperlukan |
|---|---|
| Aktivasi sumber nyata | Akses sah untuk tujuh kanal dan dua siklus yang dapat direkonsiliasi per kanal. Utamakan atribusi kanal, hilangnya rekaman, dan perbedaan ketersediaan field. [Validasi sumber](source-access.md). |
| Evaluasi klasifikasi sentimen | Held-out berlabel manusia, minimal 60 mention mencakup tiga kelas, serta hasil macro-F1 terhadap ambang 0,75. CLI evaluasi tersedia. [Protokol sentimen](../backend/README.md#evaluasi-sentimen). |
| Evaluasi pencarian Discovery | Set kueri dan penilaian relevansi untuk mengukur precision@20, recall@20 pada kumpulan yang dinilai, dan latensi. CLI audit tersedia. [Protokol pencarian](../backend/README.md#audit-20-hasil-teratas). |
| Pembayaran produksi | Rekonsiliasi langsung di sandbox serta keputusan harga, pembayaran terlambat, refund, upgrade, downgrade, pembatalan dan add-on. Implementasi invoice serta verifikasi merchant saat ini memakai sandbox. [Rencana Billing](plan.md#11--billing-dan-subscription). |
| Dashboard staf dan kesiapan rilis | Operasi internal penawaran serta verifikasi tersedia melalui CLI. Dashboard staf, audit rilis, uji beban dan rekonsiliasi tenant mengikuti tahap rilis yang direncanakan. [Master plan](plan.md). |


## 5. Lampiran rute dan fungsi layar

Rute pricing langsung memakai komponen yang sama pada kedua mode. Tanda — berarti rute khusus tidak disediakan pada mode tersebut. Detail demo Benchmark diakses lewat tab Product Detail. [Router aplikasi](../apps/web/src/App.tsx) · [Navigasi demo](../apps/web/src/lib/navigation.ts) · [Navigasi workspace](../apps/web/src/features/workspace/WorkspaceFrame.tsx).

| Rute | Workspace login | Demo | Cerita |
|---|---|---|---|
| `/` | Masuk, pemilih dan pengaturan workspace, anggota dan undangan | Meneruskan ke Overview | [A01](#a01), [A02](#a02), [A03](#a03), [A04](#a04), [B07](#b07) |
| `/overview` | Overview, hasil produk dan toko, bukti transaksi | KPI, tren, Priority Products, toolbar | [A06](#a06), [D01](#d01), [D03](#d03), [D04](#d04), [D05](#d05), [D06](#d06), [D07](#d07) |
| `/products/:productId` | Detail produk berbasis snapshot | Enam tab Product Detail | [D05](#d05), [D06](#d06), [D07](#d07), [J01](#j01) |
| `/products/:productId/benchmark` | Benchmark percakapan dan observasi listing | — | [E04](#e04), [E05](#e05), [J01](#j01) |
| `/monitoring/stores` | Katalog toko | Monitored Assets | [B01](#b01), [B07](#b07), [J07](#j07) |
| `/monitoring` | Aturan monitoring dan target kompetitor | Monitored Assets | [B05](#b05), [B07](#b07), [J07](#j07) |
| `/products` | Katalog produk, varian, kemasan dan listing | Katalog dan perbandingan contoh | [B02](#b02), [B03](#b03), [B04](#b04), [D05](#d05), [J01](#j01) |
| `/competitors` | Kelola profil dan pembanding | Perbandingan dari fixture | [B06](#b06), [E04](#e04), [J02](#j02) |
| `/voice` | Tema, bukti, dan pemeriksaan listing | Tema dan sentimen lintas produk | [E02](#e02), [E03](#e03), [J02](#j02) |
| `/trends` | Topik, pangsa, dan utas dominan | Topik dan utas contoh | [E01](#e01), [J02](#j02) |
| `/audiences` | Kebutuhan dan segmen pembelian ulang berizin | Conversation Needs dan Customer Segments contoh | [E06](#e06), [E07](#e07), [J02](#j02) |
| `/opportunities` | Matriks, cek katalog, Monitor List, dan prioritas | Peluang contoh | [E08](#e08), [E09](#e09), [E10](#e10), [J03](#j03) |
| `/insights` | Analysis Library, klasifikasi, Saved Results, Ask AI, dan Decisions | Library dan panel AI simulasi | [D01](#d01), [D02](#d02), [F01](#f01), [F02](#f02), [F03](#f03), [F04](#f04), [F05](#f05), [F06](#f06), [J06](#j06) |
| `/discovery` | Pencarian, indeks semantik, intent, assignment, catatan, dan metrik | Pencarian dan assignment contoh | [G01](#g01), [G02](#g02), [G03](#g03), [G04](#g04), [G06](#g06), [G07](#g07), [G08](#g08), [J04](#j04) |
| `/sales-inbox` | Inbox, tugas, respons, mention, dan pengingat petugas | — | [A04](#a04), [G05](#g05), [G06](#g06), [G08](#g08), [H05](#h05) |
| `/streams/social` | Evidence mention dan kontribusi | Aktivitas dan filter sosial contoh | [A06](#a06), [D07](#d07), [D08](#d08), [J05](#j05) |
| `/streams/reviews` | Evidence ulasan serta rating | Ulasan dan distribusi contoh | [A06](#a06), [D07](#d07), [D09](#d09), [J05](#j05) |
| `/integrations` | Koneksi, impor, data kurasi, dan bukti sumber | Kartu integrasi contoh | [C01](#c01), [C02](#c02), [C03](#c03), [C04](#c04), [C05](#c05), [C06](#c06), [C07](#c07), [C08](#c08), [C09](#c09), [J07](#j07) |
| `/reports` | Perbandingan, Saved views, ekspor, jadwal, inbox, dan pengingat | Pratinjau laporan, jadwal, serta riwayat contoh | [H01](#h01), [H02](#h02), [H03](#h03), [H04](#h04), [H05](#h05), [J07](#j07) |
| `/settings` | Billing Owner. Anggota, undangan, dan pengaturan workspace ada di rute / | Workspace, Brands, Members, Notifications, Billing | [A02](#a02), [A03](#a03), [A04](#a04), [I01](#i01), [I02](#i02), [I03](#i03), [I04](#i04), [J07](#j07) |
| `/pricing` | Pricing publik | Rute Pricing yang sama | [I01](#i01) |
| `*` | Meneruskan ke / | Meneruskan ke /overview | [A05](#a05) |

## 6. Lampiran kontrak API

Seluruh 149 operasi berikut ditautkan ke kontrak HTTP yang diperiksa. Probe kesehatan dan kesiapan menjadi operasi platform. CLI operator serta job tanpa endpoint mandiri dijelaskan dalam cerita yang memicunya. [Kontrak OpenAPI Nexora](../contracts/openapi/nexora.yaml).

| Metode dan path | Operasi | Cerita |
|---|---|---|
| `GET /api/pricing` | [listProposedPlans](#api-listproposedplans) | [I01](#i01) |
| `GET /healthz` | [getLiveness](#api-getliveness) | Probe platform |
| `GET /readyz` | [getReadiness](#api-getreadiness) | Probe platform |
| `GET /api/auth/login` | [startLogin](#api-startlogin) | [A01](#a01) |
| `GET /api/auth/callback` | [finishLogin](#api-finishlogin) | [A01](#a01) |
| `GET /api/auth/session` | [getSession](#api-getsession) | [A01](#a01) |
| `POST /api/auth/logout` | [endSession](#api-endsession) | [A01](#a01) |
| `GET /api/workspaces` | [listWorkspaces](#api-listworkspaces) | [A01](#a01), [A02](#a02) |
| `POST /api/workspaces` | [createWorkspace](#api-createworkspace) | [A01](#a01), [A02](#a02) |
| `GET /api/workspaces/{workspaceId}` | [getWorkspace](#api-getworkspace) | [A01](#a01), [A02](#a02) |
| `GET /api/workspaces/{workspaceId}/invitations` | [listWorkspaceInvitations](#api-listworkspaceinvitations) | [A03](#a03) |
| `POST /api/workspaces/{workspaceId}/invitations` | [createWorkspaceInvitation](#api-createworkspaceinvitation) | [A03](#a03) |
| `DELETE /api/workspaces/{workspaceId}/invitations/{invitationId}` | [revokeWorkspaceInvitation](#api-revokeworkspaceinvitation) | [A03](#a03) |
| `POST /api/workspaces/invitations/accept` | [acceptWorkspaceInvitation](#api-acceptworkspaceinvitation) | [A03](#a03) |
| `GET /api/workspaces/{workspaceId}/members` | [listWorkspaceMembers](#api-listworkspacemembers) | [A04](#a04) |
| `PATCH /api/workspaces/{workspaceId}/members/{userId}` | [changeWorkspaceMemberRole](#api-changeworkspacememberrole) | [A04](#a04) |
| `DELETE /api/workspaces/{workspaceId}/members/{userId}` | [revokeWorkspaceMember](#api-revokeworkspacemember) | [A04](#a04) |
| `GET /api/workspaces/{workspaceId}/members/store-grants` | [listSalesAdminStoreGrants](#api-listsalesadminstoregrants) | [A04](#a04) |
| `PUT /api/workspaces/{workspaceId}/members/{userId}/store-grants/{storeId}` | [grantSalesAdminStore](#api-grantsalesadminstore) | [A04](#a04) |
| `DELETE /api/workspaces/{workspaceId}/members/{userId}/store-grants/{storeId}` | [revokeSalesAdminStore](#api-revokesalesadminstore) | [A04](#a04) |
| `GET /api/workspaces/sales-inbox` | [listSalesInboxWorkspaces](#api-listsalesinboxworkspaces) | [G05](#g05) |
| `GET /api/workspaces/{workspaceId}/assigned-tasks` | [listAssignedSalesTasks](#api-listassignedsalestasks) | [G05](#g05) |
| `GET /api/workspaces/{workspaceId}/assigned-tasks/{taskId}` | [getAssignedSalesTask](#api-getassignedsalestask) | [G05](#g05) |
| `POST /api/workspaces/{workspaceId}/assigned-tasks/{taskId}/first-response` | [recordDiscoveryResponse](#api-recorddiscoveryresponse) | [G06](#g06) |
| `GET /api/workspaces/{workspaceId}/stores` | [listCatalogStores](#api-listcatalogstores) | [B01](#b01) |
| `POST /api/workspaces/{workspaceId}/stores` | [createCatalogStore](#api-createcatalogstore) | [B01](#b01) |
| `PATCH /api/workspaces/{workspaceId}/stores/{storeId}` | [updateCatalogStore](#api-updatecatalogstore) | [B01](#b01) |
| `DELETE /api/workspaces/{workspaceId}/stores/{storeId}` | [archiveCatalogStore](#api-archivecatalogstore) | [B01](#b01) |
| `GET /api/workspaces/{workspaceId}/brands` | [listCatalogBrands](#api-listcatalogbrands) | [B02](#b02) |
| `POST /api/workspaces/{workspaceId}/brands` | [createCatalogBrand](#api-createcatalogbrand) | [B02](#b02) |
| `GET /api/workspaces/{workspaceId}/products` | [listCatalogProducts](#api-listcatalogproducts) | [B02](#b02) |
| `POST /api/workspaces/{workspaceId}/products` | [createCatalogProduct](#api-createcatalogproduct) | [B02](#b02) |
| `GET /api/workspaces/{workspaceId}/products/{productId}/variants` | [listCatalogVariants](#api-listcatalogvariants) | [B02](#b02) |
| `POST /api/workspaces/{workspaceId}/products/{productId}/variants` | [createCatalogVariant](#api-createcatalogvariant) | [B02](#b02) |
| `PATCH /api/workspaces/{workspaceId}/products/{productId}` | [updateCatalogProduct](#api-updatecatalogproduct) | [B02](#b02) |
| `DELETE /api/workspaces/{workspaceId}/products/{productId}` | [archiveCatalogProduct](#api-archivecatalogproduct) | [B02](#b02) |
| `GET /api/workspaces/{workspaceId}/products/{productId}/listings` | [listCatalogListings](#api-listcataloglistings) | [B03](#b03) |
| `POST /api/workspaces/{workspaceId}/products/{productId}/listings` | [createCatalogListing](#api-createcataloglisting) | [B03](#b03) |
| `PATCH /api/workspaces/{workspaceId}/products/{productId}/listings/{listingId}` | [updateCatalogListing](#api-updatecataloglisting) | [B03](#b03) |
| `DELETE /api/workspaces/{workspaceId}/products/{productId}/listings/{listingId}` | [archiveCatalogListing](#api-archivecataloglisting) | [B03](#b03) |
| `PATCH /api/workspaces/{workspaceId}/products/{productId}/variants/{variantId}` | [updateCatalogVariant](#api-updatecatalogvariant) | [B04](#b04) |
| `GET /api/workspaces/{workspaceId}/products/{productId}/variants/compare` | [compareVariantPackaging](#api-comparevariantpackaging) | [B04](#b04) |
| `GET /api/workspaces/{workspaceId}/monitoring-rules` | [listMonitoringRules](#api-listmonitoringrules) | [B05](#b05) |
| `POST /api/workspaces/{workspaceId}/monitoring-rules` | [createMonitoringRule](#api-createmonitoringrule) | [B05](#b05) |
| `PATCH /api/workspaces/{workspaceId}/monitoring-rules/{ruleId}` | [updateMonitoringRule](#api-updatemonitoringrule) | [B05](#b05) |
| `DELETE /api/workspaces/{workspaceId}/monitoring-rules/{ruleId}` | [archiveMonitoringRule](#api-archivemonitoringrule) | [B05](#b05) |
| `GET /api/workspaces/{workspaceId}/competitors` | [listCatalogCompetitors](#api-listcatalogcompetitors) | [B06](#b06) |
| `POST /api/workspaces/{workspaceId}/competitors` | [createCatalogCompetitor](#api-createcatalogcompetitor) | [B06](#b06) |
| `POST /api/workspaces/{workspaceId}/competitors/{competitorId}/products` | [createCatalogCompetitorProduct](#api-createcatalogcompetitorproduct) | [B06](#b06) |
| `DELETE /api/workspaces/{workspaceId}/competitors/{competitorId}/products/{competitorProductId}` | [archiveCatalogCompetitorProduct](#api-archivecatalogcompetitorproduct) | [B06](#b06) |
| `GET /api/workspaces/{workspaceId}/products/{productId}/comparison` | [getProductComparison](#api-getproductcomparison) | [B06](#b06) |
| `PUT /api/workspaces/{workspaceId}/products/{productId}/comparison` | [setDefaultProductComparison](#api-setdefaultproductcomparison) | [B06](#b06) |
| `PUT /api/workspaces/{workspaceId}/monitoring-rules/{ruleId}/competitor-targets` | [replaceMonitoringCompetitorTargets](#api-replacemonitoringcompetitortargets) | [B05](#b05) |
| `GET /api/workspaces/{workspaceId}/catalog-usage` | [getCatalogUsage](#api-getcatalogusage) | [B07](#b07) |
| `GET /api/workspaces/{workspaceId}/social-references` | [listSocialReferences](#api-listsocialreferences) | [C07](#c07) |
| `POST /api/workspaces/{workspaceId}/social-references` | [createSocialReference](#api-createsocialreference) | [C07](#c07) |
| `DELETE /api/workspaces/{workspaceId}/social-references/{referenceId}` | [deleteSocialReference](#api-deletesocialreference) | [C07](#c07) |
| `PUT /api/workspaces/{workspaceId}/social-csv-source` | [setSocialCSVPermission](#api-setsocialcsvpermission) | [C06](#c06) |
| `POST /api/workspaces/{workspaceId}/social-imports` | [prepareSocialCSV](#api-preparesocialcsv) | [C06](#c06) |
| `POST /api/workspaces/{workspaceId}/social-imports/{importId}/confirm` | [confirmSocialCSV](#api-confirmsocialcsv) | [C06](#c06) |
| `GET /api/workspaces/{workspaceId}/source-connections` | [listSourceConnections](#api-listsourceconnections) | [C01](#c01), [C02](#c02) |
| `PUT /api/workspaces/{workspaceId}/source-connections/{profile}` | [enableSourceConnection](#api-enablesourceconnection) | [C01](#c01), [C02](#c02) |
| `DELETE /api/workspaces/{workspaceId}/source-connections/{profile}` | [disableSourceConnection](#api-disablesourceconnection) | [C01](#c01), [C02](#c02) |
| `POST /api/workspaces/{workspaceId}/source-connections/{profile}/sync` | [queueSourceConnection](#api-queuesourceconnection) | [C01](#c01), [C02](#c02) |
| `GET /api/workspaces/{workspaceId}/source-connections/{profile}/order-evidence` | [getMarketplaceOrderEvidence](#api-getmarketplaceorderevidence) | [C09](#c09) |
| `GET /api/workspaces/{workspaceId}/source-connections/{profile}/reviews` | [previewSourceReviews](#api-previewsourcereviews) | [C08](#c08) |
| `GET /api/workspaces/{workspaceId}/stores/{storeId}/sales-csv-source` | [getSalesCSVSource](#api-getsalescsvsource) | [C03](#c03) |
| `PUT /api/workspaces/{workspaceId}/stores/{storeId}/sales-csv-source` | [saveSalesCSVSource](#api-savesalescsvsource) | [C03](#c03) |
| `GET /api/workspaces/{workspaceId}/imports` | [listSalesImports](#api-listsalesimports) | [C03](#c03) |
| `POST /api/workspaces/{workspaceId}/imports` | [prepareSalesImport](#api-preparesalesimport) | [C03](#c03) |
| `GET /api/workspaces/{workspaceId}/imports/{importId}` | [getSalesImport](#api-getsalesimport) | [C03](#c03) |
| `GET /api/workspaces/{workspaceId}/imports/{importId}/confirm` | [getSalesImportConfirmation](#api-getsalesimportconfirmation) | [C04](#c04) |
| `POST /api/workspaces/{workspaceId}/imports/{importId}/confirm` | [confirmSalesImport](#api-confirmsalesimport) | [C04](#c04) |
| `GET /api/workspaces/{workspaceId}/sales-dataset/revisions/{revision}` | [getSalesDatasetSnapshot](#api-getsalesdatasetsnapshot) | [C04](#c04) |
| `GET /api/workspaces/{workspaceId}/imports/{importId}/sku-mapping` | [getSalesSKUCorrections](#api-getsalesskucorrections) | [C05](#c05) |
| `PUT /api/workspaces/{workspaceId}/imports/{importId}/sku-mapping` | [saveSalesSKUCorrection](#api-savesalesskucorrection) | [C05](#c05) |
| `POST /api/workspaces/{workspaceId}/imports/{importId}/validation` | [queueSalesValidation](#api-queuesalesvalidation) | [C03](#c03) |
| `GET /api/workspaces/{workspaceId}/imports/{importId}/validation` | [getSalesValidation](#api-getsalesvalidation) | [C03](#c03) |
| `GET /api/workspaces/{workspaceId}/imports/{importId}/validation/issues.csv` | [downloadSalesValidationIssues](#api-downloadsalesvalidationissues) | [C03](#c03) |
| `GET /api/workspaces/{workspaceId}/analysis-runs` | [listAnalysisRuns](#api-listanalysisruns) | [D02](#d02), [D03](#d03) |
| `POST /api/workspaces/{workspaceId}/analysis-runs` | [createAnalysisRun](#api-createanalysisrun) | [D01](#d01) |
| `GET /api/workspaces/{workspaceId}/analysis-runs/period` | [resolveAnalysisPeriod](#api-resolveanalysisperiod) | [D01](#d01) |
| `GET /api/workspaces/{workspaceId}/analysis-runs/{runId}` | [getAnalysisRun](#api-getanalysisrun) | [D02](#d02), [D03](#d03), [D05](#d05) |
| `POST /api/workspaces/{workspaceId}/analysis-runs/{runId}/cancel` | [cancelAnalysisRun](#api-cancelanalysisrun) | [D02](#d02), [D03](#d03), [D05](#d05) |
| `POST /api/workspaces/{workspaceId}/analysis-runs/{runId}/retry` | [retryAnalysisRun](#api-retryanalysisrun) | [D02](#d02), [D03](#d03), [D05](#d05) |
| `GET /api/workspaces/{workspaceId}/analysis-runs/{runId}/commerce` | [getAnalysisCommerce](#api-getanalysiscommerce) | [D06](#d06) |
| `GET /api/workspaces/{workspaceId}/analysis-runs/{runId}/listing-checks` | [listAnalysisListingChecks](#api-listanalysislistingchecks) | [E03](#e03) |
| `GET /api/workspaces/{workspaceId}/analysis-runs/{runId}/trends` | [getAnalysisTrends](#api-getanalysistrends) | [E01](#e01) |
| `POST /api/workspaces/{workspaceId}/benchmark-listings` | [createBenchmarkListing](#api-createbenchmarklisting) | [E05](#e05) |
| `GET /api/workspaces/{workspaceId}/analysis-runs/{runId}/classification` | [getAnalysisClassification](#api-getanalysisclassification) | [F03](#f03) |
| `POST /api/workspaces/{workspaceId}/analysis-runs/{runId}/classification` | [startAnalysisClassification](#api-startanalysisclassification) | [F03](#f03) |
| `GET /api/workspaces/{workspaceId}/analysis-runs/{runId}/discovery` | [searchDiscovery](#api-searchdiscovery) | [G01](#g01), [G03](#g03) |
| `GET /api/workspaces/{workspaceId}/discovery/note-mentions` | [listDiscoveryNoteMentions](#api-listdiscoverynotementions) | [G08](#g08) |
| `GET /api/workspaces/{workspaceId}/conversation-tasks/{taskId}/notes` | [listDiscoveryTaskNotes](#api-listdiscoverytasknotes) | [G08](#g08) |
| `POST /api/workspaces/{workspaceId}/conversation-tasks/{taskId}/notes` | [createDiscoveryTaskNote](#api-creatediscoverytasknote) | [G08](#g08) |
| `PUT /api/workspaces/{workspaceId}/conversation-tasks/{taskId}/notes/{noteId}/read` | [markDiscoveryMentionRead](#api-markdiscoverymentionread) | [G08](#g08) |
| `GET /api/workspaces/{workspaceId}/discovery/assignment-options` | [listDiscoveryAssignmentOptions](#api-listdiscoveryassignmentoptions) | [G04](#g04) |
| `PUT /api/workspaces/{workspaceId}/analysis-runs/{runId}/discovery/{evidenceId}/assignment` | [assignDiscoveryTask](#api-assigndiscoverytask) | [G04](#g04) |
| `POST /api/workspaces/{workspaceId}/discovery/tasks/{taskId}/verify-response` | [verifyDiscoveryResponse](#api-verifydiscoveryresponse) | [G06](#g06) |
| `GET /api/workspaces/{workspaceId}/analysis-runs/{runId}/discovery/response-metrics` | [discoveryResponseMetrics](#api-discoveryresponsemetrics) | [G07](#g07) |
| `GET /api/workspaces/{workspaceId}/analysis-runs/{runId}/discovery/index` | [getDiscoveryIndex](#api-getdiscoveryindex) | [G03](#g03) |
| `POST /api/workspaces/{workspaceId}/analysis-runs/{runId}/discovery/index` | [startDiscoveryIndex](#api-startdiscoveryindex) | [G03](#g03) |
| `POST /api/workspaces/{workspaceId}/analysis-runs/{runId}/discovery/{evidenceId}/intent` | [reviewDiscoveryIntent](#api-reviewdiscoveryintent) | [G02](#g02) |
| `POST /api/workspaces/{workspaceId}/analysis-runs/{runId}/ask` | [askAnalysisInsight](#api-askanalysisinsight) | [F02](#f02) |
| `GET /api/workspaces/{workspaceId}/analysis-runs/{runId}/insights` | [previewAnalysisInsight](#api-previewanalysisinsight) | [F01](#f01) |
| `POST /api/workspaces/{workspaceId}/analysis-runs/{runId}/insights` | [saveAnalysisInsight](#api-saveanalysisinsight) | [F01](#f01) |
| `GET /api/workspaces/{workspaceId}/decisions` | [listWorkspaceDecisions](#api-listworkspacedecisions) | [F04](#f04) |
| `POST /api/workspaces/{workspaceId}/decisions` | [createWorkspaceDecision](#api-createworkspacedecision) | [F04](#f04) |
| `GET /api/workspaces/{workspaceId}/decisions/source` | [getWorkspaceDecisionSource](#api-getworkspacedecisionsource) | [F04](#f04) |
| `GET /api/workspaces/{workspaceId}/decisions/assignees` | [listDecisionAssignees](#api-listdecisionassignees) | [F04](#f04) |
| `GET /api/workspaces/{workspaceId}/decisions/{decisionId}` | [getWorkspaceDecision](#api-getworkspacedecision) | [F04](#f04) |
| `PATCH /api/workspaces/{workspaceId}/decisions/{decisionId}` | [changeWorkspaceDecision](#api-changeworkspacedecision) | [F05](#f05) |
| `GET /api/workspaces/{workspaceId}/decisions/{decisionId}/evaluations` | [getWorkspaceDecisionEvaluations](#api-getworkspacedecisionevaluations) | [F06](#f06) |
| `POST /api/workspaces/{workspaceId}/decisions/{decisionId}/evaluations` | [evaluateWorkspaceDecision](#api-evaluateworkspacedecision) | [F06](#f06) |
| `GET /api/workspaces/{workspaceId}/monitors` | [listWorkspaceMonitors](#api-listworkspacemonitors) | [H03](#h03) |
| `POST /api/workspaces/{workspaceId}/monitors` | [createWorkspaceMonitor](#api-createworkspacemonitor) | [H03](#h03) |
| `POST /api/workspaces/{workspaceId}/monitors/preview` | [previewWorkspaceMonitor](#api-previewworkspacemonitor) | [H03](#h03) |
| `PUT /api/workspaces/{workspaceId}/monitors/{monitorId}/state` | [changeWorkspaceMonitorState](#api-changeworkspacemonitorstate) | [H03](#h03) |
| `PUT /api/workspaces/{workspaceId}/monitors/{monitorId}/email` | [changeWorkspaceMonitorEmail](#api-changeworkspacemonitoremail) | [H04](#h04) |
| `GET /api/workspaces/{workspaceId}/monitors/{monitorId}/checks` | [listWorkspaceMonitorChecks](#api-listworkspacemonitorchecks) | [H03](#h03) |
| `PUT /api/workspaces/{workspaceId}/monitor-checks/{checkId}/cancel` | [cancelWorkspaceMonitorCheck](#api-cancelworkspacemonitorcheck) | [H03](#h03) |
| `GET /api/workspaces/{workspaceId}/reminders` | [listWorkspaceReminders](#api-listworkspacereminders) | [H05](#h05) |
| `PUT /api/workspaces/{workspaceId}/reminders/{reminderId}/read` | [markWorkspaceRemindersRead](#api-markworkspaceremindersread) | [H05](#h05) |
| `GET /api/workspaces/{workspaceId}/sales-reminders` | [listSalesReminders](#api-listsalesreminders) | [H05](#h05) |
| `PUT /api/workspaces/{workspaceId}/sales-reminders/{reminderId}/read` | [markSalesRemindersRead](#api-marksalesremindersread) | [H05](#h05) |
| `GET /api/workspaces/{workspaceId}/monitor-notifications` | [listWorkspaceMonitorNotifications](#api-listworkspacemonitornotifications) | [H04](#h04) |
| `PUT /api/workspaces/{workspaceId}/monitor-notifications/{notificationId}/read` | [markWorkspaceMonitorNotificationRead](#api-markworkspacemonitornotificationread) | [H04](#h04) |
| `POST /api/webhooks/doku` | [receiveDokuCheckoutNotification](#api-receivedokucheckoutnotification) | [I03](#i03) |
| `POST /api/workspaces/{workspaceId}/billing/checkout` | [startWorkspaceCheckout](#api-startworkspacecheckout) | [I03](#i03) |
| `POST /api/workspaces/{workspaceId}/billing/invoices/{invoiceId}/check` | [reconcileWorkspaceInvoice](#api-reconcileworkspaceinvoice) | [I03](#i03) |
| `GET /api/workspaces/{workspaceId}/billing` | [getWorkspaceBilling](#api-getworkspacebilling) | [I01](#i01), [I02](#i02), [I03](#i03) |
| `GET /api/workspaces/{workspaceId}/reports/store-comparison` | [getStoreComparisonReport](#api-getstorecomparisonreport) | [H01](#h01) |
| `GET /api/workspaces/{workspaceId}/reports/views` | [listReportViews](#api-listreportviews) | [H01](#h01) |
| `POST /api/workspaces/{workspaceId}/reports/views` | [saveReportView](#api-savereportview) | [H01](#h01) |
| `DELETE /api/workspaces/{workspaceId}/reports/views/{viewId}` | [deleteReportView](#api-deletereportview) | [H01](#h01) |
| `GET /api/workspaces/{workspaceId}/reports/export-permissions` | [getReportExportPermissions](#api-getreportexportpermissions) | [H02](#h02) |
| `PUT /api/workspaces/{workspaceId}/reports/export-permissions/{userId}` | [setReportExportPermission](#api-setreportexportpermission) | [H02](#h02) |
| `POST /api/workspaces/{workspaceId}/exports` | [createReportExport](#api-createreportexport) | [H02](#h02) |
| `GET /api/workspaces/{workspaceId}/exports/{exportId}` | [getReportExport](#api-getreportexport) | [H02](#h02) |
| `GET /api/workspaces/{workspaceId}/exports/{exportId}/csv` | [downloadReportExport](#api-downloadreportexport) | [H02](#h02) |
| `GET /api/workspaces/{workspaceId}/saved-insights` | [listSavedInsights](#api-listsavedinsights) | [F01](#f01) |
| `GET /api/workspaces/{workspaceId}/saved-insights/{insightId}` | [getSavedInsight](#api-getsavedinsight) | [F01](#f01) |
| `GET /api/workspaces/{workspaceId}/analysis-runs/{runId}/purchase-cohorts` | [getPurchaseCohorts](#api-getpurchasecohorts) | [E07](#e07) |
| `GET /api/workspaces/{workspaceId}/analysis-runs/{runId}/opportunity-priorities` | [getOpportunityPriorities](#api-getopportunitypriorities) | [E10](#e10) |
| `GET /api/workspaces/{workspaceId}/analysis-runs/{runId}/opportunity` | [getAnalysisOpportunity](#api-getanalysisopportunity) | [E09](#e09), [E10](#e10) |
| `POST /api/workspaces/{workspaceId}/analysis-runs/{runId}/opportunity` | [recordAnalysisOpportunity](#api-recordanalysisopportunity) | [E09](#e09), [E10](#e10) |
| `GET /api/workspaces/{workspaceId}/analysis-runs/{runId}/needs` | [getAnalysisNeeds](#api-getanalysisneeds) | [E06](#e06), [E08](#e08) |
| `GET /api/workspaces/{workspaceId}/analysis-runs/{runId}/benchmark` | [getAnalysisBenchmark](#api-getanalysisbenchmark) | [E04](#e04), [E05](#e05) |
| `GET /api/workspaces/{workspaceId}/analysis-runs/{runId}/evidence` | [listAnalysisEvidence](#api-listanalysisevidence) | [D07](#d07), [D08](#d08), [D09](#d09), [E02](#e02) |

## 7. Panduan API dan ketersediaan data

**Cakupan.** API HTTP Nexora yang dipakai workspace. Lampiran 8 mendokumentasikan parameter, payload, status, dan respons per operasi. Lampiran 9 merinci field, tipe, apakah wajib, dan batas validasi untuk skema yang dipakai bersama. Kontrak yang dapat diproses alat tersedia dalam [OpenAPI 3.1](../contracts/openapi/nexora.yaml).

### 7.1 Cara akses dan membaca respons

| Aspek | Kontrak dan perilaku |
|---|---|
| Origin | Panggilan ditujukan ke origin aplikasi yang menjalankan Nexora. Pada konfigurasi dev login, Vite meneruskan `/api` ke Go. |
| Sesi | Browser masuk melalui `GET /api/auth/login` dan callback OIDC. Cookie `nexora_session` dipakai oleh endpoint workspace. Mutasi workspace memeriksa origin dan hak aktor. Pricing dan probe platform tersedia tanpa keanggotaan workspace. |
| Identitas | `workspaceId` membatasi data tenant. Kebanyakan ID entitas workspace berbentuk UUID. ID native seperti order, listing eksternal, dan post dikirim dengan tipe serta batas pada operasi terkait. |
| Rentang dan mode | `dataset_mode` adalah `actual` atau `simulated`. `scope` analisis adalah `market`, `business`, atau `combined`. Tanggal kalender snapshot mengikuti zona waktu yang ikut dikembalikan. |
| Pagination | Ikuti mekanisme endpoint. Evidence memakai `next` sebagai `after` berikutnya. Commerce juga memakai `after` dengan token `next` berupa string angka. Discovery memakai `page` dan mengembalikan informasi jumlah hasil. Beberapa daftar dibatasi, misalnya pratinjau ulasan maksimal 20 dan kasus pada lookup pesanan maksimal 100. |
| Respons mutasi | `201` berarti resource tercipta sesuai operasi. `202` berarti permintaan diterima untuk pekerjaan asinkron. `204` berarti operasi selesai dengan body kosong. Jika respons menyediakan ID job atau run, pakai endpoint detail untuk mengikuti status. |
| Kesalahan | Periksa status dan field `code` jika respons mengirimkannya. `400` biasanya berarti input tidak valid, `401` perlu sesi, `403` menunjukkan pembatasan izin atau origin, `404` dapat berarti resource atau bukti tidak tersedia untuk aktor, `409` mencakup konflik revisi, status, atau kuota, dan `503` mencakup layanan yang sementara tidak tersedia. Daftar per endpoint ada di Lampiran 8. |
| Data kosong | Field opsional bisa tidak dikirim. Field nullable dapat bernilai `null` walaupun nama field wajib ada. `[]` atau `{}` berarti tidak ada anggota pada kumpulan yang dikembalikan. Angka `0` adalah nilai yang tercatat atau terhitung pada cakupan tersebut. |
| Snapshot dan izin | Hasil terikat pada periode dan generasi bukti yang direkam. Pencabutan sumber atau perubahan yang menarik bukti dapat menyembunyikan hasil, menghasilkan status seperti `access_revoked`, atau membuat respons tidak dapat dibuka. Bentuknya mengikuti endpoint. |

Contoh request berikut memakai ID pengganti. Pemanggil mengirim cookie sesi melalui browser yang sudah masuk.

~~~http
GET /api/workspaces/{workspaceId}/source-connections
GET /api/workspaces/{workspaceId}/analysis-runs/{runId}/evidence?kind=review&rating=5&sort=latest
GET /api/workspaces/{workspaceId}/analysis-runs/{runId}/commerce?view=delivered
GET /api/workspaces/{workspaceId}/analysis-runs/{runId}/discovery?q=sunscreen%20mini&matching=alias&page=1
GET /api/workspaces/{workspaceId}/reports/store-comparison?run_id={runId}&store_id={storeId}
~~~

### 7.2 Data yang dapat diambil dari API Nexora

| Area dan operasi | Field atau isi yang tersedia | Syarat dan data yang tidak dikembalikan |
|---|---|---|
| Identitas, workspace, dan anggota · [sesi](#api-getsession), [workspace](#api-getworkspace), [anggota](#api-listworkspacemembers), [undangan](#api-listworkspaceinvitations) | Sesi berisi `id`, `email`, dan `display_name`. Workspace berisi ID, nama, zona waktu, role, dan jenis dataset. Daftar anggota serta undangan mengembalikan identitas dan status administrasi terkait. | Hasil mengikuti peran. Kode undangan terlihat pada pembuatan, kemudian daftar menunjukkan status dan metadata undangan. Token OIDC mentah, kata sandi, dan token sesi tidak dikembalikan dalam JSON. |
| Katalog master · [toko](#api-listcatalogstores), [brand](#api-listcatalogbrands), [produk](#api-listcatalogproducts), [varian](#api-listcatalogvariants), [listing](#api-listcataloglistings) | Toko dan platform, brand, nama produk, kategori, alias, opsi varian, SKU per toko, dan ID listing eksternal. Detail kemasan dapat memuat jumlah, unit, isi per kemasan, konsentrasi, dan tester. | Data berasal dari pemetaan katalog Nexora. Harga, stok terkini, foto, serta seluruh isi katalog provider tidak dikembalikan oleh daftar katalog master. ID eksternal dan atribut lama bisa kosong. |
| Kompetitor dan aturan · [aturan](#api-listmonitoringrules), [kompetitor](#api-listcatalogcompetitors), [default](#api-getproductcomparison) | Istilah dan target monitoring, platform, status, revisi, profil serta produk kompetitor, dan pembanding default per produk sendiri. | Status memberi tahu konfigurasi Nexora. Volume penjualan, omzet, stok, dan katalog lengkap kompetitor tidak tersedia dari sini. |
| Cakupan sumber · [profil koneksi](#api-listsourceconnections) | `profile`, `platform`, `status`, `active`, `configured`, stream, interval, waktu sinkronisasi, kode error, dan `coverage` per stream berisi jumlah serta waktu update terawal dan terbaru. | Coverage tersedia setelah siklus sukses pada generasi aktif. API tidak mengirim token provider, daftar seluruh record mentah, atau jaminan histori platform lengkap. |
| Pratinjau ulasan · [reviews](#api-previewsourcereviews) | Hingga 20 rekaman terakhir profil ulasan dengan `id`, `listing_id`, `published_at`, `hidden`, `rating`, serta `text` bila ada. | Varian, label visibilitas, dan pembelian terverifikasi bisa tersedia di sumber, sementara pratinjau ini hanya mengembalikan field pada kolom sebelumnya. Nama, kontak, profil, foto/video reviewer, dan balasan seller tidak dikembalikan. Penarikan ulasan menyisakan penanda. |
| CSV penjualan · [status validasi](#api-getsalesvalidation), [konfirmasi](#api-getsalesimportconfirmation), [dataset](#api-getsalesdatasetsnapshot) | Baris CSV berisi tanggal bisnis, ID baris, SKU, dan unit. Pratinjau memuat hasil validasi serta mapping. Konfirmasi mengembalikan revisi dan jumlah baris baru, koreksi, duplikat, ditolak, dan belum terpetakan. Snapshot dataset memuat total per toko dan batas tanggal data yang tercatat. | Sampel validasi dibatasi. Hanya unit yang dilaporkan dalam CSV tersedia. CSV ini tidak menyediakan ID order, total order, pendapatan/GMV, harga jual, biaya, laba, diskon, ongkir, retur, atau identitas pembeli. |
| CSV sosial · [pratinjau](#api-preparesocialcsv), [konfirmasi](#api-confirmsocialcsv) | Laporan validasi untuk akun berizin dan rekaman valid dari CSV. Post, comment, atau reply yang cocok dengan aturan dapat muncul di Evidence setelah run selesai. | Format CSV memuat akun, ID native, tipe konten, waktu, teks, URL, dan induk. Format ini tidak menyediakan metrik engagement, follower, atau atribusi kampanye. |
| Katalog marketplace · [cakupan](#api-listsourceconnections), [cek listing](#api-listanalysislistingchecks) | Cakupan sinkronisasi dapat dibaca per stream. Pemeriksaan listing yang memenuhi syarat menampilkan judul, deskripsi, atribut, waktu observasi, dan hingga tiga kutipan pertanyaan untuk topik ukuran, cara pakai, atau komposisi. | Adapter menyimpan snapshot marketplace internal. Tidak ada endpoint workspace untuk mengekspor semua snapshot katalog native, foto listing, histori harga, atau stok real-time seluruh toko. Cek listing bergantung pada mapping dan minimal dua ulasan yang relevan. |
| Pesanan per profil · [order-evidence](#api-getmarketplaceorderevidence) | Owner dapat mencari satu `order_id`. Hasil berisi status, revisi, waktu update, item, ID produk sumber, varian, SKU, kuantitas, status item, penanda hadiah bila ada, serta kasus yang cocok. Kasus dapat menyertakan nilai, mata uang, dan referensi kasus sebelumnya/berikutnya. | Pesanan harus sudah terbit pada profil aktif. `returns_truncated` menandai batas 100 kasus. Lookup ini tidak mengembalikan alamat, kontak, nomor pelacakan, akun pembeli, harga item, detail pembayaran, atau nominal omzet. `net_quantity` bernilai nol untuk pembatalan terkonfirmasi dan kosong jika bukti neto belum tersedia di jalur ini. |
| Commerce pada run · [commerce](#api-getanalysiscommerce) | Jumlah order dan order berstatus, pembatalan penuh, kasus retur/refund, paket retur sampai, record dan revisi sumber, informasi per item, serta ringkasan unit neto dengan cakupan baris dan cutoff. | Owner dan snapshot aktif diperlukan. Unit neto penuh memerlukan bukti seluruh baris pada scope. Kuantitas kasus adalah jumlah yang diajukan. Nominal kasus sendiri tidak membuktikan dana sudah dikembalikan atau barang diterima. Paket sampai tidak memberi kuantitas retur fisik per SKU. |
| Hasil agregat · [run](#api-getanalysisrun) | `totals`, `stores`, `products`, `daily`, `coverage`, dan `voice` bila tersedia. Isinya dapat mencakup unit CSV, baris tanpa mapping, mention, ulasan, rata-rata rating, pembanding periode sebelumnya, dan tema. | Isi bergantung pada scope dan ketersediaan bukti. Unit CSV mengikuti definisi CSV. Agregat ini tidak menyediakan GMV, laba, biaya iklan, atau brand lift. |
| Bukti ulasan · [evidence](#api-listanalysisevidence) | `kind=review` memberi referensi, rating, isi, waktu, platform, produk, toko, SKU/varian serta rujukan listing dan label visibilitas bila snapshot memuatnya. `rating_distribution` memberi hitungan bintang dalam filter. | Rating di luar rentang tidak dipakai. Ulasan tersembunyi tidak menyajikan teks/rating. Respons tidak memiliki field umum untuk kontak, gambar, video, atau balasan seller. `verified_purchase` pada feed bukan field terpisah di respons Evidence ini. |
| Bukti sosial · [evidence](#api-listanalysisevidence) | `kind=mention` memberi referensi, teks, waktu, URL, platform, akun, `content_type`, induk, utas, aturan yang cocok, dan konteks atribusi jika tersedia. `social_metrics` bisa membawa likes, comments, shares, views, followers. Profil publik yang teramati bisa menambah nama, username, dan waktu observasi. | Identitas asli lintas platform, DM, email, umur, gender, lokasi detail, reach/impressions yang tidak ada dalam kontrak, dan status afiliasi tidak dapat ditarik dari respons ini. ID kreator atau kampanye tersedia hanya jika sumber mengaitkannya secara eksplisit. |
| Tren, kebutuhan, benchmark, peluang · [trends](#api-getanalysistrends), [needs](#api-getanalysisneeds), [benchmark](#api-getanalysisbenchmark), [opportunity](#api-getanalysisopportunity) | Hitungan topik dan pangsa, sampel, utas dominan, tema, irisan kebutuhan, distribusi benchmark, observasi harga/rating/kemasan terdata, serta status kecocokan SKU dan konteks katalog. | Sampel berasal dari snapshot dan filter. Perbandingan langsung membutuhkan cakupan yang setara. API tidak menyediakan total pasar, penjualan kompetitor, prediksi permintaan, atau estimasi pangsa pasar berbasis seluruh platform. |
| Pembelian ulang · [purchase-cohorts](#api-getpurchasecohorts) | Cakupan pesanan beridentitas berizin, kelompok lokal, hitungan, dan referensi bukti pesanan dari toko yang sama. | Owner, identitas pseudonim yang sah, dan pesanan yang memenuhi syarat diperlukan. Nama, email, nomor telepon, identitas pseudonim mentah, serta profil lintas toko tidak diekspos sebagai daftar pelanggan. |
| Customer Discovery · [search](#api-searchdiscovery), [tugas](#api-getassignedsalestask), [metrik](#api-discoveryresponsemetrics) | Filter hasil interpretasi, peringkat percakapan, bukti, intent, kandidat SKU, status assignment, respons manual/provider, median First Response, serta hitungan Unanswered 24h bila didukung bukti. | Hanya percakapan di snapshot dan tugas yang dapat diakses. Tidak memberi daftar lead di luar cakupan atau cara mengirim pesan dari Nexora. Waktu yang belum terverifikasi dihitung terpisah. |
| AI Insights dan Decisions · [ask](#api-askanalysisinsight), [klasifikasi](#api-getanalysisclassification), [keputusan](#api-getworkspacedecision), [evaluasi](#api-getworkspacedecisionevaluations) | Jawaban terstruktur dan bukti, progres dan label model bila tersedia, status keputusan, pemilik tugas, baseline, catatan pelaksanaan, serta hasil evaluasi dan rujukan snapshot. | Fokus dan label mengikuti kemampuan provider atau fallback. API tidak mengekspor raw prompt provider, embedding, percakapan panel lama, atau menyatakan hubungan sebab-akibat dari selisih sebelum/sesudah. |
| Laporan dan monitor · [laporan toko](#api-getstorecomparisonreport), [ekspor](#api-downloadreportexport), [jadwal](#api-listworkspacemonitors), [notifikasi](#api-listworkspacemonitornotifications) | Unit CSV, jumlah ulasan, rating, hitungan sentimen berbasis bintang, filter, saved views, status job ekspor, CSV agregat, jadwal, ambang, dan notifikasi dalam cakupan. | CSV memerlukan izin ekspor dan akses sumber aktif. Ekspor ini bukan unduhan mentah pesanan, konten sosial, ulasan individu, atau data pelanggan. Status email diterima server tidak menunjukkan pengguna sudah membaca. |
| Billing · [pricing](#api-listproposedplans), [billing](#api-getworkspacebilling) | Tier dan kapasitas usulan, penawaran, nominal IDR jika disetujui, periode akses, pemakaian, invoice, status, dan tautan checkout sandbox jika tersedia bagi Owner. | Nomor kartu, CVV, kredensial merchant, dan data pembayaran mentah tetap di jalur provider. Harga publik final, pengelolaan add-on, dan pembayaran produksi belum menjadi data API yang tersedia. |

### 7.3 Proyeksi per platform dan batas publikasi

Penyedia dapat memiliki field lebih luas dari yang diterima Nexora. Kolom proyeksi menyebutkan data yang benar-benar dipilih adapter di repositori. Kolom kanal keluar menyebutkan bagian yang bisa dibaca melalui API workspace. Ini adalah inventaris implementasi Nexora dan hasil validasi yang tercatat di repositori. [Kontrak feed](../backend/README.md#kontrak-feed) · [Validasi akses](source-access.md).

| Platform atau jalur | Data yang dapat masuk bila sumber berizin | Kanal keluar dan batas data |
|---|---|---|
| Shopee seller | ID dan status listing, ID model/SKU, kategori, atribut, deskripsi, opsi varian, harga asli dan aktual, mata uang, stok tersedia bila dipasok, ulasan listing, detail order, kasus retur/refund dan status balik bila didukung. | Coverage, pratinjau review, Evidence, lookup order, Commerce, dan pemeriksaan listing pada scope yang relevan. Tidak ada API katalog mentah atau dashboard harga/stok real-time. Tidak ada data pribadi pembeli pada proyeksi transaksi. |
| TikTok Shop seller | Product ID, status dan keberadaan kanal, SKU, judul, atribut/deskripsi dari product content, nilai harga dan inventaris yang diterima, detail order, serta retur. Ulasan lewat feed terpisah. | Coverage, lookup order, Commerce, pratinjau ulasan, dan pemeriksaan listing dengan mapping yang valid. Search Products sendiri tidak memasok harga/stok, deskripsi lengkap, atau media. |
| Tokopedia seller melalui Partner Center | Data katalog dan SKU per kanal, judul/deskripsi/atribut dari product content, order dan retur pada kanal Tokopedia. Ulasan memerlukan feed berizin dan ID listing Tokopedia yang cocok. | Jalur keluarnya mengikuti TikTok Shop dengan kanal asal terpisah. Harga dan stok belum diverifikasi untuk proyeksi Tokopedia. Field dari kanal TikTok Shop tidak dipakai sebagai pengganti. |
| TikTok sosial | Video akun berizin melalui TikTok Display. Feed berlisensi dapat menambah post, komentar, balasan, hashtag, atau search dan metrik yang diberi. | Evidence hanya memuat mention yang masuk snapshot. Video akun lain, komentar lintas platform, dan histori pasar menyeluruh bergantung pada kontrak feed atau belum tersedia. |
| Instagram | Post/media akun profesional dan caption, komentar, balasan, permalink, waktu, metrik bila diberikan, serta Recent Media untuk hashtag. | Evidence menyajikan rekaman dan metrik terpilih. DM, isi akun privat, media asli untuk unduhan massal, dan seluruh histori hashtag tidak disajikan. |
| X | Post sesuai pencarian atau feed, ID dan waktu, teks, relasi percakapan, jumlah interaksi, serta profil publik dan pengikut jika profil tersedia. | Evidence dan cakupan. Akun protected menghasilkan penanda serta membatasi profil. Cakupan histori dan jumlah hasil mengikuti paket serta jendela sinkronisasi. |
| YouTube | Judul dan deskripsi video, ID channel, komentar, balasan, dan statistik jika diberikan. | Evidence dan cakupan. Subscriber dapat dibulatkan atau disembunyikan oleh sumber. Transkrip, isi media untuk diunduh, dan metrik di luar kontrak belum disajikan. |
| Feed sosial berlisensi | ID native, jenis konten, waktu, teks, akun, parent/thread, URL, metrik, serta ID kreator/kampanye jika dikirim. Bukti respons manusia memerlukan binding akun/toko dan parent yang tepat. | Evidence, kontribusi, dan metrik respons sesuai izin. Field provider yang di luar kontrak tidak ikut diproyeksikan. Penarikan dilakukan per stream dan ID. |
| Feed rekonsiliasi | ID pesanan native, cutoff, ID item, SKU, jumlah dipesan/terpenuhi/diterima balik, referensi bukti. | Commerce menampilkan ringkasan neto dan rincian rekonsiliasi pada item yang lolos pencocokan. Kasus refund tanpa bukti fisik tidak memperbarui kuantitas neto. |
| Feed identitas pembelian | ID pesanan native dan referensi pseudonim stabil per akun toko. | Segmen pembelian ulang mengembalikan kelompok serta referensi bukti lokal. Tidak ada endpoint profil individu atau pencocokan identitas lintas toko. |
| Tautan kurasi dan demo | Tautan kurasi menyimpan URL serta catatan yang dimasukkan pengguna. Demo memakai fixture frontend. | Tersedia di [Social references](#api-listsocialreferences) untuk tautan yang disimpan. Aplikasi tidak mengambil isi URL kurasi. Fixture demo tidak menyediakan endpoint pengambilan data platform nyata. |


### 7.4 Contoh alur API untuk analisis dan impor

**Membuka hasil analisis.**

1. Ambil tanggal efektif dengan [resolveAnalysisPeriod](#api-resolveanalysisperiod) menggunakan `period=28d`, atau pilih tanggal awal dan akhir sendiri.
2. Buat run lewat [createAnalysisRun](#api-createanalysisrun). Contoh body untuk analisis Both dengan tanggal kustom:

   ~~~json
   {
     "id": "4a512a82-2d32-4c65-83a2-a3132c7cd0d9",
     "scope": "combined",
     "from_date": "2026-11-22",
     "through_date": "2026-12-19"
   }
   ~~~

3. Respons `202` mengembalikan `id`, `from_date`, `through_date`, dan `timezone`. Gunakan ID yang sama saat mengulang pengiriman transport dengan body identik.
4. Buka [getAnalysisRun](#api-getanalysisrun) dengan ID tersebut. Setelah `status=completed` dan bukti bisa diakses, baca `result.totals`, `result.stores`, `result.products`, `result.daily`, serta `result.coverage`. Kondisi terminal lain meliputi `failed` dan `cancelled`.
5. Buka [listAnalysisEvidence](#api-listanalysisevidence) untuk menelusuri angka. `kind` menerima `sale`, `review`, atau `mention`. Untuk `period=previous` atau `all`, filter menentukan sampel tambahan yang diminta. Bukti dipaginasi maksimum 50 record per halaman dengan meneruskan `next` ke `after`. [Validasi Evidence](../backend/internal/identity/analysis.go) · [Query Evidence](../backend/internal/analysis/evidence.sql).

**Memasukkan berkas penjualan.**

1. Owner mengaktifkan izin [saveSalesCSVSource](#api-savesalescsvsource) pada toko. Siapkan CSV UTF-8 berkolom `source_row_id,business_date,sku,units_sold`.
2. Kirim [prepareSalesImport](#api-preparesalesimport) dengan UUID toko, tanggal inklusif, SHA-256 dari berkas asli, dan ukuran byte. Jika respons memuat `upload`, kirim multipart ke `upload.url` dengan semua field yang diberikan dan berkas pada field terakhir `file`. Formulir berlaku lima menit.
3. Setelah unggah selesai, panggil [queueSalesValidation](#api-queuesalesvalidation) dan baca [getSalesValidation](#api-getsalesvalidation). Pada `preview_ready`, periksa baris dan jumlah masalah. Unduh [issues.csv](#api-downloadsalesvalidationissues) atau koreksi mapping melalui [saveSalesSKUCorrection](#api-savesalesskucorrection) bila perlu.
4. Panggil [confirmSalesImport](#api-confirmsalesimport) setelah review. Jika mapping telah berubah, konfirmasi dapat meminta review pratinjau baru. Hasil konfirmasi memberi nomor revisi untuk [getSalesDatasetSnapshot](#api-getsalesdatasetsnapshot). Snapshot hanya mengembalikan agregat toko untuk revisi dan izin aktif tersebut.

## 8. Referensi request dan respons per endpoint

Pencarian paling langsung memakai nama operasi di Lampiran 6. Detail di bawah mengikuti OpenAPI yang diperiksa. Deskripsi status mempertahankan istilah dari kontrak. Endpoint yang hanya mencantumkan `default` memakai respons kegagalan sesuai runtime. Rincian tipe pada tautan skema dapat dibuka di Lampiran 9.

### 8.1 Identitas, workspace, dan platform

<a id="api-getliveness"></a>

#### GET /healthz

**Operasi.** `getLiveness`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L19).

**Respons**

- `200` · Health check passed
  - `application/json` · `object`
    - `status` (wajib) · konstan `ok`

<a id="api-getreadiness"></a>

#### GET /readyz

**Operasi.** `getReadiness`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L25).

**Respons**

- `200` · Health check passed
  - `application/json` · `object`
    - `status` (wajib) · konstan `ok`
- `503` · PostgreSQL is unavailable
  - `application/json` · `object`
    - `status` (wajib) · konstan `unavailable`

<a id="api-startlogin"></a>

#### GET /api/auth/login

**Operasi.** `startLogin`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L41).

**Respons**

- `302` · Redirect to the configured OIDC provider or canonical loopback origin
- `503` · Authentication storage is unavailable

<a id="api-finishlogin"></a>

#### GET /api/auth/callback

**Operasi.** `finishLogin`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L49).

**Parameter**

- `state` (query, wajib) · `string`
- `code` (query, wajib) · `string`

**Respons**

- `303` · Redirect to the application root after creating a session, or return browsers to sign-in after an invalid login attempt
- `400` · Invalid or expired login attempt
- `401` · Invalid identity token
- `502` · The provider could not complete the code exchange
- `503` · Authentication storage is unavailable

<a id="api-getsession"></a>

#### GET /api/auth/session

**Operasi.** `getSession`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L72).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Respons**

- `200` · Signed-in user
  - `application/json` · `object`
    - `id` (wajib) · `string` (`uuid`)
    - `email` (wajib) · `string`
    - `display_name` (wajib) · `string`
- `401` · Session is missing, expired, or revoked
- `503` · Authentication storage is unavailable

<a id="api-endsession"></a>

#### POST /api/auth/logout

**Operasi.** `endSession`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L93).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Respons**

- `204` · Session revoked or already absent
- `403` · Origin differs from the configured public origin
- `503` · Authentication storage is unavailable

<a id="api-listworkspaces"></a>

#### GET /api/workspaces

**Operasi.** `listWorkspaces`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L106).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Respons**

- `200` · Workspaces with active membership
  - `application/json` · `array`
    - Isi array · [Workspace](#skema-workspace)
- `401` · A session is required
- `503` · Workspace access is temporarily unavailable

<a id="api-createworkspace"></a>

#### POST /api/workspaces

**Operasi.** `createWorkspace`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L123).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Body request (wajib)**

- `application/json` · `object`
  - `id` (wajib) · `string` (`uuid`) · Stable workspace ID for retries of the same request
  - `name` (wajib) · `string` · panjang min `1` · panjang maks `100`

**Respons**

- `200` · Previously created workspace
  - `application/json` · [Workspace](#skema-workspace)
- `201` · Workspace created with an active Owner membership
  - `application/json` · [Workspace](#skema-workspace)
- `400` · Invalid request
- `401` · A session is required
- `403` · Origin differs from the configured public origin
- `409` · Workspace ID conflicts with a prior request
- `503` · Workspace creation is temporarily unavailable

<a id="api-getworkspace"></a>

#### GET /api/workspaces/{workspaceId}

**Operasi.** `getWorkspace`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L167).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)

**Respons**

- `200` · Workspace and the current member's role
  - `application/json` · [Workspace](#skema-workspace)
- `401` · A session is required
- `404` · Workspace is absent or inaccessible
- `503` · Workspace access is temporarily unavailable

<a id="api-listworkspaceinvitations"></a>

#### GET /api/workspaces/{workspaceId}/invitations

**Operasi.** `listWorkspaceInvitations`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L190).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)

**Respons**

- `200` · Invitation metadata visible to the Owner
  - `application/json` · `array`
    - Isi array · [WorkspaceInvitation](#skema-workspaceinvitation)
- `401` · A session is required
- `403` · The workspace member lacks Owner access
- `404` · Workspace is absent or inaccessible
- `503` · Invitation service is temporarily unavailable

<a id="api-createworkspaceinvitation"></a>

#### POST /api/workspaces/{workspaceId}/invitations

**Operasi.** `createWorkspaceInvitation`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L216).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)

**Body request (wajib)**

- `application/json` · `object`
  - `email` (wajib) · `string` (`email`)
  - `role` (wajib) · `string` · nilai `editor`, `viewer`

**Respons**

- `201` · Single-use invitation for the addressed email
  - `application/json` · `object`
    - `token` (wajib) · `string`
    - `expires_at` (wajib) · `string` (`date-time`)
- `400` · Invalid email or role
- `401` · A session is required
- `403` · Cross-origin request
- `404` · Workspace is absent or the caller is outside Owner scope
- `503` · Invitation service is temporarily unavailable

<a id="api-revokeworkspaceinvitation"></a>

#### DELETE /api/workspaces/{workspaceId}/invitations/{invitationId}

**Operasi.** `revokeWorkspaceInvitation`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L257).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `invitationId` (path, wajib) · `string` (`uuid`)

**Respons**

- `204` · Pending invitation revoked
- `401` · A session is required
- `403` · Cross-origin request or caller lacks Owner access
- `404` · Workspace or pending invitation is unavailable
- `503` · Invitation service is temporarily unavailable

<a id="api-acceptworkspaceinvitation"></a>

#### POST /api/workspaces/invitations/accept

**Operasi.** `acceptWorkspaceInvitation`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L282).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Body request (wajib)**

- `application/json` · `object`
  - `token` (wajib) · `string`

**Respons**

- `200` · Membership created
  - `application/json` · `object`
    - `workspace_id` (wajib) · `string` (`uuid`)
- `400` · Invalid invitation format
- `401` · A session is required
- `403` · Cross-origin request or an account without a verified email
- `404` · Invitation is absent, expired, revoked, used, or addressed to a different email
- `409` · A membership already exists
- `503` · Invitation service is temporarily unavailable

<a id="api-listworkspacemembers"></a>

#### GET /api/workspaces/{workspaceId}/members

**Operasi.** `listWorkspaceMembers`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L323).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)

**Respons**

- `200` · Active workspace members visible to the Owner
  - `application/json` · `array`
    - Isi array · [WorkspaceMember](#skema-workspacemember)
- `401` · A session is required
- `403` · The workspace member lacks Owner access
- `404` · Workspace is absent or inaccessible
- `503` · Membership service is temporarily unavailable

<a id="api-changeworkspacememberrole"></a>

#### PATCH /api/workspaces/{workspaceId}/members/{userId}

**Operasi.** `changeWorkspaceMemberRole`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L354).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `userId` (path, wajib) · `string` (`uuid`)

**Body request (wajib)**

- `application/json` · `object`
  - `role` (wajib) · `string` · nilai `editor`, `viewer`

**Respons**

- `204` · Member role updated
- `400` · The role is invalid
- `401` · A session is required
- `403` · Cross-origin request or caller lacks Owner access
- `404` · Workspace or editable membership is unavailable
- `503` · Membership service is temporarily unavailable

<a id="api-revokeworkspacemember"></a>

#### DELETE /api/workspaces/{workspaceId}/members/{userId}

**Operasi.** `revokeWorkspaceMember`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L380).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `userId` (path, wajib) · `string` (`uuid`)

**Respons**

- `204` · Membership revoked
- `401` · A session is required
- `403` · Cross-origin request or caller lacks Owner access
- `404` · Workspace or revocable membership is unavailable
- `503` · Membership service is temporarily unavailable

<a id="api-listsalesadminstoregrants"></a>

#### GET /api/workspaces/{workspaceId}/members/store-grants

**Operasi.** `listSalesAdminStoreGrants`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L396).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)

**Respons**

- `200` · Active store grants visible to a workspace owner
  - `application/json` · `array`
    - Isi array · `object`
      - `user_id` (wajib) · `string` (`uuid`)
      - `store_id` (wajib) · `string` (`uuid`)
      - `store_name` (wajib) · `string`
- `403` · Workspace owner role required

<a id="api-grantsalesadminstore"></a>

#### PUT /api/workspaces/{workspaceId}/members/{userId}/store-grants/{storeId}

**Operasi.** `grantSalesAdminStore`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L430).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `userId` (path, wajib) · `string` (`uuid`)
- `storeId` (path, wajib) · `string` (`uuid`)

**Respons**

- `204` · Store grant active and Viewer membership restricted to assigned tasks
- `401` · A session is required
- `403` · Cross-origin request or caller lacks Owner access
- `404` · Workspace, store, or eligible Viewer membership is unavailable
- `503` · Sales access service is temporarily unavailable

<a id="api-revokesalesadminstore"></a>

#### DELETE /api/workspaces/{workspaceId}/members/{userId}/store-grants/{storeId}

**Operasi.** `revokeSalesAdminStore`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L445).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `userId` (path, wajib) · `string` (`uuid`)
- `storeId` (path, wajib) · `string` (`uuid`)

**Respons**

- `204` · Store grant revoked and affected active tasks marked for reassignment
- `401` · A session is required
- `403` · Cross-origin request or caller lacks Owner access
- `404` · Workspace or active grant is unavailable
- `503` · Sales access service is temporarily unavailable

<a id="api-listsalesinboxworkspaces"></a>

#### GET /api/workspaces/sales-inbox

**Operasi.** `listSalesInboxWorkspaces`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L461).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Respons**

- `200` · Workspace choices for the signed-in Sales Admin
  - `application/json` · `array`
    - Isi array · `object`
      - `id` (wajib) · `string` (`uuid`)
      - `name` (wajib) · `string`
      - `timezone` (wajib) · `string`
      - `dataset_mode` (wajib) · `string` · nilai `actual`, `simulated`

<a id="api-listdiscoverytasknotes"></a>

#### GET /api/workspaces/{workspaceId}/conversation-tasks/{taskId}/notes

**Operasi.** `listDiscoveryTaskNotes`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2136).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `taskId` (path, wajib) · `string` (`uuid`)
- `before` (query, opsional) · `string` (`uuid`)
- `focus` (query, opsional) · `string` (`uuid`)

**Respons**

- `200` · Internal task notes and eligible mention recipients
  - `application/json` · `object`
    - `notes` (wajib) · `array`
      - Isi array · [DiscoveryTaskNote](#skema-discoverytasknote)
    - `recipients` (wajib) · `array`
      - Isi array · [DiscoveryNoteRecipient](#skema-discoverynoterecipient)
    - `next` (wajib) · `string` atau `null` (`uuid`)
    - `focused` (wajib)
      - Pilih tepat satu bentuk
        - Bentuk 1 · [DiscoveryTaskNote](#skema-discoverytasknote)
        - Bentuk 2 · `null`
- `404` · Task or source evidence is unavailable

<a id="api-creatediscoverytasknote"></a>

#### POST /api/workspaces/{workspaceId}/conversation-tasks/{taskId}/notes

**Operasi.** `createDiscoveryTaskNote`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2163).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `taskId` (path, wajib) · `string` (`uuid`)

**Body request (wajib)**

- `application/json` · `object`
  - `id` (wajib) · `string` (`uuid`)
  - `body` (wajib) · `string` · panjang min `1` · panjang maks `1000`
  - `mentions` (opsional) · `array` · item maks `8` · item unik
    - Isi array · `string` (`uuid`)

**Respons**

- `200` · Internal note saved or an identical request replayed
  - `application/json` · [DiscoveryTaskNote](#skema-discoverytasknote)
- `400` · Note or mention recipient is invalid
- `404` · Task or source evidence is unavailable
- `409` · The note ID already exists with different content

<a id="api-markdiscoverymentionread"></a>

#### PUT /api/workspaces/{workspaceId}/conversation-tasks/{taskId}/notes/{noteId}/read

**Operasi.** `markDiscoveryMentionRead`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2193).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `taskId` (path, wajib) · `string` (`uuid`)
- `noteId` (path, wajib) · `string` (`uuid`)

**Respons**

- `204` · The caller's mention was marked as read
- `404` · Mention or task scope is unavailable

<a id="api-cancelworkspacemonitorcheck"></a>

#### PUT /api/workspaces/{workspaceId}/monitor-checks/{checkId}/cancel

**Operasi.** `cancelWorkspaceMonitorCheck`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2850).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `checkId` (path, wajib) · `string` (`uuid`)

**Respons**

- `204` · Queued check cancelled
- `403` · Owner required
- `404` · Check unavailable
- `409` · Check already published

<a id="api-listsalesreminders"></a>

#### GET /api/workspaces/{workspaceId}/sales-reminders

**Operasi.** `listSalesReminders`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2890).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `before` (query, opsional) · `string`

**Respons**

- `200` · Task reminders for the assigned Sales Admin
  - `application/json` · [ReminderPage](#skema-reminderpage)
- `404` · Workspace unavailable

<a id="api-marksalesremindersread"></a>

#### PUT /api/workspaces/{workspaceId}/sales-reminders/{reminderId}/read

**Operasi.** `markSalesRemindersRead`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2904).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `reminderId` (path, wajib) · `string` (`uuid`)

**Respons**

- `204` · Active reminder marked read
- `404` · Reminder unavailable to this recipient

<a id="api-createreportexport"></a>

#### POST /api/workspaces/{workspaceId}/exports

**Operasi.** `createReportExport`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L3189).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)

**Body request (wajib)**

- `application/json` · [ReportRequest](#skema-reportrequest)

**Respons**

- `202` · Export job queued or replayed
  - `application/json` · `object`
    - `id` (wajib) · `string` (`uuid`)
    - `job_id` (wajib) · `integer` (`int64`)
- `400` · Invalid report filter
- `403` · Export permission required
- `404` · Snapshot unavailable
- `409` · Conflicting request identifier

<a id="api-getreportexport"></a>

#### GET /api/workspaces/{workspaceId}/exports/{exportId}

**Operasi.** `getReportExport`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L3218).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `exportId` (path, wajib) · `string` (`uuid`)

**Respons**

- `200` · Current export state
  - `application/json` · `object`
    - `id` (wajib) · `string` (`uuid`)
    - `status` (wajib) · `string` · nilai `queued`, `completed`, `unavailable`, `failed`
    - `run_id` (opsional) · `string` (`uuid`)
    - `product_id` (opsional) · `string` atau `null` (`uuid`)
    - `store_id` (opsional) · `string` atau `null` (`uuid`)
- `403` · Export permission required
- `404` · Export unavailable to this user

<a id="api-downloadreportexport"></a>

#### GET /api/workspaces/{workspaceId}/exports/{exportId}/csv

**Operasi.** `downloadReportExport`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L3242).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `exportId` (path, wajib) · `string` (`uuid`)

**Respons**

- `200` · Authorized completed snapshot export
  - `text/csv` · `string`
- `403` · Export permission required
- `404` · Export or snapshot evidence unavailable

### 8.2 Katalog dan aturan monitoring

<a id="api-listcatalogstores"></a>

#### GET /api/workspaces/{workspaceId}/stores

**Operasi.** `listCatalogStores`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L554).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)

**Respons**

- `200` · Active and paused stores in the selected workspace
  - `application/json` · `array`
    - Isi array · [CatalogStore](#skema-catalogstore)
- `401` · Session required
- `404` · Workspace unavailable
- `503` · Store catalog unavailable

<a id="api-createcatalogstore"></a>

#### POST /api/workspaces/{workspaceId}/stores

**Operasi.** `createCatalogStore`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L569).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)

**Body request (wajib)**

- `application/json` · `object`
  - `id` (wajib) · `string` (`uuid`)
  - `name` (wajib) · `string` · panjang min `1` · panjang maks `100`
  - `platform` (wajib) · [StorePlatform](#skema-storeplatform)

**Respons**

- `200` · Current store record
  - `application/json` · [CatalogStore](#skema-catalogstore)
- `201` · Current store record
  - `application/json` · [CatalogStore](#skema-catalogstore)
- `400` · Invalid request
- `401` · Session required
- `403` · Mutation requires same origin and Owner or Editor access
- `404` · Workspace unavailable
- `409` · Stale revision, duplicate resource, or exhausted catalog capacity
  - `application/json` · [CatalogMutationConflict](#skema-catalogmutationconflict)
- `503` · Store catalog unavailable

<a id="api-updatecatalogstore"></a>

#### PATCH /api/workspaces/{workspaceId}/stores/{storeId}

**Operasi.** `updateCatalogStore`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L603).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `storeId` (path, wajib) · `string` (`uuid`)

**Body request (wajib)**

- `application/json` · `object`
  - `name` (opsional) · `string` · panjang min `1` · panjang maks `100`
  - `platform` (opsional) · [StorePlatform](#skema-storeplatform)
  - `status` (opsional) · `string` · nilai `active`, `paused`
  - `revision` (wajib) · `integer` · min `1`

**Respons**

- `200` · Current store record
  - `application/json` · [CatalogStore](#skema-catalogstore)
- `400` · Invalid request
- `401` · Session required
- `403` · Mutation requires same origin and Owner or Editor access
- `404` · Workspace or store unavailable
- `409` · Stale revision, duplicate resource, or exhausted catalog capacity
  - `application/json` · [CatalogMutationConflict](#skema-catalogmutationconflict)
- `503` · Store catalog unavailable

<a id="api-archivecatalogstore"></a>

#### DELETE /api/workspaces/{workspaceId}/stores/{storeId}

**Operasi.** `archiveCatalogStore`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L629).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `storeId` (path, wajib) · `string` (`uuid`)
- `revision` (query, wajib) · `integer` · min `1`

**Respons**

- `204` · Store archived and retained for historical references
- `400` · Invalid revision
- `401` · Session required
- `403` · Mutation requires same origin and Owner or Editor access
- `404` · Workspace or store unavailable
- `409` · Stale revision, duplicate resource, or exhausted catalog capacity
  - `application/json` · [CatalogMutationConflict](#skema-catalogmutationconflict)
- `503` · Store catalog unavailable

<a id="api-listcatalogbrands"></a>

#### GET /api/workspaces/{workspaceId}/brands

**Operasi.** `listCatalogBrands`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L649).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)

**Respons**

- `200` · Catalog record available
  - `application/json` · `array`
    - Isi array · [CatalogNamedEntry](#skema-catalognamedentry)
- `401` · Session required
- `404` · Catalog resource unavailable
- `503` · Catalog temporarily unavailable

<a id="api-createcatalogbrand"></a>

#### POST /api/workspaces/{workspaceId}/brands

**Operasi.** `createCatalogBrand`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L664).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)

**Body request (wajib)**

- `application/json` · [CatalogNamedEntry](#skema-catalognamedentry)

**Respons**

- `200` · Catalog record available
  - `application/json` · [CatalogNamedEntry](#skema-catalognamedentry)
- `201` · Catalog record available
  - `application/json` · [CatalogNamedEntry](#skema-catalognamedentry)
- `401` · Session required
- `404` · Catalog resource unavailable
- `503` · Catalog temporarily unavailable
- `400` · Invalid request
- `403` · Mutation requires same origin and Owner or Editor access
- `409` · Stale revision, duplicate resource, or exhausted catalog capacity
  - `application/json` · [CatalogMutationConflict](#skema-catalogmutationconflict)

<a id="api-listcatalogproducts"></a>

#### GET /api/workspaces/{workspaceId}/products

**Operasi.** `listCatalogProducts`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L696).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)

**Respons**

- `200` · Catalog record available
  - `application/json` · `array`
    - Isi array · [CatalogProduct](#skema-catalogproduct)
- `401` · Session required
- `404` · Catalog resource unavailable
- `503` · Catalog temporarily unavailable

<a id="api-createcatalogproduct"></a>

#### POST /api/workspaces/{workspaceId}/products

**Operasi.** `createCatalogProduct`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L711).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)

**Body request (wajib)**

- `application/json` · [CreateCatalogProduct](#skema-createcatalogproduct)

**Respons**

- `200` · Catalog record available
  - `application/json` · [CatalogProduct](#skema-catalogproduct)
- `201` · Catalog record available
  - `application/json` · [CatalogProduct](#skema-catalogproduct)
- `401` · Session required
- `404` · Catalog resource unavailable
- `503` · Catalog temporarily unavailable
- `400` · Invalid request
- `403` · Mutation requires same origin and Owner or Editor access
- `409` · Stale revision, duplicate resource, or exhausted catalog capacity
  - `application/json` · [CatalogMutationConflict](#skema-catalogmutationconflict)

<a id="api-listcatalogvariants"></a>

#### GET /api/workspaces/{workspaceId}/products/{productId}/variants

**Operasi.** `listCatalogVariants`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L744).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `productId` (path, wajib) · `string` (`uuid`)

**Respons**

- `200` · Catalog record available
  - `application/json` · `array`
    - Isi array · [CatalogVariant](#skema-catalogvariant)
- `401` · Session required
- `404` · Catalog resource unavailable
- `503` · Catalog temporarily unavailable

<a id="api-createcatalogvariant"></a>

#### POST /api/workspaces/{workspaceId}/products/{productId}/variants

**Operasi.** `createCatalogVariant`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L759).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `productId` (path, wajib) · `string` (`uuid`)

**Body request (wajib)**

- `application/json` · [CreateCatalogVariant](#skema-createcatalogvariant)

**Respons**

- `200` · Catalog record available
  - `application/json` · [CatalogVariant](#skema-catalogvariant)
- `201` · Catalog record available
  - `application/json` · [CatalogVariant](#skema-catalogvariant)
- `401` · Session required
- `404` · Catalog resource unavailable
- `503` · Catalog temporarily unavailable
- `400` · Invalid request
- `403` · Mutation requires same origin and Owner or Editor access
- `409` · Duplicate name or conflicting request or revision

<a id="api-updatecatalogproduct"></a>

#### PATCH /api/workspaces/{workspaceId}/products/{productId}

**Operasi.** `updateCatalogProduct`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L791).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `productId` (path, wajib) · `string` (`uuid`)

**Body request (wajib)**

- `application/json` · [UpdateCatalogProduct](#skema-updatecatalogproduct)

**Respons**

- `200` · Catalog record available
  - `application/json` · [CatalogProduct](#skema-catalogproduct)
- `401` · Session required
- `404` · Catalog resource unavailable
- `503` · Catalog temporarily unavailable
- `400` · Invalid request
- `403` · Mutation requires same origin and Owner or Editor access
- `409` · Stale revision, duplicate resource, or exhausted catalog capacity
  - `application/json` · [CatalogMutationConflict](#skema-catalogmutationconflict)

<a id="api-archivecatalogproduct"></a>

#### DELETE /api/workspaces/{workspaceId}/products/{productId}

**Operasi.** `archiveCatalogProduct`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L814).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `productId` (path, wajib) · `string` (`uuid`)
- `revision` (query, wajib) · `integer` · min `1`

**Respons**

- `204` · Product archived
- `401` · Session required
- `404` · Catalog resource unavailable
- `503` · Catalog temporarily unavailable
- `400` · Invalid request
- `403` · Mutation requires same origin and Owner or Editor access
- `409` · Stale revision, duplicate resource, or exhausted catalog capacity
  - `application/json` · [CatalogMutationConflict](#skema-catalogmutationconflict)

<a id="api-listcataloglistings"></a>

#### GET /api/workspaces/{workspaceId}/products/{productId}/listings

**Operasi.** `listCatalogListings`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L836).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `productId` (path, wajib) · `string` (`uuid`)

**Respons**

- `200` · Catalog listing data
  - `application/json` · `array`
    - Isi array · [CatalogListing](#skema-cataloglisting)
- `401` · Session required
- `404` · Workspace or catalog target unavailable
- `503` · Catalog temporarily unavailable

<a id="api-createcataloglisting"></a>

#### POST /api/workspaces/{workspaceId}/products/{productId}/listings

**Operasi.** `createCatalogListing`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L851).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `productId` (path, wajib) · `string` (`uuid`)

**Body request (wajib)**

- `application/json` · [CreateCatalogListing](#skema-createcataloglisting)

**Respons**

- `200` · Catalog listing data
  - `application/json` · [CatalogListing](#skema-cataloglisting)
- `201` · Catalog listing data
  - `application/json` · [CatalogListing](#skema-cataloglisting)
- `401` · Session required
- `404` · Workspace or catalog target unavailable
- `503` · Catalog temporarily unavailable
- `400` · Invalid request
- `403` · Mutation requires same origin and Owner or Editor access
- `409` · Duplicate store SKU or conflicting request or revision

<a id="api-updatecataloglisting"></a>

#### PATCH /api/workspaces/{workspaceId}/products/{productId}/listings/{listingId}

**Operasi.** `updateCatalogListing`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L887).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `productId` (path, wajib) · `string` (`uuid`)
- `listingId` (path, wajib) · `string` (`uuid`)

**Body request (wajib)**

- `application/json` · [UpdateCatalogListing](#skema-updatecataloglisting)

**Respons**

- `200` · Catalog listing data
  - `application/json` · [CatalogListing](#skema-cataloglisting)
- `401` · Session required
- `404` · Workspace or catalog target unavailable
- `503` · Catalog temporarily unavailable
- `400` · Invalid request
- `403` · Mutation requires same origin and Owner or Editor access
- `409` · Duplicate store SKU or conflicting request or revision

<a id="api-archivecataloglisting"></a>

#### DELETE /api/workspaces/{workspaceId}/products/{productId}/listings/{listingId}

**Operasi.** `archiveCatalogListing`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L909).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `productId` (path, wajib) · `string` (`uuid`)
- `listingId` (path, wajib) · `string` (`uuid`)
- `revision` (query, wajib) · `integer` · min `1`

**Respons**

- `204` · Listing archived with its history preserved
- `401` · Session required
- `404` · Workspace or catalog target unavailable
- `503` · Catalog temporarily unavailable
- `400` · Invalid request
- `403` · Mutation requires same origin and Owner or Editor access
- `409` · Duplicate store SKU or conflicting request or revision

<a id="api-updatecatalogvariant"></a>

#### PATCH /api/workspaces/{workspaceId}/products/{productId}/variants/{variantId}

**Operasi.** `updateCatalogVariant`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L933).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `productId` (path, wajib) · `string` (`uuid`)
- `variantId` (path, wajib) · `string` (`uuid`)

**Body request (wajib)**

- `application/json` · [UpdateCatalogVariant](#skema-updatecatalogvariant)

**Respons**

- `200` · Updated variant
  - `application/json` · [CatalogVariant](#skema-catalogvariant)
- `400` · Invalid variant or packaging
- `401` · Session required
- `403` · Mutation requires same origin and Owner or Editor access
- `404` · Catalog resource unavailable
- `409` · Duplicate variant name or stale revision
- `503` · Catalog temporarily unavailable

<a id="api-comparevariantpackaging"></a>

#### GET /api/workspaces/{workspaceId}/products/{productId}/variants/compare

**Operasi.** `compareVariantPackaging`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L967).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `productId` (path, wajib) · `string` (`uuid`)
- `left` (query, wajib) · `string` (`uuid`)
- `right` (query, wajib) · `string` (`uuid`)

**Respons**

- `200` · Packaging comparison based only on known variant attributes
  - `application/json` · `object`
    - `status` (wajib) · `string` · nilai `equivalent`, `different`, `insufficient_data`
    - `differences` (wajib) · `array`
      - Isi array · `string` · nilai `amount_per_unit`, `unit`, `units_per_pack`, `concentration`, `tester`
- `400` · Two distinct variant IDs are required
- `401` · Session required
- `404` · Variant or product unavailable
- `503` · Catalog temporarily unavailable

<a id="api-listmonitoringrules"></a>

#### GET /api/workspaces/{workspaceId}/monitoring-rules

**Operasi.** `listMonitoringRules`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L990).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)

**Respons**

- `200` · Saved monitoring configuration
  - `application/json` · `array`
    - Isi array · [MonitoringRuleWithTargets](#skema-monitoringrulewithtargets)
- `401` · Session required
- `404` · Workspace unavailable
- `503` · Catalog temporarily unavailable

<a id="api-createmonitoringrule"></a>

#### POST /api/workspaces/{workspaceId}/monitoring-rules

**Operasi.** `createMonitoringRule`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1005).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)

**Body request (wajib)**

- `application/json` · [CreateMonitoringRule](#skema-createmonitoringrule)

**Respons**

- `200` · Saved monitoring rule
  - `application/json` · [MonitoringRule](#skema-monitoringrule)
- `201` · Saved monitoring rule
  - `application/json` · [MonitoringRule](#skema-monitoringrule)
- `400` · Invalid monitoring configuration
- `401` · Session required
- `403` · Mutation requires same origin and Owner or Editor access
- `404` · Workspace or target unavailable
- `409` · Stale revision, duplicate resource, or exhausted catalog capacity
  - `application/json` · [CatalogMutationConflict](#skema-catalogmutationconflict)
- `503` · Catalog temporarily unavailable

<a id="api-updatemonitoringrule"></a>

#### PATCH /api/workspaces/{workspaceId}/monitoring-rules/{ruleId}

**Operasi.** `updateMonitoringRule`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1033).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `ruleId` (path, wajib) · `string` (`uuid`)

**Body request (wajib)**

- `application/json` · [UpdateMonitoringRule](#skema-updatemonitoringrule)

**Respons**

- `200` · Saved monitoring rule
  - `application/json` · [MonitoringRule](#skema-monitoringrule)
- `400` · Invalid monitoring configuration
- `401` · Session required
- `403` · Mutation requires same origin and Owner or Editor access
- `404` · Workspace
- `409` · Stale revision, duplicate resource, or exhausted catalog capacity
  - `application/json` · [CatalogMutationConflict](#skema-catalogmutationconflict)
- `503` · Catalog temporarily unavailable

<a id="api-archivemonitoringrule"></a>

#### DELETE /api/workspaces/{workspaceId}/monitoring-rules/{ruleId}

**Operasi.** `archiveMonitoringRule`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1052).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `ruleId` (path, wajib) · `string` (`uuid`)
- `revision` (query, wajib) · `integer` · min `1`

**Respons**

- `204` · Rule archived
- `400` · Invalid revision
- `401` · Session required
- `403` · Mutation requires same origin and Owner or Editor access
- `404` · Workspace or rule unavailable
- `409` · Stale revision, duplicate resource, or exhausted catalog capacity
  - `application/json` · [CatalogMutationConflict](#skema-catalogmutationconflict)
- `503` · Catalog temporarily unavailable

<a id="api-listcatalogcompetitors"></a>

#### GET /api/workspaces/{workspaceId}/competitors

**Operasi.** `listCatalogCompetitors`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1072).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)

**Respons**

- `200` · Competitor profiles with active products
  - `application/json` · `array`
    - Isi array · [CatalogCompetitor](#skema-catalogcompetitor)
- `401` · Session required
- `404` · Workspace unavailable
- `503` · Catalog temporarily unavailable

<a id="api-createcatalogcompetitor"></a>

#### POST /api/workspaces/{workspaceId}/competitors

**Operasi.** `createCatalogCompetitor`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1087).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)

**Body request (wajib)**

- `application/json` · [CreateCatalogCompetitor](#skema-createcatalogcompetitor)

**Respons**

- `200` · Saved competitor profile
  - `application/json` · [CatalogCompetitor](#skema-catalogcompetitor)
- `201` · Saved competitor profile
  - `application/json` · [CatalogCompetitor](#skema-catalogcompetitor)
- `400` · Invalid competitor profile
- `401` · Session required
- `403` · Mutation requires same origin and Owner or Editor access
- `404` · Workspace unavailable
- `409` · Stale revision, duplicate resource, or exhausted catalog capacity
  - `application/json` · [CatalogMutationConflict](#skema-catalogmutationconflict)
- `503` · Catalog temporarily unavailable

<a id="api-createcatalogcompetitorproduct"></a>

#### POST /api/workspaces/{workspaceId}/competitors/{competitorId}/products

**Operasi.** `createCatalogCompetitorProduct`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1112).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `competitorId` (path, wajib) · `string` (`uuid`)

**Body request (wajib)**

- `application/json` · [CreateCompetitorProduct](#skema-createcompetitorproduct)

**Respons**

- `200` · Saved competitor product
  - `application/json` · [CatalogCompetitorProduct](#skema-catalogcompetitorproduct)
- `201` · Saved competitor product
  - `application/json` · [CatalogCompetitorProduct](#skema-catalogcompetitorproduct)
- `400` · Invalid competitor product
- `401` · Session required
- `403` · Mutation requires same origin and Owner or Editor access
- `404` · Workspace or competitor unavailable
- `409` · Stale revision, duplicate resource, or exhausted catalog capacity
  - `application/json` · [CatalogMutationConflict](#skema-catalogmutationconflict)
- `503` · Catalog temporarily unavailable

<a id="api-archivecatalogcompetitorproduct"></a>

#### DELETE /api/workspaces/{workspaceId}/competitors/{competitorId}/products/{competitorProductId}

**Operasi.** `archiveCatalogCompetitorProduct`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1141).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `competitorId` (path, wajib) · `string` (`uuid`)
- `competitorProductId` (path, wajib) · `string` (`uuid`)
- `revision` (query, wajib) · `integer` · min `1`

**Respons**

- `204` · Competitor product archived
- `400` · Invalid revision or ID
- `401` · Session required
- `403` · Mutation requires same origin and Owner or Editor access
- `404` · Competitor product unavailable
- `409` · Stale revision
- `503` · Catalog temporarily unavailable

<a id="api-getproductcomparison"></a>

#### GET /api/workspaces/{workspaceId}/products/{productId}/comparison

**Operasi.** `getProductComparison`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1161).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `productId` (path, wajib) · `string` (`uuid`)
- `competitor_product_id` (query, opsional) · `string` (`uuid`)
  - Temporary selection, with no change to the default

**Respons**

- `200` · Default state and chosen comparison product metadata
  - `application/json` · [CatalogProductComparison](#skema-catalogproductcomparison)
- `400` · Invalid comparator ID
- `401` · Session required
- `404` · Product or selected comparator unavailable
- `503` · Catalog temporarily unavailable

<a id="api-setdefaultproductcomparison"></a>

#### PUT /api/workspaces/{workspaceId}/products/{productId}/comparison

**Operasi.** `setDefaultProductComparison`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1180).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `productId` (path, wajib) · `string` (`uuid`)

**Body request (wajib)**

- `application/json` · `object`
  - `competitor_product_id` (wajib) · `string` (`uuid`)
  - `revision` (wajib) · `integer` · min `0`

**Respons**

- `204` · Default comparator saved
- `400` · Invalid competitor ID or comparison revision
- `401` · Session required
- `403` · Mutation requires same origin and Owner or Editor access
- `404` · Product or comparator unavailable
- `409` · Stale revision
- `503` · Catalog temporarily unavailable

<a id="api-replacemonitoringcompetitortargets"></a>

#### PUT /api/workspaces/{workspaceId}/monitoring-rules/{ruleId}/competitor-targets

**Operasi.** `replaceMonitoringCompetitorTargets`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1208).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `ruleId` (path, wajib) · `string` (`uuid`)

**Body request (wajib)**

- `application/json` · `object`
  - `revision` (wajib) · `integer` · min `1`
  - `targets` (wajib) · `array` · item maks `25`
    - Isi array · [MonitoringCompetitorTargetInput](#skema-monitoringcompetitortargetinput)

**Respons**

- `204` · Competitor targets saved as a new rule revision
- `400` · Invalid or duplicate targets
- `401` · Session required
- `403` · Mutation requires same origin and Owner or Editor access
- `404` · Rule or matching active competitor target unavailable
- `409` · Stale revision
- `503` · Catalog temporarily unavailable

<a id="api-getcatalogusage"></a>

#### GET /api/workspaces/{workspaceId}/catalog-usage

**Operasi.** `getCatalogUsage`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1236).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)

**Respons**

- `200` · Active catalog usage and configured limits
  - `application/json` · `array`
    - Isi array · [CatalogUsage](#skema-catalogusage)
- `401` · Session required
- `404` · Workspace unavailable
- `503` · Catalog quota temporarily unavailable

### 8.3 Integrations dan ingestion

<a id="api-listsocialreferences"></a>

#### GET /api/workspaces/{workspaceId}/social-references

**Operasi.** `listSocialReferences`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1254).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)

**Respons**

- `200` · Recent curated references
  - `application/json` · `array`
    - Isi array · [SocialReference](#skema-socialreference)
- `401` · Session required
- `404` · Workspace unavailable
- `503` · References temporarily unavailable

<a id="api-createsocialreference"></a>

#### POST /api/workspaces/{workspaceId}/social-references

**Operasi.** `createSocialReference`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1269).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)

**Body request (wajib)**

- `application/json`
  - Memenuhi semua bentuk
    - Bentuk 1 · [SocialReferenceFields](#skema-socialreferencefields)

**Respons**

- `204` · Reference saved
- `400` · Invalid permalink or note
- `401` · Session required
- `403` · Owner or Editor access required
- `404` · Workspace unavailable
- `503` · References temporarily unavailable

<a id="api-deletesocialreference"></a>

#### DELETE /api/workspaces/{workspaceId}/social-references/{referenceId}

**Operasi.** `deleteSocialReference`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1293).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `referenceId` (path, wajib) · `string` (`uuid`)

**Respons**

- `204` · Reference removed
- `401` · Session required
- `403` · Owner or Editor access required
- `404` · Workspace or reference unavailable
- `503` · References temporarily unavailable

<a id="api-setsocialcsvpermission"></a>

#### PUT /api/workspaces/{workspaceId}/social-csv-source

**Operasi.** `setSocialCSVPermission`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1305).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)

**Body request (wajib)**

- `application/json` · `object`
  - `platform` (wajib) · `string` · nilai `x`, `tiktok`
  - `account` (wajib) · `string`
  - `active` (wajib) · `boolean`

**Respons**

- `204` · Permission saved
- `400` · Invalid source
- `401` · Session required
- `403` · Owner access required
- `404` · Workspace unavailable
- `503` · Source temporarily unavailable

<a id="api-preparesocialcsv"></a>

#### POST /api/workspaces/{workspaceId}/social-imports

**Operasi.** `prepareSocialCSV`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1329).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `platform` (query, wajib) · `string` · nilai `x`, `tiktok`
- `account` (query, wajib) · `string`

**Body request (wajib)**

- `text/csv` · `string`

**Respons**

- `200` · Up to 20 valid rows and the validation issues
  - `application/json` · `object`
    - `id` (wajib) · `string` (`uuid`)
    - `valid_rows` (wajib) · `integer`
    - `issues` (wajib) · `array`
      - Isi array · `object`
        - `line` (wajib) · `integer`
        - `code` (wajib) · `string`
    - `preview` (wajib) · `array`
      - Isi array · `object`
        - `line` (wajib) · `integer`
        - `source_id` (wajib) · `string`
        - `content_type` (wajib) · `string`
        - `published_at` (wajib) · `string` (`date-time`)
        - `text` (opsional) · `string`
        - `source_url` (opsional) · `string` (`uri`)
        - `parent_id` (opsional) · `string`
- `400` · Invalid CSV or scope
- `401` · Session required
- `403` · Owner or Editor access required
- `404` · Source or workspace unavailable
- `503` · Import temporarily unavailable

<a id="api-confirmsocialcsv"></a>

#### POST /api/workspaces/{workspaceId}/social-imports/{importId}/confirm

**Operasi.** `confirmSocialCSV`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1387).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `importId` (path, wajib) · `string` (`uuid`)

**Respons**

- `204` · Valid rows published with stable source ID deduplication
- `401` · Session required
- `403` · Owner or Editor access required
- `404` · Import or source unavailable
- `409` · No valid rows
- `503` · Import temporarily unavailable

<a id="api-listsourceconnections"></a>

#### GET /api/workspaces/{workspaceId}/source-connections

**Operasi.** `listSourceConnections`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1400).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)

**Respons**

- `200` · Source platform directory and workspace-specific connector status
  - `application/json` · `object`
    - `platforms` (wajib) · `array`
      - Isi array · [SourcePlatform](#skema-sourceplatform)
    - `sources` (wajib) · `array`
      - Isi array · [SourceConnection](#skema-sourceconnection)
- `401` · Session required
- `404` · Workspace unavailable
- `503` · Connector status temporarily unavailable

<a id="api-enablesourceconnection"></a>

#### PUT /api/workspaces/{workspaceId}/source-connections/{profile}

**Operasi.** `enableSourceConnection`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1427).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `profile` (path, wajib) · `string` · pola `^[a-z0-9][a-z0-9_-]{0,63}$`

**Respons**

- `204` · Workspace authorization recorded for the configured account binding
- `401` · Session required
- `403` · Mutation requires same origin and Owner access
- `404` · Workspace or configured profile unavailable
- `409` · Source credentials unavailable
- `503` · Connector temporarily unavailable

<a id="api-disablesourceconnection"></a>

#### DELETE /api/workspaces/{workspaceId}/source-connections/{profile}

**Operasi.** `disableSourceConnection`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1437).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `profile` (path, wajib) · `string` · pola `^[a-z0-9][a-z0-9_-]{0,63}$`

**Respons**

- `204` · Authorization revoked
- `401` · Session required
- `403` · Mutation requires same origin and Owner access
- `404` · Workspace unavailable
- `503` · Connector temporarily unavailable

<a id="api-queuesourceconnection"></a>

#### POST /api/workspaces/{workspaceId}/source-connections/{profile}/sync

**Operasi.** `queueSourceConnection`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1450).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `profile` (path, wajib) · `string` · pola `^[a-z0-9][a-z0-9_-]{0,63}$`

**Respons**

- `202` · Sync cycle queued or already in progress
- `401` · Session required
- `403` · Mutation requires same origin and Owner or Editor access
- `404` · Workspace or configured profile unavailable
- `409` · Profile requires connection or reconnection
- `503` · Connector temporarily unavailable

<a id="api-getmarketplaceorderevidence"></a>

#### GET /api/workspaces/{workspaceId}/source-connections/{profile}/order-evidence

**Operasi.** `getMarketplaceOrderEvidence`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1468).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `profile` (path, wajib) · `string` · pola `^[a-z0-9][a-z0-9_-]{0,63}$`
- `order_id` (query, wajib) · `string` · panjang min `1` · panjang maks `300`

**Respons**

- `200` · Published order and matching return cases within synced coverage
  - `application/json` · [MarketplaceOrderEvidence](#skema-marketplaceorderevidence)
- `400` · Invalid order identifier
- `401` · Session required
- `403` · Owner access required
- `404` · Workspace
- `503` · Order evidence temporarily unavailable

<a id="api-previewsourcereviews"></a>

#### GET /api/workspaces/{workspaceId}/source-connections/{profile}/reviews

**Operasi.** `previewSourceReviews`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1487).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `profile` (path, wajib) · `string` · pola `^[a-z0-9][a-z0-9_-]{0,63}$`

**Respons**

- `200` · Recently synchronized reviews from the authorized profile
  - `application/json` · `array` · item maks `20`
    - Isi array · [SourceReviewPreview](#skema-sourcereviewpreview)
- `401` · Session required
- `404` · Workspace
- `503` · Review preview temporarily unavailable

<a id="api-getsalescsvsource"></a>

#### GET /api/workspaces/{workspaceId}/stores/{storeId}/sales-csv-source

**Operasi.** `getSalesCSVSource`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1510).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `storeId` (path, wajib) · `string` (`uuid`)

**Respons**

- `200` · Authorization status for the selected store
  - `application/json` · [SalesCSVSource](#skema-salescsvsource)
- `401` · Session required
- `404` · Workspace or store unavailable
- `503` · Sales imports temporarily unavailable

<a id="api-savesalescsvsource"></a>

#### PUT /api/workspaces/{workspaceId}/stores/{storeId}/sales-csv-source

**Operasi.** `saveSalesCSVSource`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1523).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `storeId` (path, wajib) · `string` (`uuid`)

**Body request (wajib)**

- `application/json` · `object`
  - `active` (wajib) · `boolean`

**Respons**

- `200` · Current store authorization and revision
  - `application/json` · [SalesCSVSource](#skema-salescsvsource)
- `400` · Invalid authorization request
- `401` · Session required
- `403` · Mutation requires same origin and Owner access
- `404` · Workspace or store unavailable
- `503` · Sales imports temporarily unavailable

<a id="api-listsalesimports"></a>

#### GET /api/workspaces/{workspaceId}/imports

**Operasi.** `listSalesImports`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1550).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)

**Respons**

- `200` · The 30 newest currently authorized imports
  - `application/json` · `array`
    - Isi array · [SalesImport](#skema-salesimport)
- `401` · Session required
- `404` · Workspace unavailable
- `503` · Sales imports temporarily unavailable

<a id="api-preparesalesimport"></a>

#### POST /api/workspaces/{workspaceId}/imports

**Operasi.** `prepareSalesImport`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1565).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)

**Body request (wajib)**

- `application/json` · [SalesImportManifest](#skema-salesimportmanifest)

**Respons**

- `200` · Existing manifest with a refreshed upload form when awaiting upload
  - `application/json` · [SalesImportUpload](#skema-salesimportupload)
- `201` · Manifest created with a private upload form
  - `application/json` · [SalesImportUpload](#skema-salesimportupload)
- `400` · Invalid manifest
- `401` · Session required
- `403` · Mutation requires same origin and Owner or Editor access
- `404` · Workspace or authorized store source unavailable
- `409` · Checksum already registered with different metadata
- `503` · Sales imports or uploads temporarily unavailable

<a id="api-getsalesimport"></a>

#### GET /api/workspaces/{workspaceId}/imports/{importId}

**Operasi.** `getSalesImport`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1597).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `importId` (path, wajib) · `string` (`uuid`)

**Respons**

- `200` · Sales import manifest under a current source authorization
  - `application/json` · [SalesImport](#skema-salesimport)
- `401` · Session required
- `404` · Workspace or import unavailable
- `503` · Sales imports temporarily unavailable

<a id="api-getsalesimportconfirmation"></a>

#### GET /api/workspaces/{workspaceId}/imports/{importId}/confirm

**Operasi.** `getSalesImportConfirmation`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1614).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `importId` (path, wajib) · `string` (`uuid`)

**Respons**

- `200` · Confirmation and dataset revision
  - `application/json` · [SalesImportConfirmation](#skema-salesimportconfirmation)
- `401` · Session required
- `404` · Confirmation unavailable
- `503` · Confirmation temporarily unavailable

<a id="api-confirmsalesimport"></a>

#### POST /api/workspaces/{workspaceId}/imports/{importId}/confirm

**Operasi.** `confirmSalesImport`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1627).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `importId` (path, wajib) · `string` (`uuid`)

**Respons**

- `200` · Existing confirmation for an import already confirmed
  - `application/json` · [SalesImportConfirmation](#skema-salesimportconfirmation)
- `201` · Valid rows confirmed and dataset revision created
  - `application/json` · [SalesImportConfirmation](#skema-salesimportconfirmation)
- `401` · Session required
- `403` · Mutation requires same origin and Owner or Editor access
- `404` · Workspace or import unavailable
- `409` · Preview unavailable or refreshed after a mapping change
- `503` · Confirmation temporarily unavailable

<a id="api-getsalesdatasetsnapshot"></a>

#### GET /api/workspaces/{workspaceId}/sales-dataset/revisions/{revision}

**Operasi.** `getSalesDatasetSnapshot`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1655).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `revision` (path, wajib) · `integer` (`int64`) · min `1`

**Respons**

- `200` · Store totals at a confirmed revision under current source permissions
  - `application/json` · [SalesDatasetSnapshot](#skema-salesdatasetsnapshot)
- `401` · Session required
- `404` · Workspace or revision unavailable
- `503` · Dataset temporarily unavailable

<a id="api-getsalesskucorrections"></a>

#### GET /api/workspaces/{workspaceId}/imports/{importId}/sku-mapping

**Operasi.** `getSalesSKUCorrections`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1676).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `importId` (path, wajib) · `string` (`uuid`)
- `sku` (query, wajib) · `string` · panjang min `1` · panjang maks `200`

**Respons**

- `200` · Current correction revision and up to 20 recent entries
  - `application/json` · [SalesSKUCorrectionHistory](#skema-salesskucorrectionhistory)
- `400` · Invalid SKU
- `401` · Session required
- `404` · Workspace
- `409` · Validated preview unavailable
- `503` · Mapping history temporarily unavailable

<a id="api-savesalesskucorrection"></a>

#### PUT /api/workspaces/{workspaceId}/imports/{importId}/sku-mapping

**Operasi.** `saveSalesSKUCorrection`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1691).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `importId` (path, wajib) · `string` (`uuid`)
- `sku` (query, wajib) · `string` · panjang min `1` · panjang maks `200`

**Body request (wajib)**

- `application/json`
  - Pilih tepat satu bentuk
    - Bentuk 1 · `object`
      - `expected_revision` (wajib) · `integer` (`int64`) · min `0`
      - `listing_id` (wajib) · `string` (`uuid`)
    - Bentuk 2 · `object`
      - `expected_revision` (wajib) · `integer` (`int64`) · min `0`
      - `restore_revision` (wajib) · `integer` (`int64`) · min `0` · Use zero to restore regular catalog SKU matching

**Respons**

- `200` · Current correction revision and up to 20 recent entries
  - `application/json` · [SalesSKUCorrectionHistory](#skema-salesskucorrectionhistory)
- `400` · Invalid SKU or correction request
- `401` · Session required
- `403` · Mutation requires same origin and Owner or Editor access
- `404` · Workspace
- `409` · Stale correction revision or validated preview unavailable
- `503` · Mapping correction temporarily unavailable

<a id="api-queuesalesvalidation"></a>

#### POST /api/workspaces/{workspaceId}/imports/{importId}/validation

**Operasi.** `queueSalesValidation`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1731).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `importId` (path, wajib) · `string` (`uuid`)

**Respons**

- `200` · Current import status for a validation already queued or completed
  - `application/json` · [SalesValidationStatusResponse](#skema-salesvalidationstatusresponse)
- `202` · Validation accepted for processing
  - `application/json` · [SalesValidationStatusResponse](#skema-salesvalidationstatusresponse)
- `401` · Session required
- `403` · Mutation requires same origin and Owner or Editor access
- `404` · Workspace or import unavailable
- `503` · Validation temporarily unavailable

<a id="api-getsalesvalidation"></a>

#### GET /api/workspaces/{workspaceId}/imports/{importId}/validation

**Operasi.** `getSalesValidation`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1751).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `importId` (path, wajib) · `string` (`uuid`)

**Respons**

- `200` · Current status and report if available
  - `application/json`
    - Memenuhi semua bentuk
      - Bentuk 1 · [SalesValidationStatusResponse](#skema-salesvalidationstatusresponse)
      - Bentuk 2 · `object`
        - `report` (wajib)
          - Pilih tepat satu bentuk
            - Bentuk 1 · [SalesValidationReport](#skema-salesvalidationreport)
            - Bentuk 2 · `null`
- `401` · Session required
- `404` · Workspace or import unavailable
- `503` · Validation temporarily unavailable

<a id="api-downloadsalesvalidationissues"></a>

#### GET /api/workspaces/{workspaceId}/imports/{importId}/validation/issues.csv

**Operasi.** `downloadSalesValidationIssues`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1776).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `importId` (path, wajib) · `string` (`uuid`)

**Respons**

- `200` · CSV with line and code columns
  - `text/csv` · `string`
- `401` · Session required
- `404` · Workspace or import unavailable
- `409` · Validation report pending
- `503` · Validation temporarily unavailable

### 8.4 Analisis, bukti, AI, dan keputusan

<a id="api-listanalysisruns"></a>

#### GET /api/workspaces/{workspaceId}/analysis-runs

**Operasi.** `listAnalysisRuns`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1790).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string`

**Respons**

- `200` · Analysis response
  - `application/json` · [AnalysisDirectory](#skema-analysisdirectory)
- `default` · Analysis request failed

<a id="api-createanalysisrun"></a>

#### POST /api/workspaces/{workspaceId}/analysis-runs

**Operasi.** `createAnalysisRun`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1806).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string`

**Body request (wajib)**

- `application/json` · [AnalysisRequest](#skema-analysisrequest)

**Respons**

- `202` · Analysis response
  - `application/json` · [AnalysisAccepted](#skema-analysisaccepted)
- `409` · The period changed, quota is full, or the request conflicts with another submission
  - `application/json` · [AnalysisConflict](#skema-analysisconflict)
- `default` · Analysis request failed

<a id="api-resolveanalysisperiod"></a>

#### GET /api/workspaces/{workspaceId}/analysis-runs/period

**Operasi.** `resolveAnalysisPeriod`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1834).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string`
- `period` (query, wajib) · [AnalysisRelativePeriod](#skema-analysisrelativeperiod)

**Respons**

- `200` · Effective dates ending on the last complete day in the workspace timezone
  - `application/json` · [AnalysisEffectivePeriod](#skema-analysiseffectiveperiod)

<a id="api-getanalysisrun"></a>

#### GET /api/workspaces/{workspaceId}/analysis-runs/{runId}

**Operasi.** `getAnalysisRun`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1846).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string`
- `runId` (path, wajib) · `string`

**Respons**

- `200` · Analysis response
  - `application/json` · [AnalysisRun](#skema-analysisrun)
- `default` · Analysis request failed

<a id="api-cancelanalysisrun"></a>

#### POST /api/workspaces/{workspaceId}/analysis-runs/{runId}/cancel

**Operasi.** `cancelAnalysisRun`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1867).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string`
- `runId` (path, wajib) · `string`
- `execution` (query, opsional) · `integer` · min `1`

**Respons**

- `200` · Analysis response
  - `application/json` · [AnalysisCancellation](#skema-analysiscancellation)
- `default` · Analysis request failed

<a id="api-retryanalysisrun"></a>

#### POST /api/workspaces/{workspaceId}/analysis-runs/{runId}/retry

**Operasi.** `retryAnalysisRun`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1889).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string`
- `runId` (path, wajib) · `string`

**Body request (wajib)**

- `application/json` · `object`
  - `execution` (wajib) · `integer` · min `1`

**Respons**

- `202` · Retry queued using the original inputs
  - `application/json` · `object`
    - `id` (wajib) · `string`
    - `execution` (wajib) · `integer`
- `409` · Retry is unavailable for the requested execution or quota
  - `application/json` · [AnalysisConflict](#skema-analysisconflict)

<a id="api-getanalysiscommerce"></a>

#### GET /api/workspaces/{workspaceId}/analysis-runs/{runId}/commerce

**Operasi.** `getAnalysisCommerce`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1920).

Read the owner-only commerce snapshot for a completed analysis run.

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string`
- `runId` (path, wajib) · `string`
- `view` (query, opsional) · `string` · bawaan `orders` · nilai `orders`, `cancelled`, `cases`, `delivered`
- `after` (query, opsional) · `string`
- `product` (query, opsional) · `string` (`uuid`)
  - Include orders and cases with a line mapped to this product; case-wide refund amounts are omitted
- `store` (query, opsional) · `string` (`uuid`)

**Respons**

- `200` · Commerce coverage and the selected evidence page
  - `application/json` · [AnalysisCommerce](#skema-analysiscommerce)
- `403` · The workspace member is not an owner
- `404` · No accessible completed run

<a id="api-listanalysislistingchecks"></a>

#### GET /api/workspaces/{workspaceId}/analysis-runs/{runId}/listing-checks

**Operasi.** `listAnalysisListingChecks`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1957).

Read listing checks and attributed review samples from a completed run.

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `runId` (path, wajib) · `string` (`uuid`)
- `product` (query, opsional) · `string` (`uuid`)
- `after` (query, opsional) · `string`

**Respons**

- `200` · Listing checks ordered by snapshot ID
  - `application/json` · [AnalysisListingChecks](#skema-analysislistingchecks)
- `404` · No accessible completed run

<a id="api-getanalysistrends"></a>

#### GET /api/workspaces/{workspaceId}/analysis-runs/{runId}/trends

**Operasi.** `getAnalysisTrends`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1975).

Compare a topic in two equal periods of a completed market or combined analysis run.

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `runId` (path, wajib) · `string` (`uuid`)
- `product` (query, opsional) · `string` (`uuid`)
- `platform` (query, opsional) · `string` · nilai `x`, `tiktok`, `instagram`, `youtube`
- `topic` (query, opsional) · `string` · panjang maks `200`
- `rule` (query, opsional) · `string` (`uuid`)

**Respons**

- `200` · Observed trend and comparison with the dominant topic thread excluded
  - `application/json` · [AnalysisTrends](#skema-analysistrends)
- `404` · No accessible completed market or combined run

<a id="api-createbenchmarklisting"></a>

#### POST /api/workspaces/{workspaceId}/benchmark-listings

**Operasi.** `createBenchmarkListing`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L1995).

Record manually observed marketplace evidence for an active product.

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)

**Body request (wajib)**

- `application/json`
  - Memenuhi semua bentuk
    - Bentuk 1 · [BenchmarkListingObservation](#skema-benchmarklistingobservation)
    - Bentuk 2 · `object`
      - `id` (wajib) · `string` (`uuid`)
      - `kind` (wajib) · `string` · nilai `own`, `peer`
      - `product_id` (wajib) · `string` (`uuid`)

**Respons**

- `200` · Identical observation already recorded
- `201` · Observation recorded
- `400` · Invalid observation
- `403` · Requires Owner or Editor access
- `404` · No accessible active product
- `409` · Observation ID already used with different evidence

<a id="api-getanalysisclassification"></a>

#### GET /api/workspaces/{workspaceId}/analysis-runs/{runId}/classification

**Operasi.** `getAnalysisClassification`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2030).

Read classification status and evidence-backed model label counts.

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `runId` (path, wajib) · `string` (`uuid`)

**Respons**

- `200` · Classification status for an accessible completed snapshot
  - `application/json` · [AnalysisClassification](#skema-analysisclassification)
- `404` · The run or its source evidence is unavailable

<a id="api-startanalysisclassification"></a>

#### POST /api/workspaces/{workspaceId}/analysis-runs/{runId}/classification

**Operasi.** `startAnalysisClassification`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2041).

Queue an optional model classification with workspace owner consent.

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `runId` (path, wajib) · `string` (`uuid`)

**Body request (wajib)**

- `application/json` · `object`
  - `acknowledge` (wajib) · `boolean` · konstan `true`
  - `execution` (wajib) · `integer` · min `0` · Zero to start or the failed execution to retry

**Respons**

- `202` · Classification queued
  - `application/json` · `object`
    - `execution` (wajib) · `integer`
- `400` · Invalid request or missing explicit consent
- `403` · Workspace owner access required
- `404` · The run or its source evidence is unavailable
- `409` · The supplied execution or retry configuration is unavailable
- `503` · The classification provider or queue is unavailable

<a id="api-askanalysisinsight"></a>

#### POST /api/workspaces/{workspaceId}/analysis-runs/{runId}/ask

**Operasi.** `askAnalysisInsight`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2389).

Ask a contextual question about verified metrics on an analysis snapshot.

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `runId` (path, wajib) · `string` (`uuid`)

**Body request (wajib)**

- `application/json` · `object`
  - `question` (wajib) · `string` · panjang min `1` · panjang maks `700`
  - `configuration` (wajib) · [InsightConfiguration](#skema-insightconfiguration)
  - `previous` (opsional) · [AskInsightFocus](#skema-askinsightfocus)

**Respons**

- `200` · Evidence-backed response with the selected focus and routing status
  - `application/json` · [AskInsightAnswer](#skema-askinsightanswer)
- `400` · Invalid question or snapshot scope
- `403` · Access denied
- `404` · The run or its source evidence is unavailable

<a id="api-previewanalysisinsight"></a>

#### GET /api/workspaces/{workspaceId}/analysis-runs/{runId}/insights

**Operasi.** `previewAnalysisInsight`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2428).

Read snapshot options or preview a deterministic evidence-backed insight.

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `runId` (path, wajib) · `string` (`uuid`)
- `template` (query, opsional) · [InsightTemplate](#skema-insighttemplate)
- `product` (query, opsional) · `string` (`uuid`)
- `competitor_product` (query, opsional) · `string` (`uuid`)
- `kind` (query, opsional) · `string` · nilai `mention`, `review`
- `platform` (query, opsional) · `string`
- `store` (query, opsional) · `string` (`uuid`)

**Respons**

- `200` · Snapshot options when template is omitted, or a report for the selected template
  - `application/json`
    - Pilih tepat satu bentuk
      - Bentuk 1 · [InsightContext](#skema-insightcontext)
      - Bentuk 2 · [InsightReport](#skema-insightreport)
- `400` · The template parameters fall outside the run scope
- `404` · The run or its evidence is unavailable

<a id="api-saveanalysisinsight"></a>

#### POST /api/workspaces/{workspaceId}/analysis-runs/{runId}/insights

**Operasi.** `saveAnalysisInsight`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2444).

Save a report computed on the server from a completed run.

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `runId` (path, wajib) · `string` (`uuid`)
- `template` (query, opsional) · [InsightTemplate](#skema-insighttemplate)
- `product` (query, opsional) · `string` (`uuid`)
- `competitor_product` (query, opsional) · `string` (`uuid`)
- `kind` (query, opsional) · `string` · nilai `mention`, `review`
- `platform` (query, opsional) · `string`
- `store` (query, opsional) · `string` (`uuid`)

**Body request (wajib)**

- `application/json` · `object`
  - `id` (wajib) · `string` (`uuid`)

**Respons**

- `200` · Saved result, including an identical prior submission
  - `application/json` · [SavedInsight](#skema-savedinsight)
- `403` · Requires Owner or Editor access
- `409` · The result ID was previously used with another configuration

<a id="api-listworkspacedecisions"></a>

#### GET /api/workspaces/{workspaceId}/decisions

**Operasi.** `listWorkspaceDecisions`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2469).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `before` (query, opsional) · `string`

**Respons**

- `200` · Saved actions in workspace order
  - `application/json` · `object`
    - `items` (wajib) · `array`
      - Isi array · [DecisionEntry](#skema-decisionentry)
    - `next` (wajib) · `string` atau `null`

<a id="api-createworkspacedecision"></a>

#### POST /api/workspaces/{workspaceId}/decisions

**Operasi.** `createWorkspaceDecision`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2486).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)

**Body request (wajib)**

- `application/json` · `object`
  - `id` (wajib) · `string` (`uuid`)
  - `source_kind` (wajib) · `string` · nilai `insight`, `opportunity`
  - `source_id` (wajib) · `string` (`uuid`)
  - `run_id` (opsional) · `string` (`uuid`)
  - `metric_index` (wajib) · `integer` · min `0`
  - `title` (wajib) · `string` · panjang min `1` · panjang maks `150`
  - `assignee_id` (wajib) · `string` (`uuid`)
  - `review_on` (wajib) · `string` (`date`)

**Respons**

- `200` · Proposal stored with its original baseline and evidence
  - `application/json` · [WorkspaceDecision](#skema-workspacedecision)
- `400` · Invalid input, assignee, or baseline selection
- `403` · Owner or Editor access required
- `404` · The source or its evidence is unavailable
- `409` · The source is insufficient or the decision ID conflicts

<a id="api-getworkspacedecisionsource"></a>

#### GET /api/workspaces/{workspaceId}/decisions/source

**Operasi.** `getWorkspaceDecisionSource`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2519).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `source_kind` (query, wajib) · `string` · nilai `insight`, `opportunity`
- `source_id` (query, wajib) · `string` (`uuid`)
- `run_id` (query, opsional) · `string` (`uuid`)

**Respons**

- `200` · Verified source and available baseline metrics
  - `application/json` · [DecisionSource](#skema-decisionsource)
- `404` · Source or evidence unavailable
- `409` · Source lacks a measurable baseline

<a id="api-listdecisionassignees"></a>

#### GET /api/workspaces/{workspaceId}/decisions/assignees

**Operasi.** `listDecisionAssignees`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2537).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)

**Respons**

- `200` · Active Owners and Editors who can own decisions
  - `application/json` · `array`
    - Isi array · `object`
      - `id` (wajib) · `string` (`uuid`)
      - `name` (wajib) · `string`

<a id="api-getworkspacedecision"></a>

#### GET /api/workspaces/{workspaceId}/decisions/{decisionId}

**Operasi.** `getWorkspaceDecision`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2558).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `decisionId` (path, wajib) · `string` (`uuid`)

**Respons**

- `200` · Decision, current action, baseline and version history
  - `application/json` · [WorkspaceDecision](#skema-workspacedecision)
- `404` · Decision or baseline evidence unavailable

<a id="api-changeworkspacedecision"></a>

#### PATCH /api/workspaces/{workspaceId}/decisions/{decisionId}

**Operasi.** `changeWorkspaceDecision`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2568).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `decisionId` (path, wajib) · `string` (`uuid`)

**Body request (wajib)**

- `application/json` · `object`
  - `revision` (wajib) · `integer` · min `1`
  - `action` (wajib) · `string` · nilai `approve`, `reassign`, `postpone`, `resume`, `cancel`, `implement`, `correct`
  - `reason` (opsional) · `string` · panjang maks `500`
  - `assignee_id` (opsional) · `string` (`uuid`)
  - `review_on` (opsional) · `string` (`date`)
  - `listing_id` (opsional) · `string` (`uuid`)
  - `effective_at` (opsional) · `string` (`date-time`)
  - `reference` (opsional) · `string` · panjang maks `300`

**Respons**

- `200` · State change stored or replayed
  - `application/json` · [WorkspaceDecision](#skema-workspacedecision)
- `400` · Invalid action data or effective time
- `403` · Owner or authorized assignee required
- `404` · Decision, baseline, or listing unavailable
- `409` · Stale revision or transition unavailable

<a id="api-getworkspacedecisionevaluations"></a>

#### GET /api/workspaces/{workspaceId}/decisions/{decisionId}/evaluations

**Operasi.** `getWorkspaceDecisionEvaluations`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2604).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `decisionId` (path, wajib) · `string` (`uuid`)

**Respons**

- `200` · Available follow-up snapshots and latest evaluation state
  - `application/json` · `object`
    - `runs` (wajib) · `array`
      - Isi array · [DecisionEvaluationRun](#skema-decisionevaluationrun)
    - `latest` (wajib)
      - Pilih tepat satu bentuk
        - Bentuk 1 · `object`
          - `status` (wajib) · `string` · nilai `ready`
          - `run` (wajib) · [DecisionEvaluationRun](#skema-decisionevaluationrun)
          - `metric` (wajib) · [DecisionMetric](#skema-decisionmetric)
          - `created_at` (wajib) · `string` (`date-time`)
        - Bentuk 2 · `object`
          - `status` (wajib) · `string` · nilai `stale`, `unavailable`
        - Bentuk 3 · `null`
- `404` · Decision or baseline evidence unavailable

<a id="api-evaluateworkspacedecision"></a>

#### POST /api/workspaces/{workspaceId}/decisions/{decisionId}/evaluations

**Operasi.** `evaluateWorkspaceDecision`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2634).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `decisionId` (path, wajib) · `string` (`uuid`)

**Body request (wajib)**

- `application/json` · `object`
  - `id` (wajib) · `string` (`uuid`)
  - `revision` (wajib) · `integer` · min `1`
  - `run_id` (wajib) · `string` (`uuid`)

**Respons**

- `200` · Comparable evaluation saved or comparison withheld with reasons
  - `application/json`
    - Pilih tepat satu bentuk
      - Bentuk 1 · `object`
        - `status` (wajib) · `string` · nilai `ready`
        - `metric` (wajib) · [DecisionMetric](#skema-decisionmetric)
      - Bentuk 2 · `object`
        - `status` (wajib) · `string` · nilai `blocked`
        - `issues` (wajib) · `array`
          - Isi array · `string` · nilai `period`, `duration`, `scope`, `timezone`, `dataset`, `method`, `rules`, `definition`, `sample`, `coverage`
- `400` · Invalid evaluation identifiers
- `403` · Workspace Owner required
- `404` · Decision or snapshot evidence unavailable
- `409` · Stale decision revision, action pending, or request identifier reused

<a id="api-listsavedinsights"></a>

#### GET /api/workspaces/{workspaceId}/saved-insights

**Operasi.** `listSavedInsights`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L3258).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `before` (query, opsional) · `string`

**Respons**

- `200` · Saved results with their effective dates and current accessibility
  - `application/json` · `object`
    - `items` (wajib) · `array`
      - Isi array · `object`
        - `id` (wajib) · `string` (`uuid`)
        - `run_id` (wajib) · `string` (`uuid`)
        - `created_at` (wajib) · `string` (`date-time`)
        - `template` (wajib) · [InsightTemplate](#skema-insighttemplate)
        - `accessible` (wajib) · `boolean`
        - `from_date` (wajib) · `string` (`date`)
        - `through_date` (wajib) · `string` (`date`)
        - `dataset_mode` (wajib) · `string` · nilai `actual`, `simulated`
        - `product` (wajib) · `string` atau `null`
        - `version` (wajib) · `string`
    - `next` (wajib) · `string` atau `null`

<a id="api-getsavedinsight"></a>

#### GET /api/workspaces/{workspaceId}/saved-insights/{insightId}

**Operasi.** `getSavedInsight`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L3290).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `insightId` (path, wajib) · `string` (`uuid`)

**Respons**

- `200` · Saved report and preserved evidence configuration
  - `application/json` · [SavedInsight](#skema-savedinsight)
- `404` · The report or its source evidence is unavailable

<a id="api-getpurchasecohorts"></a>

#### GET /api/workspaces/{workspaceId}/analysis-runs/{runId}/purchase-cohorts

**Operasi.** `getPurchaseCohorts`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L3304).

Read owner-scoped purchase cohorts from authorized order evidence.

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `runId` (path, wajib) · `string` (`uuid`)
- `store` (query, opsional) · `string` (`uuid`)
- `source` (query, opsional) · `string`
- `segment` (query, opsional) · `string` · nilai `single`, `repeat`
- `after` (query, opsional) · `string`

**Respons**

- `200` · Store and source cohorts, with optional order evidence
  - `application/json` · [AnalysisPurchaseCohorts](#skema-analysispurchasecohorts)
- `403` · Requires Owner access
- `404` · No accessible snapshot or the source evidence is no longer valid

<a id="api-getopportunitypriorities"></a>

#### GET /api/workspaces/{workspaceId}/analysis-runs/{runId}/opportunity-priorities

**Operasi.** `getOpportunityPriorities`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L3325).

Rank saved opportunities and monitored scopes in a completed analysis run.

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `runId` (path, wajib) · `string` (`uuid`)

**Respons**

- `200` · Ordered opportunities with evidence and catalog inputs
  - `application/json` · `object`
    - `items` (wajib) · `array`
      - Isi array · [AnalysisOpportunityPriority](#skema-analysisopportunitypriority)
- `404` · The completed run or its evidence is unavailable

<a id="api-getanalysisopportunity"></a>

#### GET /api/workspaces/{workspaceId}/analysis-runs/{runId}/opportunity

**Operasi.** `getAnalysisOpportunity`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L3356).

Read catalog coverage and review history for a mini size.

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `runId` (path, wajib) · `string` (`uuid`)
- `product` (query, opsional) · `string` (`uuid`)
  - Required when recording a review
- `amount_ml` (query, opsional) · `string`
  - Required when recording a review
- `platform` (query, opsional) · `string`
- `review_platform` (query, opsional) · `string`
- `rule` (query, opsional) · `string` (`uuid`)
- `exclude_thread` (query, opsional) · `string`
- `exclude_thread_platform` (query, opsional) · `string`

**Respons**

- `200` · Catalog status and review history for this scope
  - `application/json` · [AnalysisOpportunity](#skema-analysisopportunity)
- `404` · No accessible run or snapshot product

<a id="api-recordanalysisopportunity"></a>

#### POST /api/workspaces/{workspaceId}/analysis-runs/{runId}/opportunity

**Operasi.** `recordAnalysisOpportunity`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L3367).

Record a catalog confirmation or a change to monitoring.

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `runId` (path, wajib) · `string` (`uuid`)
- `product` (query, opsional) · `string` (`uuid`)
  - Required when recording a review
- `amount_ml` (query, opsional) · `string`
  - Required when recording a review
- `platform` (query, opsional) · `string`
- `review_platform` (query, opsional) · `string`
- `rule` (query, opsional) · `string` (`uuid`)
- `exclude_thread` (query, opsional) · `string`
- `exclude_thread_platform` (query, opsional) · `string`

**Body request (wajib)**

- `application/json` · `object`
  - `id` (wajib) · `string` (`uuid`)
  - `action` (wajib) · `string` · nilai `confirm_catalog`, `monitor`, `resume_review`, `save_candidate`, `prioritize`, `restore_priority`
  - `reason` (wajib) · `string` · panjang maks `500`
  - `effort` (opsional) · `string` · nilai `low`, `medium`, `high` · Required for save_candidate

**Respons**

- `200` · Updated catalog status and review history
  - `application/json` · [AnalysisOpportunity](#skema-analysisopportunity)
- `403` · Requires Owner or Editor access
- `409` · Catalog review cannot be completed or the event ID conflicts

<a id="api-getanalysisneeds"></a>

#### GET /api/workspaces/{workspaceId}/analysis-runs/{runId}/needs

**Operasi.** `getAnalysisNeeds`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L3393).

Read conversation needs and size-aspect review samples.

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `runId` (path, wajib) · `string` (`uuid`)
- `product` (query, opsional) · `string` (`uuid`)
- `rule` (query, opsional) · `string` (`uuid`)
- `platform` (query, opsional) · `string` · nilai `x`, `tiktok`, `instagram`, `youtube`
- `review_platform` (query, opsional) · `string` · nilai `shopee`, `tiktok_shop`, `tokopedia`
- `exclude_thread` (query, opsional) · `string`
- `exclude_thread_platform` (query, opsional) · `string` · nilai `x`, `tiktok`, `instagram`, `youtube`

**Respons**

- `200` · Snapshot sample counts, sources and segment examples
  - `application/json` · [AnalysisNeeds](#skema-analysisneeds)
- `404` · No accessible completed market or combined run

<a id="api-getanalysisbenchmark"></a>

#### GET /api/workspaces/{workspaceId}/analysis-runs/{runId}/benchmark

**Operasi.** `getAnalysisBenchmark`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L3414).

Compare social mentions for an owned product and a snapshot competitor product.

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `runId` (path, wajib) · `string` (`uuid`)
- `product` (query, wajib) · `string` (`uuid`)
- `competitor_product` (query, opsional) · `string` (`uuid`)
- `platform` (query, opsional) · `string` · nilai `x`, `tiktok`, `instagram`, `youtube`

**Respons**

- `200` · Benchmark catalog snapshot, observed source coverage and theme counts
  - `application/json` · [AnalysisBenchmark](#skema-analysisbenchmark)
- `404` · No accessible completed market or combined run

<a id="api-listanalysisevidence"></a>

#### GET /api/workspaces/{workspaceId}/analysis-runs/{runId}/evidence

**Operasi.** `listAnalysisEvidence`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L3433).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string`
- `runId` (path, wajib) · `string`
- `kind` (query, opsional) · `string`
- `product` (query, opsional) · `string`
- `store` (query, opsional) · `string`
- `period` (query, opsional) · `string`
- `include` (query, opsional) · `string`
- `exclude` (query, opsional) · `string`
- `after` (query, opsional) · `string`
- `signal` (query, opsional) · `string` · nilai `cap-leak`
- `rating` (query, opsional) · `string`
- `sentiment` (query, opsional) · `string` · nilai `unclassified`
- `platform` (query, opsional) · `string` · panjang maks `32`
- `content_type` (query, opsional) · `string` · nilai `post`, `comment`, `reply`
- `sort` (query, opsional) · `string` · nilai `latest`, `oldest`, `rating-high`, `rating-low`, `likes`, `comments`, `shares`, `views`, `followers`
- `aspect` (query, opsional) · `string` · pola `^[a-z][a-z0-9-]{0,39}$`
- `unmapped_product` (query, opsional) · `boolean`
- `thread` (query, opsional) · `string` · panjang maks `300`
  - Source conversation root ID
- `thread_platform` (query, opsional) · `string` · nilai `x`, `tiktok`, `instagram`, `youtube`
  - Platform of the selected conversation root
- `thread_page` (query, opsional) · `integer` · min `1` · maks `20000` · bawaan `1`
- `contribution_kind` (query, opsional) · `string` · nilai `creator`, `campaign`
  - Group filtered mentions by creator or campaign
- `contribution_ref` (query, opsional) · `string` · panjang maks `300`
  - Explicit creator or campaign ID for the selected group
- `contribution_platform` (query, opsional) · `string` · nilai `x`, `tiktok`, `instagram`, `youtube`
- `contribution_source` (query, opsional) · `string` · pola `^[a-z0-9][a-z0-9_-]{0,63}$`
  - Source profile that supplied the attribution
- `contribution_page` (query, opsional) · `integer` · min `1` · maks `20000` · bawaan `1`
- `rule` (query, opsional) · `string` (`uuid`)
  - Include mentions that matched this monitoring rule in the snapshot
- `topic` (query, opsional) · `string` · panjang maks `200`
  - Literal case-insensitive phrase in the mention text
- `exclude_thread` (query, opsional) · `string` · panjang maks `300`
- `exclude_thread_platform` (query, opsional) · `string` · nilai `x`, `tiktok`, `instagram`, `youtube`
- `benchmark_own` (query, opsional) · `boolean`
  - Restrict the selected owned product to mentions without conflicting competitor targets
- `competitor_product` (query, opsional) · `string` (`uuid`)
  - Restrict mentions to an explicitly attributed competitor product in the snapshot

**Respons**

- `200` · Analysis response
  - `application/json` · [AnalysisEvidencePage](#skema-analysisevidencepage)
- `default` · Analysis request failed

### 8.5 Customer Discovery dan tugas

<a id="api-listassignedsalestasks"></a>

#### GET /api/workspaces/{workspaceId}/assigned-tasks

**Operasi.** `listAssignedSalesTasks`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L480).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `page` (query, opsional) · `integer` · min `1` · maks `500`

**Respons**

- `200` · Assigned tasks at granted stores with available source evidence
  - `application/json` · `object`
    - `total` (wajib) · `integer`
    - `items` (wajib) · `array`
      - Isi array · [SalesTaskSummary](#skema-salestasksummary)
- `404` · Sales Admin access is unavailable

<a id="api-getassignedsalestask"></a>

#### GET /api/workspaces/{workspaceId}/assigned-tasks/{taskId}

**Operasi.** `getAssignedSalesTask`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L502).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `taskId` (path, wajib) · `string` (`uuid`)

**Respons**

- `200` · Authorized conversation and public SKU context for a task
  - `application/json` · [SalesTaskDetail](#skema-salestaskdetail)
- `401` · A session is required
- `404` · Task is absent, awaiting reassignment, outside scope, or lacks source access
- `503` · Sales access service is temporarily unavailable

<a id="api-recorddiscoveryresponse"></a>

#### POST /api/workspaces/{workspaceId}/assigned-tasks/{taskId}/first-response

**Operasi.** `recordDiscoveryResponse`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L521).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `taskId` (path, wajib) · `string` (`uuid`)

**Body request (wajib)**

- `application/json` · `object`
  - `revision` (wajib) · `integer` · min `1`
  - `reference` (wajib) · `string` · panjang min `1` · panjang maks `300`
  - `answered_at` (opsional) · `string` atau `null` (`date-time`)
  - `human` (wajib) · `boolean` · konstan `true`

**Respons**

- `200` · First manual response recorded or an identical submission replayed
  - `application/json` · [DiscoveryFirstResponse](#skema-discoveryfirstresponse)
- `400` · Invalid input or response timestamp
- `404` · Task or source evidence is outside the caller's current assignment
- `409` · The task changed or a response with this reference already exists

<a id="api-searchdiscovery"></a>

#### GET /api/workspaces/{workspaceId}/analysis-runs/{runId}/discovery

**Operasi.** `searchDiscovery`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2075).

Search authorized conversation evidence from a completed market or combined snapshot.

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `runId` (path, wajib) · `string` (`uuid`)
- `q` (query, opsional) · `string` · panjang maks `160`
- `terms` (query, opsional) · `string` · panjang maks `160`
- `exclude` (query, opsional) · `string` · panjang maks `160`
- `from` (query, opsional) · `string` (`date`)
- `through` (query, opsional) · `string` (`date`)
- `platform` (query, opsional) · `string` · nilai `""`, `x`, `tiktok`, `instagram`, `youtube`
- `intent` (query, opsional) · `string` · nilai `""`, `service`, `purchase`, `consideration`, `promotion`, `inactive`
- `assignment_status` (query, opsional) · `string` · nilai `""`, `unassigned`, `assigned`, `needs_reassignment`, `closed`
- `include_inactive` (query, opsional) · `boolean`
- `matching` (query, opsional) · `string` · nilai `keyword`, `alias`, `hybrid`
- `page` (query, opsional) · `integer` · min `1` · maks `500`

**Respons**

- `200` · Interpreted filters, ranked mentions, and candidate SKUs
  - `application/json` · [DiscoveryResults](#skema-discoveryresults)
- `400` · Invalid search or filter
- `404` · Snapshot or source evidence unavailable

<a id="api-listdiscoverynotementions"></a>

#### GET /api/workspaces/{workspaceId}/discovery/note-mentions

**Operasi.** `listDiscoveryNoteMentions`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2103).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)

**Respons**

- `200` · Readable mentions addressed to the current member, newest unread first
  - `application/json` · `object`
    - `unread` (wajib) · `integer`
    - `items` (wajib) · `array`
      - Isi array · `object`
        - `id` (wajib) · `string` (`uuid`)
        - `task_id` (wajib) · `string` (`uuid`)
        - `excerpt` (wajib) · `string`
        - `created_at` (wajib) · `string` (`date-time`)
        - `author_name` (wajib) · `string`
        - `read_at` (wajib) · `string` atau `null` (`date-time`)
        - `store_name` (wajib) · `string`
- `404` · Task collaboration access is unavailable

<a id="api-listdiscoveryassignmentoptions"></a>

#### GET /api/workspaces/{workspaceId}/discovery/assignment-options

**Operasi.** `listDiscoveryAssignmentOptions`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2205).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)

**Respons**

- `200` · Active store and eligible Sales Admin combinations
  - `application/json` · `array`
    - Isi array · `object`
      - `store_id` (wajib) · `string` (`uuid`)
      - `store_name` (wajib) · `string`
      - `assignee_id` (wajib) · `string` (`uuid`)
      - `assignee_name` (wajib) · `string`

<a id="api-assigndiscoverytask"></a>

#### PUT /api/workspaces/{workspaceId}/analysis-runs/{runId}/discovery/{evidenceId}/assignment

**Operasi.** `assignDiscoveryTask`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2225).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `runId` (path, wajib) · `string` (`uuid`)
- `evidenceId` (path, wajib) · `integer` · min `1`

**Body request (wajib)**

- `application/json` · `object`
  - `store_id` (wajib) · `string` (`uuid`)
  - `assignee_id` (wajib) · `string` (`uuid`)
  - `revision` (wajib) · `integer` · min `0`

**Respons**

- `200` · Task assigned
  - `application/json` · `object`
    - `id` (wajib) · `string` (`uuid`)
    - `revision` (wajib) · `integer` · min `1`
- `400` · Invalid input or conflicting evidence store
- `403` · Editor or Owner role required
- `404` · Evidence, store or grant is unavailable
- `409` · Task closed or assignment revision is stale

<a id="api-verifydiscoveryresponse"></a>

#### POST /api/workspaces/{workspaceId}/discovery/tasks/{taskId}/verify-response

**Operasi.** `verifyDiscoveryResponse`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2262).

**Autentikasi yang dinyatakan di kontrak.** Cookie sesi.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `taskId` (path, wajib) · `string` (`uuid`)

**Body request (wajib)**

- `application/json` · `object`
  - `confirm` (wajib) · `boolean` · konstan `true`

**Respons**

- `200` · An owner or editor confirmed the manual reference and timestamps
  - `application/json` · [DiscoveryFirstResponse](#skema-discoveryfirstresponse)
- `400` · Explicit confirmation required
- `403` · Editor or Owner role required
- `404` · The response or its source is unavailable
- `409` · The response lacks a measurable timestamp or has changed

<a id="api-discoveryresponsemetrics"></a>

#### GET /api/workspaces/{workspaceId}/analysis-runs/{runId}/discovery/response-metrics

**Operasi.** `discoveryResponseMetrics`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2292).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `runId` (path, wajib) · `string` (`uuid`)

**Respons**

- `200` · Response metrics for linked tasks with visible conversation evidence
  - `application/json` · [DiscoveryResponseMetrics](#skema-discoveryresponsemetrics)
- `404` · Snapshot or source evidence unavailable

<a id="api-getdiscoveryindex"></a>

#### GET /api/workspaces/{workspaceId}/analysis-runs/{runId}/discovery/index

**Operasi.** `getDiscoveryIndex`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2309).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `runId` (path, wajib) · `string` (`uuid`)

**Respons**

- `200` · Semantic index progress and pgvector availability for the snapshot
  - `application/json` · [DiscoveryIndex](#skema-discoveryindex)
- `404` · The snapshot or its source evidence is unavailable

<a id="api-startdiscoveryindex"></a>

#### POST /api/workspaces/{workspaceId}/analysis-runs/{runId}/discovery/index

**Operasi.** `startDiscoveryIndex`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2319).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `runId` (path, wajib) · `string` (`uuid`)

**Body request (wajib)**

- `application/json` · `object`
  - `acknowledge` (wajib) · `boolean` · konstan `true`
  - `execution` (wajib) · `integer` · min `0`

**Respons**

- `202` · Indexing is queued
  - `application/json` · `object`
    - `execution` (wajib) · `integer` · min `1`
- `400` · Invalid request or missing consent
- `403` · Workspace Owner access required
- `404` · The snapshot or its source evidence is unavailable
- `409` · Index execution or configuration changed
- `503` · Embedding provider, pgvector, or worker queue is unavailable

<a id="api-reviewdiscoveryintent"></a>

#### POST /api/workspaces/{workspaceId}/analysis-runs/{runId}/discovery/{evidenceId}/intent

**Operasi.** `reviewDiscoveryIntent`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2352).

Record a human intent review on a mention from an authorized snapshot.

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `runId` (path, wajib) · `string` (`uuid`)
- `evidenceId` (path, wajib) · `integer` · min `1`

**Body request (wajib)**

- `application/json` · `object`
  - `intent` (wajib) · `string` · nilai `service`, `purchase`, `consideration`, `promotion`, `inactive`
  - `reason` (wajib) · `string` · panjang min `1` · panjang maks `300`
  - `revision` (wajib) · `integer` · min `0`

**Respons**

- `200` · Intent review recorded
  - `application/json` · `object`
    - `revision` (wajib) · `integer` · min `1`
- `400` · Invalid review
- `403` · Editor or Owner role required
- `404` · Evidence or its source is unavailable
- `409` · The supplied revision is stale

### 8.6 Reports, monitor, dan pengingat

<a id="api-listworkspacemonitors"></a>

#### GET /api/workspaces/{workspaceId}/monitors

**Operasi.** `listWorkspaceMonitors`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2677).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)

**Respons**

- `200` · Owner schedule directory and eligible configuration options
  - `application/json` · `object`
    - `items` (wajib) · `array`
      - Isi array · [WorkspaceMonitor](#skema-workspacemonitor)
    - `products` (wajib) · `array`
      - Isi array · [ReportOption](#skema-reportoption)
    - `recipients` (wajib) · `array`
      - Isi array · [ReportOption](#skema-reportoption)
    - `timezone` (wajib) · `string`
    - `email_available` (wajib) · `boolean`
- `403` · Owner required

<a id="api-createworkspacemonitor"></a>

#### POST /api/workspaces/{workspaceId}/monitors

**Operasi.** `createWorkspaceMonitor`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2701).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)

**Body request (wajib)**

- `application/json`
  - Memenuhi semua bentuk
    - Bentuk 1 · [MonitorConfiguration](#skema-monitorconfiguration)
    - Bentuk 2 · `object`
      - `id` (wajib) · `string` (`uuid`)

**Respons**

- `200` · Schedule created or replayed
  - `application/json` · `object`
    - `id` (wajib) · `string` (`uuid`)
- `400` · Invalid schedule or recipients
- `403` · Owner required
- `409` · Conflicting request identifier

<a id="api-previewworkspacemonitor"></a>

#### POST /api/workspaces/{workspaceId}/monitors/preview

**Operasi.** `previewWorkspaceMonitor`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2731).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)

**Body request (wajib)**

- `application/json` · [MonitorConfiguration](#skema-monitorconfiguration)

**Respons**

- `200` · Upcoming local schedule occurrences after validating recipient permissions
  - `application/json` · `object`
    - `next` (wajib) · `array`
      - Isi array · `string` (`date-time`)
- `400` · Invalid schedule or recipients
- `403` · Owner required

<a id="api-changeworkspacemonitorstate"></a>

#### PUT /api/workspaces/{workspaceId}/monitors/{monitorId}/state

**Operasi.** `changeWorkspaceMonitorState`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2757).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `monitorId` (path, wajib) · `string` (`uuid`)

**Body request (wajib)**

- `application/json` · `object`
  - `revision` (wajib) · `integer` · min `1`
  - `action` (wajib) · `string` · nilai `pause`, `resume`

**Respons**

- `204` · Schedule state updated
- `403` · Owner required
- `404` · Schedule unavailable
- `409` · Stale revision or schedule cannot be resumed

<a id="api-changeworkspacemonitoremail"></a>

#### PUT /api/workspaces/{workspaceId}/monitors/{monitorId}/email

**Operasi.** `changeWorkspaceMonitorEmail`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2782).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `monitorId` (path, wajib) · `string` (`uuid`)

**Body request (wajib)**

- `application/json` · `object`
  - `enabled` (wajib) · `boolean`

**Respons**

- `204` · Email delivery setting updated
- `400` · Email delivery is unavailable or input is invalid
- `403` · Owner required
- `404` · Schedule unavailable

<a id="api-listworkspacemonitorchecks"></a>

#### GET /api/workspaces/{workspaceId}/monitors/{monitorId}/checks

**Operasi.** `listWorkspaceMonitorChecks`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2806).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `monitorId` (path, wajib) · `string` (`uuid`)
- `before` (query, opsional) · `string` (`date-time`)

**Respons**

- `200` · Execution history and delivery outcomes
  - `application/json` · `object`
    - `next` (wajib) · `string` atau `null` (`date-time`)
    - `items` (wajib) · `array`
      - Isi array · `object`
        - `id` (wajib) · `string` (`uuid`)
        - `status` (wajib) · `string` · nilai `queued`, `cancelled`, `no_alert`, `alert`, `sync_status`, `unavailable`
        - `scheduled_at` (wajib) · `string` (`date-time`)
        - `finished_at` (wajib) · `string` atau `null` (`date-time`)
        - `delivered_count` (wajib) · `integer` · min `0`
        - `snapshot_pending` (opsional) · `boolean`
        - `email_delivery` (opsional)
          - Pilih tepat satu bentuk
            - Bentuk 1 · `object`
              - Nilai tiap kunci tambahan · `integer` · min `0`
            - Bentuk 2 · `null`
        - `reason` (wajib)
          - Pilih tepat satu bentuk
            - Bentuk 1 · [MonitorReason](#skema-monitorreason)
            - Bentuk 2 · `null`
- `403` · Owner required
- `404` · Schedule unavailable

<a id="api-listworkspacereminders"></a>

#### GET /api/workspaces/{workspaceId}/reminders

**Operasi.** `listWorkspaceReminders`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2865).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `before` (query, opsional) · `string`

**Respons**

- `200` · Workspace decision and analysis quota reminders
  - `application/json` · [ReminderPage](#skema-reminderpage)
- `404` · Workspace unavailable

<a id="api-markworkspaceremindersread"></a>

#### PUT /api/workspaces/{workspaceId}/reminders/{reminderId}/read

**Operasi.** `markWorkspaceRemindersRead`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2879).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `reminderId` (path, wajib) · `string` (`uuid`)

**Respons**

- `204` · Active reminder marked read
- `404` · Reminder unavailable to this recipient

<a id="api-listworkspacemonitornotifications"></a>

#### GET /api/workspaces/{workspaceId}/monitor-notifications

**Operasi.** `listWorkspaceMonitorNotifications`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2915).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `before` (query, opsional) · `string`
- `notification_id` (query, opsional) · `string` (`uuid`)

**Respons**

- `200` · Current member notifications, with evidence subject to current permissions
  - `application/json` · `object`
    - `items` (wajib) · `array`
      - Isi array · [MonitorNotification](#skema-monitornotification)
    - `next` (wajib) · `string` atau `null`

<a id="api-markworkspacemonitornotificationread"></a>

#### PUT /api/workspaces/{workspaceId}/monitor-notifications/{notificationId}/read

**Operasi.** `markWorkspaceMonitorNotificationRead`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2935).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `notificationId` (path, wajib) · `string` (`uuid`)

**Respons**

- `204` · Notification marked read
- `404` · Notification unavailable to the current member

<a id="api-getstorecomparisonreport"></a>

#### GET /api/workspaces/{workspaceId}/reports/store-comparison

**Operasi.** `getStoreComparisonReport`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L3054).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `run_id` (query, wajib) · `string` (`uuid`)
- `product_id` (query, opsional) · `string` (`uuid`)
- `store_id` (query, opsional) · `string` (`uuid`)

**Respons**

- `200` · Snapshot-scoped comparison and available filters
  - `application/json` · [StoreComparisonReport](#skema-storecomparisonreport)
- `400` · Invalid filter for the snapshot
- `404` · Snapshot or its evidence is unavailable

<a id="api-listreportviews"></a>

#### GET /api/workspaces/{workspaceId}/reports/views

**Operasi.** `listReportViews`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L3074).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)

**Respons**

- `200` · Personal views with current accessibility
  - `application/json` · `array`
    - Isi array
      - Pilih tepat satu bentuk
        - Bentuk 1 · `object`
          - `id` (wajib) · `string` (`uuid`)
          - `accessible` (wajib) · `boolean` · nilai `true`
          - `name` (wajib) · `string`
          - `run_id` (wajib) · `string` (`uuid`)
          - `product_id` (wajib) · `string` atau `null` (`uuid`)
          - `store_id` (wajib) · `string` atau `null` (`uuid`)
          - `scope` (wajib) · `string` · nilai `business`, `combined`
        - Bentuk 2 · `object`
          - `id` (wajib) · `string` (`uuid`)
          - `accessible` (wajib) · `boolean` · nilai `false`

<a id="api-savereportview"></a>

#### POST /api/workspaces/{workspaceId}/reports/views

**Operasi.** `saveReportView`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L3100).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)

**Body request (wajib)**

- `application/json`
  - Memenuhi semua bentuk
    - Bentuk 1 · [ReportRequest](#skema-reportrequest)
    - Bentuk 2 · `object`
      - `name` (wajib) · `string` · panjang maks `100`

**Respons**

- `200` · View saved
  - `application/json` · `object`
    - `id` (wajib) · `string` (`uuid`)
- `400` · Invalid filter or name
- `403` · Owner or Editor required
- `404` · Snapshot unavailable
- `409` · Conflicting request identifier

<a id="api-deletereportview"></a>

#### DELETE /api/workspaces/{workspaceId}/reports/views/{viewId}

**Operasi.** `deleteReportView`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L3132).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `viewId` (path, wajib) · `string` (`uuid`)

**Respons**

- `204` · Personal view removed
- `403` · Owner or Editor required

<a id="api-getreportexportpermissions"></a>

#### GET /api/workspaces/{workspaceId}/reports/export-permissions

**Operasi.** `getReportExportPermissions`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L3143).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)

**Respons**

- `200` · Export permission and, for an Owner, editor grants
  - `application/json` · `object`
    - `allowed` (wajib) · `boolean`
    - `editors` (wajib) · `array`
      - Isi array · `object`
        - `id` (wajib) · `string` (`uuid`)
        - `name` (wajib) · `string`
        - `allowed` (wajib) · `boolean`

<a id="api-setreportexportpermission"></a>

#### PUT /api/workspaces/{workspaceId}/reports/export-permissions/{userId}

**Operasi.** `setReportExportPermission`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L3167).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `userId` (path, wajib) · `string` (`uuid`)

**Body request (wajib)**

- `application/json` · `object`
  - `allowed` (wajib) · `boolean`

**Respons**

- `204` · Grant updated
- `403` · Owner required
- `404` · Editor unavailable

### 8.7 Pricing dan Billing

<a id="api-listproposedplans"></a>

#### GET /api/pricing

**Operasi.** `listProposedPlans`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L8).

**Respons**

- `200` · Public proposed plans and capacity examples
  - `application/json` · `array`
    - Isi array · [BillingPlan](#skema-billingplan)

<a id="api-receivedokucheckoutnotification"></a>

#### POST /api/webhooks/doku

**Operasi.** `receiveDokuCheckoutNotification`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2946).

**Parameter**

- `Client-Id` (header, wajib) · `string`
- `Request-Id` (header, wajib) · `string`
- `Request-Timestamp` (header, wajib) · `string` (`date-time`)
- `Signature` (header, wajib) · `string`

**Body request (wajib)**

- `application/json` · `object`
  - Kunci tambahan diperbolehkan oleh skema.

**Respons**

- `204` · Signed notification accepted or already received
- `400` · Invalid notification
- `503` · Notification could not be persisted

<a id="api-startworkspacecheckout"></a>

#### POST /api/workspaces/{workspaceId}/billing/checkout

**Operasi.** `startWorkspaceCheckout`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2966).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)

**Body request (wajib)**

- `application/json` · `object`
  - `offer_id` (wajib) · `string` (`uuid`)

**Respons**

- `202` · Invoice and sandbox checkout request accepted
  - `application/json` · `object`
    - `invoice_id` (wajib) · `string` (`uuid`)
- `403` · Workspace Owner required
- `404` · Approved offer unavailable
- `409` · Service interval unavailable for sandbox checkout
- `503` · Sandbox checkout unavailable

<a id="api-reconcileworkspaceinvoice"></a>

#### POST /api/workspaces/{workspaceId}/billing/invoices/{invoiceId}/check

**Operasi.** `reconcileWorkspaceInvoice`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L2998).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)
- `invoiceId` (path, wajib) · `string` (`uuid`)

**Respons**

- `202` · Status check accepted or already requested
- `403` · Workspace Owner required
- `404` · Invoice unavailable
- `503` · Sandbox checkout unavailable

<a id="api-getworkspacebilling"></a>

#### GET /api/workspaces/{workspaceId}/billing

**Operasi.** `getWorkspaceBilling`. [Definisi OpenAPI](../contracts/openapi/nexora.yaml#L3013).

**Autentikasi workspace.** Sesi serta role atau grant mengikuti handler.

**Parameter**

- `workspaceId` (path, wajib) · `string` (`uuid`)

**Respons**

- `200` · Owner billing overview with approved offers, access periods, and live capacity
  - `application/json` · `object`
    - `current` (wajib)
      - Pilih tepat satu bentuk
        - Bentuk 1 · [BillingPeriod](#skema-billingperiod)
        - Bentuk 2 · `null`
    - `offers` (wajib) · `array`
      - Isi array · [BillingOffer](#skema-billingoffer)
    - `periods` (wajib) · `array`
      - Isi array · [BillingPeriod](#skema-billingperiod)
    - `month` (wajib) · `string` (`date`)
    - `checkout_available` (opsional) · `boolean`
    - `invoices` (opsional) · `array`
      - Isi array · [BillingInvoice](#skema-billinginvoice)
    - `usage` (wajib) · `array`
      - Isi array · `object`
        - `unit` (wajib) · [BillingUnit](#skema-billingunit)
        - `used` (wajib) · `integer` · min `0`
        - `reserved` (wajib) · `integer` · min `0`
        - `capacity` (wajib) · `integer` atau `null` · min `0`
- `403` · Owner required

## 9. Kamus skema API

Wajib berarti field tercantum di daftar `required` skema objek. Jika tipe field memuat `null`, nama field mungkin tetap wajib walau nilainya kosong. Pada bentuk gabungan, syarat mengikuti cabang skema yang dipakai. Field di luar proyeksi API dibahas pada Lampiran 7.

<a id="skema-analysisrequest"></a>

### AnalysisRequest

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L3585).

- `object` · Supply both dates for a custom range, or a relative period with optional effective dates for confirmation.
  - `id` (wajib) · `string` (`uuid`)
  - `scope` (wajib) · `string` · nilai `market`, `business`, `combined`
  - `from_date` (opsional) · `string` (`date`)
  - `through_date` (opsional) · `string` (`date`)
  - `period` (opsional) · [AnalysisRelativePeriod](#skema-analysisrelativeperiod)

<a id="skema-analysisrelativeperiod"></a>

### AnalysisRelativePeriod

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L3595).

- `string` · nilai `7d`, `28d`, `90d`

<a id="skema-analysiseffectiveperiod"></a>

### AnalysisEffectivePeriod

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L3598).

- `object`
  - `period` (wajib) · [AnalysisRelativePeriod](#skema-analysisrelativeperiod)
  - `from_date` (wajib) · `string` (`date`)
  - `through_date` (wajib) · `string` (`date`)
  - `timezone` (wajib) · `string`

<a id="skema-analysisaccepted"></a>

### AnalysisAccepted

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L3606).

- `object`
  - `id` (wajib) · `string`
  - `period` (opsional) · [AnalysisRelativePeriod](#skema-analysisrelativeperiod)
  - `from_date` (wajib) · `string` (`date`)
  - `through_date` (wajib) · `string` (`date`)
  - `timezone` (wajib) · `string`

<a id="skema-analysisconflict"></a>

### AnalysisConflict

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L3615).

- `object`
  - `code` (wajib) · `string`

<a id="skema-analysiscancellation"></a>

### AnalysisCancellation

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L3620).

- `object`
  - `status` (wajib) · `string`

<a id="skema-analysisrunsummary"></a>

### AnalysisRunSummary

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L3625).

- `object`
  - `id` (wajib) · `string`
  - `status` (wajib) · `string` · nilai `queued`, `running`, `completed`, `failed`, `cancelled`
  - `scope` (wajib) · `string` · nilai `market`, `business`, `combined`
  - `from_date` (wajib) · `string`
  - `through_date` (wajib) · `string`
  - `timezone` (wajib) · `string`
  - `dataset_mode` (wajib) · `string` · nilai `actual`, `simulated`
  - `model_version` (wajib) · `string`
  - `created_at` (wajib) · `string`
  - `completed_at` (wajib) · `string` atau `null`
  - `execution` (wajib) · `integer` · min `1`
  - `relative_period` (wajib) · tipe tidak dirinci · nilai `7d`, `28d`, `90d`, `null`
  - `failure_code` (wajib) · `string` atau `null`
  - `scheduled` (opsional) · `boolean`

<a id="skema-analysisdirectory"></a>

### AnalysisDirectory

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L3643).

- `object`
  - `runs` (wajib) · `array`
    - Isi array · [AnalysisRunSummary](#skema-analysisrunsummary)
  - `active` (wajib) · `object`
    - Nilai tiap kunci tambahan · `string`
  - `quota` (wajib) · `object`
    - `month` (wajib) · `string` (`date`)
    - `capacity` (wajib) · `integer` atau `null` · min `0`
    - `used` (wajib) · `integer` · min `0`
    - `reserved` (wajib) · `integer` · min `0`

<a id="skema-analysisrun"></a>

### AnalysisRun

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L3661).

- Memenuhi semua bentuk
  - Bentuk 1 · [AnalysisRunSummary](#skema-analysisrunsummary)
  - Bentuk 2 · `object`
    - `access_revoked` (wajib) · `boolean`
    - `stale` (wajib) · `boolean`
    - `result` (wajib)
      - Pilih tepat satu bentuk
        - Bentuk 1 · [AnalysisResult](#skema-analysisresult)
        - Bentuk 2 · `null`

<a id="skema-analysisresult"></a>

### AnalysisResult

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L3673).

- `object`
  - `voice` (opsional)
    - Pilih tepat satu bentuk
      - Bentuk 1 · [AnalysisVoice](#skema-analysisvoice)
      - Bentuk 2 · `null`
  - `totals` (wajib) · `object`
    - `units` (wajib) · `integer`
    - `sales_rows` (wajib) · `integer`
    - `unmapped_rows` (wajib) · `integer`
    - `reviews` (wajib) · `integer`
    - `rated_reviews` (wajib) · `integer`
    - `average_rating` (wajib) · `number` atau `null`
    - `mentions` (wajib) · `integer`
    - `previous_mentions` (wajib) · `integer`
    - `cap_leak_mentions` (wajib) · `integer`
    - `previous_cap_leak_mentions` (wajib) · `integer`
    - `comparison_available` (wajib) · `boolean`
  - `stores` (wajib) · `array`
    - Isi array · `object`
      - `id` (wajib) · `string`
      - `name` (wajib) · `string`
      - `platform` (wajib) · `string`
      - `units` (wajib) · `integer`
      - `sales_rows` (wajib) · `integer`
      - `unmapped_rows` (wajib) · `integer`
      - `reviews` (wajib) · `integer`
      - `average_rating` (wajib) · `number` atau `null`
  - `products` (wajib) · `array`
    - Isi array · `object`
      - `id` (wajib) · `string`
      - `name` (wajib) · `string`
      - `units` (wajib) · `integer`
      - `reviews` (wajib) · `integer`
      - `mentions` (wajib) · `integer`
      - `average_rating` (wajib) · `number` atau `null`
  - `daily` (wajib) · `array`
    - Isi array · `object`
      - `day` (wajib) · `string`
      - `units` (wajib) · `integer`
      - `mentions` (wajib) · `integer`
      - `reviews` (wajib) · `integer`
  - `coverage` (wajib) · `array`
    - Isi array · `object`
      - `platform` (wajib) · `string`
      - `records` (wajib) · `integer`

<a id="skema-analysisvoice"></a>

### AnalysisVoice

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L3740).

- `object`
  - `version` (wajib) · `string`
  - `samples` (wajib) · `array` · Counts of reviews and mentions with text, grouped by product
    - Isi array · `object`
      - `product_id` (wajib) · `string` atau `null`
      - `mentions` (wajib) · `integer`
      - `reviews` (wajib) · `integer`
  - `themes` (wajib) · `array`
    - Isi array · `object`
      - `product_id` (wajib) · `string` atau `null`
      - `product_name` (wajib) · `string` atau `null`
      - `aspect` (wajib) · `string`
      - `mentions` (wajib) · `integer`
      - `reviews` (wajib) · `integer`

<a id="skema-analysiscommerce"></a>

### AnalysisCommerce

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L3766).

- Pilih tepat satu bentuk
  - Bentuk 1 · `object`
    - `state` (wajib) · `string` · nilai `unavailable`, `access_revoked`
  - Bentuk 2 · `object`
    - `state` (wajib) · `string` · nilai `available`
    - `orders` (wajib) · `integer`
    - `orders_with_status` (wajib) · `integer`
    - `cancelled` (wajib) · `integer` atau `null`
    - `cases` (wajib) · `integer` atau `null` · Observed return or refund cases linked to the recorded orders, when present
    - `delivered_return_cases` (opsional) · `integer` atau `null` · Cases with source evidence of delivery back to the seller
    - `net_units` (opsional) · `object`
      - `units` (wajib) · `string` atau `null` · pola `^[0-9]+$` · Sum for the full scope when every captured order has line details and every scoped line has net evidence
      - `covered_units` (wajib) · `string` atau `null` · pola `^[0-9]+$` · Sum for lines with verified net quantities, including confirmed cancellations
      - `lines` (wajib) · `integer` · min `0`
      - `covered_lines` (wajib) · `integer` · min `0`
      - `orders_without_lines` (wajib) · `integer` · min `0`
      - `earliest_cutoff` (wajib) · `string` atau `null` (`date-time`)
      - `latest_cutoff` (wajib) · `string` atau `null` (`date-time`)
    - `next` (wajib) · `string` atau `null`
    - `records` (wajib) · `array`
      - Isi array · `object`
        - `stream` (wajib) · `string` · nilai `orders`, `returns`
        - `platform` (wajib) · `string`
        - `profile` (wajib) · `string`
        - `revision` (wajib) · `integer`
        - `reference` (wajib) · `string`
        - `order_reference` (wajib) · `string`
        - `status` (wajib) · `string` atau `null`
        - `created_at` (wajib) · `string` atau `null`
        - `updated_at` (wajib) · `string`
        - `case_type` (wajib) · `string` atau `null`
        - `return_delivered_at` (opsional) · `string` atau `null` (`date-time`) · Reverse logistics delivery time for the case parcel
        - `refund_amount` (wajib) · `string` atau `null`
        - `currency` (wajib) · `string` atau `null`
        - `store_id` (opsional) · `string` atau `null` (`uuid`)
        - `store_name` (opsional) · `string` atau `null`
        - `order_items` (opsional) · `array` atau `null`
          - Isi array · [AnalysisOrderItem](#skema-analysisorderitem)
        - `case_items` (opsional) · `array` atau `null`
          - Isi array · [AnalysisCaseItem](#skema-analysiscaseitem)

<a id="skema-analysislistingchecks"></a>

### AnalysisListingChecks

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L3835).

- `object`
  - `next` (wajib) · `string` atau `null`
  - `records` (wajib) · `array`
    - Isi array · `object`
      - `id` (wajib) · `string`
      - `store_id` (wajib) · `string` (`uuid`)
      - `store_name` (wajib) · `string`
      - `product_id` (wajib) · `string` (`uuid`)
      - `product_name` (wajib) · `string`
      - `platform` (wajib) · `string` · nilai `shopee`, `tiktok_shop`, `tokopedia`
      - `listing_reference` (wajib) · `string`
      - `topic` (wajib) · `string` · nilai `size`, `usage`, `composition`
      - `question_count` (wajib) · `integer` · min `2`
      - `recommendation` (wajib) · `string` · nilai `test_title`, `size_in_title`, `review_description`, `attribute_in_description`, `manual_review`
      - `size_label` (wajib) · `string` atau `null`
      - `content_profile` (wajib) · `string` atau `null`
      - `content_revision` (wajib) · `integer` atau `null`
      - `observed_at` (wajib) · `string` atau `null` (`date-time`)
      - `title` (wajib) · `string` atau `null`
      - `description` (wajib) · `string` atau `null`
      - `attributes` (wajib) · `array` atau `null`
        - Isi array · `object`
          - `name` (wajib) · `string`
          - `value` (wajib) · `string`
      - `samples` (wajib) · `array` · item maks `3`
        - Isi array · `object`
          - `reference` (wajib) · `string`
          - `body` (wajib) · `string`
          - `published_at` (wajib) · `string` atau `null` (`date-time`)

<a id="skema-analysiscaseitem"></a>

### AnalysisCaseItem

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L3880).

- `object`
  - `case_line_id` (opsional) · `string` atau `null`
  - `order_line_reference` (opsional) · `string` atau `null`
  - `order_line_id` (opsional) · `string` atau `null`
  - `external_listing_id` (opsional) · `string` atau `null`
  - `provider_variant_id` (opsional) · `string` atau `null`
  - `sku` (opsional) · `string` atau `null`
  - `requested_quantity` (opsional) · `integer` atau `null`
  - `refund_amount` (opsional) · `string` atau `null`
  - `currency` (opsional) · `string` atau `null`
  - `linked` (wajib) · `boolean`
  - `product_id` (opsional) · `string` atau `null` (`uuid`)
  - `product_name` (opsional) · `string` atau `null`
  - `variant_name` (opsional) · `string` atau `null`
  - `listing_revision` (opsional) · `integer` atau `null`

<a id="skema-analysisorderitem"></a>

### AnalysisOrderItem

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L3898).

- `object`
  - `line_id` (opsional) · `string` atau `null`
  - `external_listing_id` (opsional) · `string` atau `null`
  - `provider_variant_id` (opsional) · `string` atau `null`
  - `sku` (opsional) · `string` atau `null`
  - `status` (opsional) · `string` atau `null`
  - `ordered_quantity` (opsional) · `integer` atau `null`
  - `net_quantity` (opsional) · `integer` atau `null` · Zero for a confirmed cancellation, or reconciled fulfilled quantity minus confirmed physical returns through the evidence cutoff.
  - `reconciliation` (opsional) · `object`
    - `fulfilled_quantity` (wajib) · `integer` · min `0`
    - `physical_returned_quantity` (wajib) · `integer` · min `0`
    - `evidence_reference` (wajib) · `string`
    - `as_of` (wajib) · `string` (`date-time`)
    - `source_profile` (wajib) · `string`
    - `source_revision` (wajib) · `integer`
  - `product_id` (opsional) · `string` atau `null` (`uuid`)
  - `product_name` (opsional) · `string` atau `null`
  - `variant_name` (opsional) · `string` atau `null`
  - `listing_revision` (opsional) · `integer` atau `null`

<a id="skema-analysisthreads"></a>

### AnalysisThreads

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L3924).

- `object`
  - `mentions` (wajib) · `integer`
  - `linked` (wajib) · `integer`
  - `total` (wajib) · `integer`
  - `page_size` (wajib) · `integer`
  - `items` (wajib) · `array`
    - Isi array · `object`
      - `platform` (wajib) · `string` · nilai `x`, `tiktok`, `instagram`, `youtube`
      - `thread_reference` (wajib) · `string`
      - `mentions` (wajib) · `integer`

<a id="skema-analysisbenchmarkmetrics"></a>

### AnalysisBenchmarkMetrics

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L3941).

- `object`
  - `mentions` (wajib) · `integer` · min `0`
  - `positive` (wajib) · `integer` · min `0`
  - `negative` (wajib) · `integer` · min `0`
  - `mixed` (wajib) · `integer` · min `0`
  - `unclassified` (wajib) · `integer` · min `0`
  - `coverage` (wajib) · `array`
    - Isi array · `object`
      - `platform` (wajib) · `string`
      - `mentions` (wajib) · `integer` · min `0`
      - `sources` (wajib) · `integer` · min `0`
  - `themes` (wajib) · `array`
    - Isi array · `object`
      - `aspect` (wajib) · `string`
      - `mentions` (wajib) · `integer` · min `0`

<a id="skema-analysisbenchmarkproduct"></a>

### AnalysisBenchmarkProduct

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L3967).

- `object`
  - `product_id` (wajib) · `string` (`uuid`)
  - `name` (wajib) · `string`
  - `brand_name` (wajib) · `string`
  - `category` (wajib) · `string`
  - `revision` (wajib) · `integer` · min `1`
  - `default_peer_id` (opsional) · `string` atau `null` (`uuid`)
  - `default_status` (opsional) · `string` · nilai `active`, `archived`, `not_configured`

<a id="skema-insighttemplate"></a>

### InsightTemplate

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L3978).

- `string` · nilai `product-complaints`, `competitor-comparison`, `variant-opportunities`

<a id="skema-insightrun"></a>

### InsightRun

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L3981).

- `object`
  - `id` (wajib) · `string` (`uuid`)
  - `from_date` (wajib) · `string` (`date`)
  - `through_date` (wajib) · `string` (`date`)
  - `scope` (wajib) · `string` · nilai `market`, `business`, `combined`
  - `timezone` (wajib) · `string`
  - `dataset_mode` (wajib) · `string` · nilai `actual`, `simulated`
  - `model_version` (wajib) · `string`
  - `voice_version` (wajib) · `string` atau `null`
  - `intelligence_version` (wajib) · `string` atau `null`

<a id="skema-insightproduct"></a>

### InsightProduct

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L3994).

- `object`
  - `product_id` (wajib) · `string` (`uuid`)
  - `name` (wajib) · `string`
  - `category` (wajib) · `string` atau `null`
  - `revision` (wajib) · `integer` atau `null`
  - `default_peer_id` (opsional) · `string` atau `null` (`uuid`)

<a id="skema-insightstore"></a>

### InsightStore

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4003).

- `object`
  - `store_id` (wajib) · `string` (`uuid`)
  - `name` (wajib) · `string`
  - `platform` (wajib) · `string`

<a id="skema-insightcontext"></a>

### InsightContext

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4010).

- `object`
  - `run` (wajib) · [InsightRun](#skema-insightrun)
  - `products` (wajib) · `array`
    - Isi array · [InsightProduct](#skema-insightproduct)
  - `competitors` (wajib) · `array`
    - Isi array · [InsightProduct](#skema-insightproduct)
  - `stores` (wajib) · `array`
    - Isi array · [InsightStore](#skema-insightstore)

<a id="skema-insightevidence"></a>

### InsightEvidence

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4024).

- `object`
  - `kind` (wajib) · `string` · nilai `mention`, `review`
  - `product` (opsional) · `string` (`uuid`)
  - `competitor_product` (opsional) · `string` (`uuid`)
  - `benchmark_own` (opsional) · `boolean`
  - `aspect` (opsional) · `string`
  - `store` (opsional) · `string` (`uuid`)
  - `platform` (opsional) · `string`

<a id="skema-insightconfiguration"></a>

### InsightConfiguration

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4035).

- `object`
  - `template` (wajib) · [InsightTemplate](#skema-insighttemplate)
  - `product` (wajib) · `string` (`uuid`)
  - `competitor_product` (opsional) · `string` (`uuid`)
  - `kind` (opsional) · `string` · nilai `mention`, `review`
  - `platform` (opsional) · `string`
  - `store` (opsional) · `string` (`uuid`)

<a id="skema-askinsightfocus"></a>

### AskInsightFocus

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4045).

- `object`
  - `section` (wajib) · `string` · nilai `observation`, `evidence`, `hypothesis`, `test`, `unsupported`
  - `topic` (wajib) · `string` · nilai `all`, `packaging`, `size`, `demand`, `satisfaction`, `own`, `peer`

<a id="skema-askinsightanswer"></a>

### AskInsightAnswer

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4051).

- `object`
  - `report` (wajib) · [InsightReport](#skema-insightreport)
  - `focus` (wajib) · [AskInsightFocus](#skema-askinsightfocus)
  - `provider_status` (wajib) · `string` · nilai `available`, `not_configured`, `unavailable`
  - `provider_model` (opsional) · `string`
  - `prompt_version` (opsional) · `string`

<a id="skema-discoverynoterecipient"></a>

### DiscoveryNoteRecipient

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4060).

- `object`
  - `id` (wajib) · `string` (`uuid`)
  - `name` (wajib) · `string`

<a id="skema-discoverytasknote"></a>

### DiscoveryTaskNote

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4066).

- `object`
  - `id` (wajib) · `string` (`uuid`)
  - `author_id` (wajib) · `string` (`uuid`)
  - `author_name` (wajib) · `string`
  - `body` (wajib) · `string`
  - `created_at` (wajib) · `string` (`date-time`)
  - `mentions` (wajib) · `array`
    - Isi array · [DiscoveryNoteRecipient](#skema-discoverynoterecipient)

<a id="skema-decisionstatus"></a>

### DecisionStatus

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4078).

- `string` · nilai `proposed`, `planned`, `postponed`, `implemented`, `cancelled`

<a id="skema-decisionentry"></a>

### DecisionEntry

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4081).

- `object`
  - `id` (wajib) · `string` (`uuid`)
  - `status` (wajib) · [DecisionStatus](#skema-decisionstatus)
  - `review_on` (wajib) · `string` (`date`)
  - `accessible` (wajib) · `boolean`
  - `title` (wajib) · `string` atau `null`
  - `assignee_name` (wajib) · `string` atau `null`

<a id="skema-decisionproof"></a>

### DecisionProof

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4091).

- Memenuhi semua bentuk
  - Bentuk 1 · [InsightEvidence](#skema-insightevidence)
  - Bentuk 2 · `object`
    - `rule` (opsional) · `string`
    - `exclude_thread` (opsional) · `string`
    - `exclude_platform` (opsional) · `string` · nilai `x`, `tiktok`, `instagram`, `youtube`

<a id="skema-decisionmetric"></a>

### DecisionMetric

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4099).

- `object`
  - `label` (wajib) · `string`
  - `numerator` (wajib) · `integer`
  - `denominator` (wajib) · `integer` atau `null`
  - `evidence` (wajib)
    - Pilih tepat satu bentuk
      - Bentuk 1 · [DecisionProof](#skema-decisionproof)
      - Bentuk 2 · `null`
  - `sample_evidence` (wajib)
    - Pilih tepat satu bentuk
      - Bentuk 1 · [DecisionProof](#skema-decisionproof)
      - Bentuk 2 · `null`

<a id="skema-monitorconfiguration"></a>

### MonitorConfiguration

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4114).

- `object`
  - `name` (wajib) · `string` · panjang min `1` · panjang maks `100`
  - `product_id` (wajib) · `string` (`uuid`)
  - `metric` (wajib) · [MonitorMetric](#skema-monitormetric)
  - `threshold_bps` (wajib) · `integer` · min `1` · maks `10000`
  - `platform` (opsional) · `string` atau `null` · nilai `x`, `tiktok`, `instagram`, `youtube`, `null`
  - `window_days` (wajib) · `integer` · nilai `7`, `28`
  - `timezone` (wajib) · `string`
  - `local_time` (wajib) · `string` · pola `^[0-9]{2}:[0-9]{2}$`
  - `weekday` (opsional) · `integer` atau `null` · min `1` · maks `7`
  - `email_enabled` (opsional) · `boolean`
  - `recipients` (wajib) · `array` · item min `1` · item maks `20` · item unik
    - Isi array · `string` (`uuid`)

<a id="skema-workspacemonitor"></a>

### WorkspaceMonitor

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4134).

- Memenuhi semua bentuk
  - Bentuk 1 · [MonitorConfiguration](#skema-monitorconfiguration)
  - Bentuk 2 · `object`
    - `id` (wajib) · `string` (`uuid`)
    - `status` (wajib) · `string` · nilai `active`, `paused`
    - `revision` (wajib) · `integer`
    - `next_at` (wajib) · `string` atau `null` (`date-time`)
    - `product_name` (wajib) · `string` atau `null`

<a id="skema-monitormetric"></a>

### MonitorMetric

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4145).

- `string` · nilai `mini_demand_share`, `packaging_leak_share`

<a id="skema-monitorreason"></a>

### MonitorReason

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4148).

- `string` · nilai `snapshot_missing`, `snapshot_unavailable`, `source_delayed`, `sample_missing`, `condition_met`, `data_valid`, `permission_changed`, `cancelled`, `quota_exceeded`, `snapshot_range_too_large`

<a id="skema-reminderpage"></a>

### ReminderPage

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4151).

- `object`
  - `items` (wajib) · `array`
    - Isi array
      - Memenuhi semua bentuk
        - Bentuk 1 · `object`
          - `id` (wajib) · `string` (`uuid`)
          - `subject_id` (wajib) · `string` (`uuid`)
          - `read_at` (wajib) · `string` atau `null` (`date-time`)
          - `created_at` (wajib) · `string` (`date-time`)
          - `due_at` (wajib) · `string` (`date-time`)
        - Bentuk 2
          - Pilih tepat satu bentuk
            - Bentuk 1 · `object`
              - `kind` (wajib) · `string` · nilai `sales_task`
              - `details` (wajib) · `object`
                - `product` (wajib) · `string` atau `null`
                - `store` (wajib) · `string`
            - Bentuk 2 · `object`
              - `kind` (wajib) · `string` · nilai `decision_review`
              - `details` (wajib) · `object`
                - `title` (wajib) · `string`
                - `review_on` (wajib) · `string` (`date`)
            - Bentuk 3 · `object`
              - `kind` (wajib) · `string` · nilai `analysis_quota`
              - `details` (wajib) · `object`
                - `month` (wajib) · `string` (`date`)
                - `capacity` (wajib) · `integer` · min `0`
                - `used` (wajib) · `integer` · min `0`
                - `reserved` (wajib) · `integer` · min `0`
                - `exhausted` (wajib) · `boolean`
            - Bentuk 4 · `object`
              - `kind` (wajib) · `string` · nilai `renewal`
              - `details` (wajib) · `object`
                - `ends_at` (wajib) · `string` (`date-time`)
                - `timezone` (wajib) · `string`
  - `next` (wajib) · `string` atau `null`

<a id="skema-monitornotification"></a>

### MonitorNotification

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4212).

- `object`
  - `id` (wajib) · `string` (`uuid`)
  - `status` (wajib) · `string` · nilai `alert`, `sync_status`, `unavailable`
  - `read_at` (wajib) · `string` atau `null` (`date-time`)
  - `created_at` (wajib) · `string` (`date-time`)
  - `name` (opsional) · `string`
  - `metric` (opsional) · [MonitorMetric](#skema-monitormetric)
  - `reason` (opsional) · [MonitorReason](#skema-monitorreason)
  - `numerator` (opsional) · `integer` atau `null`
  - `denominator` (opsional) · `integer` atau `null`
  - `threshold_bps` (opsional) · `integer`
  - `run_id` (opsional) · `string` atau `null` (`uuid`)
  - `product_id` (opsional) · `string` (`uuid`)
  - `platform` (opsional) · `string` atau `null` · nilai `x`, `tiktok`, `instagram`, `youtube`, `null`
  - `timezone` (opsional) · `string` atau `null`

<a id="skema-billingunit"></a>

### BillingUnit

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4230).

- `string` · nilai `brands`, `products`, `stores`, `monitoring_terms`, `social_accounts`, `competitors`, `competitor_products`, `members`, `analysis_runs`

<a id="skema-billingplan"></a>

### BillingPlan

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4233).

- `object`
  - `id` (wajib) · `string` · nilai `starter`, `growth`, `scale`
  - `name` (wajib) · `string`
  - `description` (wajib) · `string`
  - `proposed_limits` (wajib) · `object`
    - Nilai tiap kunci tambahan · `integer` · min `0`

<a id="skema-billingoffer"></a>

### BillingOffer

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4243).

- `object`
  - `id` (wajib) · `string` (`uuid`)
  - `reference` (wajib) · `string`
  - `plan_id` (wajib) · `string` · nilai `starter`, `growth`, `scale`
  - `plan_name` (wajib) · `string`
  - `kind` (wajib) · `string` · nilai `pilot`, `subscription`
  - `starts_at` (wajib) · `string` (`date-time`)
  - `ends_at` (wajib) · `string` (`date-time`)
  - `approved_price_idr` (wajib) · `integer` atau `null` · min `1`
  - `limits` (wajib) · `object`
    - Nilai tiap kunci tambahan · `integer` · min `0`

<a id="skema-billinginvoice"></a>

### BillingInvoice

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4258).

- `object`
  - `id` (wajib) · `string` (`uuid`)
  - `offer_id` (wajib) · `string` (`uuid`)
  - `code` (wajib) · `string`
  - `amount_idr` (wajib) · `integer` · min `1`
  - `status` (wajib) · `string` · nilai `open`, `review`, `paid`
  - `starts_at` (wajib) · `string` (`date-time`)
  - `ends_at` (wajib) · `string` (`date-time`)
  - `checkout_status` (wajib) · `string` atau `null` · nilai `queued`, `creating`, `ready`, `unknown`, `expired`, `paid`, `stopped`, `null`
  - `checkout_url` (wajib) · `string` atau `null` (`uri`)
  - `expires_at` (wajib) · `string` atau `null` (`date-time`)
  - `verified_at` (wajib) · `string` atau `null` (`date-time`)
  - `checked_at` (wajib) · `string` atau `null` (`date-time`)
  - `review_reason` (wajib) · `string` atau `null` · nilai `payment_mismatch`, `payment_timing`, `period_conflict`, `refund_reported`, `multiple_payments`, `null`

<a id="skema-billingperiod"></a>

### BillingPeriod

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4275).

- `object`
  - `offer_id` (wajib) · `string` (`uuid`)
  - `reference` (wajib) · `string`
  - `plan_name` (wajib) · `string`
  - `kind` (wajib) · `string` · nilai `pilot`, `subscription`
  - `starts_at` (wajib) · `string` (`date-time`)
  - `ends_at` (wajib) · `string` (`date-time`)
  - `granted_at` (wajib) · `string` (`date-time`)
  - `status` (wajib) · `string` · nilai `scheduled`, `active`, `expired`

<a id="skema-reportrequest"></a>

### ReportRequest

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4287).

- `object`
  - `id` (wajib) · `string` (`uuid`)
  - `run_id` (wajib) · `string` (`uuid`)
  - `product_id` (opsional) · `string` (`uuid`)
  - `store_id` (opsional) · `string` (`uuid`)

<a id="skema-storecomparisonreport"></a>

### StoreComparisonReport

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4295).

- `object`
  - `run` (wajib) · `object`
    - `id` (wajib) · `string` (`uuid`)
    - `from_date` (wajib) · `string` (`date`)
    - `through_date` (wajib) · `string` (`date`)
    - `timezone` (wajib) · `string`
    - `dataset_mode` (wajib) · `string` · nilai `actual`, `simulated`
    - `scope` (wajib) · `string` · nilai `business`, `combined`
  - `products` (wajib) · `array`
    - Isi array · [ReportOption](#skema-reportoption)
  - `stores` (wajib) · `array`
    - Isi array · [ReportStore](#skema-reportstore)
  - `rows` (wajib) · `array`
    - Isi array
      - Memenuhi semua bentuk
        - Bentuk 1 · [ReportStore](#skema-reportstore)
        - Bentuk 2 · `object`
          - `units` (wajib) · `integer` atau `null`
          - `average_rating` (wajib) · `number` atau `null`
          - `reviews` (wajib) · `integer`
          - `rated_reviews` (wajib) · `integer`
          - `positive` (wajib) · `integer`
          - `neutral` (wajib) · `integer`
          - `negative` (wajib) · `integer`

<a id="skema-reportoption"></a>

### ReportOption

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4330).

- `object`
  - `id` (wajib) · `string` (`uuid`)
  - `name` (wajib) · `string`

<a id="skema-reportstore"></a>

### ReportStore

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4336).

- Memenuhi semua bentuk
  - Bentuk 1 · [ReportOption](#skema-reportoption)
  - Bentuk 2 · `object`
    - `platform` (wajib) · `string`

<a id="skema-decisionevaluationrun"></a>

### DecisionEvaluationRun

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4343).

- `object`
  - `id` (wajib) · `string` (`uuid`)
  - `from_date` (wajib) · `string` (`date`)
  - `through_date` (wajib) · `string` (`date`)
  - `timezone` (wajib) · `string`
  - `scope` (wajib) · `string` · nilai `market`, `business`, `combined`
  - `dataset_mode` (wajib) · `string` · nilai `actual`, `simulated`

<a id="skema-decisionsource"></a>

### DecisionSource

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4353).

- `object`
  - `kind` (wajib) · `string` · nilai `insight`, `opportunity`
  - `id` (wajib) · `string` (`uuid`)
  - `run` (wajib) · [InsightRun](#skema-insightrun)
  - `product` (wajib) · [InsightProduct](#skema-insightproduct)
  - `version` (wajib) · `string`
  - `observation` (wajib) · `string`
  - `suggestion` (wajib) · `string`
  - `store_id` (opsional) · `string` (`uuid`)
  - `metrics` (wajib) · `array`
    - Isi array · [DecisionMetric](#skema-decisionmetric)

<a id="skema-decisionlisting"></a>

### DecisionListing

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4368).

- `object`
  - `id` (wajib) · `string` (`uuid`)
  - `sku` (wajib) · `string`
  - `store` (wajib) · `string`
  - `revision` (wajib) · `integer`

<a id="skema-decisionexecution"></a>

### DecisionExecution

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4376).

- `object`
  - `listing` (wajib) · [DecisionListing](#skema-decisionlisting)
  - `effective_at` (wajib) · `string` (`date-time`)
  - `first_full_date` (wajib) · `string` (`date`)
  - `reference` (wajib) · `string`

<a id="skema-workspacedecision"></a>

### WorkspaceDecision

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4384).

- `object`
  - `id` (wajib) · `string` (`uuid`)
  - `status` (wajib) · [DecisionStatus](#skema-decisionstatus)
  - `revision` (wajib) · `integer` · min `1`
  - `assignee_id` (wajib) · `string` (`uuid`)
  - `assignee_name` (wajib) · `string`
  - `assignee_active` (wajib) · `boolean`
  - `title` (wajib) · `string`
  - `review_on` (wajib) · `string` (`date`)
  - `source_kind` (wajib) · `string` · nilai `insight`, `opportunity`
  - `source_id` (wajib) · `string` (`uuid`)
  - `baseline` (wajib) · `object`
    - `run` (wajib) · [InsightRun](#skema-insightrun)
    - `product` (wajib) · [InsightProduct](#skema-insightproduct)
    - `version` (wajib) · `string`
    - `observation` (wajib) · `string`
    - `suggestion` (wajib) · `string`
    - `metric` (wajib) · [DecisionMetric](#skema-decisionmetric)
  - `execution` (wajib)
    - Pilih tepat satu bentuk
      - Bentuk 1 · [DecisionExecution](#skema-decisionexecution)
      - Bentuk 2 · `null`
  - `listings` (wajib) · `array`
    - Isi array · [DecisionListing](#skema-decisionlisting)
  - `history` (wajib) · `array`
    - Isi array · `object`
      - `revision` (wajib) · `integer`
      - `actor` (wajib) · `string`
      - `action` (wajib) · `string` · nilai `propose`, `approve`, `reassign`, `postpone`, `resume`, `cancel`, `implement`, `correct`
      - `created_at` (wajib) · `string` (`date-time`)
      - `details` (wajib) · `object`
        - `reason` (opsional) · `string`
        - `review_on` (opsional) · `string` (`date`)
        - `execution` (opsional) · [DecisionExecution](#skema-decisionexecution)
        - `previous_execution` (opsional) · [DecisionExecution](#skema-decisionexecution)

<a id="skema-discoveryfirstresponse"></a>

### DiscoveryFirstResponse

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4432).

- `object`
  - `reference` (wajib) · `string`
  - `origin` (wajib) · `string` · nilai `manual_unverified`, `manual_verified`, `provider_verified`
  - `question_at` (wajib) · `string` atau `null` (`date-time`)
  - `answered_at` (wajib) · `string` atau `null` (`date-time`)
  - `recorded_at` (wajib) · `string` (`date-time`)
  - `verified_at` (wajib) · `string` atau `null` (`date-time`)
  - `actor_id` (wajib) · `string` atau `null` (`uuid`)
  - `verified_by` (wajib) · `string` atau `null` (`uuid`)
  - `provider_account` (opsional) · `string`
  - `source_url` (opsional) · `string` atau `null` (`uri`)
  - `minutes` (wajib) · `number` atau `null`
  - `answered_within_24h` (wajib) · `boolean` atau `null`

<a id="skema-discoveryresponsemetrics"></a>

### DiscoveryResponseMetrics

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4448).

- `object`
  - `linked_tasks` (wajib) · `integer`
  - `verified_responses` (wajib) · `integer`
  - `provider_verified_responses` (wajib) · `integer`
  - `manual_verified_responses` (wajib) · `integer`
  - `unverified_responses` (wajib) · `integer`
  - `unknown_question_time` (wajib) · `integer`
  - `median_verified_minutes` (wajib) · `number` atau `null`
  - `due_24h` (wajib) · `integer`
  - `unanswered_24h` (wajib) · `integer`

<a id="skema-salestasksummary"></a>

### SalesTaskSummary

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4461).

- `object`
  - `id` (wajib) · `string` (`uuid`)
  - `store_id` (wajib) · `string` (`uuid`)
  - `store_name` (wajib) · `string`
  - `status` (wajib) · `string` · nilai `assigned`, `closed`
  - `revision` (wajib) · `integer` · min `1`
  - `updated_at` (wajib) · `string` (`date-time`)
  - `platform` (wajib) · `string` atau `null`
  - `happened_on` (wajib) · `string` atau `null` (`date`)
  - `product_name` (wajib) · `string` atau `null`

<a id="skema-salestaskdetail"></a>

### SalesTaskDetail

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4474).

- Memenuhi semua bentuk
  - Bentuk 1 · [SalesTaskSummary](#skema-salestasksummary)
  - Bentuk 2 · `object`
    - `published_at` (wajib) · `string` atau `null` (`date-time`)
    - `first_response` (wajib)
      - Pilih tepat satu bentuk
        - Bentuk 1 · [DiscoveryFirstResponse](#skema-discoveryfirstresponse)
        - Bentuk 2 · `null`
    - `body` (wajib) · `string` atau `null`
    - `source_url` (wajib) · `string` atau `null`
    - `candidates` (wajib) · `array`
      - Isi array · `object`
        - `sku` (wajib) · `string`
        - `variant_name` (wajib) · `string`

<a id="skema-discoveryassignment"></a>

### DiscoveryAssignment

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4495).

- `object`
  - `id` (wajib) · `string` (`uuid`)
  - `store_id` (wajib) · `string` (`uuid`)
  - `store_name` (wajib) · `string` atau `null`
  - `assignee_id` (wajib) · `string` (`uuid`)
  - `assignee_name` (wajib) · `string` atau `null`
  - `status` (wajib) · `string` · nilai `assigned`, `needs_reassignment`, `closed`
  - `revision` (wajib) · `integer` · min `1`

<a id="skema-discoveryindex"></a>

### DiscoveryIndex

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4506).

- `object`
  - `configured` (wajib) · `boolean`
  - `pgvector` (wajib) · `boolean`
  - `compatible` (wajib) · `boolean`
  - `job` (wajib) · `object` atau `null`
    - `model` (wajib) · `string`
    - `version` (wajib) · `string`
    - `dimensions` (wajib) · `integer`
    - `status` (wajib) · `string` · nilai `queued`, `running`, `completed`, `failed`
    - `candidates` (wajib) · `integer`
    - `eligible` (wajib) · `integer`
    - `processed` (wajib) · `integer`
    - `execution` (wajib) · `integer`
    - `failure_code` (wajib) · `string` atau `null`
    - `created_at` (wajib) · `string` (`date-time`)
    - `finished_at` (wajib) · `string` atau `null` (`date-time`)

<a id="skema-discoveryresults"></a>

### DiscoveryResults

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4528).

- `object`
  - `workspace_id` (wajib) · `string` (`uuid`)
  - `filters` (wajib) · `object`
    - `terms` (wajib) · `string`
    - `exclude` (wajib) · `string`
    - `from` (wajib) · `string`
    - `through` (wajib) · `string`
    - `platform` (wajib) · `string` · nilai `""`, `x`, `tiktok`, `instagram`, `youtube`
    - `intent` (wajib) · `string` · nilai `""`, `service`, `purchase`, `consideration`, `promotion`, `inactive`
    - `assignment_status` (wajib) · `string` · nilai `""`, `unassigned`, `assigned`, `needs_reassignment`, `closed`
    - `include_inactive` (wajib) · `boolean`
    - `matching` (wajib) · `string` · nilai `keyword`, `alias`, `hybrid`
  - `method` (wajib) · `string`
  - `semantic_status` (wajib) · `string` · nilai `not_requested`, `available`, `index_unavailable`, `provider_unavailable`
  - `page` (wajib) · `integer`
  - `result` (wajib) · `object`
    - `run` (wajib) · `object`
      - `id` (wajib) · `string` (`uuid`)
      - `timezone` (wajib) · `string`
      - `from_date` (wajib) · `string` (`date`)
      - `through_date` (wajib) · `string` (`date`)
      - `dataset_mode` (wajib) · `string` · nilai `actual`, `simulated`
      - `scope` (wajib) · `string` · nilai `market`, `combined`
    - `total` (wajib) · `integer`
    - `records` (wajib) · `array`
      - Isi array · `object`
        - `id` (wajib) · `integer`
        - `platform` (wajib) · `string`
        - `reference` (wajib) · `string`
        - `happened_on` (wajib) · `string` (`date`)
        - `published_at` (wajib) · `string` atau `null` (`date-time`)
        - `source_url` (wajib) · `string` atau `null`
        - `content_type` (wajib) · `string` atau `null`
        - `thread_reference` (wajib) · `string` atau `null`
        - `product_id` (wajib) · `string` atau `null` (`uuid`)
        - `product_name` (wajib) · `string` atau `null`
        - `body` (wajib) · `string`
        - `quote_match` (wajib) · `boolean`
        - `matched_by` (wajib) · `string` · nilai `lexical`, `semantic`, `both`
        - `similarity` (wajib) · `number` atau `null`
        - `intent` (wajib) · `string` · nilai `service`, `purchase`, `consideration`, `promotion`, `inactive`
        - `cue` (wajib) · `string` atau `null`
        - `review_reason` (wajib) · `string` atau `null`
        - `intent_revision` (wajib) · `integer` · min `0`
        - `evidence_store_id` (wajib) · `string` atau `null` (`uuid`)
        - `assignment` (wajib)
          - Pilih tepat satu bentuk
            - Bentuk 1 · [DiscoveryAssignment](#skema-discoveryassignment)
            - Bentuk 2 · `null`
        - `first_response` (wajib)
          - Pilih tepat satu bentuk
            - Bentuk 1 · [DiscoveryFirstResponse](#skema-discoveryfirstresponse)
            - Bentuk 2 · `null`
        - `manual_response` (wajib)
          - Pilih tepat satu bentuk
            - Bentuk 1 · [DiscoveryFirstResponse](#skema-discoveryfirstresponse)
            - Bentuk 2 · `null`
        - `candidates` (wajib) · `array`
          - Isi array · `object`
            - `sku` (wajib) · `string`
            - `store_name` (wajib) · `string`
            - `variant_name` (wajib) · `string`

<a id="skema-analysisclassification"></a>

### AnalysisClassification

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4610).

- `object`
  - `enabled` (wajib) · `boolean`
  - `job` (wajib) · `object` atau `null`
    - `model` (wajib) · `string`
    - `prompt_version` (wajib) · `string`
    - `taxonomy_version` (wajib) · `string`
    - `configuration` (wajib) · `object`
      - Kunci tambahan diperbolehkan oleh skema.
    - `status` (wajib) · `string` · nilai `queued`, `running`, `completed`, `failed`
    - `candidates` (wajib) · `integer` · min `0`
    - `eligible` (wajib) · `integer` · min `0`
    - `processed` (wajib) · `integer` · min `0`
    - `execution` (wajib) · `integer` · min `1`
    - `failure_code` (wajib) · `string` atau `null`
    - `created_at` (wajib) · `string` (`date-time`)
    - `finished_at` (wajib) · `string` atau `null` (`date-time`)
  - `counts` (wajib) · `array`
    - Isi array · `object`
      - `dimension` (wajib) · `string` · nilai `sentiment`, `topic`, `aspect`, `need`
      - `label` (wajib) · `string`
      - `records` (wajib) · `integer` · min `1`

<a id="skema-analysismodellabels"></a>

### AnalysisModelLabels

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4640).

- `object`
  - `sentiment` (wajib) · `string` · nilai `positive`, `negative`, `neutral`, `unclassified`
  - `topics` (wajib) · `array`
    - Isi array · `string`
  - `aspects` (wajib) · `array`
    - Isi array · `string`
  - `needs` (wajib) · `array`
    - Isi array · `string`

<a id="skema-insightreport"></a>

### InsightReport

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4654).

- `object`
  - `version` (wajib) · `string`
  - `status` (wajib) · `string` · nilai `ready`, `insufficient_data`
  - `run` (wajib) · [InsightRun](#skema-insightrun)
  - `configuration` (wajib) · [InsightConfiguration](#skema-insightconfiguration)
  - `product` (wajib) · [InsightProduct](#skema-insightproduct)
  - `competitor` (wajib)
    - Pilih tepat satu bentuk
      - Bentuk 1 · [InsightProduct](#skema-insightproduct)
      - Bentuk 2 · `null`
  - `store` (wajib)
    - Pilih tepat satu bentuk
      - Bentuk 1 · [InsightStore](#skema-insightstore)
      - Bentuk 2 · `null`
  - `observation` (wajib) · `string`
  - `hypothesis` (opsional) · `string`
  - `suggested_test` (opsional) · `string`
  - `indicator` (opsional) · `string`
  - `metrics` (wajib) · `array`
    - Isi array · `object`
      - `label` (wajib) · `string`
      - `numerator` (wajib) · `integer` · min `0`
      - `denominator` (wajib) · `integer` atau `null` · min `0`
      - `evidence` (wajib)
        - Pilih tepat satu bentuk
          - Bentuk 1 · [InsightEvidence](#skema-insightevidence)
          - Bentuk 2 · `null`
      - `sample_evidence` (wajib)
        - Pilih tepat satu bentuk
          - Bentuk 1 · [InsightEvidence](#skema-insightevidence)
          - Bentuk 2 · `null`

<a id="skema-savedinsight"></a>

### SavedInsight

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4692).

- `object`
  - `id` (wajib) · `string` (`uuid`)
  - `created_at` (wajib) · `string` (`date-time`)
  - `report` (wajib) · [InsightReport](#skema-insightreport)

<a id="skema-analysispurchasecohorts"></a>

### AnalysisPurchaseCohorts

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4699).

- `object`
  - `run` (wajib) · `object`
    - `id` (wajib) · `string` (`uuid`)
    - `from_date` (wajib) · `string` (`date`)
    - `through_date` (wajib) · `string` (`date`)
    - `timezone` (wajib) · `string`
    - `scope` (wajib) · `string` · nilai `business`, `combined`
  - `ready` (wajib) · `boolean`
  - `cohorts` (wajib) · `array`
    - Isi array · `object`
      - `store_id` (wajib) · `string` (`uuid`)
      - `store_name` (wajib) · `string`
      - `platform` (wajib) · `string`
      - `order_profile` (wajib) · `string`
      - `eligible_orders` (wajib) · `integer` · min `0`
      - `linked_orders` (wajib) · `integer` · min `0`
      - `customers` (wajib) · `integer` · min `0`
      - `single_order_customers` (wajib) · `integer` · min `0`
      - `repeat_customers` (wajib) · `integer` · min `0`
      - `repeat_orders` (wajib) · `integer` · min `0`
  - `orders` (wajib) · `array`
    - Isi array · `object`
      - `id` (wajib) · `integer`
      - `order_reference` (wajib) · `string`
      - `order_revision` (wajib) · `integer`
      - `ordered_at` (wajib) · `string` (`date-time`)
      - `customer_group` (wajib) · `integer` · Ordinal local to the selected run
  - `next` (wajib) · `string` atau `null`

<a id="skema-analysisopportunitypriority"></a>

### AnalysisOpportunityPriority

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4741).

- `object`
  - `id` (wajib) · `string` (`uuid`)
  - `product_id` (wajib) · `string` (`uuid`)
  - `product_name` (wajib) · `string`
  - `amount_ml` (wajib) · `string`
  - `filters` (wajib) · `object`
    - Nilai tiap kunci tambahan · `string`
  - `effort` (wajib) · tipe tidak dirinci · nilai `low`, `medium`, `high`, `null`
  - `effort_reason` (wajib) · `string` atau `null`
  - `monitored` (wajib) · `boolean`
  - `monitor_reason` (wajib) · `string` atau `null`
  - `override_reason` (wajib) · `string` atau `null`
  - `sample_count` (wajib) · `integer` · min `0`
  - `demand_count` (wajib) · `integer` · min `0`
  - `independent_sources` (wajib) · `integer` · min `0`
  - `latest_evidence_at` (wajib) · `string` atau `null` (`date-time`)
  - `concentrated` (wajib) · `boolean`
  - `status` (wajib) · `string` · nilai `not-connected`, `partial-import`, `ambiguous-pair`, `sku-matched`, `complete-no-match`
  - `bucket` (wajib) · `string` · nilai `ready`, `monitor`

<a id="skema-analysisopportunity"></a>

### AnalysisOpportunity

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4762).

- `object`
  - `version` (wajib) · `string` atau `null`
  - `status` (wajib) · tipe tidak dirinci · nilai `not-connected`, `partial-import`, `ambiguous-pair`, `sku-matched`, `complete-no-match`, `null`
  - `can_confirm` (wajib) · `boolean`
  - `unverified_listings` (wajib) · `boolean`
  - `stores` (wajib) · `array`
    - Isi array · `object`
      - `store_id` (wajib) · `string` (`uuid`)
      - `store_name` (wajib) · `string`
      - `platform` (wajib) · `string`
      - `status` (wajib) · `string` · nilai `manual`, `ready`, `failed`, `pending`, `unavailable`
      - `synced_at` (wajib) · `string` atau `null` (`date-time`)
  - `listings` (wajib) · `array`
    - Isi array · `object`
      - `listing_id` (wajib) · `string` (`uuid`)
      - `sku` (wajib) · `string`
      - `listing_revision` (wajib) · `integer`
      - `variant_name` (wajib) · `string`
      - `variant_revision` (wajib) · `integer`
      - `listing_reference` (wajib) · `string` atau `null`
      - `packaging` (wajib)
        - Pilih tepat satu bentuk
          - Bentuk 1 · [VariantPackaging](#skema-variantpackaging)
          - Bentuk 2 · `null`
      - `source_revision` (wajib) · `integer` atau `null`
      - `store_name` (wajib) · `string`
      - `platform` (wajib) · `string`
      - `match` (wajib) · `string` · nilai `exact`, `check`
  - `events` (wajib) · `array`
    - Isi array · `object`
      - `id` (wajib) · `string` (`uuid`)
      - `action` (wajib) · `string` · nilai `confirm_catalog`, `monitor`, `resume_review`, `save_candidate`, `prioritize`, `restore_priority`
      - `reason` (wajib) · `string`
      - `effort` (opsional) · tipe tidak dirinci · nilai `low`, `medium`, `high`, `null`
      - `created_at` (wajib) · `string` (`date-time`)
  - `monitor_list` (wajib) · `array`
    - Isi array · `object`
      - `id` (wajib) · `string` (`uuid`)
      - `product_id` (wajib) · `string` (`uuid`)
      - `product_name` (wajib) · `string`
      - `amount_ml` (wajib) · `string`
      - `filters` (wajib) · `object`
        - Nilai tiap kunci tambahan · `string`
      - `reason` (wajib) · `string`
      - `created_at` (wajib) · `string` (`date-time`)

<a id="skema-analysisneeds"></a>

### AnalysisNeeds

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4826).

- `object`
  - `run` (wajib) · `object`
    - `id` (wajib) · `string` (`uuid`)
    - `from_date` (wajib) · `string` (`date`)
    - `through_date` (wajib) · `string` (`date`)
    - `timezone` (wajib) · `string`
    - `dataset_mode` (wajib) · `string` · nilai `actual`, `simulated`
    - `scope` (wajib) · `string` · nilai `market`, `combined`
  - `rule_version` (wajib) · `string` atau `null`
  - `catalog_connected` (wajib) · `boolean` atau `null`
  - `product_options` (wajib) · `array`
    - Isi array · `object`
      - `product_id` (wajib) · `string` (`uuid`)
      - `name` (wajib) · `string`
      - `category` (wajib) · `string`
  - `rules` (wajib) · `array`
    - Isi array · `object`
      - `id` (wajib) · `string` (`uuid`)
      - `term` (wajib) · `string`
      - `platform` (wajib) · `string`
  - `segments` (wajib) · `array`
    - Isi array · `object`
      - `id` (wajib) · `string` · nilai `need-trial`, `need-travel`, `need-budget`, `need-gift`
      - `count` (wajib) · `integer` · min `0`
      - `quote` (wajib) · `string` atau `null`
  - `mentions` (wajib) · `object`
    - `total` (wajib) · `integer` · min `0`
    - `labeled` (wajib) · `integer` · min `0`
    - `overlap` (wajib) · `integer` · min `0`
    - `mini` (wajib) · `integer` · min `0`
  - `reviews` (wajib) · `object` atau `null`
    - `total` (wajib) · `integer` · min `0`
    - `classified` (wajib) · `integer` · min `0`
    - `positive` (wajib) · `integer` · min `0`
    - `negative` (wajib) · `integer` · min `0`
    - `neutral` (wajib) · `integer` · min `0`
    - `conflicting` (wajib) · `integer` · min `0`
  - `coverage` (wajib) · `array`
    - Isi array · `object`
      - `kind` (wajib) · `string` · nilai `mention`, `review`
      - `platform` (wajib) · `string`
      - `total` (wajib) · `integer` · min `0`

<a id="skema-benchmarklistingobservation"></a>

### BenchmarkListingObservation

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4896).

- `object`
  - `marketplace` (wajib) · `string` · nilai `shopee`, `tiktok_shop`, `tokopedia`
  - `variant` (wajib) · `string` · panjang maks `100`
  - `source_reference` (opsional) · `string` · panjang maks `1000` · Required when no source URL is supplied
  - `source_url` (opsional) · `string` (`uri`) · panjang maks `1000`
  - `observed_at` (wajib) · `string` (`date-time`)
  - `packaging` (wajib)
    - Pilih tepat satu bentuk
      - Bentuk 1 · [VariantPackaging](#skema-variantpackaging)
      - Bentuk 2 · `null`
  - `normal_price` (opsional) · `string` · Observed regular pack price in IDR
  - `promo_price` (opsional) · `string` · Observed promotional pack price in IDR
  - `rating` (opsional) · `number` · min `0` · maks `5`

<a id="skema-analysisbenchmarklisting"></a>

### AnalysisBenchmarkListing

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4912).

- Memenuhi semua bentuk
  - Bentuk 1 · [BenchmarkListingObservation](#skema-benchmarklistingobservation)
  - Bentuk 2 · `object`
    - `id` (wajib) · `string` (`uuid`)
    - `observed_date` (wajib) · `string` (`date`)
    - `source_reference` (wajib) · `string`

<a id="skema-analysisbenchmark"></a>

### AnalysisBenchmark

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4921).

- `object`
  - `run` (wajib) · `object`
    - `id` (wajib) · `string` (`uuid`)
    - `from_date` (wajib) · `string` (`date`)
    - `through_date` (wajib) · `string` (`date`)
    - `timezone` (wajib) · `string`
    - `scope` (wajib) · `string` · nilai `market`, `combined`
    - `dataset_mode` (wajib) · `string` · nilai `actual`, `simulated`
  - `own` (wajib)
    - Pilih tepat satu bentuk
      - Bentuk 1 · [AnalysisBenchmarkProduct](#skema-analysisbenchmarkproduct)
      - Bentuk 2 · `null`
  - `peer` (wajib)
    - Pilih tepat satu bentuk
      - Bentuk 1 · [AnalysisBenchmarkProduct](#skema-analysisbenchmarkproduct)
      - Bentuk 2 · `null`
  - `peer_options` (wajib) · `array`
    - Isi array · `object`
      - `id` (wajib) · `string` (`uuid`)
      - `name` (wajib) · `string`
      - `brand_name` (wajib) · `string`
      - `category` (wajib) · `string`
      - `revision` (wajib) · `integer` · min `1`
  - `own_metrics` (wajib)
    - Pilih tepat satu bentuk
      - Bentuk 1 · [AnalysisBenchmarkMetrics](#skema-analysisbenchmarkmetrics)
      - Bentuk 2 · `null`
  - `peer_metrics` (wajib)
    - Pilih tepat satu bentuk
      - Bentuk 1 · [AnalysisBenchmarkMetrics](#skema-analysisbenchmarkmetrics)
      - Bentuk 2 · `null`
  - `own_listings` (wajib) · `array`
    - Isi array · [AnalysisBenchmarkListing](#skema-analysisbenchmarklisting)
  - `peer_listings` (wajib) · `array`
    - Isi array · [AnalysisBenchmarkListing](#skema-analysisbenchmarklisting)
  - `own_sources` (wajib) · `integer` · min `0`
  - `peer_sources` (wajib) · `integer` · min `0`
  - `shared_sources` (wajib) · `integer` · min `0`
  - `category_match` (wajib) · `boolean`
  - `comparable` (wajib) · `boolean`

<a id="skema-analysistrendsample"></a>

### AnalysisTrendSample

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4973).

- `object`
  - `mentions` (wajib) · `integer` · min `0`
  - `topic_mentions` (wajib) · `integer` · min `0`
  - `linked_mentions` (wajib) · `integer` · min `0`
  - `linked_topic_mentions` (wajib) · `integer` · min `0`
  - `campaign_mentions` (wajib) · `integer` · min `0`
  - `sources` (wajib) · `integer` · min `0`

<a id="skema-analysistrendcomparison"></a>

### AnalysisTrendComparison

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4983).

- `object`
  - `previous` (wajib) · [AnalysisTrendSample](#skema-analysistrendsample)
  - `current` (wajib) · [AnalysisTrendSample](#skema-analysistrendsample)
  - `shared_sources` (wajib) · `integer` · min `0`
  - `comparable` (wajib) · `boolean`

<a id="skema-analysistrends"></a>

### AnalysisTrends

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L4991).

- `object`
  - `run` (wajib) · `object`
    - `id` (wajib) · `string` (`uuid`)
    - `from_date` (wajib) · `string` (`date`)
    - `through_date` (wajib) · `string` (`date`)
    - `timezone` (wajib) · `string`
    - `scope` (wajib) · `string` · nilai `market`, `combined`
    - `dataset_mode` (wajib) · `string` · nilai `actual`, `simulated`
  - `previous_from` (wajib) · `string` (`date`)
  - `previous_through` (wajib) · `string` (`date`)
  - `rules` (wajib) · `array`
    - Isi array · `object`
      - `id` (wajib) · `string` (`uuid`)
      - `term` (wajib) · `string`
      - `platform` (wajib) · `string`
  - `observed` (wajib) · [AnalysisTrendComparison](#skema-analysistrendcomparison)
  - `dominant_thread` (wajib) · `object` atau `null`
    - `platform` (wajib) · `string` · nilai `x`, `tiktok`, `instagram`, `youtube`
    - `thread_reference` (wajib) · `string`
    - `mentions` (wajib) · `integer` · min `1`
    - `topic_mentions` (wajib) · `integer` · min `1`
  - `without_dominant` (wajib)
    - Pilih tepat satu bentuk
      - Bentuk 1 · [AnalysisTrendComparison](#skema-analysistrendcomparison)
      - Bentuk 2 · `null`

<a id="skema-analysiscontributions"></a>

### AnalysisContributions

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5029).

- `object`
  - `mentions` (wajib) · `integer`
  - `linked` (wajib) · `integer`
  - `total` (wajib) · `integer`
  - `page_size` (wajib) · `integer`
  - `items` (wajib) · `array`
    - Isi array · `object`
      - `platform` (wajib) · `string` · nilai `x`, `tiktok`, `instagram`, `youtube`
      - `source` (wajib) · `string`
      - `reference` (wajib) · `string`
      - `mentions` (wajib) · `integer`

<a id="skema-analysisevidencepage"></a>

### AnalysisEvidencePage

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5047).

- `object`
  - `total` (wajib) · `integer`
  - `next` (wajib) · `integer` atau `null`
  - `threads` (opsional) · Thread contributions in the filtered mention sample before selecting a single thread
    - Pilih tepat satu bentuk
      - Bentuk 1 · [AnalysisThreads](#skema-analysisthreads)
      - Bentuk 2 · `null`
  - `contributions` (opsional) · Creator or campaign contributions before selecting a single group
    - Pilih tepat satu bentuk
      - Bentuk 1 · [AnalysisContributions](#skema-analysiscontributions)
      - Bentuk 2 · `null`
  - `rating_distribution` (wajib) · `object` · Review counts by star rating within the filtered scope
    - Nilai tiap kunci tambahan · `integer`
  - `run` (wajib) · `object`
    - `id` (wajib) · `string`
    - `from_date` (wajib) · `string`
    - `through_date` (wajib) · `string`
    - `timezone` (wajib) · `string`
    - `dataset_mode` (wajib) · `string` · nilai `actual`, `simulated`
    - `model_version` (wajib) · `string`
    - `completed_at` (wajib) · `string` atau `null`
    - `scope` (wajib) · `string` · nilai `business`, `market`, `combined`
  - `records` (wajib) · `array`
    - Isi array · `object`
      - `id` (wajib) · `integer`
      - `kind` (wajib) · `string` · nilai `sale`, `review`, `mention`
      - `platform` (wajib) · `string`
      - `reference` (wajib) · `string`
      - `happened_on` (wajib) · `string`
      - `source_revision` (wajib) · `integer`
      - `product_name` (opsional) · `string` atau `null`
      - `store_name` (opsional) · `string` atau `null`
      - `sku` (opsional) · `string` atau `null`
      - `listing_revision` (opsional) · `integer` atau `null`
      - `units` (opsional) · `integer` atau `null`
      - `rating` (opsional) · `integer` atau `null`
      - `body` (opsional) · `string` atau `null`
      - `source_url` (opsional) · `string` atau `null`
      - `variant_name` (opsional) · `string` atau `null`
      - `published_at` (opsional) · `string` atau `null`
      - `source_account` (opsional) · `string` atau `null`
      - `public_profile` (opsional) · `object` atau `null` · Public author profile observed at capture, subject to continued source access
        - `display_name` (wajib) · `string` atau `null`
        - `username` (wajib) · `string` atau `null`
        - `observed_at` (wajib) · `string` (`date-time`)
        - `source_revision` (wajib) · `integer`
      - `content_type` (opsional) · `string` atau `null` · nilai `post`, `comment`, `reply`, `null`
      - `parent_reference` (opsional) · `string` atau `null`
      - `source_listing_reference` (opsional) · `string` atau `null`
      - `source_variant_reference` (opsional) · `string` atau `null`
      - `reviewer_visibility` (opsional) · `string` atau `null` · nilai `anonymous`, `masked`, `public`, `null`
      - `thread_reference` (opsional) · `string` atau `null`
      - `creator_reference` (opsional) · `string` atau `null`
      - `campaign_reference` (opsional) · `string` atau `null`
      - `attribution_source` (opsional) · `string` atau `null`
      - `model_labels` (opsional)
        - Pilih tepat satu bentuk
          - Bentuk 1 · [AnalysisModelLabels](#skema-analysismodellabels)
          - Bentuk 2 · `null`
      - `voice_aspects` (opsional) · `array` atau `null`
        - Isi array · `string`
      - `social_metrics` (opsional) · `object` atau `null` · Counts supplied by the source, with absent metrics omitted
        - `likes` (opsional) · `integer` · min `0`
        - `comments` (opsional) · `integer` · min `0`
        - `shares` (opsional) · `integer` · min `0`
        - `views` (opsional) · `integer` · min `0`
        - `followers` (opsional) · `integer` · min `0` · Followers or subscribers reported by the source or the public profile
      - `matched_rules` (opsional) · `array` atau `null`
        - Isi array · `object`
          - `id` (wajib) · `string`
          - `revision` (wajib) · `integer`
          - `term` (opsional) · `string`

<a id="skema-socialreferencefields"></a>

### SocialReferenceFields

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5145).

- `object`
  - `platform` (wajib) · `string` · nilai `x`, `tiktok`
  - `url` (wajib) · `string` (`uri`)
  - `note` (wajib) · `string` · panjang min `1` · panjang maks `2000`

<a id="skema-socialreference"></a>

### SocialReference

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5152).

- Memenuhi semua bentuk
  - Bentuk 1 · [SocialReferenceFields](#skema-socialreferencefields)
  - Bentuk 2 · `object`
    - `id` (wajib) · `string` (`uuid`)

<a id="skema-sourceplatform"></a>

### SourcePlatform

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5159).

- `string` · nilai `shopee`, `tiktok_shop`, `tokopedia`, `tiktok`, `instagram`, `x`, `youtube`

<a id="skema-sourceconnection"></a>

### SourceConnection

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5162).

- `object`
  - `profile` (wajib) · `string`
  - `order_evidence` (opsional) · `boolean`
  - `review_preview` (opsional) · `boolean`
  - `platform` (wajib) · [SourcePlatform](#skema-sourceplatform)
  - `status` (wajib) · `string` · nilai `connected`, `queued`, `ready`, `failed`, `disconnected`, `configuration_required`
  - `configured` (wajib) · `boolean`
  - `active` (wajib) · `boolean`
  - `streams` (wajib) · `array` · Provisioned streams for this account
    - Isi array · `string`
  - `interval_minutes` (wajib) · `integer` · min `0` · maks `10080`
  - `synced_at` (wajib) · `string` atau `null` (`date-time`)
  - `error_code` (wajib) · `string` atau `null`
  - `coverage` (opsional) · `array` · Published records per configured stream after a successful cycle in the active generation
    - Isi array · `object`
      - `stream` (wajib) · `string`
      - `record_count` (wajib) · `integer` (`int64`) · min `0`
      - `oldest_source_update` (wajib) · `string` atau `null` (`date-time`)
      - `latest_source_update` (wajib) · `string` atau `null` (`date-time`)

<a id="skema-sourcereviewpreview"></a>

### SourceReviewPreview

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5192).

- `object`
  - `id` (wajib) · `string`
  - `listing_id` (wajib) · `string`
  - `published_at` (wajib) · `string` (`date-time`)
  - `hidden` (wajib) · `boolean`
  - `rating` (wajib) · `integer` atau `null` · min `1` · maks `5`
  - `text` (opsional) · `string`

<a id="skema-marketplaceorderevidence"></a>

### MarketplaceOrderEvidence

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5202).

- `object`
  - `order_id` (wajib) · `string`
  - `status` (wajib) · `string`
  - `order_updated_at` (wajib) · `string` (`date-time`)
  - `order_revision` (wajib) · `integer` (`int64`)
  - `returns_synced_at` (wajib) · `string` atau `null` (`date-time`)
  - `returns_truncated` (wajib) · `boolean`
  - `items` (wajib) · `array`
    - Isi array · `object`
      - `line_id` (opsional) · `string`
      - `product_id` (wajib) · `string`
      - `variant_id` (opsional) · `string`
      - `sku` (opsional) · `string`
      - `status` (opsional) · `string`
      - `ordered_quantity` (wajib) · `integer` · min `1`
      - `gift` (opsional) · `boolean`
      - `net_quantity` (wajib) · `integer` atau `null` · Zero for confirmed cancellation. Null while net sales cannot be verified.
  - `returns` (wajib) · `array` · item maks `100`
    - Isi array · `object`
      - `id` (wajib) · `string`
      - `status` (wajib) · `string`
      - `type` (opsional) · `string`
      - `previous_id` (opsional) · `string`
      - `next_id` (opsional) · `string`
      - `refund_amount` (opsional) · `string` · The amount attached to the case. Its status determines whether a refund was issued.
      - `currency` (opsional) · `string`
      - `items` (wajib) · `array`
        - Isi array · `object`
          - `order_line_id` (opsional) · `string`
          - `product_id` (opsional) · `string`
          - `variant_id` (opsional) · `string`
          - `sku` (opsional) · `string`
          - `requested_quantity` (opsional) · `integer`

<a id="skema-salesskucorrectionhistory"></a>

### SalesSKUCorrectionHistory

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5254).

- `object`
  - `sku` (wajib) · `string`
  - `revision` (wajib) · `integer` (`int64`) · min `0`
  - `history` (wajib) · `array` · item maks `20`
    - Isi array · `object`
      - `revision` (wajib) · `integer` (`int64`) · min `1`
      - `listing_id` (wajib) · `string` atau `null` (`uuid`)
      - `import_id` (wajib) · `string` (`uuid`)
      - `corrected_by` (wajib) · `string` (`uuid`)
      - `corrected_at` (wajib) · `string` (`date-time`)

<a id="skema-salesimportconfirmation"></a>

### SalesImportConfirmation

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5272).

- `object`
  - `revision` (wajib) · `integer` (`int64`) · min `1`
  - `import_id` (wajib) · `string` (`uuid`)
  - `dataset_mode` (wajib) · `string` · nilai `actual`, `simulated`
  - `confirmed_at` (wajib) · `string` (`date-time`)
  - `added_rows` (wajib) · `integer` · min `0`
  - `updated_rows` (wajib) · `integer` · min `0`
  - `duplicate_rows` (wajib) · `integer` · min `0`
  - `rejected_rows` (wajib) · `integer` · min `0`
  - `unmapped_rows` (wajib) · `integer` · min `0`

<a id="skema-salesdatasetsnapshot"></a>

### SalesDatasetSnapshot

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5285).

- `object`
  - `revision` (wajib) · `integer` (`int64`) · min `1`
  - `dataset_mode` (wajib) · `string` · nilai `actual`, `simulated`
  - `stores` (wajib) · `array`
    - Isi array · `object`
      - `store_id` (wajib) · `string` (`uuid`)
      - `sales_rows` (wajib) · `integer` (`int64`) · min `1`
      - `units_sold` (wajib) · `integer` (`int64`) · min `0`
      - `unmapped_rows` (wajib) · `integer` (`int64`) · min `0`
      - `first_business_date` (wajib) · `string` (`date`)
      - `last_business_date` (wajib) · `string` (`date`)

<a id="skema-salesvalidationstatus"></a>

### SalesValidationStatus

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5303).

- `string` · nilai `awaiting_upload`, `queued`, `preview_ready`, `rejected`, `confirmed`

<a id="skema-salesvalidationstatusresponse"></a>

### SalesValidationStatusResponse

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5306).

- `object`
  - `status` (wajib) · [SalesValidationStatus](#skema-salesvalidationstatus)

<a id="skema-salesvalidationreport"></a>

### SalesValidationReport

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5312).

- `object`
  - `file_error` (opsional) · `string` · nilai `UPLOAD_MISSING`, `STORAGE_UNAVAILABLE`, `SIZE_MISMATCH`, `CHECKSUM_MISMATCH`, `INVALID_ENCODING`, `INVALID_HEADER`, `INVALID_CSV`, `EMPTY_FILE`, `TOO_MANY_ROWS`
  - `valid_rows` (wajib) · `integer` · min `0`
  - `rejected_rows` (wajib) · `integer` · min `0`
  - `unmapped_rows` (wajib) · `integer` · min `0`
  - `issues` (wajib) · `array`
    - Isi array · `object`
      - `line` (wajib) · `integer` · min `1`
      - `code` (wajib) · `string` · nilai `INVALID_CSV_ROW`, `INVALID_SOURCE_ROW_ID`, `DUPLICATE_SOURCE_ROW_ID`, `INVALID_SKU`, `INVALID_BUSINESS_DATE`, `INVALID_UNITS_SOLD`, `SKU_UNMAPPED`
  - `preview` (wajib) · `array` · item maks `20`
    - Isi array · `object`
      - `line` (wajib) · `integer` · min `1`
      - `source_row_id` (wajib) · `string`
      - `business_date` (wajib) · `string` (`date`)
      - `sku` (wajib) · `string`
      - `units_sold` (wajib) · `integer` · min `0` · maks `2147483647`
      - `listing_id` (opsional) · `string` (`uuid`)
      - `listing_revision` (opsional) · `integer` · min `1`

<a id="skema-salescsvsource"></a>

### SalesCSVSource

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5346).

- `object`
  - `store_id` (wajib) · `string` (`uuid`)
  - `active` (wajib) · `boolean`
  - `revision` (wajib) · `integer` · min `0`

<a id="skema-salesimportmanifest"></a>

### SalesImportManifest

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5353).

- `object`
  - `store_id` (wajib) · `string` (`uuid`)
  - `from_date` (wajib) · `string` (`date`)
  - `through_date` (wajib) · `string` (`date`) · Inclusive end date in the workspace time zone
  - `sha256` (wajib) · `string` · pola `^[0-9a-fA-F]{64}$`
  - `byte_size` (wajib) · `integer` · min `1` · maks `2097152`

<a id="skema-salesimport"></a>

### SalesImport

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5362).

- Memenuhi semua bentuk
  - Bentuk 1 · [SalesImportManifest](#skema-salesimportmanifest)
  - Bentuk 2 · `object`
    - `id` (wajib) · `string` (`uuid`)
    - `source_revision` (wajib) · `integer` · min `1`
    - `platform` (wajib) · [StorePlatform](#skema-storeplatform)
    - `timezone` (wajib) · `string`
    - `status` (wajib) · [SalesValidationStatus](#skema-salesvalidationstatus)

<a id="skema-salesimportupload"></a>

### SalesImportUpload

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5375).

- Memenuhi semua bentuk
  - Bentuk 1 · [SalesImport](#skema-salesimport)
  - Bentuk 2 · `object`
    - `upload` (opsional) · `object` · POST to the URL with all signed fields in a multipart form, followed by the file as the last field.
      - `url` (wajib) · `string` (`uri`)
      - `fields` (wajib) · `object`
        - Nilai tiap kunci tambahan · `string`
      - `expires_at` (wajib) · `string` (`date-time`)

<a id="skema-catalogquotaunit"></a>

### CatalogQuotaUnit

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5390).

- `string` · nilai `brands`, `products`, `stores`, `monitoring_terms`, `social_accounts`, `competitors`, `competitor_products`

<a id="skema-catalogusage"></a>

### CatalogUsage

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5393).

- `object`
  - `unit` (wajib) · [CatalogQuotaUnit](#skema-catalogquotaunit)
  - `used` (wajib) · `integer` · min `0`
  - `limit` (wajib) · `integer` atau `null` · min `0`

<a id="skema-catalogmutationconflict"></a>

### CatalogMutationConflict

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5401).

- `object`
  - `code` (wajib) · `string`
  - `unit` (opsional) · [CatalogQuotaUnit](#skema-catalogquotaunit)
  - `used` (opsional) · `integer` · min `0`
  - `limit` (opsional) · `integer` · min `0`

<a id="skema-monitoringcompetitortargetinput"></a>

### MonitoringCompetitorTargetInput

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5410).

- `object`
  - `competitor_id` (wajib) · `string` (`uuid`)
  - `competitor_product_id` (opsional) · `string` atau `null` (`uuid`)

<a id="skema-monitoringcompetitortarget"></a>

### MonitoringCompetitorTarget

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5416).

- Memenuhi semua bentuk
  - Bentuk 1 · [MonitoringCompetitorTargetInput](#skema-monitoringcompetitortargetinput)
  - Bentuk 2 · `object`
    - `competitor_product_id` (wajib) · `string` atau `null` (`uuid`)
    - `competitor_name` (wajib) · `string`
    - `product_name` (wajib) · `string`
    - `available` (wajib) · `boolean`

<a id="skema-monitoringrulewithtargets"></a>

### MonitoringRuleWithTargets

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5426).

- Memenuhi semua bentuk
  - Bentuk 1 · [MonitoringRule](#skema-monitoringrule)
  - Bentuk 2 · `object`
    - `competitor_targets` (wajib) · `array`
      - Isi array · [MonitoringCompetitorTarget](#skema-monitoringcompetitortarget)

<a id="skema-createcatalogcompetitor"></a>

### CreateCatalogCompetitor

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5436).

- Memenuhi semua bentuk
  - Bentuk 1 · [CatalogNamedEntry](#skema-catalognamedentry)
  - Bentuk 2 · `object`
    - `kind` (wajib) · `string` · nilai `brand`, `store`

<a id="skema-catalogcompetitor"></a>

### CatalogCompetitor

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5443).

- Memenuhi semua bentuk
  - Bentuk 1 · [CreateCatalogCompetitor](#skema-createcatalogcompetitor)
  - Bentuk 2 · `object`
    - `products` (wajib) · `array`
      - Isi array · [CatalogCompetitorProduct](#skema-catalogcompetitorproduct)

<a id="skema-createcompetitorproduct"></a>

### CreateCompetitorProduct

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5453).

- Memenuhi semua bentuk
  - Bentuk 1 · [CatalogNamedEntry](#skema-catalognamedentry)
  - Bentuk 2 · `object`
    - `category` (wajib) · `string` · panjang min `1` · panjang maks `100`

<a id="skema-catalogcompetitorproduct"></a>

### CatalogCompetitorProduct

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5460).

- Memenuhi semua bentuk
  - Bentuk 1 · [CreateCompetitorProduct](#skema-createcompetitorproduct)
  - Bentuk 2 · `object`
    - `competitor_id` (wajib) · `string` (`uuid`)
    - `revision` (wajib) · `integer` · min `1`

<a id="skema-catalogproductcomparison"></a>

### CatalogProductComparison

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5468).

- `object`
  - `default_competitor_product_id` (wajib) · `string` atau `null` (`uuid`)
  - `default_status` (wajib) · `string` · nilai `not_configured`, `active`, `archived`
  - `revision` (wajib) · `integer` · min `0`
  - `selected` (wajib)
    - Memenuhi satu atau lebih bentuk
      - Bentuk 1 · [CatalogCompetitorProduct](#skema-catalogcompetitorproduct)
      - Bentuk 2 · `null`

<a id="skema-monitoringrulefields"></a>

### MonitoringRuleFields

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5479).

- `object`
  - `brand_id` (wajib) · `string` (`uuid`)
  - `product_id` (opsional) · `string` atau `null` (`uuid`)
  - `kind` (wajib) · `string` · nilai `keyword`, `hashtag`, `account`
  - `platform` (wajib) · `string` · nilai `instagram`, `tiktok`, `x`, `youtube`
  - `term` (wajib) · `string` · panjang min `1` · panjang maks `100`
  - `active` (wajib) · `boolean`

<a id="skema-createmonitoringrule"></a>

### CreateMonitoringRule

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5489).

- Memenuhi semua bentuk
  - Bentuk 1 · [MonitoringRuleFields](#skema-monitoringrulefields)
  - Bentuk 2 · `object`
    - `id` (wajib) · `string` (`uuid`)

<a id="skema-updatemonitoringrule"></a>

### UpdateMonitoringRule

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5496).

- Memenuhi semua bentuk
  - Bentuk 1 · [MonitoringRuleFields](#skema-monitoringrulefields)
  - Bentuk 2 · `object`
    - `revision` (wajib) · `integer` · min `1`

<a id="skema-monitoringrule"></a>

### MonitoringRule

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5503).

- Memenuhi semua bentuk
  - Bentuk 1 · [CreateMonitoringRule](#skema-createmonitoringrule)
  - Bentuk 2 · [UpdateMonitoringRule](#skema-updatemonitoringrule)

<a id="skema-variantpackaging"></a>

### VariantPackaging

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5507).

- `object`
  - `amount_per_unit` (wajib) · `string` · Positive decimal string with up to three fractional digits
  - `unit` (wajib) · `string` · nilai `ml`, `g`, `unit`
  - `units_per_pack` (wajib) · `integer` · min `1` · maks `10000`
  - `concentration` (wajib) · `string` · panjang min `1` · panjang maks `100`
  - `tester` (wajib) · `boolean`

<a id="skema-createcatalogvariant"></a>

### CreateCatalogVariant

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5516).

- Memenuhi semua bentuk
  - Bentuk 1 · [CatalogNamedEntry](#skema-catalognamedentry)
  - Bentuk 2 · `object`
    - `packaging` (opsional)
      - Memenuhi satu atau lebih bentuk
        - Bentuk 1 · [VariantPackaging](#skema-variantpackaging)
        - Bentuk 2 · `null`

<a id="skema-updatecatalogvariant"></a>

### UpdateCatalogVariant

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5525).

- `object`
  - `name` (wajib) · `string` · panjang min `1` · panjang maks `100`
  - `revision` (wajib) · `integer` · min `1`
  - `packaging` (opsional)
    - Memenuhi satu atau lebih bentuk
      - Bentuk 1 · [VariantPackaging](#skema-variantpackaging)
      - Bentuk 2 · `null`

<a id="skema-catalogvariant"></a>

### CatalogVariant

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5535).

- Memenuhi semua bentuk
  - Bentuk 1 · [CatalogNamedEntry](#skema-catalognamedentry)
  - Bentuk 2 · `object`
    - `revision` (wajib) · `integer` · min `1`
    - `packaging` (wajib)
      - Memenuhi satu atau lebih bentuk
        - Bentuk 1 · [VariantPackaging](#skema-variantpackaging)
        - Bentuk 2 · `null`

<a id="skema-cataloglistingtarget"></a>

### CatalogListingTarget

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5546).

- `object`
  - `store_id` (wajib) · `string` (`uuid`)
  - `variant_id` (wajib) · `string` (`uuid`)
  - `sku` (wajib) · `string` · panjang min `1` · panjang maks `100`

<a id="skema-createcataloglisting"></a>

### CreateCatalogListing

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5553).

- Memenuhi semua bentuk
  - Bentuk 1 · [CatalogListingTarget](#skema-cataloglistingtarget)
  - Bentuk 2 · `object`
    - `id` (wajib) · `string` (`uuid`)
    - `external_listing_id` (opsional) · `string` · panjang maks `100`

<a id="skema-updatecataloglisting"></a>

### UpdateCatalogListing

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5561).

- Memenuhi semua bentuk
  - Bentuk 1 · [CatalogListingTarget](#skema-cataloglistingtarget)
  - Bentuk 2 · `object`
    - `revision` (wajib) · `integer` · min `1`
    - `external_listing_id` (opsional) · `string` · panjang maks `100`

<a id="skema-cataloglisting"></a>

### CatalogListing

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5569).

- Memenuhi semua bentuk
  - Bentuk 1 · [CatalogListingTarget](#skema-cataloglistingtarget)
  - Bentuk 2 · `object`
    - `id` (wajib) · `string` (`uuid`)
    - `revision` (wajib) · `integer` · min `1`
    - `external_listing_id` (wajib) · `string` atau `null`

<a id="skema-catalognamedentry"></a>

### CatalogNamedEntry

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5578).

- `object`
  - `id` (wajib) · `string` (`uuid`)
  - `name` (wajib) · `string` · panjang min `1` · panjang maks `100`

<a id="skema-catalogproductfields"></a>

### CatalogProductFields

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5584).

- `object`
  - `name` (wajib) · `string` · panjang min `1` · panjang maks `100`
  - `category` (wajib) · `string` · panjang min `1` · panjang maks `100`
  - `aliases` (opsional) · `array` · item maks `20`
    - Isi array · `string` · panjang min `1` · panjang maks `100`

<a id="skema-createcatalogproduct"></a>

### CreateCatalogProduct

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5594).

- Memenuhi semua bentuk
  - Bentuk 1 · [CatalogProductFields](#skema-catalogproductfields)
  - Bentuk 2 · `object`
    - `id` (wajib) · `string` (`uuid`)
    - `brand_id` (wajib) · `string` (`uuid`)

<a id="skema-updatecatalogproduct"></a>

### UpdateCatalogProduct

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5602).

- Memenuhi semua bentuk
  - Bentuk 1 · [CatalogProductFields](#skema-catalogproductfields)
  - Bentuk 2 · `object`
    - `revision` (wajib) · `integer` · min `1`

<a id="skema-catalogproduct"></a>

### CatalogProduct

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5609).

- Memenuhi semua bentuk
  - Bentuk 1 · [CreateCatalogProduct](#skema-createcatalogproduct)
  - Bentuk 2 · [UpdateCatalogProduct](#skema-updatecatalogproduct)
  - Bentuk 3 · `object`
    - `aliases` (wajib) · `array`
      - Isi array · `string`

<a id="skema-storeplatform"></a>

### StorePlatform

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5619).

- `string` · nilai `shopee`, `tiktok_shop`, `tokopedia`, `instagram`, `website`

<a id="skema-catalogstore"></a>

### CatalogStore

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5622).

- `object`
  - `id` (wajib) · `string` (`uuid`)
  - `name` (wajib) · `string`
  - `platform` (wajib) · [StorePlatform](#skema-storeplatform)
  - `status` (wajib) · `string` · nilai `active`, `paused`
  - `revision` (wajib) · `integer` · min `1`

<a id="skema-workspaceinvitation"></a>

### WorkspaceInvitation

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5632).

- `object`
  - `id` (wajib) · `string` (`uuid`)
  - `email` (wajib) · `string` (`email`)
  - `role` (wajib) · `string` · nilai `editor`, `viewer`
  - `status` (wajib) · `string` · nilai `pending`, `accepted`, `expired`, `revoked`
  - `expires_at` (wajib) · `string` (`date-time`)

<a id="skema-workspacemember"></a>

### WorkspaceMember

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5641).

- `object`
  - `user_id` (wajib) · `string` (`uuid`)
  - `display_name` (wajib) · `string`
  - `email` (wajib) · `string`
  - `role` (wajib) · `string` · nilai `owner`, `editor`, `viewer`

<a id="skema-workspace"></a>

### Workspace

[Definisi OpenAPI](../contracts/openapi/nexora.yaml#L5649).

- `object`
  - `id` (wajib) · `string` (`uuid`)
  - `name` (wajib) · `string`
  - `timezone` (wajib) · `string`
  - `dataset_mode` (wajib) · `string` · nilai `actual`, `simulated`
  - `role` (wajib) · `string` · nilai `owner`, `editor`, `viewer`
