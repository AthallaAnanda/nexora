# NEXORA backend

Dari root repository, jalankan layanan lokal dengan Docker Compose.

```sh
docker compose -f deploy/compose.yaml up -d --wait
```

Dari direktori backend, dengan Go 1.25.5 atau yang lebih baru, terapkan migrasi River dan skema aplikasi, lalu jalankan API.

```sh
export DATABASE_URL=postgres://nexora:nexora_local@127.0.0.1:55432/nexora?sslmode=disable
go run ./cmd/nexora migrate
go run ./cmd/nexora api
```

Gunakan DATABASE_URL yang sama untuk worker di terminal terpisah.

```sh
go run ./cmd/nexora worker
```

Health check tersedia di /healthz dan /readyz. Readiness memeriksa PostgreSQL. Jalankan probe untuk memasukkan satu job diagnostik dan mendapatkan ID-nya.

```sh
go run ./cmd/nexora probe
```

Job probe memakai antrean platform dan dapat diperiksa pada tabel river_job. Kontrak HTTP ada di [OpenAPI](../contracts/openapi/nexora.yaml). Ekspektasi regresi Serum A di [fixture](testdata/appendix-a-v1.json) berasal dari Appendix A PRD.


## Layanan lokal

| Layanan | Alamat |
|---|---|
| PostgreSQL | 127.0.0.1:55432 |
| Storage S3 SeaweedFS | http://127.0.0.1:59000 |
| Issuer OIDC Keycloak | http://127.0.0.1:58080/realms/nexora |
| SMTP Mailpit | 127.0.0.1:51025 |
| Inbox Mailpit | http://127.0.0.1:58025 |

Compose mengikat port ke localhost. Kredensial development tercantum di konfigurasi lokal pada folder deploy. Aplikasi memakai PostgreSQL, River, OIDC, dan storage S3. Mailpit tersedia untuk pengujian pengiriman email.

## Verifikasi fondasi

Jalankan dari direktori backend dengan DATABASE_URL yang sama. Smoke test mengulang job diagnostik dan memeriksa bahwa hanya satu peristiwa penyelesaian tersimpan.

```sh
go build -o /tmp/nexora-local ./cmd/nexora
/tmp/nexora-local migrate
bash testdata/smoke.sh /tmp/nexora-local
```

Setelah mengubah skema atau SQL, buat ulang binding dari direktori backend dengan versi sqlc yang dipakai CI.

```sh
docker run --rm --user "$(id -u):$(id -g)" -v "$PWD:/src:Z" -w /src sqlc/sqlc:1.30.0 generate
```

Untuk mengekspor trace HTTP, set OTEL_SERVICE_NAME=nexora-api dan OTEL_EXPORTER_OTLP_ENDPOINT ke endpoint OTLP HTTP collector. Ekspor dinonaktifkan bila endpoint OTLP tidak dikonfigurasi.

## Identitas dan workspace lokal

Jalankan Compose, terapkan migrasi, lalu mulai API dengan konfigurasi realm lokal berikut.

```sh
export OIDC_ISSUER=http://127.0.0.1:58080/realms/nexora
export OIDC_CLIENT_ID=nexora-local
export OIDC_CLIENT_SECRET=nexora-local-only
export PUBLIC_ORIGIN=http://127.0.0.1:8080
go run ./cmd/nexora api
```

Buka /api/auth/login pada public origin untuk masuk dengan akun developer dari fixture Keycloak. Sesi dapat diperiksa di /api/auth/session. Dalam deployment satu origin, reverse proxy menyajikan React pada root dan meneruskan /api ke Go. Handler Go menyediakan API saja. Saat mengetes Go langsung di port 8080, callback tetap menyimpan sesi sebelum kembali ke root.

Migrasi lokal membuat role NOLOGIN nexora_workspace_reader. Query tenant memakai role itu dan konteks user dalam transaksi. Untuk lingkungan terpisah, administrator menyediakan role terbatas dan memberi keanggotaan role itu kepada login aplikasi sebelum mengaktifkan endpoint workspace. Penerapan skema menggunakan kredensial migrasi yang bisa membuat objek dan memberi hak akses. API workspace baru menyediakan pembacaan berdasarkan keanggotaan aktif.

Jalankan tes isolasi dengan NEXORA_TEST_DATABASE_URL yang menunjuk database pengujian termigrasi. Untuk tes browser OIDC dari apps/web, jalankan:

```sh
NEXORA_AUTH_TEST_ORIGIN=http://127.0.0.1:8080 pnpm run test:browser --project desktop
```

### Frontend dengan login

Untuk frontend lokal, gunakan PUBLIC_ORIGIN=http://127.0.0.1:5173 saat menjalankan API. Jalankan Vite pada origin yang sama:

```sh
cd apps/web
pnpm run dev --host 127.0.0.1 --port 5173 --strictPort
```

Vite meneruskan /api ke Go di port 8080. Build pengembangan dan produksi memakai alur login, rute, dan komponen workspace yang sama.

Jika realm Keycloak sudah diimpor sebelum URI frontend ditambahkan, tambahkan http://127.0.0.1:5173/api/auth/callback ke daftar redirect URI client nexora-local di admin Keycloak.

### Workspace demo lokal

Demo memakai workspace berlabel **Simulated** di aplikasi yang sama. Setelah akun developer masuk sekali, jalankan dari root repo pada database Compose lokal:

```sh
docker compose -f deploy/compose.yaml exec -T postgres psql -U nexora -d nexora -v issuer=http://127.0.0.1:58080/realms/nexora -v email=developer@example.test < backend/testdata/demo-workspace.sql
```

Pilih **Nexora Demo**, lalu jalankan analisis 28 hari untuk **Both**, **Market Data**, dan **My Business Data** melalui Overview. Worker yang sama memproses contoh mention, ulasan, dan unit CSV. Menjalankan fixture kembali memakai workspace simulasi yang sudah ada.

### Membuat workspace

Pengguna yang sudah masuk dapat membuat workspace aktual melalui formulir **Create workspace**. API membuat workspace dan keanggotaan Owner dalam satu transaksi, dengan zona waktu awal Asia/Jakarta. ID yang dibawa permintaan dipakai kembali ketika menyiarkan ulang permintaan yang sama. Aplikasi produksi memerlukan keanggotaan role PostgreSQL nexora_workspace_creator selain nexora_workspace_reader.

### Mengundang anggota

Owner dapat membuat kode undangan berumur tujuh hari untuk Editor atau Viewer dan membagikannya kepada penerima. Penerima memasukkan kode setelah masuk dengan email terverifikasi yang sama. Aplikasi menyimpan hash kode dan mencatat penerimaan sekaligus membuat membership dalam satu transaksi. Owner dapat melihat status undangan dan membatalkan undangan yang masih tertunda. Kode hanya ditampilkan saat undangan dibuat. Pengiriman email otomatis masih menjadi pekerjaan terpisah.

Konfigurasi realm lokal menyediakan akun developer dan invitee untuk uji dua pengguna. Jika realm sudah diimpor sebelumnya, tambahkan akun invitee dengan alamat invitee@example.test yang terverifikasi pada realm lokal. Untuk deployment, login aplikasi juga memerlukan keanggotaan role PostgreSQL nexora_workspace_invites.

### Mengelola anggota aktif

Owner dapat membaca daftar anggota aktif, mengganti role Editor dan Viewer, serta mencabut keanggotaan. Pencabutan langsung berlaku pada permintaan workspace berikutnya. Owner tetap memiliki akses untuk mengelola workspace. Deployment memberi login aplikasi keanggotaan role PostgreSQL nexora_workspace_manager untuk operasi ini.

### Scope workspace pada worker

Job diagnostik internal workspace_probe berjalan di antrean workspace_diagnostics. Worker mengambil ID workspace dan aktor dari job internal, menetapkan keduanya dalam transaksi PostgreSQL, dan menggunakan role nexora_workspace_worker. PostgreSQL memeriksa keanggotaan aktif Owner atau Editor dalam operasi yang mencatat hasil. Job dari aktor di luar cakupan dibatalkan. Penyimpanan hasil memakai pasangan workspace dan ID job agar replay tidak menggandakan hasil.

Runtime worker produksi memerlukan keanggotaan role nexora_workspace_worker. Uji integrasi dari backend menggunakan NEXORA_TEST_DATABASE_URL pada database yang sudah dimigrasikan:

```sh
go test -count=1 ./internal/tenantjobs
```

Modul ingestion, analysis, dan reporting memakai aturan izin sumber dan pemeriksaan sebelum publikasi saat implementasinya masuk.

### Izin tugas Sales Admin

Terapkan migrasi 055. Di pengaturan workspace, Owner dapat membuka **Members → Akses toko Sales Admin** dan memberi grant kepada Viewer pada toko aktif. Grant mengubah Viewer menjadi petugas yang hanya melihat tugas yang ditugaskan. Petugas membuka **Sales Admin Inbox** dari halaman Workspaces atau melalui `/sales-inbox`. Inbox menampilkan percakapan yang masih berizin dan kandidat SKU publik untuk toko tugas. Login API produksi memerlukan role PostgreSQL `nexora_sales_task_reader` dan `nexora_analysis`.

Owner atau Editor dapat memilih petugas dan toko di **Customer Discovery → Assignment Status**. Jika percakapan sudah terikat toko, pilihan dibatasi ke toko tersebut. Percakapan tanpa toko dapat diarahkan secara eksplisit ke petugas berizin. Penugasan mengikuti identitas sumber dan generasi izin. Rujukan untuk isi percakapan menggunakan snapshot saat penugasan. Pengalihan mempertahankan ID tugas dan memperbarui revisi. Permintaan dengan revisi lama ditolak dengan HTTP 409.

Pencabutan grant toko, pencabutan membership, atau penggantian role ke Editor menutup akses tugas pada permintaan berikutnya. Filter **Perlu dialihkan** membantu menemukan tugas aktif yang terdampak. Mengaktifkan grant kembali tetap memerlukan penugasan ulang. Jika izin sumber dicabut, inbox menyembunyikan percakapan dan SKU terkait. Tautan **Buka sumber asli** membuka percakapan di platform asal.

### Respons manusia pertama

Terapkan migrasi 056. Setelah menjawab di platform asal, Sales Admin membuka tugas dan memilih **Catat respons pertama**. Masukkan tautan atau ID balasan pada sumber. Isikan waktu jawaban menurut zona waktu yang ditampilkan di formulir. Jika waktu tidak tersedia, kosongkan kolomnya. Simpan hanya untuk jawaban manusia yang sudah dikirim. Membuka sumber dan menugaskan percakapan tidak mencatat respons. Sistem mencatat pelaku serta waktu pencatatan server, menolak waktu sebelum pertanyaan atau setelah waktu server, dan menyelesaikan tugas bersamaan dengan pencatatan. Rujukan yang sama pada sumber dan generasi izin yang sama tidak dapat dipakai lagi. Retry yang identik mengembalikan respons tersimpan.

Di Customer Discovery, Owner atau Editor dapat memeriksa rujukan dan kedua waktu di sumber asli, lalu memilih **Verifikasi respons**. Verifikasi manual mencatat pemeriksa dan waktu verifikasi. Respons tanpa waktu pertanyaan atau jawaban tetap tercatat sebagai belum terverifikasi. Untuk feed sosial dengan bukti respons manusia, lihat [sinkronisasi balasan provider](#sinkronisasi-balasan-provider).

**Lihat metrik respons** memakai tugas yang terhubung ke percakapan berizin pada snapshot yang dipilih. **First Response** menghitung median selang dari pertanyaan ke jawaban manusia pertama yang terverifikasi. **Unanswered 24h** menggunakan tugas yang sudah berumur 24 jam dan memiliki waktu pertanyaan. Jumlah respons terverifikasi dipisahkan menurut asal manual atau provider. Jawaban yang dikirim lewat tenggat dihitung terlambat. Perhitungan memakai waktu pengiriman dari bukti yang telah diverifikasi. Laporan memisahkan jumlah respons belum terverifikasi dan tugas tanpa waktu pertanyaan. Cakupan operasional ini hanya mencakup tugas yang sudah dibuat.

### Catatan internal dan @mention

Terapkan migrasi 057. Pada percakapan yang sudah ditugaskan, buka **Catatan internal** dari Customer Discovery atau Sales Admin Inbox. Owner dan Editor dapat berkolaborasi dengan Sales Admin yang sedang memegang tugas dan masih memiliki grant pada toko tersebut. Catatan tetap melekat pada tugas setelah dialihkan. Petugas sebelumnya kehilangan akses. Pencabutan izin sumber menutup catatan bagi semua pihak.

Pilih **@ Sebut anggota** saat membuat catatan untuk menyebut pengguna yang masih berhak membuka tugas. Penerima membuka **Mention untuk saya** di Customer Discovery atau Sales Admin Inbox. Daftar menampilkan hingga 20 mention dengan prioritas untuk yang belum dibaca. Membuka catatan dari daftar menandainya dibaca untuk penerima tersebut. Catatan dan mention tersimpan bersama, dan retry identik memakai catatan yang sama.

### Pencarian Customer Discovery

Terapkan migrasi 054, lalu buka **Customer Discovery** di workspace login. Pilih run selesai dengan cakupan Market Data atau Both. Kueri seperti “sunscreen mini minggu ini kecuali giveaway” mengisi filter istilah, tanggal, dan pengecualian. Frasa waktu relatif dihitung dari tanggal akhir snapshot. Jendela pencarian selalu dibatasi ke periode run. Gunakan koma untuk memisahkan beberapa frasa pengecualian.

Pilih **Kata kunci saja** untuk membandingkan 20 hasil teratas dengan mode **Kata kunci dan alias** pada periode dan kanal yang sama. Kandidat SKU berasal dari produk yang sudah terpetakan dan katalog run yang tersedia. Promosi serta permintaan yang selesai atau dibatalkan tersembunyi secara default. Sinyal masalah pesanan diprioritaskan sebagai layanan. Owner dan Editor dapat mengoreksi Buying Intent dengan alasan. Koreksi berlaku pada snapshot lain dari identitas sumber dan generasi izin yang sama. Revisi yang sudah berubah menghasilkan HTTP 409.

### Pencarian semantik Customer Discovery

Terapkan migrasi 058. Image PostgreSQL lokal dan CI menyertakan pgvector. Untuk database lain, administrator dapat mengaktifkan ekstensi setelah paket pgvector tersedia dengan `CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA public;`. Migrasi dasarnya juga dapat dijalankan pada PostgreSQL tanpa paket pgvector. Pencarian kata kunci dan alias tersedia pada kedua konfigurasi. [Dokumentasi pgvector](https://github.com/pgvector/pgvector#installation)

Atur `OPENAI_API_KEY` dan `OPENAI_DISCOVERY_EMBEDDING_MODEL` dengan nilai yang sama pada API dan worker. Gunakan model embeddings yang menerima konfigurasi 512 dimensi, misalnya `text-embedding-3-small`. Pilih **Indeks semantik** pada run Market Data atau Both. Owner mengonfirmasi bahwa teks boleh dikirim ke OpenAI, lalu memulai job. Worker memproses mention di periode run dan melewati teks kosong atau di atas 2.000 karakter. Hasil tersedia setelah semua batch yang memenuhi syarat tersimpan. Retry melanjutkan batch terakhir untuk model dan versi yang sama. [OpenAI Embeddings API](https://developers.openai.com/api/reference/resources/embeddings/methods/create) · [OpenAI data controls](https://developers.openai.com/api/docs/guides/your-data)

Pilih **Kata kunci dan makna** untuk menggabungkan alias lokal dan cosine similarity pada snapshot yang sama. Mode hybrid mengirim hanya istilah pencarian untuk membuat embedding kueri. API menyimpan hasil embedding kueri dalam memori selama lima menit per workspace dan run untuk pembaruan tampilan berkala. Ranking semantik memakai pencocokan vektor eksak dengan ambang awal 0,45. Filter sumber, tanggal, kanal, pengecualian, intent, dan status penugasan tetap menentukan hasil. Saat indeks atau provider tidak tersedia, pencarian memakai kata kunci dan alias. [Operator cosine pgvector](https://github.com/pgvector/pgvector#distances)

#### Audit 20 hasil teratas

Gunakan kueri yang belum dipakai untuk menyetel ambang. Ambil respons halaman pertama untuk mode `keyword` dan `hybrid` dari workspace, run, dan filter yang sama. Nilai relevansi kedua daftar bersama sampel percakapan yang terlewat oleh keduanya. Simpan juga latensi jika diukur pada kondisi yang sebanding.

Isi `audit.json` dengan `dataset_version` dan array `queries`. Setiap elemen memiliki `id`, peta `judgments` dari ID evidence ke `true` atau `false`, serta objek `keyword` dan `hybrid`. Simpan respons API lengkap sebagai `response` pada setiap objek mode dan, jika ada, latensi sebagai `latency_ms`. Gunakan `null` atau lewati ID jika contoh belum dinilai.

```sh
go run ./cmd/eval-discovery audit.json > report.json
```

Laporan membandingkan precision@20, recall@20 terhadap kumpulan yang sudah dinilai, contoh belum dinilai, ID relevan yang terlewat, dan latensi. Precision@20 hanya dihitung jika seluruh hasil yang dikembalikan sudah dinilai. Data evaluasi relevansi aktual masih diperlukan untuk menetapkan ambang dan menyatakan kelulusan DISC-01.

### Katalog toko

Di workspace yang dipilih, buka **Manage stores** menuju /monitoring/stores. Owner dan Editor dapat membuat toko, mengubah nama atau platform, menjeda, mengaktifkan kembali, dan mengarsipkan toko. Viewer dapat membaca daftar. Arsip menjaga ID untuk relasi historis dan menyembunyikan toko dari daftar aktif. Perubahan dan arsip memakai revision agar permintaan dari halaman lama tidak menimpa perubahan terbaru.

Toko masih merupakan entri katalog. Otorisasi koneksi platform dan sinkronisasi aktual masuk tahap ingestion. Runtime API memerlukan keanggotaan role PostgreSQL nexora_store_catalog.

### Katalog produk

Buka **Manage products** dari workspace untuk membuat brand, menambahkan produk beserta kategori dan alias, lalu menambahkan varian bernama. Nama produk aktif harus unik di dalam satu brand. Owner dan Editor dapat memperbarui identitas atau mengarsipkan produk, sementara Viewer membaca katalog. Perubahan nama mempertahankan ID produk dan varian. PostgreSQL menyimpan snapshot identitas setiap revisi produk. 


### Listing dan pemetaan SKU

Di **Manage products**, buka detail varian untuk menambahkan listing dari toko aktif atau dijeda. Pilih varian produk, isi SKU toko, dan tambahkan ID listing marketplace bila tersedia. SKU aktif unik per toko dan boleh sama di toko lain. API menyimpan revisi perubahan dan arsip. Arsip produk atau toko juga mengarsipkan relasi listing aktifnya.

Alur ini menangani mapping manual. Daftar SKU yang belum terpetakan dari impor serta penggunaan revisi mapping pada analysis run menyusul di tahap ingestion dan analisis.

### Atribut kemasan varian

Di bagian **Variants**, Owner dan Editor dapat mengisi jumlah per unit, satuan ml, g, atau unit, jumlah unit per kemasan, konsentrasi, serta status tester. Isi konsentrasi dengan “Not applicable” bila memang tidak berlaku. Varian lama yang belum memiliki detail tetap dapat dipakai untuk mapping. Membandingkannya menghasilkan **Insufficient packaging data**.

Pembanding memperlakukan 10.0 ml dan 10 ml sebagai ukuran yang sama, tetapi membedakan unit, jumlah isi dalam kemasan, konsentrasi, dan tester. Hasil pembanding bersifat informatif dan tidak mengubah mapping SKU. Koreksi mempertahankan ID varian dan menyimpan revisi sebelumnya.

### Konfigurasi monitoring

Buka **Manage monitoring** untuk menyimpan keyword, hashtag, dan handle akun sosial. Aturan mengikat satu platform dan satu brand, dengan produk sebagai target opsional. Owner dan Editor dapat menambah, mengubah, menjeda, mengaktifkan, dan mengarsipkan aturan. Viewer membaca konfigurasi. Perubahan menyimpan revisi dan arsip produk juga mengarsipkan aturan yang menargetkan produk tersebut.

Aturan masih menunggu ingestion dan analysis run. Pemilihan tipe pada daftar hanya menyaring tampilan. Sinkronisasi sumber, resolusi handle menjadi ID akun, dan perhitungan kuota workspace mengikuti tahap berikutnya.

### Komparasi kompetitor

Buka **Manage competitors** untuk mencatat profil brand atau toko kompetitor dan produk pembandingnya. Pemilihan sementara tersedia untuk semua anggota yang memiliki akses katalog. Owner dan Editor dapat menetapkan pembanding default per produk sendiri. Jika pembanding default diarsipkan, layar meminta pengganti dan histori tetap menyimpan ID serta revisi pembanding yang pernah dipilih.

Layar ini menyimpan konfigurasi pembanding. Bukti analitik menyusul.


### Target kompetitor pada aturan monitoring

Pilih **Competitor targets** pada aturan yang tersimpan. Owner atau Editor dapat menambahkan profil kompetitor atau produk aktif milik profil tersebut sebagai target tambahan. Perubahan daftar memakai revisi aturan dan menyimpan snapshot target sebelumnya. Produk kompetitor yang diarsipkan ditandai tidak tersedia. Hapus target arsip dari editor sebelum menyimpan kembali konfigurasi.

Viewer dapat melihat target. Koneksi sumber, penerapan aturan pada data baru, dan penyajian bukti kompetitor mengikuti tahap ingestion serta analisis.

### Kuota dasar katalog

Ringkasan **Catalog usage** membaca pemakaian aktif dari PostgreSQL. Kapasitas dasar per workspace disimpan di workspace_catalog_limits. Unit yang belum memiliki konfigurasi hanya menampilkan pemakaian. Tidak ada angka kapasitas paket bawaan. Perubahan kapasitas pada workspace yang sedang dipakai perlu mengambil kunci transaksi yang sama dengan mutasi katalog.

Perubahan katalog dalam satu workspace diserialisasi dengan kunci transaksi PostgreSQL. Jika operasi menaikkan pemakaian di atas kapasitas, transaksi dibatalkan dan API mengembalikan QUOTA_EXCEEDED beserta unit, pemakaian saat ini, dan batas. Menjeda toko membebaskan slot. Keyword atau hashtag yang sama pada beberapa platform atau target menggunakan satu slot untuk jenis istilahnya.

Akun sosial dihitung sementara berdasarkan platform dan handle yang tersimpan. Identitas provider, kuota pengguna dan analysis run, paket efektif, add-on, serta perubahan langganan mengikuti tahap integrasi dan billing.

### Impor CSV penjualan

Buat bucket privat di SeaweedFS lokal dan set konfigurasi ini pada proses API tempat OIDC diaktifkan serta pada proses worker. Endpoint storage harus dapat diakses dari klien yang akan mengunggah berkas.

```sh
export S3_ENDPOINT=http://127.0.0.1:59000
export S3_REGION=us-east-1
export S3_IMPORT_BUCKET=nexora-sales-imports
export S3_ACCESS_KEY=nexora
export S3_SECRET_KEY=nexora_local_storage
curl --fail --aws-sigv4 "aws:amz:$S3_REGION:s3" \
  --user "$S3_ACCESS_KEY:$S3_SECRET_KEY" \
  -X PUT "$S3_ENDPOINT/$S3_IMPORT_BUCKET"
```

Untuk unggah dari browser, bucket perlu menerima permintaan POST dari origin frontend. Di lingkungan lokal, tambahkan aturan berikut pada bucket uji bila aturan CORS belum ada. Sesuaikan alamat dengan origin Vite yang dipakai.

```sh
curl --fail --aws-sigv4 "aws:amz:$S3_REGION:s3" \
  --user "$S3_ACCESS_KEY:$S3_SECRET_KEY" \
  -X PUT --data-binary @- "$S3_ENDPOINT/$S3_IMPORT_BUCKET?cors" <<'EOF'
<CORSConfiguration xmlns="http://s3.amazonaws.com/doc/2006-03-01/">
  <CORSRule>
    <AllowedOrigin>http://127.0.0.1:5173</AllowedOrigin>
    <AllowedMethod>POST</AllowedMethod>
  </CORSRule>
</CORSConfiguration>
EOF
```

Di web dengan login aktif, pilih workspace lalu buka **Integrations** untuk mengatur izin, mengunggah CSV, dan membuka kembali impor. Uji browser menggunakan bucket dan workspace pengujian. Jalankan dari `apps/web` saat Vite, API, dan worker sudah berjalan.

```sh
NEXORA_INTEGRATIONS_TEST_ORIGIN=http://127.0.0.1:5173 \
  pnpm run test:browser tests/browser/sales-integrations.spec.ts --project=desktop
```

Owner mengaktifkan izin CSV dengan PUT ke /api/workspaces/{workspaceId}/stores/{storeId}/sales-csv-source dan body `{"active":true}`. Untuk toko aktif, Owner atau Editor mengirim POST ke /api/workspaces/{workspaceId}/imports dengan `store_id`, tanggal inklusif `from_date` dan `through_date` dalam format YYYY-MM-DD, `sha256` dalam heksadesimal, serta `byte_size` dari berkas asli. Batas berkas adalah 2 MiB. Permintaan identik untuk toko dan revisi izin yang sama mengembalikan manifest yang sama dan memperbarui masa berlaku formulir.

Kirim multipart POST ke `upload.url` dengan semua `upload.fields` dari respons, disusul berkas asli pada field `file` di bagian terakhir. Formulir berlaku selama lima menit. Pencabutan izin menghentikan penerbitan formulir baru. Formulir yang sudah diterbitkan kedaluwarsa sesuai waktu yang tertera. Setelah storage menerima berkas, Owner atau Editor mengirim POST tanpa body ke /api/workspaces/{workspaceId}/imports/{importId}/validation. API menyimpan status `queued` dan memasukkan job River dalam transaksi yang sama. Worker membaca berkas privat lalu memeriksa ukuran dan SHA-256. Jika berkas belum ada, ukuran atau checksum berbeda, atau storage tetap gagal setelah percobaan ulang, status kembali ke `awaiting_upload` dan pengguna bisa mengunggah ulang. Manifest yang sudah antre atau selesai tidak menerbitkan formulir baru.

Gunakan CSV UTF-8 yang dinormalisasi dengan empat kolom berikut. Header dapat diurutkan ulang, dan tanggal mengikuti zona waktu workspace yang tercatat pada manifest. Gunakan ID baris sumber yang stabil lintas ekspor. Jumlah unit harus bilangan bulat dari 0 sampai 2.147.483.647. Batas satu berkas adalah 10.000 baris data.

```csv
source_row_id,business_date,sku,units_sold
daily-2026-01-01-SA-01,2026-01-01,SA-01,2
daily-2026-01-02-SA-01,2026-01-02,SA-01,0
```

GET pada rute validasi mengembalikan status dan pratinjau sampai 20 baris. GET pada subrute /issues.csv mengunduh nomor baris dan kode masalah. Baris dengan SKU yang belum terpetakan tetap tercatat dan ditandai. Duplikat ID setelah baris valid pertama ditolak. `preview_ready` berarti minimal satu baris valid untuk ditinjau, sedangkan `rejected` berarti berkas perlu diperbaiki dan diajukan dengan checksum baru. Pratinjau tunduk pada izin sumber aktif.

Owner atau Editor mengonfirmasi pratinjau dengan POST tanpa body ke /api/workspaces/{workspaceId}/imports/{importId}/confirm. Konfirmasi menyimpan baris valid beserta identitas sumber, baris berkas, dan revisi mapping. Baris penjualan tanpa mapping tetap masuk total toko. Ringkasan konfirmasi memuat jumlah baris baru, terkoreksi, duplikat, ditolak, dan belum terpetakan. Permintaan ulang mengembalikan nomor revisi yang sama. ID baris sumber berulang pada toko dan revisi izin yang sama dihitung satu kali. Jika nilainya berbeda, konfirmasi menyimpan koreksi sebagai versi baru dan versi lama tetap tersedia pada snapshot terdahulu.

GET ke /api/workspaces/{workspaceId}/sales-dataset/revisions/{revision} mengembalikan total tiap toko pada revisi itu dalam mode data workspace yang tercatat saat konfirmasi. Snapshot menerapkan izin sumber saat dibaca. Pencabutan izin mengeluarkan data toko tersebut dan menyembunyikan revisi yang dibuat oleh impor toko itu. Izin baru memakai revisi sumber baru.

GET ke /api/workspaces/{workspaceId}/imports/{importId}/sku-mapping?sku={sku} membaca revisi koreksi dan sampai 20 entri terakhir, termasuk pelaku, waktu, dan impor asal. Owner atau Editor memakai PUT ke rute yang sama dengan `expected_revision` dan `listing_id` dari listing aktif di toko yang sama. Untuk memulihkan koreksi terdahulu, kirim `restore_revision` sebagai pengganti `listing_id`. Nilai 0 memulihkan pemetaan menurut SKU katalog. Pemulihan menjadi entri baru dalam riwayat.

Koreksi berlaku pada SKU yang ada di baris valid dan pada revisi izin sumber yang sama. PUT langsung memperbarui pratinjau impor yang dipakai untuk koreksi jika impor masih terbuka. Jika pemetaan berubah setelah pratinjau impor lain dibuat, konfirmasi mengembalikan `SKU_MAPPING_CHANGED` dan menyimpan pratinjau terbaru untuk ditinjau. Revisi dataset yang sudah dikonfirmasi tetap memakai listing dan revisi yang disimpan saat konfirmasi.

Login API dan worker pada deployment memerlukan keanggotaan role PostgreSQL `nexora_sales_ingestion`. Kredensial storage worker memerlukan izin membaca objek pada bucket impor. Uji integrasi dijalankan dengan `NEXORA_TEST_DATABASE_URL` pada database termigrasi. Untuk ikut menguji unggah ke storage, set juga `NEXORA_TEST_S3_ENDPOINT`, `NEXORA_TEST_S3_BUCKET`, `NEXORA_TEST_S3_ACCESS_KEY`, dan `NEXORA_TEST_S3_SECRET_KEY` dengan konfigurasi bucket pengujian.

## Sinkronisasi API sumber

Integrations menampilkan ketujuh platform beserta profil yang disediakan untuk workspace. Owner mengizinkan atau mencabut koneksi. Owner dan Editor dapat memicu **Sync now**. Jadwal berjalan melalui River setelah izin aktif. Status **Sync complete** menandakan satu siklus feed selesai. Cakupan yang ditampilkan berasal dari konfigurasi profil.

Set `SOURCE_CONNECTOR_PROFILES` pada API dan worker dengan daftar profil yang terikat pada satu workspace dan satu akun penyedia. Kredensial diambil melalui nama variabel lingkungan pada `token_env`. Profil berikut hanya contoh konfigurasi lokal. Endpoint harus melayani kontrak feed di bawah. Gunakan endpoint HTTPS di deployment. HTTP diizinkan untuk alamat IP loopback dalam pengujian lokal.

```json
[
  {
    "workspace_id": "00000000-0000-4000-8000-000000000001",
    "id": "youtube-main",
    "platform": "youtube",
    "account": "authorized-channel",
    "endpoint": "http://127.0.0.1:8091/feed",
    "token_env": "NEXORA_YOUTUBE_FEED_TOKEN",
    "interval_minutes": 60,
    "streams": ["profiles", "posts", "comments"]
  }
]
```

Jadwal default 60 menit. Nilai 0 hanya menjalankan sinkronisasi manual. Worker memeriksa jadwal setiap menit. Profil yang berubah akun, endpoint, platform, atau cakupan memerlukan konfirmasi ulang Owner. Putar token melalui konfigurasi deployment. Provider yang menolak autentikasi menahan jadwal profil sampai percobaan manual berikutnya berhasil atau profil dihubungkan ulang.

### Kontrak feed

Adapter mengirim GET dengan header `Authorization: Bearer <token>` dan query `account`, `streams`, serta `checkpoint` dan `cursor` saat tersedia. Backfill pertama memakai parameter akun dan stream. Page berikutnya membawa cursor. Siklus inkremental membawa checkpoint dari siklus sebelumnya. Provider mengembalikan akun yang sama dan maksimum 500 record dalam respons JSON berukuran paling banyak 4 MiB.

```json
{
  "account": "authorized-channel",
  "records": [
    {
      "stream": "posts",
      "source_id": "post-123",
      "source_updated_at": "2026-01-10T08:00:00Z",
      "payload": { "title": "Contoh konten" }
    }
  ],
  "next_cursor": "",
  "next_checkpoint": "checkpoint-2026-01-10"
}
```

Page lanjutan mengisi `next_cursor`. Page terakhir mengisi `next_checkpoint`, termasuk saat tidak ada record baru. Gunakan ID stabil dan waktu pembaruan RFC 3339 yang meningkat ketika isi berubah. Worker menyimpan versi record ketika isi berubah, mengabaikan rekaman yang lebih lama, dan mencatat checkpoint akhir setelah page terakhir tersimpan. Pencabutan izin menyembunyikan riwayat generasi akun yang dicabut dan mencegah hasil dari job yang masih berjalan disimpan setelah pencabutan.

Worker dan API pada deployment memerlukan role PostgreSQL `nexora_source_connector`. Adapter feed bersama memerlukan layanan penyedia atau adapter platform yang menyajikan kontrak tersebut. Validasi akses dan rekonsiliasi nyata tiap platform dicatat pada [dokumen akses sumber](../docs/source-access.md).

### Adapter langsung dan penyedia

Profil tetap terlihat saat variabel `token_env` belum berisi kredensial. Alternatifnya, konfigurasi `token_file` menerima path absolut pada mount secret operator. Pilih salah satu field. API dan worker membaca token terkini setiap kali profil diperiksa atau halaman diambil. Rotasi dilakukan dengan mengganti file secara atomik. Jika aplikasi eksternal menangani refresh OAuth, aplikasi tersebut menulis access token baru ke file ini. Menghubungkan dan menjadwalkan profil tersebut perlu kredensial aktif. Pipeline baru menyimpan halaman di staging dan menerbitkan data bersama checkpoint akhir setelah satu siklus selesai.

| `adapter` | `account` | Field tambahan | Stream saat ini |
|---|---|---|---|
| `shopee` | ID toko | `partner_id`, `signing_key_env`, dan `token_env` berisi token seller | `catalog`, detail `orders`, `returns`, atau `reviews` per listing |
| `tiktok_shop` | Shop cipher Partner Center | Platform profil `tiktok_shop` atau `tokopedia`, `partner_id` berisi app key, `signing_key_env` dan token seller | `catalog` berdasarkan status per marketplace, atau detail `orders` dan `returns` menurut kanal pesanan |
| `marketplace_reviews` | Akun toko pada feed | `endpoint` URL feed berizin, `token_env` | `reviews` dengan kanal dan listing wajib dari feed |
| `feed` atau kosong | Akun dalam feed | `endpoint` URL feed | Stream feed yang dikonfigurasi |
| `x` | ID profil internal untuk pencarian | `query` pencarian X. `max_pages` opsional, default 2 halaman per siklus | `posts` |
| `x_profile` | ID akun numerik | Token X API | `profiles` dengan informasi akun dan metrik publik |
| `brandwatch` | ID project | `query` ID query | `posts` |
| `meltwater` | ID akun konfigurasi | `query` ID Saved Search dan `download_host` host HTTPS yang diizinkan untuk URL ekspor. Token hanya dikirim ke host API | `posts` |
| `licensed_social` | ID akun atau koleksi pada feed berlisensi | Endpoint kontrak NEXORA dan bearer token | `posts`, `comments`, `replies`, `hashtags`, `search` |
| `order_reconciliation` | ID akun pada feed rekonsiliasi | Endpoint kontrak NEXORA, bearer token, dan `order_profile` untuk profil orders native pada workspace dan platform yang sama | `reconciliation` |
| `licensed_purchase_identity` | ID akun pada feed transaksi berizin | Endpoint kontrak NEXORA, bearer token, dan `order_profile` yang menunjuk profil orders native dengan `catalog_store_id` | `purchase_identity` |
| `youtube` | ID video, ID channel, atau label pencarian | Google API key. `query` opsional hanya untuk pencarian | `comments` dengan opsi `replies`, atau salah satu dari `search`, `posts`, `profiles` |
| `instagram_hashtag` | ID akun profesional | URL Graph API berversi untuk akses via Facebook, token dan scope yang sesuai, `query` berisi hashtag tanpa # | `hashtags` dari Recent Media |
| `tiktok_display` | Open ID akun TikTok | Token OAuth dengan `user.info.basic` dan `video.list` | `posts` akun berizin |
| `instagram` | ID akun profesional untuk `posts` atau ID media berizin untuk `comments` | `endpoint` Graph API berversi dan token dengan izin yang sesuai | `posts`, `comments`, atau `comments` dan `replies` |

Untuk YouTube, set `streams` ke `["comments","replies"]` agar worker menelusuri halaman utas dan halaman balasan lewat endpoint terpisah. Balasan memakai ID komentar induk. Worker tetap memeriksa balasan pada utas lama agar menemukan aktivitas dalam jendela sinkronisasi. Untuk Instagram, buat profil terpisah berisi `streams: ["comments"]` untuk media yang dikelola akun profesional. Worker memakai cursor dari Meta dan meneruskan permintaan ke Graph API yang terkonfigurasi. Tambahkan `replies` ke profil komentar untuk membaca balasan tiap komentar. Rekaman menyimpan ID media dan, untuk balasan, ID komentar induk.

Jadwal X, Brandwatch, dan Meltwater memakai mode manual secara bawaan. Maksimum halaman membatasi panggilan X dalam satu siklus. Saat batas dicapai sebelum siklus selesai, checkpoint tetap berada pada siklus sebelumnya. Provider masih memerlukan akses nyata, verifikasi cakupan, dan pengaturan biaya pada akun produksi.

### Feed sosial berlisensi

Buat profil `adapter: "licensed_social"` dengan satu platform `x`, `tiktok`, `instagram`, atau `youtube`. Isi `endpoint` dengan URL feed yang memenuhi kontrak NEXORA dan pilih stream yang dicakup izin provider. Brandwatch dan Meltwater dengan respons mentah memakai profil masing-masing. Data mereka dapat masuk Social Stream melalui feed yang menerjemahkan respons ke kontrak ini.

Contoh rekaman dalam array `records` pada respons feed.

```json
{
  "stream": "replies",
  "source_id": "native-reply-id",
  "source_updated_at": "2026-01-02T10:00:00Z",
  "payload": {
    "platform": "youtube",
    "hidden": false,
    "published_at": "2026-01-01T10:00:00Z",
    "text": "Tekstur serum ini ringan.",
    "source_account": "native-channel-id",
    "parent_id": "native-comment-id",
    "thread_id": "native-video-id",
    "source_url": "https://www.youtube.com/watch?v=example",
    "metrics": { "likes": 0, "followers": 250 }
  }
}
```

Gunakan ID asli platform agar provider API, feed, dan CSV dapat dideduplikasi. Komentar dan balasan memerlukan `parent_id`. Isi `thread_id` dengan ID post utama jika diketahui. `text`, `source_account`, URL HTTPS pada host platform, dan metrik bersifat opsional. Metrik menerima bilangan bulat `likes`, `comments`, `shares`, `views`, dan `followers` dalam rentang 0–999.999.999.999.999. Abaikan field yang tidak diberikan provider. Gunakan waktu publikasi RFC 3339 untuk konten terbuka. Teks asli disimpan apa adanya.

Terbitkan penarikan menggunakan akun feed, stream, dan ID yang sama, `source_updated_at` yang lebih baru, serta payload berisi `platform` dan `hidden: true`. Jika konten pernah muncul pada beberapa stream, kirim penanda pada setiap stream tersebut. Snapshot yang memuat revisi sebelum penarikan kehilangan akses meskipun konten kemudian diterbitkan ulang. Run baru hanya mengambil halaman yang sudah diterbitkan penuh dan cocok dengan aturan monitoring aktif.

Setelah migrasi 044, feed dapat mengirim `creator_id` dan `campaign_id` sebagai ID eksplisit yang stabil di dalam profil sumber. Keduanya opsional dan dapat dikirim secara terpisah pada post, komentar, atau balasan jika atribusinya tersedia. Gunakan `creator_id` untuk kreator yang dikaitkan sumber dengan rekaman tersebut. `source_account` tetap menyimpan akun penulis. Gunakan `campaign_id` jika sumber mengaitkan rekaman dengan kampanye tertentu. Status afiliasi memerlukan bukti terpisah.

Social Stream mengelompokkan kreator dan kampanye secara terpisah menurut platform, profil feed, dan ID. Pembagi pangsa memakai semua mention dalam filter produk, platform, teks, tipe konten, dan periode aktif. Memilih satu kelompok membuka mention pendukung dari run yang sama. Atribusi berasal dari rekaman yang dipilih saat deduplikasi. Run lama hanya menampilkan atribusi yang tersimpan dalam snapshotnya.

### Sinkronisasi balasan provider

Terapkan migrasi 059. Untuk feed `licensed_social` yang dapat membuktikan asal balasan manusia, tambahkan `reply_store_id` dengan UUID toko di workspace, `reply_account_id` dengan ID akun asli platform, dan stream `replies`. Setelah konfigurasi berubah, Owner mengaktifkan kembali profil di Integrations agar binding baru berlaku. Jalankan sinkronisasi dan gunakan snapshot yang mengambil pertanyaan dari generasi profil tersebut.

Feed menandai `payload.human_response: true` hanya jika balasan benar-benar berasal dari petugas manusia pada akun yang diotorisasi. Balasan harus terbuka, memiliki teks, menyertakan `source_account` dan `parent_id` asli, serta mencatat `published_at`. Pertanyaan dari feed perlu menyertakan ID akun penanya yang berbeda dari akun penjawab. Balasan harus merujuk langsung ke ID pertanyaan yang ditugaskan, pada profil, generasi izin, dan toko yang sama. Jika feed tidak menyediakan bukti tersebut, gunakan pencatatan dan verifikasi manual.

Setelah semua halaman sinkronisasi diterbitkan, balasan terverifikasi paling awal muncul di tugas dan metrik. Aplikasi memakai waktu publikasi untuk menghitung selang respons serta waktu observasi pertama untuk waktu sinkronisasi. Catatan manual tetap tersimpan. Jika dua bukti valid, sistem memakai waktu jawaban paling awal. Penarikan balasan atau izin sumber mengeluarkan bukti terkait dari hasil. Jika masih ada bukti terverifikasi lain, sistem kembali menghitung dari bukti yang tersedia. Membuka tautan percakapan tidak mengirim balasan ke provider.

### Impor sosial untuk pilot

Owner memberi izin platform dan akun di **Integrations → Social CSV**. Owner dan Editor dapat mengirim berkas UTF-8 berukuran maksimal 2 MiB, meninjau hasil, mengunduh laporan baris gagal, dan mengonfirmasi baris yang valid. Impor mengharuskan akun yang sama di setiap baris. Gunakan ekspor akun yang diizinkan dan normalisasi menjadi format berikut.

```csv
account,source_id,content_type,published_at,text,source_url,parent_id
my-account,100,post,2026-01-01T12:00:00+07:00,Contoh post,https://x.com/my-account/status/100,
```

Tipe yang diterima adalah `post`, `comment`, dan `reply`. Komentar dan balasan membutuhkan ID induk. Baris yang dikonfirmasi dideduplikasi berdasarkan sumber, akun, dan ID asli. Pencabutan izin menyembunyikan rekaman dan batch dari generasi lama. Rekaman yang cocok dengan aturan aktif masuk ke analysis run. Untuk kontribusi utas, rantai komentar dan balasan pada CSV perlu mencapai post induk dari akun dan generasi izin yang sama. Rekaman yang rantainya belum lengkap tetap dihitung sebagai mention.

**Curated references** menyimpan permalink dan catatan analis pada koleksi workspace terpisah. Server tidak mengambil isi post dari tautan tersebut.

Untuk Shopee, profil `orders` mengambil ID pesanan lalu memuat detail dalam batch paling banyak 50. Rekaman menyimpan status, ID produk dan varian, SKU, kuantitas pembelian, dan harga jika tersedia. Detail yang belum lengkap menghentikan siklus sebelum checkpoint baru diterbitkan. Buat profil terpisah dengan `streams: ["reviews"]` dan isi `query` dengan ID listing Shopee. Review yang disembunyikan disimpan sebagai penanda tanpa teks atau rating. Rating yang tidak valid dihilangkan. Batas histori ulasan mengikuti respons Shopee.

Detail pesanan Partner Center menyimpan ID item, SKU, status, penanda hadiah bila tersedia, dan nilai harga yang disediakan. Pesanan TikTok Shop dan Tokopedia tetap dipisahkan menurut `commerce_platform`. Kanal yang tidak bisa dikenali menghentikan siklus untuk diperiksa. Adapter hanya menyimpan field transaksi yang dipilih. Alamat pengiriman, kontak pelanggan, nomor pelacakan, dan nama akun pemberi ulasan tidak ikut diproyeksikan. Rekaman transaksi belum dipakai untuk menghitung unit terjual neto.

Untuk menghubungkan item pesanan ke katalog, isi `catalog_store_id` pada profil order Shopee atau Partner Center di `SOURCE_CONNECTOR_PROFILES`. Nilainya adalah UUID toko katalog yang aktif di workspace dan kanal profil tersebut. Jika profil aktif untuk akun yang sama memilih toko berbeda, run menyimpan item tanpa pemetaan. Listing katalog harus memiliki ID eksternal dan SKU yang sama dengan sumber pada toko yang terikat. Run berikutnya menyimpan nama produk, nama varian, dan revisi listing pada saat capture.

Owner dapat membuka rincian item dari Overview dan mengikuti tautan ke Product Detail atau toko. Hitungan di tingkat produk mencakup pesanan berbeda yang memiliki item terpetakan pada produk itu. Satu pesanan berisi beberapa produk dapat muncul pada masing-masing produk. Cakupan produk menyediakan bukti pesanan, pembatalan penuh, dan kasus yang memiliki item terhubung ke produk itu. Partner Center menyediakan referensi item pesanan. Shopee memerlukan kecocokan unik pada listing pesanan, dengan varian atau SKU diperiksa jika tersedia. Item ambigu tetap terlihat di kasus tanpa pemetaan produk. Cakupan produk menampilkan nominal per item kasus jika tersedia. Nominal seluruh kasus tetap tersedia pada cakupan pesanan atau toko. Kuantitas yang diajukan belum menunjukkan barang diterima kembali.

### Retur dan refund marketplace

Untuk retur dan refund, buat profil terpisah dengan `streams: ["returns"]` per toko dan kanal. Shopee membaca daftar retur berdasarkan waktu pembaruan. TikTok Shop dan Tokopedia memakai Search Returns dengan akses `seller.return_refund.basic` serta akses Get Order Detail untuk memastikan kanal dari pesanan asal. Siklus gagal jika salah satu kanal di halaman tidak bisa dipastikan. Sinkronisasi pertama mencakup sekitar tujuh hari terakhir. Rekaman menyimpan status asli, ID pesanan, ID retur, nilai refund dan mata uang, serta referensi SKU atau baris transaksi jika dikirim platform. Status pengajuan, refund selesai, dan permintaan penggantian tetap terpisah dari hitungan unit. Nilai refund belum mengubah metrik penjualan.

Pada profil Shopee `returns`, aktifkan `reverse_tracking: true` untuk membaca bukti pengiriman balik. Perubahan konfigurasi ini memerlukan otorisasi ulang profil dan sinkronisasi baru. Worker membaca paling banyak sepuluh kasus per halaman dan meminta informasi logistik balik untuk kasus yang mendukung logistik dengan status ACCEPTED, REFUND_PAID, atau CLOSED. Bukti terbit jika ID retur cocok dan respons untuk retur normal dengan validasi seller melaporkan paket sampai. Observasi mengikuti jendela pembaruan daftar retur. Perubahan di logistik balik yang terjadi tanpa pembaruan daftar masih memerlukan jalur rekonsiliasi tambahan. [Referensi endpoint](https://partner.quantri360.com/docs/shopee/get-api-v2-returns-get-reverse-tracking-info)

Setelah migrasi 039, run baru menyimpan waktu paket sampai dan menampilkannya pada tab **Paket retur sampai** untuk Owner. Hitungan mengikuti cakupan run, produk, atau toko. Bukti paket sampai berada di tingkat kasus. Kuantitas pengajuan tetap tampil pada rincian item.

### Rekonsiliasi unit per item

Setelah migrasi 040, buat profil `adapter: "order_reconciliation"` dengan `streams: ["reconciliation"]`, `platform` Shopee, TikTok Shop, atau Tokopedia, serta `order_profile` yang menunjuk profil pesanan native untuk akun yang sama. Satu profil pesanan dapat terhubung ke satu feed rekonsiliasi. Owner perlu mengotorisasi feed di Integrations. Gunakan sumber berizin yang dapat merekonsiliasi pemenuhan pesanan dan penerimaan barang dengan bukti per item.

Gunakan [kontrak feed](#kontrak-feed) dengan satu record per pesanan. Gunakan ID pesanan asli sebagai `source_id`. Seluruh item diterbitkan sebagai satu revisi kumulatif untuk pesanan dan cutoff yang sama.

```json
{
  "stream": "reconciliation",
  "source_id": "order-101",
  "source_updated_at": "2026-01-12T00:00:00Z",
  "payload": {
    "platform": "shopee",
    "hidden": false,
    "as_of": "2026-01-11T00:00:00Z",
    "items": [
      {
        "line_id": "321",
        "sku": "SERUM-REG",
        "ordered_quantity": 2,
        "fulfilled_quantity": 2,
        "physical_returned_quantity": 1,
        "evidence_reference": "receipt-32"
      }
    ]
  }
}
```

Masukkan item jika pemenuhan dan retur fisiknya telah direkonsiliasi hingga `as_of`. Gunakan nol bila ledger memastikan belum ada unit yang diterima kembali hingga cutoff tersebut. Item dengan cakupan belum lengkap dihilangkan dari feed. Setiap item memerlukan ID baris asli, SKU seller, jumlah yang dipesan, jumlah terpenuhi, jumlah yang diterima kembali, dan referensi bukti. Jumlah yang diterima kembali harus berada di antara nol dan jumlah terpenuhi. Jumlah terpenuhi tidak boleh melebihi jumlah yang dipesan. Satu record menerima maksimal 500 item unik.

Analysis run mencocokkan profil, ID pesanan, ID baris yang unik, SKU, dan kuantitas pesanan untuk pesanan yang telah terpenuhi. Cutoff rekonsiliasi harus mencakup waktu pembaruan rekaman pesanan yang dipakai run. Unit neto dihitung dari unit terpenuhi dikurangi retur fisik yang diterima. Pembatalan terkonfirmasi tetap bernilai nol. Bukti item menampilkan cutoff, referensi ledger, dan revisi sumber.

Overview serta rincian produk dan toko menjumlahkan unit neto dari snapshot pesanan yang sama. Ringkasan menampilkan total jika rincian tersedia untuk semua pesanan dalam cakupan dan semua item dalam cakupan memiliki bukti neto. Jika cakupan sebagian, ringkasan menampilkan subtotal item yang memiliki bukti, jumlah item tercakup, dan jumlah pesanan yang tidak memiliki rincian jika ada. Pada Product Detail, cakupan mengikuti item yang terpetakan ke produk dalam snapshot. Rentang cutoff menggambarkan waktu bukti rekonsiliasi yang dijumlahkan. Nol dari pembatalan terkonfirmasi tetap dihitung sebagai item dengan bukti. Ringkasan tetap sama ketika pengguna mengganti tab transaksi atau halaman hasil.

Untuk menarik bukti, kirim record pada ID pesanan yang sama, `source_updated_at` lebih baru, dan payload `platform` serta `hidden: true`. Saat izin feed dicabut atau bukti ditarik, snapshot menyembunyikan hasil rekonsiliasi tersebut. Pesanan native yang masih berizin tetap dapat dibuka.

### Pemeriksaan informasi listing

Setelah migrasi 041, sinkronkan profil native Shopee `catalog` dan `reviews` pada akun seller yang sama. Ikat akun ke toko katalog melalui `catalog_store_id` pada salah satu profil Shopee `orders`, `catalog`, atau `reviews`. Listing katalog harus mencantumkan ID listing eksternal dan produk yang terpetakan. Akun atau produk dengan pemetaan ambigu dilewati.

Di Customer Voice, run Business atau Combined mengambil listing dengan minimal dua ulasan yang mengandung pertanyaan tentang topik yang sama pada periode run. Pemeriksaan menyimpan jumlah ulasan, hingga tiga kutipan asli, judul, deskripsi, atribut yang terbaca, dan waktu snapshot listing. Saran uji judul tersedia jika SKU satuan cocok dengan katalog, ukuran ml atau g yang terpetakan muncul di deskripsi atau atribut, dan judul belum memuat ukuran.

Migrasi 042 menambahkan topik cara pakai dan komposisi pada run baru. Pemeriksaan mencocokkan teks dari atribut yang relevan ke deskripsi setelah menyeragamkan kapitalisasi dan tanda baca. Jika teks atribut belum ditemukan secara utuh, Customer Voice meminta pemeriksaan deskripsi. Listing tanpa snapshot atau atribut yang mendukung topik menampilkan pemeriksaan manual. Satu ulasan dapat muncul pada beberapa topik. Hitungan masing-masing topik menunjukkan ulasan unik dalam topik tersebut.

Waktu snapshot menunjukkan kapan konten listing diamati. Perubahan konten yang biasa terlihat pada run baru. Jika sumber listing dicabut, hasil yang memakai snapshot itu disembunyikan. Jika sumber ulasan dicabut, akses hasil run diperiksa ulang.

#### Pemetaan TikTok Shop dan Tokopedia

Setelah migrasi 043, buat profil `marketplace_reviews` berizin seperti pada [kontrak feed ulasan](#feed-ulasan-marketplace). Buat profil Partner Center `product_content` pada workspace dan platform yang sama. Isi `query` dengan ID produk Partner Center, `listing_reference` dengan ID eksternal listing yang sudah dicocokkan dengan feed, dan `catalog_store_id` dengan UUID toko katalog. Nilai `listing_reference` harus sama dengan `source_listing_id` pada feed ulasan dan ID eksternal pada pemetaan listing NEXORA. Isi `listing_review_profile` dengan ID profil feed tersebut. Aktifkan kedua profil di Integrations.

Contoh profil Tokopedia berikut memakai ID produk Partner Center dan ID listing yang berbeda.

```json
{
  "workspace_id": "00000000-0000-4000-8000-000000000001",
  "id": "tokopedia-serum-content",
  "adapter": "tiktok_shop",
  "platform": "tokopedia",
  "account": "seller-shop-cipher",
  "partner_id": "partner-app-key",
  "signing_key_env": "PARTNER_SIGNING_KEY",
  "token_env": "PARTNER_ACCESS_TOKEN",
  "streams": ["product_content"],
  "query": "12345",
  "listing_reference": "external-listing-67890",
  "listing_review_profile": "tokopedia-seller-reviews",
  "catalog_store_id": "00000000-0000-4000-8000-000000000002"
}
```

Satu feed dapat memasok ulasan beberapa listing untuk satu akun seller dan toko katalog. NEXORA memakai konten produk yang berstatus `ACTIVATE` pada kanal yang terhubung. Perubahan akun atau endpoint feed ulasan memerlukan otorisasi ulang untuk profil konten yang terikat. Jika snapshot konten belum tersedia, pemeriksaan yang sudah memiliki atribusi ulasan tetap dapat meminta pemeriksaan manual. [Referensi status listing Partner Center](https://partner.tiktokshop.com/docv2/page/activate-products-202309)


Owner dapat memeriksa pesanan melalui **Integrations → API connections → Look up a synced order** atau endpoint `GET /api/workspaces/{workspaceId}/source-connections/{profile}/order-evidence?order_id=...`. Tampilan memakai revisi termutakhir dari generasi aktif dan mengaitkan kasus retur berdasarkan ID pesanan, kanal, dan akun yang sama. Pembatalan terkonfirmasi menampilkan nol unit neto. Item lain menampilkan unit neto belum tersedia. Nominal kasus mempertahankan mata uang dan status sumber. Kasus yang diajukan ulang tetap terlihat dengan referensi kasus sebelumnya bila tersedia, tanpa dijumlahkan. Editor memerlukan grant khusus untuk rincian transaksi, yang belum tersedia di jalur ini.


### Feed ulasan marketplace

Buat satu profil per toko dan kanal dengan `adapter: "marketplace_reviews"`, `platform: "tiktok_shop"` atau `"tokopedia"`, serta `streams: ["reviews"]`. Adapter ini juga menerima `"shopee"` jika memakai penyedia berizin. Atur `account`, `endpoint`, dan nama variabel kredensial pada `token_env`. API dan worker memakai konfigurasi yang sama. Profil tampil di Integrations dalam status konfigurasi diperlukan sampai token tersedia. Endpoint menerima kontrak feed NEXORA. Bila penyedia memakai format berbeda, layanan integrasi penyedia menerjemahkannya ke kontrak berikut.

```json
{
  "account": "seller-id",
  "records": [
    {
      "stream": "reviews",
      "source_id": "review-123",
      "source_updated_at": "2026-12-20T10:00:00Z",
      "payload": {
        "marketplace": "tokopedia",
        "source_review_id": "review-123",
        "source_listing_id": "listing-456",
        "published_at": "2026-12-19T08:00:00Z",
        "hidden": false,
        "rating": 4,
        "text": "Contoh isi ulasan.",
        "variant_id": "sku-789",
        "verified_purchase": true,
        "reviewer_visibility": "masked"
      }
    }
  ],
  "next_checkpoint": "checkpoint-1"
}
```

Feed harus memberikan kanal asal ulasan dari sumber. Listing yang tampil di kedua kanal dapat memiliki ulasan pada kanal yang berbeda. ID ulasan, ID listing, kanal, waktu publikasi, dan status `hidden` wajib tersedia. Rating, teks, varian, status pembelian terverifikasi, dan visibilitas reviewer bersifat opsional. Label visibilitas yang didukung adalah `anonymous`, `masked`, dan `public`. Nama, profil, kontak, dan media reviewer tidak disimpan oleh adapter ini. Rating di luar 1–5 dihilangkan agar ulasan masih bisa digunakan sebagai teks. Saat sumber menyembunyikan ulasan, kirim rekaman dengan `hidden: true` dan waktu pembaruan yang lebih baru. Rekaman terkini hanya mempertahankan identitas ulasan, listing, kanal, waktu publikasi, dan penanda tersembunyi.

Di **Integrations → API connections**, buka **Preview synced reviews** pada profil ulasan aktif setelah siklus pertama selesai. Pratinjau menampilkan hingga 20 rekaman terakhir yang dipublikasikan dalam profil tersebut. Ulasan tersembunyi muncul sebagai penanda dengan ID listing dan waktu publikasi. Pencabutan izin menyembunyikan pratinjau untuk generasi tersebut.

Uji simulasi dua siklus untuk dua kanal dengan `go test ./internal/connectors -run TestMarketplaceReviewsPublishChannelsIndependently` dari `backend` dengan `NEXORA_TEST_DATABASE_URL` menunjuk ke PostgreSQL yang sudah dimigrasi. Fixture memakai server HTTP loopback dan tidak memerlukan akses provider.


### Katalog TikTok Shop dan Tokopedia

Buat profil `adapter: "tiktok_shop"` dengan `streams: ["catalog"]` untuk setiap toko dan kanal. Gunakan shop cipher, app key, referensi signing key, dan token seller dengan akses Product Basic. Worker membaca [Search Products](https://partner.tiktokshop.com/docv2/page/search-products) untuk semua status. Sinkronisasi pertama meliputi histori katalog yang diberikan API. Siklus berikutnya mengambil perubahan dari checkpoint dengan overlap satu menit. Default 20 halaman per siklus, dengan 100 produk per halaman. `max_pages` dapat diatur sampai 100.

Respons memuat `partner_product_id`, judul, status sumber pada kanal yang dipilih, beserta ID SKU dan seller SKU jika tersedia. Adapter membaca status TikTok Shop dari `status` dan status Tokopedia dari `integrated_platform_statuses`. Jika respons yang lebih baru masih mengenali produk di kanal lain, namun kanal profil hilang, produk yang pernah tercatat pada profil itu mendapat revisi `channel_present: false`. Produk yang belum pernah tercatat di kanal profil tidak mendapat rekaman. Status terhapus yang disampaikan API disimpan sesuai sumber. Ketidakhadiran produk di seluruh hasil sinkronisasi saja tidak dianggap sebagai penghapusan.

Rekaman katalog ini disimpan sebagai snapshot sumber. Untuk memasangkan listing Tokopedia dengan ulasan, diperlukan pemetaan ID listing Tokopedia ke ID produk Partner Center. Harga, stok per kanal, deskripsi lengkap, dan pemetaan ke katalog master belum tercakup di adapter ini.


### Katalog Shopee

Buat profil `adapter: "shopee"` dan `streams: ["catalog"]` dengan ID toko, ID partner, referensi signing key, dan token seller yang mendapat izin membaca produk. Worker menelusuri [Get Item List](https://partner.quantri360.com/docs/shopee/get-api-v2-product-get-item-list), mengambil [Get Item Base Info](https://partner.quantri360.com/docs/shopee/get-api-v2-product-get-item-base-info) per batch, dan mengambil [Get Model List](https://www.kgcang.com/library/doc/sources%2Fshopee%2Fprofile.shopee.api_reference%2Fproduct%2Fv2-product-get-model-list) untuk produk bervarian. Sinkronisasi pertama menelusuri katalog toko. Siklus berikutnya memakai waktu pembaruan produk, dengan overlap satu menit dan jendela maksimal tujuh hari per siklus agar pemulihan dari checkpoint lama berjalan bertahap. Satu halaman berisi sepuluh produk. `max_pages` membatasi halaman per siklus dengan nilai bawaan 100.

Snapshot menyimpan ID listing Shopee, status, judul, SKU, kategori, atribut, teks deskripsi, serta opsi dan SKU varian jika tersedia. Harga mempertahankan presisi desimal dan mata uang sumber. Stok tersedia memakai ringkasan Shopee sehingga stok nol tetap berbeda dari stok yang tidak diberikan. Status penghapusan yang dilaporkan Shopee menghasilkan penanda tanpa detail produk. Jika detail produk atau varian yang diperlukan belum lengkap, siklus berhenti sebelum menerbitkan checkpoint baru.

Waktu pembaruan produk dari Shopee disimpan dalam `update_time`. Snapshot mencatat harga dan stok yang teramati ketika produk dibaca. Perubahan harga atau stok yang tidak ikut muncul pada daftar pembaruan produk masih memerlukan jalur pembaruan tambahan. Snapshot belum dipetakan otomatis ke katalog master.


### Pencarian dan profil sosial

Untuk YouTube, buat profil `search` dengan `query` dan label akun internal, atau masukkan ID channel sebagai `account` dan kosongkan `query` untuk pencarian dalam satu channel. Search memakai jendela waktu, menyusuri cursor yang dikembalikan Google, lalu mengambil detail statistik hingga 50 video per panggilan. Profil `posts` menerima satu ID video untuk penyegaran statistik video yang sudah diketahui. Profil `profiles` menerima ID channel. Hitungan yang tidak diberikan API tetap kosong. Mode pencarian dijalankan manual secara bawaan karena memakai kuota tersendiri. [Search](https://developers.google.com/youtube/data/reference/rest/v3/search/list) · [Videos](https://developers.google.com/youtube/data/reference/rest/v3/videos/list) · [Channels](https://developers.google.com/youtube/data/reference/rest/v3/channels/list)

Untuk Instagram, profil `instagram_hashtag` melakukan pencarian ID hashtag, lalu membaca Recent Media dari akun profesional berizin. Sinkronisasi memakai jendela terbaru yang diberikan API. Data yang diterima mencakup caption, waktu publikasi, URL, dan metrik bila tersedia. Hasil terikat pada hashtag profil. [Panduan request Recent Media](https://www.tryadeli.com/blog/instagram-hashtag-search-api)

Untuk X, profil `x_profile` membaca akun tertentu dan metriknya sesuai akses token. Saat sumber menandai akun sebagai protected, snapshot terkini berupa penanda tanpa nama, deskripsi, atau metrik. Profil pencarian tetap menerima kueri X, termasuk kueri percakapan, dan memperbarui metrik untuk post yang ditemukan kembali dalam jendela sinkronisasi. [User Lookup](https://docs.x.com/xdks/typescript/reference/clients/users) · [Post Search](https://docs.x.com/x-api/posts/search/introduction)

Setelah migrasi 038, jalankan profil `x_profile` atau profil YouTube `profiles` untuk ID penulis yang ingin ditampilkan. Run baru mencocokkan profil terbit dengan ID asli penulis mention native pada kanal yang sama. Video YouTube memakai ID kanal penerbit. Komentar dan balasan memakai ID kanal penulis yang diberikan API. Social Stream menampilkan nama publik, handle X bila tersedia, waktu observasi, dan jumlah pengikut atau subscriber. Angka subscriber YouTube mengikuti pembulatan yang dilaporkan API. [YouTube Comments](https://developers.google.com/youtube/data/reference/rest/v3/comments) · [YouTube Channels](https://developers.google.com/youtube/data/reference/rest/v3/channels)

Perubahan nama atau jumlah pengikut biasa muncul pada run baru. Jika akses profil dicabut, akun X menjadi protected, kanal YouTube ditarik, atau hitungan subscriber yang sebelumnya terlihat disembunyikan, snapshot menahan profil terkait. Mention yang masih berizin tetap bisa dibuka dengan metrik kontennya. Run baru untuk kanal YouTube yang menyembunyikan subscriber masih dapat menampilkan nama kanal publik.

Integrations → API connections → **Sync coverage** menampilkan jumlah rekaman yang telah diterbitkan per stream pada generasi akses aktif. Stream dengan siklus sukses yang menghasilkan nol rekaman menampilkan nol. Sebelum siklus pertama selesai, ringkasan belum tersedia. Setelah pencabutan izin, hitungan dan waktu rekaman dari generasi itu hilang. Waktu yang ditampilkan adalah waktu pembaruan atau observasi rekaman, sesuai adapter. Ini belum menyatakan seluruh histori sumber telah tercakup.


Untuk mengambil detail listing Partner Center, buat profil terpisah dengan `streams: ["product_content"]` dan isi `query` dengan ID produk Partner Center. Worker mengambil status per kanal, judul, deskripsi sebagai teks, atribut, SKU, serta harga dan stok yang dilaporkan untuk konteks TikTok Shop. Pada profil Tokopedia, SKU dan konten katalog tetap tersimpan sesuai statusnya. Harga dan inventaris yang belum terverifikasi untuk Tokopedia tetap kosong. [Get Product](https://partner.tiktokshop.com/docv2/page/6509d85b4a0bb702c057fdda)


## Analysis run

Jalankan migrasi terbaru, API, dan worker River. Login database API dan worker memerlukan keanggotaan role `nexora_analysis`. Antrean `workspace_analysis` menerima snapshot bukti yang ditulis dalam transaksi pengajuan run. Worker menerbitkan agregat dan hasil dalam satu transaksi. Nomor permintaan, alih-alih urutan selesainya worker, menentukan hasil valid terbaru untuk setiap cakupan. Pengajuan memakai ID dari klien supaya retry transport dapat memakai permintaan yang sama.

Untuk menjalankan fixture penerimaan Tahap 5 pada database pengujian yang termigrasi, gunakan `NEXORA_TEST_DATABASE_URL=… go test ./internal/analysis -run TestStage5SerumFixture -v`. Fixture berjalan dalam transaksi yang dibatalkan setelah tes. Tes browser `sales-integrations.spec.ts` menguji jalur dari konfirmasi CSV sampai bukti dan pencabutan izin.

### Market Trends

Pilih run Market atau Combined yang sudah selesai. Pencarian topik mencocokkan frasa literal pada teks mention tanpa membedakan huruf besar dan kecil. Sampel menggunakan snapshot sehingga filter produk, platform, dan aturan monitoring mengikuti rekaman yang ditangkap pada run. Aturan kategori dapat dipilih untuk menetapkan cakupan sampel. Mention tanpa kecocokan topik tetap menjadi pembagi pangsa.

Periode pembanding berakhir sehari sebelum periode run dan mencakup jumlah hari yang sama. Utas dominan dipilih berdasarkan jumlah mention topik pada periode run. Pengeluaran utas memakai pasangan platform dan ID utas, lalu menghitung ulang jumlah topik dan seluruh mention pada kedua periode. Perubahan ditampilkan ketika kedua periode memiliki mention dari himpunan sumber dan generasi izin yang sama. Hitungan ID kampanye membantu meninjau konteks promosi bersama bukti lain.

### Benchmark percakapan

Gunakan aturan monitoring yang terkait langsung dengan produk sendiri dan aturan terpisah yang menargetkan produk kompetitor tertentu. Pilih pembanding melalui Competitors atau simpan default di katalog, lalu buat run Market atau Combined. Benchmark membaca produk, revisi, default, dan mention dari snapshot run tersebut. Pemilihan pembanding selama review berlaku untuk tampilan saat itu.

Volume, sinyal sentimen berbasis frasa, dan bukti per tema mengikuti periode run serta filter platform. Benchmark mengeluarkan mention dengan atribusi ganda dan target kompetitor yang hanya mencakup nama brand. Perbandingan langsung mensyaratkan kategori sama dan himpunan sumber teramati yang sama, termasuk generasi izin masing-masing sumber.

### Benchmark listing

Di halaman Benchmark, Owner atau Editor dapat memilih **Catat observasi listing** untuk produk sendiri atau pembanding. Catat marketplace, varian, waktu pengamatan, dan tautan HTTPS atau ID bukti. Isi harga normal dan promo dalam rupiah atau rating yang tersedia. Isi atribut kemasan jika terlihat pada sumber. Buat run Market atau Combined yang periodenya mencakup waktu pengamatan. Untuk setiap hari dalam periode tersebut, run menyimpan observasi terakhir per produk, marketplace, rujukan, dan varian. Viewer dapat membuka bukti yang tersimpan.

Harga normal per satuan dan harga promo per satuan masing-masing memerlukan harga sejenis dari kedua listing. Kategori, marketplace, hari pengamatan dalam zona waktu run, ukuran, satuan, jumlah isi, konsentrasi, dan status tester harus cocok. Listing yang belum memenuhi syarat tetap menampilkan harga dan rating yang tersedia.

### Audience Insights dan Opportunity Matrix

Buat run Market atau Combined setelah migrasi 047. Audience Insights menghitung percakapan unik dengan label mencoba, bepergian, anggaran, dan hadiah. Satu kutipan dapat muncul pada beberapa kelompok. Bukti irisan mengikuti filter produk, platform, aturan monitoring, dan pengecualian utas yang sama.

Opportunity Matrix menghitung permintaan mini dari seluruh percakapan dalam sampel terpilih. Untuk kepuasan ukuran, pilih produk pada run Combined agar ulasan terpetakan menjadi sampel. Pembilang berisi ulasan positif tentang ukuran. Pembagi mencakup ulasan ukuran positif, negatif, dan netral. Ulasan yang memuat label positif dan negatif tampil dalam bukti konflik. Status Insufficient Data mempertahankan sampel percakapan saat pembagi ulasan kosong. Matriks menampilkan angka deskriptif tanpa skor otomatis.

### Pemeriksaan katalog dan Monitor List

Buat run Market atau Combined setelah migrasi 048. Pilih produk dan masukkan ukuran target satuan dalam ml di Opportunity Discovery. Snapshot menyimpan toko aktif serta SKU dengan revisi listing dan varian. Untuk toko dengan profil impor katalog yang dipetakan, SKU harus terlihat aktif pada referensi listing yang sama. Impor yang gagal, belum siap, atau kehilangan izin membatasi penilaian. Toko manual dapat diperiksa berdasarkan pemetaan katalog.

Owner atau Editor dapat mengonfirmasi kelengkapan setelah memeriksa semua toko aktif dan listing produk. Konfirmasi berlaku untuk produk dan ukuran pada snapshot run itu. Jika ada permintaan dan SKU satuan cocok, Ready to test menyarankan pemeriksaan informasi listing. Jika katalog terkonfirmasi lengkap dan pencarian tidak menemukan pasangan, Ready to test menawarkan uji minat. Bundel dan tester berukuran sama masuk pemeriksaan varian. Monitor List menyimpan alasan serta filter dan membuka kembali review dalam konteks run yang sama.

### Prioritas peluang

Setelah migrasi 050, pilih **Simpan untuk prioritas** pada peluang dengan produk dan ukuran target. Owner atau Editor menentukan estimasi upaya beserta alasannya. Peluang yang sudah dipantau ikut tampil dengan filter dan alasan yang tersimpan. Urutan memakai jumlah sumber independen, lalu SKU cocok, upaya rendah ke tinggi, dan bukti terbaru. Kemunculan utas yang sama pada beberapa profil dihitung sekali. Peluang yang seluruh bukti pendukungnya terkonsentrasi pada satu utas tetap berada di Monitor List.

Pilih **Pindahkan ke urutan teratas** saat tim mengubah prioritas dalam daftar. **Gunakan urutan otomatis** mengembalikan aturan snapshot. Kedua tindakan menyimpan alasan pada riwayat untuk produk, ukuran, filter, dan run yang sama.

### Segmen pembelian ulang

Setelah migrasi 049, konfigurasikan profil `licensed_purchase_identity` dengan `streams: ["purchase_identity"]` dan `order_profile` yang menunjuk profil pesanan native untuk toko, workspace, dan marketplace yang sama. Profil pesanan memerlukan `catalog_store_id`. Owner mengotorisasi feed di Integrations. Gunakan referensi pelanggan pseudonim yang diterbitkan sumber berizin dan stabil dalam satu akun toko. Format referensi adalah awalan `cust_` diikuti 16–120 karakter alfanumerik ASCII, garis bawah atau tanda hubung. Feed menyertakan ID pesanan native sebagai `source_id`. Utamakan validasi pasangan pesanan dan cakupan izin sebelum membuat run.

```json
{
  "stream": "purchase_identity",
  "source_id": "pesanan-123",
  "source_updated_at": "2026-01-12T09:00:00Z",
  "payload": {
    "platform": "shopee",
    "hidden": false,
    "customer_ref": "cust_fixture_6jj_7021"
  }
}
```

Terbitkan pembaruan `hidden: true` untuk menarik pasangan pesanan. Snapshot Business atau Combined mengelompokkan pesanan native terdeduplikasi yang selesai atau terkirim serta dibuat dalam periode run. Kelompok pembelian ulang berisi pelanggan dengan minimal dua pesanan dalam toko dan sumber yang sama. Audience Insights menampilkan cakupan pesanan ber-ID serta bukti berupa referensi pesanan dan nomor kelompok lokal. Akses segmen dan bukti mengikuti izin Owner. Snapshot berhenti tersedia jika sumber yang dipakai dicabut atau revisi pengaitan pelanggan berubah. Gunakan run baru setelah perubahan bukti.

### Analysis Library dan Saved Results

Setelah migrasi 051, buka AI Insights dan pilih run yang selesai. Product Complaints memakai percakapan pada run Market atau Combined serta ulasan pada run Business atau Combined. Competitor Comparison dan Variant Opportunities memakai run Market atau Combined. Pratinjau mengikuti produk, kanal, pembanding atau toko yang dipilih, serta tanggal dan zona waktu snapshot.

Pratinjau memakai perhitungan SQL dan label frasa yang tersimpan pada run. Owner atau Editor dapat menyimpan hasil. Server menghitung laporan dengan parameter yang sama dan menyimpan versi serta konteks bukti. Saved Results dapat dibuka kembali oleh anggota workspace selama bukti sumber masih berizin. Setelah izin dicabut, daftar menampilkan status ketersediaan tanpa membuka hasil.

### Periode dan kuota run

Setelah migrasi 052, Owner dan Editor dapat membuat run dari Analysis Library. Preset 7, 28, dan 90 hari memakai hari kalender penuh hingga kemarin dalam zona waktu workspace. Pratinjau menampilkan dua tanggal yang akan disimpan. Jika tanggal efektif berubah sebelum pengajuan, periksa pratinjau baru. Tanggal kustom memakai kedua batas tanggal yang diisi pengguna.

Operator dapat mengatur kapasitas bulanan pada `workspace_analysis_limits.monthly_capacity`. Workspace tanpa konfigurasi tetap mencatat pemakaian. Job antre atau berjalan memakai satu reservasi pada bulan pengajuan. Job gagal atau batal melepas reservasi, dan job yang menerbitkan hasil mengubahnya menjadi satu pemakaian. Retry pada bulan berikutnya memakai reservasi bulan percobaan baru. Saldo ini memakai konfigurasi workspace dan riwayat run.

Batalkan job yang masih antre atau berjalan melalui Analysis Library. Job gagal dapat diulang dengan ID run, tanggal, dan bukti yang sama selama izin snapshot berlaku. Setiap retry menaikkan nomor percobaan sehingga job lama tidak dapat menerbitkan hasil untuk percobaan baru. Ketersediaan Saved Results mengikuti izin sumber masing-masing run.

### Ask AI

Buka Ask AI dari pratinjau atau Saved Results. Panel mewarisi produk, periode efektif, jenis bukti, kanal, dan toko dari laporan. Kontrol **@ Konteks** mengubah filter untuk pertanyaan berikutnya. Fokus pertanyaan sebelumnya berlaku selama konfigurasi panel tetap sama. Sesi pertanyaan berada di panel aktif dan tidak disimpan ke basis data.

Untuk mengaktifkan provider opsional, atur `OPENAI_API_KEY` dan `OPENAI_ASK_AI_MODEL` pada proses API. Pilih model Responses API yang mendukung Structured Outputs. Provider menerima pertanyaan yang diketik, nama template, dan fokus sebelumnya jika ada. Server memakai keluaran hanya untuk memilih fokus. Angka, kategori, identitas produk atau toko, teks bukti, dan referensi Evidence dari snapshot tetap di Nexora. Permintaan memakai `store: false`. [OpenAI Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs) · [OpenAI data controls](https://developers.openai.com/api/docs/guides/your-data)

Saat provider belum dikonfigurasi atau gagal, aturan lokal memilih fokus dan tetap menampilkan metrik SQL yang berizin. API memeriksa kembali akses setelah provider selesai sebelum mengirim jawaban. Observation, Hypothesis, Suggested Test, dan bukti mengikuti template dalam konteks yang dipilih.

### Klasifikasi model

Untuk mengaktifkan klasifikasi konten, atur `OPENAI_API_KEY` dan `OPENAI_CLASSIFICATION_MODEL` dengan nilai yang sama pada proses API dan worker, lalu terapkan migrasi 053. Gunakan ID snapshot model yang mendukung Responses API dan Structured Outputs agar hasil evaluasi dapat direproduksi. Provider menerima teks, jenis sumber, dan nomor urut lokal setiap batch dengan `store: false`. Pemilik workspace mengonfirmasi bahwa izin sumber dan kebijakan workspace mengizinkan pemrosesan teks oleh OpenAI sebelum memulai atau mengulang job. [OpenAI Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs) · [OpenAI data controls](https://developers.openai.com/api/docs/guides/your-data)

Di Analysis Library, pilih run yang sudah selesai dan buka **Klasifikasi konten**. Job memproses percakapan dan ulasan dari periode berjalan, melewati teks kosong atau di atas 4.000 karakter. Setiap label menyimpan kaitan ke Evidence. Job menyimpan model, versi prompt, versi taksonomi, konfigurasi, dan progres. Hasil muncul setelah seluruh sampel selesai. SQL menghitung setiap label dan Evidence membuka kutipan pada cakupan yang sama. Satu kutipan dapat memiliki beberapa label topik, aspek, atau kebutuhan.

Saat provider gagal setelah percobaan otomatis, pemilik dapat melanjutkan job dari batch terakhir yang tersimpan. Retry memakai model dan versi yang sama. Untuk mengganti model atau versi, buat run baru dari sumber yang tersedia. Template SQL, laporan tersimpan, dan bukti yang izinnya masih aktif tetap dapat dibuka jika klasifikasi gagal.

### Evaluasi sentimen

Siapkan berkas JSON held-out dengan `dataset_version` dan array `records`. Setiap record memiliki `id` unik, `sentiment` berlabel manusia (`positive`, `negative`, atau `neutral`), `text` untuk mode prediksi, serta `tags` opsional seperti `slang`, `negation`, atau `mixed`. Gunakan minimal 60 mention yang terpisah dari data tuning dan mencakup ketiga kelas. Pisahkan contoh ambigu untuk review dan catat bagaimana penilai menyelesaikan perbedaan.

Jalankan dari direktori `backend` dengan prediksi yang sudah tersedia. Berkas prediksi berisi `model`, `prompt_version`, `taxonomy_version`, `configuration`, dan array `predictions` dengan `id` dan `sentiment` untuk setiap ID held-out.

```bash
go build -o /tmp/nexora-eval-sentiment ./cmd/eval-sentiment
/tmp/nexora-eval-sentiment -gold holdout.json -predictions predictions.json > report.json
```

Atau jalankan model yang dikonfigurasi secara langsung jika penggunaan data uji oleh OpenAI sudah diizinkan.

```bash
/tmp/nexora-eval-sentiment -gold holdout.json -predict > report.json
```

Laporan mencatat macro-F1, dukungan dan skor per kelas, confusion matrix dengan label aktual pada baris, serta ID dan tag untuk peninjauan salah klasifikasi. Prediksi `unclassified` mengurangi recall kelas aktual. Exit code 0 berarti lulus batas 0,75, 1 berarti di bawah batas, dan 2 berarti input atau proses gagal. Holdout berlabel manusia dan hasil evaluasi aktual belum tersedia dalam repositori.

### Decisions

Terapkan migrasi 060. Buka **Buat usulan keputusan** dari Saved Results atau prioritas peluang tersimpan. Owner dan Editor memilih indikator yang memiliki data, menetapkan petugas serta Review Date, lalu dapat membuka kembali keputusan dari tab **Decisions** di AI Insights. Keputusan menyimpan periode efektif, definisi indikator, dan rujukan Evidence dari snapshot sumber. Akses mengikuti izin sumber yang berlaku.

Owner menyetujui usulan dan mengelola penugasan, penundaan, kelanjutan, atau pembatalan. Owner dan petugas yang ditunjuk mencatat listing, waktu efektif, serta rujukan pelaksanaan. API menyimpan hari penuh pertama menurut zona waktu snapshot. Pembaruan memakai revisi terakhir dan mengembalikan HTTP 409 untuk revisi usang. Koreksi tampil di riwayat bersama catatan pelaksanaan sebelumnya.

### Evaluasi hasil keputusan

Terapkan migrasi 061. Setelah pelaksanaan dicatat, Owner memilih snapshot selesai di **Evaluasi hasil**. Jika perlu, buat run dengan tanggal kustom dari Analysis Library. Periode tindak lanjut dimulai pada hari penuh pertama atau sesudahnya, dengan durasi yang sama seperti baseline. Nexora memeriksa jenis analisis, zona waktu, mode data, versi metode, aturan pemantauan, dan sumber yang teramati dalam sampel indikator.

Evaluasi yang sebanding menampilkan hitungan atau proporsi kedua periode dan selisihnya. Bukti dapat dibuka dari masing-masing snapshot sesuai izin yang berlaku. API menyimpan hasil dengan ID keputusan, revisi pelaksanaan, snapshot tindak lanjut, dan peninjau. Koreksi pelaksanaan menandai hasil sebelumnya untuk dihitung ulang. Jika ada perubahan cakupan atau sampel belum memadai, layar menampilkan alasannya dan menahan hasil perbandingan baru.

### Reports

Terapkan migrasi 062 dan jalankan API serta worker Nexora. Dari **Reports**, pilih snapshot Business atau Both dan filter produk maupun toko. Tabel dan CSV memakai periode efektif snapshot, unit dari impor CSV, rata-rata rating, jumlah ulasan, serta hitungan sentimen berdasarkan bintang. Ulasan tanpa bintang tetap masuk jumlah ulasan. Owner dan Editor dapat menyimpan tampilan pribadi untuk membuka snapshot dan filter yang sama dari sesi lain.

Owner dapat langsung membuat ekspor atau memberi izin ekspor kepada Editor. API menerima permintaan dengan HTTP 202 dan ID job. Worker River menyiapkan CSV agregat dan menyimpan hasilnya di PostgreSQL untuk diunduh oleh pemohon. Pencabutan izin atau akses sumber membatasi unduhan, termasuk untuk pekerjaan yang sudah selesai.

### Pemantauan terjadwal

Terapkan migrasi 063–064 dan jalankan API serta worker. Jika login basis data worker berbeda dari login migrasi, berikan keanggotaan `nexora_monitor_scheduler` kepada login worker. Dari **Reports → Pemantauan**, Owner memilih produk, kanal, indikator, ambang, jadwal lokal, dan penerima aktif. Pratinjau memvalidasi konfigurasi dan menampilkan tiga waktu berikutnya. Satu kesempatan yang jatuh tempo diproses per jadwal setelah worker kembali berjalan.

Pemeriksaan memakai snapshot Market atau Both yang valid, berdurasi 7 atau 28 hari sesuai konfigurasi, dan berakhir sehari sebelum tanggal pemeriksaan di zona waktu workspace. Jadwal memakai zona waktu yang dipilih. Saat snapshot yang sesuai belum tersedia, worker membuat snapshot Market melalui pipeline Analysis Library jika produk memiliki aturan pemantauan aktif dan sumber Market siap. Konfirmasi impor sosial atau sinkronisasi konektor harus mencakup akhir periode sebelum snapshot diambil. Konektor juga harus masih siap saat hasil diperiksa.

Snapshot otomatis mencadangkan satu slot kuota dan memakai slot itu saat terbit. Pengulangan pemeriksaan memakai run yang sama. Jeda atau pembatalan pemeriksaan membatalkan snapshot otomatis yang masih antre atau berjalan dan melepaskan reservasi. Snapshot yang telah terbit dapat dibuka dari Analysis Library.

Notifikasi ambang dibuat sekali per penerima saat indikator mencapai ambang. Data valid yang turun di bawah ambang mengaktifkan kembali pemicu. Snapshot atau sumber yang terlambat memberi satu notifikasi status sinkronisasi sampai data valid kembali, dengan alasan di riwayat. **Reports → Notifikasi** menyimpan status baca dan membuka Evidence selama izin sumber dan pembuat masih berlaku.

### Email pemantauan

Terapkan migrasi 065. Atur `NEXORA_SMTP_ADDR` dan `NEXORA_SMTP_FROM` pada API dan worker untuk menyediakan pilihan email. Gunakan `PUBLIC_ORIGIN` yang sama pada kedua proses agar tautan mengarah ke workspace. Atur `NEXORA_SMTP_USER` dan `NEXORA_SMTP_PASSWORD` jika relay memerlukan autentikasi. Koneksi non-loopback memerlukan STARTTLS. Untuk Mailpit lokal, gunakan `NEXORA_SMTP_ADDR=127.0.0.1:51025` dan alamat pengirim pengembangan tanpa kredensial SMTP.

Owner mengaktifkan email per jadwal di Reports. Notifikasi yang memenuhi syarat masuk antrean sekali per kejadian dan penerima. Worker memeriksa kembali alamat OIDC terverifikasi, izin pembuat dan penerima, status jadwal, serta akses bukti. Pesan berisi alasan singkat dan tautan ke notifikasi di Nexora. Angka dan kutipan tetap tersedia di aplikasi sesuai izin.

Riwayat menunjukkan jumlah email yang masih antre, diproses, diterima server, dilewati, gagal, atau belum terkonfirmasi. Penolakan sementara yang pasti aman diulang melalui River. Jika koneksi putus setelah isi pesan dikirim dan penerimaan belum diketahui, status menjadi belum terkonfirmasi dan pesan tidak dikirim ulang.

### Pengingat workspace

Terapkan migrasi 066 dan jalankan API serta worker. Worker memeriksa pengingat setiap lima menit. Petugas melihat tugas yang belum dijawab setelah 24 jam dari waktu pertanyaan di **Sales Admin Inbox**. Satu pengingat dibuat untuk setiap penugasan. Jawaban manusia yang dicatat atau terverifikasi dari provider, perubahan penanggung jawab, atau pencabutan akses menghentikan pengingat lama.

Di **Reports → Notifikasi**, Owner dan petugas yang berizin melihat pengingat evaluasi untuk keputusan terlaksana yang mencapai Review Date di zona waktu workspace. Evaluasi yang sudah tersimpan dengan bukti yang tersedia menghentikan pengingat. Koreksi pelaksanaan memberi pengingat baru pada revisi yang perlu dievaluasi. Owner juga menerima pengingat kuota analisis bulanan pada 80% dan saat habis. Ambang memakai pemakaian ditambah reservasi, dan pengingat hilang jika pemakaian serta reservasi turun di bawah ambang.

Status baca disimpan per penerima. Tautan pengingat membuka tugas, keputusan, atau kuota yang perlu ditinjau. Pengingat workspace tersedia dalam aplikasi. Pengingat renewal memerlukan data langganan pada Tahap 11.

### Pricing dan Billing workspace

Terapkan migrasi 067. Halaman **Pricing** menampilkan kapasitas usulan Starter, Growth, dan Scale beserta contoh satuan lintas kanal. Owner membuka **Settings → Billing** untuk melihat penawaran yang disetujui, periode akses, serta kapasitas dan pemakaian saat ini. Pratinjau penawaran menampilkan harga yang dimasukkan petugas dan kapasitas yang perlu disesuaikan. Harga paket publik menunggu validasi komersial.

Login basis data petugas internal memerlukan keanggotaan `nexora_billing_operator`. Jalankan `go run ./cmd/nexora publish-billing-offer < offer.json` dari direktori `backend` dengan kredensial petugas. Gunakan ID workspace yang benar, referensi unik, waktu mulai dan berakhir RFC 3339, serta kapasitas setiap satuan sesuai kesepakatan. Batas untuk contoh pilot berikut merupakan usulan yang bisa diganti dengan kapasitas yang disetujui.

```json
{
  "workspace_id": "00000000-0000-4000-8000-000000000001",
  "reference": "PILOT-01",
  "plan_id": "starter",
  "kind": "pilot",
  "starts_at": "2027-01-01T09:00:00+07:00",
  "ends_at": "2027-01-29T09:00:00+07:00",
  "approved_price_idr": null,
  "limits": {
    "brands": 1, "products": 25, "stores": 2, "monitoring_terms": 10,
    "social_accounts": 4, "competitors": 3, "competitor_products": 10,
    "members": 3, "analysis_runs": 20
  }
}
```

Penawaran `pilot` memberi akses untuk periode yang ditetapkan. Periode berakhir tepat pada `ends_at` dan periode akses tidak boleh tumpang tindih. Penawaran `subscription` memerlukan `approved_price_idr` berupa rupiah bulat positif dan tetap menunggu grant hasil verifikasi pembayaran. Pengulangan referensi dengan rincian yang sama memakai penawaran yang sudah tercatat. Referensi dengan rincian berbeda ditolak.

Kapasitas periode aktif berlaku untuk aktivasi katalog, penerimaan undangan, dan reservasi analisis. Workspace sebelum periode pertamanya memakai batas lama yang sudah dikonfigurasi. Setelah akses berakhir, aktivasi dan reservasi baru ditahan sampai ada periode efektif berikutnya. Owner mendapat pengingat renewal dalam tujuh hari kalender sebelum periode langganan berakhir. Pengingat hilang saat periode penerus sudah memiliki grant. Penawaran yang belum efektif dan periode pilot tidak memicu pengingat renewal.

#### DOKU Checkout sandbox

Terapkan migrasi 068. Atur `DOKU_SANDBOX_CLIENT_ID`, `DOKU_SANDBOX_SECRET`, dan `PUBLIC_ORIGIN` di proses API dan worker. Gunakan origin HTTPS yang bisa dijangkau DOKU, tanpa path, lalu daftarkan `POST /api/webhooks/doku` pada konfigurasi notifikasi sandbox. Owner workspace simulasi dapat menyiapkan checkout untuk penawaran langganan yang disetujui. Worker membuat tautan checkout untuk invoice dan Owner membukanya dari **Settings → Billing**. [DOKU Checkout](https://developers.doku.com/accept-payments/doku-checkout/integration-guide/backend-integration)

Redirect hanya membuka riwayat invoice. Webhook memeriksa tanda tangan dari body asli, mencatat ID event satu kali, dan menjadwalkan Check Status. Owner juga bisa meminta Check Status dari invoice. Worker memverifikasi tanda tangan respons Check Status dan mencocokkan referensi, nominal IDR, serta waktu pembayaran sebelum mencatat invoice lunas dan memberi akses satu kali. Status `FAILED` dan otorisasi kartu tanpa capture tidak mengesahkan pembayaran. Checkout baru hanya bisa dibuat setelah DOKU mengonfirmasi checkout sebelumnya kedaluwarsa. [Notifikasi DOKU](https://developers.doku.com/get-started-with-doku-api/notification/best-practice) · [Check Status](https://developers.doku.com/get-started-with-doku-api/check-status-api/non-snap)

Invoice perlu ditinjau jika ada pembayaran ganda, pembayaran di luar batas waktu, konflik periode, nominal yang berbeda, atau laporan refund. Aturan komersial untuk pembayaran terlambat dan refund serta aktivasi produksi tetap bagian dari Tahap 11.

#### Verifikasi manual invoice sandbox

Terapkan migrasi 069. Berikan keanggotaan `nexora_billing_verifier` pada login PostgreSQL individual yang berwenang mengesahkan pembayaran sandbox. Gunakan kredensial login tersebut melalui `DATABASE_URL`. Petugas penawaran tetap memakai `nexora_billing_operator`.

Dari direktori `backend`, jalankan `go run ./cmd/nexora inspect-billing-invoice < invoice.json` dengan `workspace_id` dan `invoice_code` dari Settings → Billing. Hasil pemeriksaan memuat referensi DOKU untuk dicocokkan di dashboard merchant sandbox, nominal invoice, waktu checkout, dan status verifikasi. Setelah memastikan pembayaran telah diterima, jalankan `go run ./cmd/nexora verify-billing-payment < verified-payment.json` dengan data berikut. Contoh memakai nilai fiktif.

```json
{
  "workspace_id": "00000000-0000-4000-8000-000000000001",
  "invoice_code": "NXAAAAAAAAAAAAAAAAAAAAAAAAAA",
  "provider_reference": "NXBBBBBBBBBBBBBBBBBBBBBBBBBB",
  "amount_idr": 850000,
  "paid_at": "2027-01-01T09:12:00+07:00",
  "evidence_reference": "BILLING-CASE/123",
  "reason": "Pembayaran dikonfirmasi di dashboard merchant sandbox saat Check Status tidak tersedia."
}
```

Simpan bukti transaksi pada sistem internal yang sesuai dan masukkan ID bukti pada `evidence_reference`. Audit menyimpan login petugas, alasan, referensi bukti, nominal, waktu pembayaran, dan status peninjauan sebelumnya. Invoice, catatan audit, dan pemberian akses disimpan dalam satu transaksi. Pengulangan permintaan yang sama dari login yang sama memakai verifikasi yang sudah tercatat. Persetujuan terbatas pada pembayaran yang cocok dengan percobaan checkout terakhir, memiliki waktu pembayaran yang memenuhi batas checkout, dan tidak berbenturan dengan periode akses lain. Laporan refund menahan persetujuan manual.
