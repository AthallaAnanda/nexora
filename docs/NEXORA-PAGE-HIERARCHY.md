# NEXORA · Hierarki halaman v2.4

Acuan navigasi dan izin mengikuti [PRD v2.4](PRD-NEXORA.md) §3 dan §5. Alur pembayaran dan publikasi hasil mengikuti [arsitektur](architecture.md) §4–6.

## 1. Sidebar workspace pelanggan

 Menu utama tetap berjumlah 15. Pilih Market Data atau My Business Data melalui kontrol cakupan.

| Grup | Halaman | Tugas utama |
|---|---|---|
| Summary | Overview `/overview` | Pengguna memeriksa perubahan sentimen, volume mention, unit terjual, rating, dan masalah yang perlu ditinjau. |
| Summary | Opportunity Discovery `/opportunities` | Periksa peluang dan pilih tindakan. |
| Analysis | Market Trends `/trends` | Telusuri perubahan dalam kategori terpantau. |
| Analysis | Audience Insights `/audiences` | Bandingkan kebutuhan dan buka tab Customer Segments untuk transaksi berizin. |
| Monitoring | Customer Discovery `/discovery` | Cari pertanyaan dan kelola antrean respons. |
| Summary | AI Insights `/insights` | Buka Analysis Library, hasil tersimpan dan Decisions. Ask AI tersedia dari hasil terkait. |
| Analysis | Products `/products` | Pengguna mengelola produk dan listing serta membandingkan performa melalui By product dan By store. |
| Analysis | Customer Voice `/voice` | Pengguna membandingkan tema dan sentimen antarproduk, lalu membuka review atau mention terkait. |
| Analysis | Competitors `/competitors` | Pengguna membandingkan persepsi publik terhadap produk sejenis pada periode dan platform yang sama. |
| Monitoring | Social Stream `/streams/social` | Pengguna menelusuri post, komentar, akun, dan engagement sampai ke rekaman sumber. |
| Monitoring | Review Stream `/streams/reviews` | Pengguna memeriksa review berdasarkan produk, toko, rating, dan periode. |
| Management | Monitored Assets `/monitoring` | Pengguna mengatur Keyword, Hashtag, Social account, dan Stores. Tab Stores dapat dibuka melalui `/monitoring/stores`. |
| Management | Integrations `/integrations` | Pengguna memeriksa ketersediaan sumber dan izin koneksi. Satu integrasi dapat menyediakan beberapa toko. |
| Reporting | Reports `/reports` | Pengguna meninjau dan mengunduh perbandingan toko dalam CSV sesuai filter. |
| Workspace | Settings `/settings` | Pengguna mengatur Workspace, Brands, Members, Notifications, dan Billing. |

## 2. Alur kerja pelanggan

| Layar | Interaksi utama | Batas dan pemulihan |
|---|---|---|
| Overview | Cakupan aktif, perubahan utama, peluang, tugas jatuh tempo. Pilih angka untuk membuka bukti. | Tampilkan waktu sinkronisasi per sumber dan label data parsial. |
| Market Trends → Opportunity Discovery | Pilih topik, periksa utas dominan, lalu buka Opportunity Matrix. Klik titik untuk melihat kedua sampel melalui **View Evidence**. | Sediakan tabel setara. Kelompok **Insufficient Data** tetap bisa dibuka. |
| Products → Listings | Bandingkan unit, ukuran, judul, atribut dan bukti pada dua toko. | Ketidakcocokan menghalangi peringkat harga. Tawarkan koreksi. |
| AI Insights → Analysis Library | Pilih **Product Complaints**, **Competitor Comparison**, atau **Variant Opportunities**. Konfirmasi kategori, produk bila relevan, kanal, toko bila relevan dan tanggal. | Parameter kosong ditandai sebelum proses. Tampilkan batas kuota dan pilihan batal. |
| Ask AI → Decisions | Periksa konteks, ajukan pertanyaan lanjutan dan simpan tindakan melalui konfirmasi terpisah. | Jika AI gagal, angka terhitung dan bukti tetap tersedia. AI tidak menulis ke toko. |
| Reports → Pemantauan | Atur produk, pemicu, jadwal, zona waktu dan penerima. Periksa riwayat, jeda atau lanjutkan. | Sumber terlambat menghasilkan status sinkronisasi, tanpa kesimpulan perubahan pasar. |

Product Detail mempertahankan Overview, Stores, Listings, Feedback, Benchmark dan AI Insights. Hubungkan bukti ke Decisions melalui AI Insights. Panel Ask AI mewarisi filter tanpa mengubah halaman asal. Di layar sempit kembalikan posisi gulir dan fokus setelah membuka bukti lewat **View Evidence**.

| Alur | Perilaku layar |
|---|---|
| Customer Discovery | Petugas terbatas membuka tugas miliknya, mengalihkan kendala pesanan dan mencatat waktu jawaban serta rujukan. Label antrean menggunakan **Assignment Status**. Status belum terverifikasi terlihat di antrean. |
| Opportunity Discovery | Bedakan katalog belum terhubung, impor parsial, pasangan ambigu, SKU cocok dan katalog lengkap tanpa pasangan. |
| AI Insights → Decisions | Tampilkan usulan, persetujuan, pelaksanaan dan evaluasi. Petugas melihat waktu efektif dan rujukan. Koreksi menandai evaluasi lama. |
| Settings → Members | Owner mengatur role dan membatasi tugas Sales Admin berdasarkan penugasan dan toko. |

### Products dan sumber data

- **Products → By product** menampilkan satu baris per master product. **By store** di `/products?view=stores` membuka daftar produk per toko. Pilihan toko dan periode ikut terbawa ke `/products/{productId}`.
- **Overview** merangkum performa dan riwayat keputusan. **Stores** membandingkan toko dan membuka review terkait. **Listings** mengelola mapping listing, SKU dan varian. Tampilkan dampak koreksi serta status analisis ulang.
- **Feedback** memuat Summary, Reviews dan Social. **Benchmark** membandingkan sampel setara dari kedua sisi. **AI Insights** membuka alasan, ukuran sampel, Evidence dan indikator evaluasi.
- **Manage stores** menuju Monitored Assets → Stores. **Integrations** mengelola izin sumber dan status koneksi. Setelah impor, tampilkan jumlah baris diterima, ditolak dan perlu mapping serta tautan ke Listings untuk memperbaikinya.

### Evidence dan navigasi kembali

Pertahankan workspace, brand, periode, zona waktu, data mode, produk, platform dan toko yang dipilih. Saat membuka Evidence, ikat daftar pada run ID, denominator dan kondisi kartu asal. Filter Include, Exclude dan sentiment di Conversation Explorer hanya mempersempit daftar tersebut. Reset filter lokal saat pengguna membuka kartu lain.

Ketika run baru tersedia, tawarkan refresh. Jika pemrosesan gagal, tampilkan waktu snapshot valid terakhir atau status gagal bila belum ada hasil. Saat menutup panel, pulihkan filter, urutan, posisi gulir dan fokus. Gunakan halaman detail dengan tombol Back pada layar sempit. Sediakan navigasi keyboard, label status dan alternatif tabel untuk grafik. Jika izin dicabut, tampilkan status akses tanpa menampilkan data sumber.

## 3. Settings → Billing

Owner membuka Billing untuk memeriksa paket, penggunaan kuota, invoice, periode efektif dan riwayat pembayaran. Pembayaran awal dan renewal manual menggunakan DOKU Checkout hosted dengan satu invoice per periode.

| Tahap | Perilaku layar |
|---|---|
| Checkout | Tampilkan periode dan nominal dari server. Buka URL DOKU yang masih berlaku untuk invoice tersebut. |
| Kembali dari DOKU | Baca status invoice dari backend. Selama verifikasi berlangsung, tampilkan Pending dan pilihan Check status. Pertahankan hak akses yang masih berlaku. |
| Berganti metode atau status belum pasti | Biarkan invoice terbuka sambil menunggu hasil akhir. Backend melakukan rekonsiliasi melalui Check Status. |
| Paid | Tampilkan periode efektif dan waktu verifikasi. Notifikasi ganda hanya menghasilkan satu grant untuk periode yang sama. |
| Konflik atau pembayaran terlambat | Tampilkan status Under review. Petugas billing internal memeriksa referensi dan mencatat alasan verifikasi manual sesuai BIL-08. |

Hanya pembayaran periode lanjutan yang terverifikasi dapat dihitung sebagai renewal. Hak Owner terbatas pada pengelolaan pembayaran workspace. Otorisasi verifikasi manual memerlukan izin internal tersendiri.

## 4. Dashboard internal NEXORA

Founder, Product, Customer Success dan Engineering mengakses dashboard melalui izin internal di luar sidebar pelanggan. Struktur berikut mengelompokkan metrik PRD §10.4 dan §11. Metabase merupakan opsi tampilan. Setiap angka membuka daftar ID sumber sesuai izin.

| Tampilan | Informasi dan penelusuran |
|---|---|
| Acquisition Funnel | Reached → Booked → Attended → Qualified → Data Fit Confirmed → Offer Sent → Initial Payment Verified → Activated. Tampilkan n/N, median hari hingga aktivasi, alasan kehilangan prospek dan celah pencatatan. Filter menurut channel dan versi pesan. |
| Pilot Progress | Setelah Activated, tampilkan Data Ready dan tahapan input sesuai §2.4 pada hari ke-7, 10, 14 dan 28. Buka daftar brand yang tertahan di setiap tahap. |
| North Star | Brands Taking Evidence-Based Action menampilkan brand unik, x/N dan tren mingguan 12 titik. Target hari ke-28 minimal 4 dari 6 brand. |
| Health | Telusuri Decision Time, First Response, Unanswered 24h, Evidence Integrity, SKU Error dan On-time Review sampai ke akun, toko, cohort atau insiden terkait. |
| Pilot Outcome | Tampilkan enam baris brand dengan pelaksanaan, review dan renewal. Target hari ke-56 minimal 3 dari 6 brand menjalankan dan meninjau tindakan yang sama serta membayar renewal terverifikasi. Tampilkan total tiap tahap dan irisan ketiganya. |
| Renewal Rate | Kelompokkan workspace menurut bulan jatuh tempo. Hitung pembayaran lanjutan dalam tujuh hari setelah jatuh tempo untuk workspace dengan observasi lengkap. |

Gunakan satu prospect ID per brand dan atribusi first-touch. Aktivasi terjadi saat pembayaran awal terverifikasi dan workspace aktif, mengikuti waktu yang lebih akhir. Tampilkan waktu pembaruan serta filter cohort, kanal, kategori dan tingkat pendampingan. Pisahkan data aktual dan simulasi. Tampilkan Unavailable bila pembagi kosong.
