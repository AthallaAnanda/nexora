# NEXORA

**See Beyond Your Market.**

*NEXORA is an AI-powered consumer and commerce intelligence platform built for Indonesian brands to discover market opportunities, understand customers, and make better product decisions.*

| Atribut | Nilai |
|---|---|
| Versi | 2.4 |
| Status | Draft MVP komersial B2B SaaS |
| Produk | Web B2B SaaS |
| Riwayat revisi | v1.1 menetapkan alur MVP. v1.2 menambahkan model bisnis, definisi kuota, dan requirement per epic. v1.3 mengikuti struktur 13 bab dengan pemisahan arsitektur informasi, aturan data, dan desain teknis. v1.4 merinci workflow, aturan bisnis, API, dataset, dan QA. v1.5 menambahkan hasil benchmark NoLimit dan requirement penelusuran produk. v1.6 menyelaraskan kontrak layar, filter, API, dan acceptance test. v1.7 menyunting bahasa dan notasi dokumen. v1.8 menambahkan rincian social stream, review marketplace, penjualan per SKU, dan aturan insight lintas sumber. v1.9 menyatukan analisis produk dan toko, menetapkan pengelolaan aset, dan memusatkan metrik pada suara pelanggan. v2.0 menambahkan penemuan peluang, segmentasi, pencarian calon pelanggan, dan evaluasi berbayar. v2.1 memisahkan data pasar dan bisnis, menambahkan Opportunity Matrix, pemeriksaan listing, analisis kontekstual dan pemantauan. v2.2 memperjelas persona, izin petugas dan bukti untuk evaluasi pilot. v2.3 menetapkan Business Model Canvas, North Star Metric dan dashboard internal. v2.4 menambahkan ICP, acquisition funnel, sales playbook dan roadmap GTM 90 hari. Pembaruan teknis v2.4 menyelaraskan desain implementasi dengan architecture.md. |

## Document Map

1) Product Overview
2) Problem, Goals & Success Metrics
3) Users, Roles & Permissions
4) MVP Scope & Boundaries
5) Information Architecture & Core Entities
6) User Journeys & Customer Flows
7) Epics, User Stories & Acceptance Criteria
8) Business Model, Pricing & Quotas
9) Data, Analytics & AI Requirements
10) Technical Design & Nonfunctional Requirements
11) Commercial Delivery & Validation Plan
12) Risks, Dependencies & Open Decisions
13) Pilot & Roadmap

Appendix A memuat data contract, Appendix B memuat API inventory, Appendix C memetakan acceptance test, Appendix D berisi demo script, Appendix E mencatat perubahan dan keputusan produk, Appendix F memuat benchmark dashboard NoLimit, dan Appendix G mencatat rujukan audit v1.8.

## 1. Product Overview

### 1.1 Executive Summary

NEXORA adalah platform AI untuk memahami konsumen dan perdagangan di Indonesia. Brand menemukan kebutuhan yang belum terpenuhi, mencocokkannya dengan produk di berbagai toko, lalu menguji tindakan dan menilai hasilnya. Opportunity Discovery membantu pemilik menjawab pertanyaan “Peluang mana yang perlu kita kejar minggu ini dan apa buktinya?”

**Batas produk.** NEXORA tidak menghitung omzet, nilai transaksi, atau persediaan merchant. Volume penjualan memberi konteks terhadap jumlah ulasan. Tim menilai pengalaman pelanggan dari isi review dan percakapan sosial. Bab 8 membahas biaya langganan layanan NEXORA secara terpisah.

MVP memakai data pelanggan berizin. Dataset simulasi dipertahankan untuk uji regresi dan pelatihan. Kriteria rilis komersial tercantum pada Bab 11.

### 1.2 Product Vision & Value Proposition

| Unsur | Brand Owner dan Product Team | Marketing Team dan Sales Admin |
|---|---|---|
| Siapa | Pengambil keputusan produk | Penanggung jawab percakapan pelanggan |
| Tujuan | Memilih peluang yang layak diuji | Menjawab kebutuhan pembeli selagi relevan |
| Sebelumnya | Menyatukan laporan dan tangkapan layar secara manual | Membuka komentar satu per satu dan mencari tautan produk |
| Cara | Bandingkan tren, ulasan pesaing, segmen kebutuhan, dan SKU di tiap toko | Cari maksud komentar, cek kecocokan varian, lalu tugaskan ke admin |
| Sesudah | Keputusan punya bukti, penanggung jawab, dan hasil yang bisa ditinjau | Pertanyaan prioritas mendapat jawaban yang sesuai lebih cepat |
| Alternatif | Spreadsheet dan laporan pasar. NEXORA menghubungkan temuan ke katalog serta riwayat keputusan. | Kotak masuk platform dan pencarian kata kunci. NEXORA menyatukan antrean dan alasan kecocokan produk. |

**Untuk Brand Owner**, temukan kebutuhan yang mulai tumbuh dan periksa apakah produk Anda sudah bisa menjawabnya. **Untuk admin**, temukan pertanyaan yang masih terbuka dan pilih varian yang tepat sebelum menjawab.

### 1.3 Product Positioning

Saat permintaan kemasan kecil ramai, Brand Owner perlu memutuskan apakah akan membuat varian, memperjelas listing, atau menunggu bukti tambahan. Saat ini kami menduga tim harus mencocokkan komentar, laporan toko, dan katalog secara manual. Uji dugaan ini dengan meninjau keputusan terakhir calon pelanggan.

[Revuze](https://www.revuze.it/reports/) sudah membandingkan produk dan perubahan sentimen. [Brand24](https://brand24.com/twitter-tracker/) membantu menemukan percakapan berniat beli. Pembeda yang akan diuji adalah apakah mencocokkan peluang dengan varian aktual di beberapa toko mengubah keputusan tim dan mempercepat tindak lanjut.

[Revuze](https://www.revuze.it/llm-info/) juga menawarkan analisis kategori hingga SKU, riset kebutuhan dan pemantauan. NEXORA menguji tiga manfaat bersama tim Indonesia. Tim memahami maksud komentar lokal, membandingkan ukuran dan bundel secara tepat, lalu menilai hasil tindakan di toko. Validasi menggunakan kasus parfum pada Appendix A–D.

**Pilar positioning**

| Pilar | Penerapan di NEXORA |
|---|---|
| Indonesian consumer intelligence | Pahami bahasa sehari-hari, kebutuhan dan konteks belanja Indonesia. Uji slang, negasi dan pola kampanye seperti Ramadan dan 12.12 dengan data lokal. |
| Local marketplace intelligence | Petakan produk, varian, listing dan toko lintas marketplace Indonesia. Verifikasi cakupan data per sumber. |
| Social commerce intelligence | Hubungkan konten dan percakapan dengan produk. Analisis kontribusi kreator dan afiliasi mengikuti validasi data dan izin pada SL-13. |
| Customer acquisition intelligence | Temukan percakapan dengan kebutuhan dan niat beli yang relevan, cocokkan dengan varian dan bantu admin menindaklanjuti. |
| Accessible intelligence for growing brands | Gunakan alur terpandu, penawaran per workspace dan biaya yang terlihat sebelum aktivasi. Validasi harga dengan brand lokal yang sedang berkembang. |

**Go-to-Market Messaging**

Mulai percakapan dengan satu keputusan yang perlu diambil pelanggan. Gunakan CTA “Jadwalkan bedah satu produk selama 30 menit”. Setiap sesi menghasilkan keputusan sementara, bukti pendukung dan penyanggah, serta indikator yang dapat diperiksa kembali.

| Audiens | Pesan | Bukti saat demo |
|---|---|---|
| Brand Owner | Perlu varian baru atau cukup perjelas listing? | Perubahan keputusan setelah memeriksa katalog dua toko. |
| Product & Commerce Analyst | Apakah tren bertahan setelah video terbesar dikeluarkan? | Pembilang, pembagi, pasangan SKU dan periode setara. |
| Sales Admin | Pertanyaan pembeli mana yang masih terbuka padahal produknya tersedia? | Contoh niat pembelian, kendala pesanan dan pertanyaan selesai. |

Gunakan contoh parfum berlabel Simulated sampai tersedia studi kasus pelanggan yang diizinkan. Untuk studi kasus aktual, tampilkan cakupan, keputusan, hasil dan perubahan lain yang mungkin memengaruhinya.

### 1.4 Primary Product Workflow

**Market Data** memuat kategori, pesaing dan percakapan dari sumber yang boleh digunakan. Pengguna dapat meneliti kategori tanpa menghubungkan toko. **My Business Data** memuat katalog, listing, transaksi berizin dan keputusan internal. Pengguna dapat melihat kedua cakupan bersama setelah memetakan produk. Setiap hasil menyebut asal data. Tanpa katalog, sistem menampilkan status “Katalog belum terhubung” dan menahan rekomendasi SKU internal.

Overview memprioritaskan peluang. Owner dapat memulai dari tren kategori meski belum ada produk yang cocok. Tim memilih untuk menawarkan SKU yang ada, menguji varian, memperbaiki produk, atau memantau bukti tambahan.

| Product decision | Implikasi pada MVP |
|---|---|
| Produk menjadi unit analisis katalog | Overview menjawab produk mana yang perlu ditinjau. Product Detail menjawab apa yang terjadi pada produk tersebut. |
| Brand, toko, dan platform tetap menjadi dimensi filter | Satu produk dapat punya pola percakapan dan performa berbeda menurut sumber dan toko. |
| Bukti merupakan bagian dari output | Insight menyimpan referensi yang dapat dibuka. Dashboard menunjukkan periode, ukuran sampel, dan data source. |
| Pencocokan produk lintas platform perlu eksplisit | Pengguna memetakan SKU dan menentukan pembanding. Sistem menandai data ambigu untuk diperiksa. |
| Keputusan bisnis milik pengguna | Insight memberi opsi dan indikator evaluasi. Tim menjalankan tindakan melalui proses operasional mereka. |

## 2. Problem, Goals & Success Metrics

### 2.1 Problem Statement

Data yang relevan untuk satu keputusan tersebar di beberapa tempat. Tim marketing membaca percakapan di media sosial, sedangkan tim e-commerce memeriksa dashboard seller. Untuk menilai keluhan tentang satu produk, mereka perlu mencocokkan nama yang dipakai pelanggan dengan SKU di tiap toko, menyamakan periode, dan memeriksa komentar aslinya. Pekerjaan ini sering mengandalkan spreadsheet dan pengecekan manual.

Volume percakapan dapat melonjak karena satu video atau kampanye 12.12. Tim berisiko membuat SKU baru ketika masalah sebenarnya ada pada judul listing. Pada pilot, catat keputusan pengguna sebelum dan sesudah mereka melihat utas dominan, bukti pembeli dan isi katalog.

### 2.2 Product Goals

NEXORA bertujuan mengurangi waktu yang pengguna perlukan untuk menelusuri keluhan atau pujian hingga menemukan konteks volume penjualan produk.

NEXORA membantu pengguna memilih satu tindakan dan menjelaskan bukti pendukungnya kepada tim.

Tim NEXORA menguji apakah pengguna kembali menjalankan review produk setiap minggu selama pilot.

**North Star Metric · Brands Taking Evidence-Based Action (28d)**

NEXORA mengukur produktivitas melalui jumlah brand unik yang menjalankan sedikitnya satu tindakan berbasis bukti dalam 28 hari terakhir. Contohnya menguji judul listing setelah meninjau pertanyaan ukuran. Pelaksanaan perlu dikonfirmasi sesuai AI-15. Satu brand dengan banyak tindakan atau toko tetap dihitung sekali.

Target awal yang diusulkan adalah **4 dari 6 brand** dalam 28 hari pertama masing-masing. Evaluasi hasil dan renewal tetap diukur pada minggu kedelapan. Tim perlu menguji apakah tindakan pada periode awal berkaitan dengan renewal berikutnya.

### 2.3 Success Metrics

Bantu brand memilih dan menguji peluang yang layak sampai mereka bersedia melanjutkan langganan. Berikut usulan target awal untuk enam brand pertama, dihitung sejak masing-masing mendapat akses.

| Hasil | Target pilot |
|---|---|
| Keputusan lebih cepat | Dalam 14 hari, 4 dari 6 brand memangkas waktu dari persiapan data hingga keputusan berbukti minimal 30% dibanding tugas sejenis dengan cara lama. |
| Pertanyaan pembeli terlayani | Pada minggu keempat, median waktu respons pertama turun 25% dari minggu sebelum pilot pada akun dengan riwayat respons yang bisa diperiksa. Laporkan juga proporsi yang tak terjawab agar respons cepat tidak menutupi pertanyaan terlewat. |
| Nilai berulang | Dalam delapan minggu, 3 dari 6 brand telah menjalankan satu tindakan, meninjau hasilnya, dan membayar perpanjangan bulanan. |

**Pengujian kegunaan dan mutu analisis.** Gunakan target berikut untuk data uji terkontrol.

| Ukuran | Target |
|---|---|
| Keputusan pengguna | Minimal 2 dari 3 penguji yang sesuai profil dapat menyebutkan satu tindakan dan membuka buktinya tanpa bantuan dalam ≤5 menit dari dashboard demo. |
| Ketepatan sentimen | Macro-F1 ≥0,75 pada minimal 60 mention berlabel manual di luar contoh yang dipakai menyetel analisis. Laporkan hasil positif, negatif, dan netral, termasuk contoh slang dan negasi. |
| Ketertelusuran | Seluruh rekomendasi yang tampil pada skenario uji memiliki bukti yang dapat dibuka. Angka dan periode pada rekomendasi cocok dengan data yang dirujuk. |

Skor pada dataset uji internal mengukur kualitas pada sampel uji tersebut. Hasil pada data pelanggan perlu diukur saat pilot.

**Acquisition Funnel · Target kumulatif hari GTM ke-34**

Gunakan satu brand unik sebagai unit. Angka berikut adalah asumsi kapasitas awal untuk mencapai enam aktivasi. Conversion Rate memakai jumlah brand tahap sebelumnya dalam cohort undangan yang sama.

| Tahap | Brand | Conversion Rate | Bukti masuk |
|---|---:|---:|---|
| Prospects Reached | 60 | — | Undangan diterima atau perkenalan terkonfirmasi. |
| Demo Booked | 24 | 40% | Jadwal disepakati. |
| Demo Attended | 18 | 75% | Sesi kasus terlaksana. |
| Qualified Session | 12 | 66,7% | Masalah aktual, pembeli dan pelaksana teridentifikasi. |
| Data Fit & Offer | 8 | 66,7% | Sumber lolos pemeriksaan awal, baseline disepakati dan penawaran disampaikan. |
| Paid Pilot Activated | 6 | 75% | Pembayaran pertama terverifikasi dan akses workspace aktif. |

Target konversi keseluruhan 6/60 atau 10% dari daftar prospek. Jika booking hanya 20% dengan konversi lanjutan sama, 60 undangan menghasilkan sekitar tiga aktivasi. Setelah 20 undangan pertama mendapat tujuh hari untuk dijawab, periksa pemicu kebutuhan dan kapasitas onboarding sebelum menyesuaikan volume. Impressions konten dilaporkan terpisah dari jangkauan brand.

### 2.4 Measurement Plan

| Pertanyaan evaluasi | Cara mengukur | Bukti |
|---|---|---|
| Dapatkah pengguna memilih tindakan? | Berikan skenario tanpa menjelaskan navigasi. Ukur dari Overview sampai peserta menyebut tindakan, produk, dan bukti. Catat bantuan terpisah. | Waktu, langkah yang diambil, hasil, dan feedback peserta. |
| Apakah hasil filter konsisten? | Jalankan query dengan periode, produk, dan sumber yang ditetapkan pada fixture. Cocokkan kartu, chart, evidence list, dan total dari data sumber. | Expected values dari Appendix A dan hasil uji. |
| Seberapa baik klasifikasi sentimen? | Gunakan label positif, negatif, dan netral pada data uji yang terpisah dari data tuning. Lengkapi macro-F1 dengan confusion matrix dan contoh salah klasifikasi. | Jumlah data, pembagian kelas, versi model, dan hasil per kelas. |
| Apakah AI merujuk bukti yang tepat? | Periksa semua klaim yang tampil pada skenario utama dan skenario data tidak cukup. Buka rujukan dan cocokkan produk, periode, sumber, dan angka. | Daftar klaim, ID evidence, dan hasil review. |
| Apakah produk layak dipakai berulang? | Pada pilot, catat apakah tim kembali meninjau produk pada minggu berikutnya dan membawa temuan ke review internal. | Frekuensi pemakaian dan tindakan yang dilaporkan. |

Tim melaporkan kelulusan teknis demo secara terpisah dari hasil pengujian pengguna. Jika jumlah penguji yang sesuai profil belum mencapai tiga orang, tim melaporkan jumlah peserta yang tersedia dan mempertahankan target untuk sesi berikutnya.

1. Rekam waktu penerimaan data, pemetaan selesai, bukti dibuka, keputusan disimpan, tindakan dimulai, evaluasi selesai, respons terkonfirmasi dan perpanjangan dibayar. Gunakan ID objek tanpa menyalin teks pribadi ke log.
2. Untuk waktu keputusan, gunakan kasus sebanding dengan cara lama. Hitung waktu impor dan koreksi. Laporkan jam bantuan penyedia terpisah. Untuk respons, hitung median per akun dari waktu pertanyaan masuk sampai jawaban manusia pertama, lalu median perubahan persentase antar akun yang memiliki baseline positif. Hitung proporsi tak terjawab setelah 24 jam memakai semua pertanyaan relevan yang sudah berumur 24 jam. Jika proporsi ini memburuk, jangan nyatakan target respons tercapai.
3. Tampilkan jumlah akun yang memenuhi syarat, yang tidak terukur dan alasannya. Jika tidak ada akun terukur, tandai hasil belum tersedia. Untuk perpanjangan, hitung setiap brand sekali dan hanya setelah pembayaran diterima.

| Ukuran pengaman | Perhitungan dan pemeriksaan |
|---|---|
| Salah pasangan SKU | Pasangan yang ditolak pemeriksa dibagi seluruh pasangan yang diperiksa, per toko dan jenis kemasan. Uji kasus tanpa pasangan. |
| Salah tafsir angka | Peserta yang keliru menyebut pembagi dibagi peserta yang menyelesaikan tugas. Bandingkan tabel berdampingan dengan ringkasan lama. |
| Relevansi pencarian | Hasil relevan menurut admin dibagi jumlah hasil yang diperiksa, maksimal 20 teratas per kueri. Bandingkan dengan keyword dan audit sampel acak di luar hasil. |
| Nilai katalog | Catat tindakan sebelum dan sesudah membuka toko kedua, waktu koreksi dan keputusan yang berubah. Gunakan kasus sepadan dengan urutan metode bergantian. |

Laporkan jumlah absolut per kanal setiap minggu. Jika pembagi kosong, tampilkan “Belum terukur”. Target bisnis §2.3 tetap menjadi dasar evaluasi delapan minggu.

**Pilot Measurement.** Tetapkan enam brand sejak onboarding dengan satu workspace pilot per brand. Kontrak multi-brand di luar kelompok ukur memerlukan aturan atribusi sebelum dijadikan bagian evaluasi. Cocokkan tindakan yang disetujui, pelaksanaan terkonfirmasi dan evaluasi memakai ID tindakan yang sama. Hitung satu kali per brand setelah bukti pembayaran periode lanjutan diverifikasi. Laporkan ketiga komponen secara terpisah. Untuk respons, gunakan waktu jawaban manusia pertama yang terverifikasi dari sumber atau catatan manual berizin dengan rujukan yang dapat diperiksa. Laporkan hasil per asal bukti dan jumlah waktu belum terverifikasi. Untuk metrik 24 jam, pertanyaan tanpa jawaban terverifikasi pada tenggat tetap masuk jumlah terlambat, termasuk yang dijawab kemudian. Gunakan aturan sama pada baseline dan pilot.

**Input Metrics · Cohort pilot**

Gunakan tanggal aktivasi setiap brand sebagai hari pertama. Setiap tahap berikut mengukur bagian dari tahap sebelumnya yang memenuhi tenggat. Tampilkan jumlah peserta dan pembaginya. Selama peserta belum mencapai tenggat, tandai hasil sementara. Saat pembagi nol, tampilkan Unavailable.

| Input | Syarat masuk tahap | Target awal |
|---|---|---|
| Data Ready | Dua toko lolos rekonsiliasi dan satu sumber percakapan berizin siap pada hari ke-7. | 6/6 brand |
| Evidence Opened | Brand Data Ready membuka bukti peluang valid paling lambat hari ke-10. | Minimal 5 brand dari 6 bila semuanya siap |
| Decision Approved | Brand tahap sebelumnya menyetujui keputusan terkait bukti tersebut lengkap dengan indikator dan pelaksana hingga hari ke-14. | ≥80% dari Evidence Opened |
| Execution Rate | Brand tahap sebelumnya mengonfirmasi pelaksanaan keputusan yang sama hingga hari ke-28. | ≥80% dari Decision Approved |

Hitung North Star langsung dari pelaksanaan yang valid. Brand yang melewati tenggat input masih dapat menjalankan tindakan dalam 28 hari. Tampilkan kelompok ini secara terpisah saat merekonsiliasi funnel.

**Hasil per persona.** Brand Owner meninjau pelaksanaan dan hasil keputusan. Analyst mengukur waktu persiapan data hingga keputusan berbukti, termasuk koreksi SKU. Sales Admin mengukur waktu respons manusia pertama bersama proporsi pertanyaan yang belum terjawab dalam 24 jam. Pakai target §2.3.

## 3. Users, Roles & Permissions

### 3.1 Target Users

Gunakan **Brand Owner**, **Analyst**, dan **Sales Admin** sebagai sebutan singkat ketiga persona. Owner, Editor, dan Viewer adalah role akses di workspace.

Rekrut brand konsumen Indonesia yang menjual produk di beberapa toko dan rutin memeriksa komentar atau ulasan. Persona berikut adalah hipotesis berdasarkan audit. Validasi pembagian kerja dan pemegang anggaran dalam enam brand pilot. Satu orang dapat menjalankan beberapa pekerjaan. Pengguna riset tanpa toko tetap diuji sebagai segmen terpisah.

| Persona | Hambatan yang akan diuji | Ukuran hasil |
|---|---|---|
| Brand Owner & Decision Maker | Sinyal viral memicu keputusan mahal. Usulan rapat sulit ditelusuri hingga pelaksanaan dan evaluasi. | Waktu keputusan, tindakan terkonfirmasi, hasil ditinjau dan perpanjangan dibayar. |
| Product & Commerce Analyst | Bundel, varian dan periode sulit disetarakan. Volume topik mudah disalahartikan sebagai jumlah keluhan. | Waktu koreksi impor, kesalahan pasangan SKU dan ketepatan membaca pembagi. |
| Sales & Customer Engagement Admin | Pertanyaan pembelian bercampur dengan kendala pesanan. Petugas bisa membuka utas yang sama. Jawaban sering dikirim di luar NEXORA. | Waktu respons manusia pertama, pertanyaan belum dijawab dalam 24 jam dan respons ganda. |

**Ideal Customer Profile untuk peluncuran**

Prioritaskan brand beauty dan personal care Indonesia, terutama parfum dan skincare, yang akan mengambil keputusan listing atau varian dalam 30 hari. Cari produk yang sama di dua toko, ulasan rutin, satu sumber percakapan berizin, dan pemegang anggaran yang bisa menunjuk pelaksana. Pemicu yang dicatat mencakup peluncuran, keluhan berulang, kampanye atau perubahan katalog. Kategori awal ini adalah hipotesis rekrutmen yang perlu diuji lewat wawancara.

Targetkan tiga brand dengan masalah utama pada antrean pertanyaan dan tiga dengan rencana pengembangan varian. Bila keduanya berlaku, catat satu pemicu utama sebelum aktivasi. Gunakan komposisi ini sebagai sasaran rekrutmen. Pertahankan enam peserta pertama yang aktif dalam cohort meski komposisinya berbeda atau ada peserta berhenti.

### 3.2 Permission Matrix

| Akses | Owner | Editor | Viewer |
|---|---|---|---|
| Melihat dashboard dan membuka bukti | Ya | Ya | Ya |
| Mengatur katalog, keyword, kompetitor, dan SKU mapping | Ya | Ya | Tidak |
| Memulai analisis atau mencoba ulang proses yang gagal | Ya | Ya | Tidak |
| Mengotorisasi koneksi toko dan mengelola anggota | Ya | Tidak | Tidak |
| Mengelola paket dan add-on | Ya | Tidak | Tidak |
| Menugaskan percakapan, mengoreksi niat dan mencatat keputusan | Ya | Ya | Tidak |
| Membuat analisis tersimpan dan jadwal | Ya | Ya, sesuai izin sumber | Tidak |
| Melihat rincian transaksi dan mengekspor data | Sesuai izin sumber | Perlu izin khusus Owner dan izin sumber | Tidak |

Bukti yang dapat dibuka mengikuti izin efektif pada setiap permintaan. Periksa hak pembuat dan penerima sebelum mengirim laporan. Jika izin dicabut, hentikan jadwal terkait dan batasi tautan lama, indeks pencarian, ekspor serta konteks AI.

**Akses Sales Admin.** Owner dapat memberi izin tambahan pada anggota Viewer untuk menangani tugas yang secara eksplisit ditugaskan kepadanya pada toko dalam cakupannya. Izin mencakup utas tugas, atribut publik SKU terkait, pengalihan ke antrean layanan serta pencatatan respons. Pada jalur izin ini server membatasi akses bacaan pada tugas tersebut. Izin tidak memberi akses ke dashboard umum, katalog internal, ekspor, transaksi atau tagihan. Cabut akses pada permintaan berikutnya dan tandai tugas aktif untuk dialihkan oleh pengelola berizin. Owner dapat memberikan izin konfirmasi pelaksanaan secara terpisah untuk tindakan listing yang ditugaskan.

### 3.3 Jobs to Be Done per Role

| Pekerjaan | Pemicu | Tujuan | Hasil yang diserahkan |
|---|---|---|---|
| Brand Owner & Decision Maker | Rapat mingguan atau evaluasi biaya | Pilih perbaikan listing, uji varian atau pantau bukti tambahan. | Keputusan, alasan, pelaksana dan tanggal evaluasi. |
| Product & Commerce Analyst | Kampanye, perubahan rating atau impor | Setarakan produk dan periode, periksa bukti yang berlawanan, lalu usulkan tindakan. | Sumber, pembagi, kondisi yang belum diketahui dan tindakan yang diusulkan. |
| Sales & Customer Engagement Admin | Antrean baru atau pergantian petugas | Temukan pertanyaan aktif, cek varian, jawab di sumber asli atau alihkan kendala pesanan. | Status tugas dan bukti respons pertama. |

Analis dapat mencatat usulan dengan izin Editor. Owner menyetujui tindakan. Petugas yang ditunjuk dapat mengonfirmasi pelaksanaan tindakan sendiri sesuai izin listing. Owner atau Editor berizin meninjau hasil. Keputusan untuk memantau tetap dicatat dengan alasannya dan dihitung terpisah dari tindakan terlaksana.

### 3.4 Access Boundaries

Owner, Editor, dan Viewer melihat isi workspace sesuai matriks akses. Server mengecek role dan keanggotaan pada setiap akses resource, termasuk link dari halaman Evidence.

Editor dapat mengatur data monitoring. Tindakan yang mengubah paket atau mengaktifkan akses konektor aktual memerlukan Owner.

Sistem menerapkan perubahan role atau pencabutan akses pada request berikutnya. Link ke bukti yang sudah disalin tetap tunduk pada izin aktif.

Demo memakai akses Owner dalam workspace simulasi. Pengujian isolasi menggunakan workspace kedua agar daftar, ID langsung, dan job hasil workspace lain bisa diperiksa.

## 4. MVP Scope & Boundaries

### 4.1 Included Modules

| Kemampuan | MVP komersial | Pengembangan berikutnya |
|---|---|---|
| Market Trends | Temukan topik di luar nama brand dalam kategori terpantau. Bandingkan jumlah, proporsi, periode, konsentrasi utas, dan produk pesaing yang setara. | Perluasan kategori dan kanal. |
| Opportunity Discovery | Urutkan peluang berdasarkan kekuatan bukti, kecocokan katalog, dan upaya uji. Tampilkan alasan, bukti penyanggah, tindakan, dan opsi pantau. | Eksperimen lintas brand. |
| Products dan Stores | Telusuri produk lintas toko atau semua produk satu toko. Simpan koreksi SKU, pisahkan varian ambigu, dan tampilkan volume, rating serta ulasan. | Konektor tambahan. |
| Audience Insights dan Customer Segments | Kelompokkan kebutuhan dari percakapan. Tampilkan pola pembelian hanya jika tersedia riwayat transaksi berizin dengan ID pelanggan stabil. | Sinkronisasi CRM. |
| Social Stream dan Customer Discovery | Cari komentar berdasarkan makna atau kata, kanal, periode, dan niat. Tampilkan kutipan, tautan, kandidat SKU, pemilik tugas, dan status respons. | Integrasi layanan pelanggan. |
| AI Insights dan Decisions | Kaitkan klaim dengan sumber. Simpan keputusan, indikator awal, tenggat dan hasil. Kirim pengingat serta ringkasan berkala. | Eksperimen terkontrol otomatis. |
| Workspace dan langganan | Kelola peran, izin sumber, impor ulang, kegagalan data, kuota, tagihan, pembatalan, ekspor dan penghapusan. | Penagihan otomatis. |
| Competitor intelligence | Bandingkan produk sejenis pada cakupan setara dan tampilkan contoh bukti. | Histori harga dan promo sesuai izin. |
| Analysis Library dan Ask AI | Tiga template dengan parameter eksplisit dan pertanyaan lanjutan pada hasil yang dipilih. | Percakapan umum lintas kategori. |
| Pemantauan | Jadwal, kondisi pemicu, alasan peringatan dan riwayat per produk. | Agen untuk peluncuran, kualitas, tren dan kreator setelah validasi. |

**Customer Intelligence** mencakup tiga pekerjaan yang terhubung. Audience Insights memahami kebutuhan dari percakapan dan ulasan. Customer Segments mengelompokkan pelanggan berdasarkan transaksi berizin dan ID yang stabil. Customer Discovery menemukan pertanyaan, permintaan rekomendasi dan sinyal niat beli untuk ditindaklanjuti. Gunakan SEG-01–02 dan DISC-01–04 sebagai rujukan. Percakapan saja belum membuktikan pembelian atau identitas lintas kanal.

### 4.2 Demo Boundaries

Dataset demo tersedia dari dalam aplikasi. Pengguna demo menjalankan pencocokan keyword, analisis mention, agregasi toko, dan pembuatan rekomendasi dari dalam aplikasi dengan dataset bawaan. Label **Simulated** tampil bersama metrik dan bukti. Kandidat integrasi aktual, pemantauan harga, forecasting, dan chat umum mengikuti tahap rilis di Bab 13.

### 4.3 Source Coverage by Phase

| Sumber | Data yang diperagakan | Cara masuk pada demo | Syarat untuk data aktual |
|---|---|---|---|
| Instagram | Post atau komentar sintetis dengan label Instagram | Fixture mention | Konfirmasi jenis konten, cakupan yang diizinkan, dan cara autentikasi. |
| X | Post atau balasan sintetis dengan label X | Fixture mention | Konfirmasi hak akses, pencarian atau pemantauan yang tersedia, dan biaya. |
| TikTok | Post atau komentar sintetis dengan label TikTok | Fixture mention | Konfirmasi cakupan data yang diizinkan pada akun atau konten. |
| Shopee | Volume penjualan dan review toko simulasi | Fixture commerce | Gunakan ekspor toko yang diotorisasi atau konektor resmi setelah akses disetujui. |
| TikTok Shop | Volume penjualan dan review toko simulasi | Fixture commerce | Verifikasi persetujuan merchant, definisi metrik, dan identitas toko. |
| Tokopedia, toko dari Instagram, website | Kandidat perluasan | Sumber untuk evaluasi pilot | Pilih format ekspor atau konektor setelah mengetahui data yang dapat disediakan. |
| Kompetitor | Mention publik yang disimulasikan untuk satu produk pembanding | Fixture mention yang diatribusikan ke Competitor Product | Analisis memerlukan persetujuan sumber. Tampilkan cakupannya. |

### 4.4 Feature Boundaries

| Item | Keputusan release |
|---|---|
| Keyword monitoring | Data demo dapat diproses ulang setelah perubahan filter monitoring. Pencarian publik live dan refresh otomatis mengikuti izin sumber. |
| Commerce | Volume penjualan bersifat read-only. Pemesanan, perubahan harga, serta sinkronisasi keluar dari NEXORA di luar scope MVP. |
| Competitor intelligence | MVP membandingkan percakapan, tema, dan listing yang diizinkan. Fixture terpisah dipakai untuk regresi. Integrasi harga, rating, serta ulasan publik mengikuti izin sumber. Volume penjualan kompetitor berada di luar scope. |
| AI | MVP mendukung analisis terpandu dan tanya lanjut dalam cakupan aktif. Chat umum, prediksi dan perubahan kampanye otomatis berada di luar MVP. |
| Business model | MVP mendukung penawaran, kuota, tagihan, perpanjangan dan pembatalan per workspace. Tim dapat menangani pembayaran secara manual. |
| Reporting | Ringkasan terjadwal, pengingat tindakan dan ekspor sesuai izin tersedia sejak MVP. |

**Di luar cakupan.** Pencarian universal semua komentar, penggabungan identitas lintas kanal dari nama, pengiriman pesan massal otomatis, dan klaim penjualan tanpa bukti transaksi.

### 4.5 Field Coverage and Release Gates

| Data | Fixture uji internal | Prasyarat untuk data aktual |
|---|---|---|
| Konten dan akun sosial | Fixture memuat post video, komentar dengan field parsial, profil sumber, dan konten induk. | Tim memeriksa field konten, izin menampilkan media, link asli, dan cakupan akun untuk setiap platform. |
| Interaksi dan follower | Fixture memuat nilai nol, nilai kosong, serta timestamp snapshot. | Tim memeriksa apakah sumber menyediakan like, comment, share, view, dan follower. Sistem menyimpan ketersediaan per platform dan tipe konten. |
| Volume dan review | Data simulasi menghubungkan unit terjual dan review dengan toko serta produk. | Tim memvalidasi identitas listing, periode, dan cakupan review dari sumber berizin. |
| Review dan profil reviewer | Fixture memuat review berating, varian opsional, profil publik, profil tersamarkan, dan contoh balasan seller. | Tim memastikan akses review, cakupan listing, atribut akun yang boleh tampil, dan hak penggunaan media. |
| Listing kompetitor | Fixture menyediakan satu pembanding setara dan satu listing dengan ukuran berbeda. | Tim meninjau akses listing, basis harga, mata uang, varian, rating, dan waktu snapshot sebelum mengaktifkan perbandingan aktual. |

Tim mencatat status field sebagai tersedia, parsial, atau tidak tersedia untuk kombinasi sumber dan tipe data. Nilai simulasi tidak menetapkan dukungan API aktual. Bab 13 mengatur kegiatan verifikasi saat pilot.

**Syarat data.** Tanpa hak penggunaan data kategori, batasi analisis ke sumber terpantau. Tanpa teks listing, arahkan pemeriksaan manual. Harga promo, penanda afiliasi, video dan alasan retur memerlukan verifikasi kolom serta izin tersendiri. Tanpa data transaksi beridentitas stabil, nonaktifkan segmen pembelian ulang.

## 5. Information Architecture & Core Entities

### 5.1 Struktur navigasi

Sidebar memuat lima belas tujuan. Nama menu, tab, dan tindakan dalam aplikasi menggunakan bahasa Inggris. Aplikasi mempertahankan bahasa asli konten pelanggan. Mockup menggunakan tanda pagar sebelum path.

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

#### 5.1.1 Products

**By product** menampilkan satu baris untuk setiap master product meskipun toko memakai nama listing yang berbeda. Pengguna dapat mencari produk, memilih Add product, mengedit identitas, menghapus produk, atau membuka detail. Kolom utama memuat nama, kategori, unit terjual, rating, jumlah review, total mention, dan jumlah mention negatif.

**By store** pada `/products?view=stores` membandingkan toko aktif. Setiap baris memuat unit terjual, rating rata-rata, jumlah review, distribusi sentimen review, keyword teratas, dan keluhan utama. Pengguna memilih toko untuk melihat daftar produk di toko tersebut. Saat pengguna memilih produk, aplikasi mempertahankan toko dan periode. Tombol Manage stores membuka Monitored Assets.

| Tab pada `/products/{productId}` | Pertanyaan pengguna | Tindakan |
|---|---|---|
| Overview | Bagaimana respons pelanggan terhadap produk di semua toko? | Pengguna meninjau volume, rating, tren sosial, dan tema review. |
| Stores | Toko mana yang paling sering menerima keluhan untuk produk ini? | Pengguna membandingkan toko lalu memilih satu toko untuk membaca review. |
| Listings | SKU mana yang mewakili produk ini di setiap toko? | Pengguna menambahkan, mengedit, atau menghapus hubungan toko, SKU, dan varian. |
| Feedback | Apa yang pelanggan sukai dan ingin perbaiki? | Summary merangkum kedua sumber. Reviews menyediakan filter toko dan rating. Social menyediakan filter platform, keyword, dan topik. |
| Benchmark | Bagaimana persepsi pelanggan terhadap produk sejenis? | Pengguna membandingkan sumber setara dan membuka bukti dari kedua sisi. |
| AI Insights | Tindakan apa yang layak diuji? | Pengguna meninjau alasan, ukuran sampel, bukti, dan indikator yang akan diukur. |

#### 5.1.2 Batas pengelolaan

Products menjadi satu-satunya tempat untuk mengelola master product dan mapping listing. Monitored Assets menyimpan identitas toko dan status pemantauan. Integrations mengelola akses teknis sumber. Aplikasi tidak menyediakan menu Catalog atau Stores terpisah di sidebar. Tab Listings menggunakan produk aktif sebagai induk sehingga pengguna tidak perlu membuat produk yang sama di setiap toko.

Mockup frontend menyimpan perubahan dalam localStorage browser yang sama. Pengguna dapat mengubah volume simulasi untuk menguji agregasi. Pada pilot, konektor atau impor berizin memasok volume aktual. Pengguna hanya dapat mengubah konfigurasi dan mapping. Kontrak API, otorisasi lintas pengguna, serta integrasi aktual di bab berikutnya merupakan target implementasi.

Product Detail mempertahankan tab yang ada. Feedback memisahkan alasan membeli, alasan menghindari, permintaan varian dan keluhan mutu. Listings menunjukkan atribut yang perlu diperiksa. Overview menautkan riwayat keputusan. Riwayat peluncuran membutuhkan tanggal rilis terkonfirmasi.

### 5.2 Core Entities

| Entitas | Fungsi dan relasi |
|---|---|
| Workspace dan Membership | Workspace memiliki brand dan data. Membership menghubungkan pengguna dengan workspace dan perannya. |
| Brand, Product, dan Variant | Brand memiliki katalog. Satu Product dapat memiliki beberapa Variant, misalnya ukuran 15 ml dan 30 ml. Alias membantu mengenali nama yang digunakan pelanggan. |
| Store Connection dan SKU Mapping | Store Connection mewakili satu toko di satu kanal. SKU Mapping menghubungkan kode barang dari toko ke Product atau Variant dalam katalog. |
| Social Account, Keyword, dan Monitoring Rule | Social Account adalah profil yang dipantau langsung. Monitoring Rule menghubungkan keyword atau hashtag ke sumber dan target yang relevan. |
| Competitor dan Competitor Product | Competitor adalah profil brand atau toko pembanding. Competitor Product adalah produk di bawah profil tersebut yang dipilih untuk perbandingan. |
| Mention, Sales Record, dan Review | Mention merekam percakapan sosial. Sales Record menyimpan unit terjual per toko, periode, dan SKU. Review merekam pengalaman pembeli pada listing beserta rating dan identitas reviewer yang diizinkan. |
| Insight dan Evidence | Insight menyimpan temuan dan rekomendasi. Evidence merujuk ke mention atau metrik yang mendukungnya. |

Bab 8 menetapkan cara menghitung slot untuk setiap objek. Bab 9 menetapkan aturan pemetaan dan perhitungan yang menghasilkan angka di dashboard.

Product menghubungkan satu katalog internal dengan beberapa Marketplace Listing, toko, dan varian. Marketplace Review merujuk listing asal dan Reviewer Profile jika sumber menyediakan identitas yang boleh tampil. Social Profile mewakili akun sosial, sedangkan Engagement Snapshot menyimpan metrik satu konten pada waktu pengamatan. Sistem memperlakukan Reviewer Profile dan Social Profile sebagai identitas terpisah pada sumber masing-masing. Insight Claim merujuk Evidence melalui versi run agar angka dapat diperiksa kembali.

Setiap rekaman membawa workspace, sumber, ID asal, waktu kejadian, waktu impor, versi data, dan status izin. Simpan cakupan dan versi pemetaan saat analisis dijalankan agar angka lama tetap bisa dijelaskan. Semua halaman menggunakan filter dan indeks bukti yang sama.

| Objek | Data minimum dan aturan |
|---|---|
| Sumber | Pemilik akses, metode impor, kolom tersedia, izin komersial, batas penggunaan, histori, retensi, pembaruan terakhir dan kegagalan. Verifikasi akses ulasan, transaksi dan komentar secara terpisah. |
| Produk | Produk induk, varian, toko, listing, SKU, atribut, status pemetaan, riwayat koreksi. SKU yang belum pasti masuk antrean pemeriksaan. Ketersediaan listing tidak membuktikan stok. |
| Tren | Topik, kategori, sumber, wilayah jika tersedia, dua periode setara, jumlah unik, pembagi, pangsa, jumlah utas dan kontribusi utas terbesar jika tersedia. |
| Peluang | Kebutuhan, segmen, produk terkait atau status tanpa pasangan, bukti pro dan kontra, cakupan, prioritas, alasan, tindakan yang disarankan dan versi analisis. |
| Percakapan | Kutipan sesuai izin, tautan atau ID bukti, waktu, utas, jenis niat, alasan, kandidat SKU, petugas dan status. Catat koreksi manusia tanpa mengubah teks asli. |
| Keputusan | Peluang, tindakan, penanggung jawab, Review Date, indikator, pembilang, pembagi jika relevan, Baseline Period, sumber, hasil dan catatan perubahan cakupan. |

### 5.3 Screen Contracts

| Layar atau area | Informasi saat dibuka | Tindakan utama | State penting |
|---|---|---|---|
| Settings / Workspace | Brand, anggota, jenis akses, dan status dataset. | Pilih atau buat brand. | Workspace baru, akses dicabut, dataset belum tersedia. |
| Products / Listings | Product, Variant, alias, jumlah Store Connection yang terpetakan. | Tambah Product, edit alias, kelola SKU Mapping. | Produk tanpa mapping, SKU konflik, rujukan aktif saat arsip. |
| Monitored Assets | Daftar Monitoring Coverage per Product. Tampilkan keyword, akun sosial, platform, status rule, dan run terakhir. | Owner atau Editor mengelola rule, mengganti status, dan menjalankan analisis. Viewer membaca cakupan. | Rule belum valid, job berjalan, hasil lama tersedia. |
| Competitors | Competitor, Competitor Product, dan aturan relevan. | Tambah pembanding dan pilih Product sendiri. | Produk pembanding belum dipilih atau belum punya data. |
| Overview | Periode, sumber, data mode, terakhir diperbarui, kartu mention dan sentimen, daftar produk. | Filter dan buka Product Detail. | Loading, kosong, hasil lama, sebagian sumber tidak tersedia. |
| Product Detail / Feedback / Social | Tren, ukuran sampel, tema keluhan dan pujian, serta ringkasan cakupan platform. | Ubah scope tampilan atau buka Conversation Explorer dari chart, baris platform, atau tema. | Mention belum terklasifikasi, periode pembanding belum tersedia. |
| Product Detail / Conversation Explorer | Scope asal, jumlah bukti awal, jumlah hasil setelah filter, dan daftar mention. | Gunakan Include, Exclude, dan sentimen untuk menyaring daftar. Pengguna dapat membuka bukti untuk satu mention. | Loading, hasil kosong setelah filter, revisi historis, atau bukti sudah tidak tersedia. |
| Products / By store | Volume, rating, jumlah review, sentimen, keyword, dan keluhan per toko. | Pengguna memilih toko lalu memeriksa satu produk. | Toko dijeda, mapping kosong, atau review belum tersedia. |
| Product Detail / Benchmark | Produk sendiri dan pembanding, periode, sumber, jumlah mention, serta tema. | Pilih pembanding untuk sesi ini, simpan sebagai default jika perlu, dan cek Evidence kedua sisi. | Cakupan parsial, ukuran sampel berbeda, sisi pembanding kosong. |
| Product Detail / AI Insights | Temuan, rekomendasi, periode, indikator, dan rujukan. | Buka Evidence atau jalankan analisis baru. | Job menunggu, bukti tidak cukup, hasil dari konfigurasi sebelumnya. |
| Evidence | Rekaman, metrik atau daftar pendukung, sumber, waktu, produk, dan referensi ke hasil analisis. | Baca bukti, kembali ke tampilan sebelumnya. | Referensi tidak tersedia, izin berubah, data sudah kedaluwarsa. |
| Settings / Billing | Paket, satuan, kapasitas, contoh hitung, dan tahap ketersediaan. | Bandingkan paket. | Harga belum ditetapkan, fitur komersial belum aktif. |

| Area tambahan | Informasi saat dibuka | Tindakan utama | State penting |
|---|---|---|---|
| Overview / Prioritas Review | Produk, sinyal perubahan, nilai pembanding, ukuran sampel, sumber, dan waktu pembaruan. | Pengguna membuka Product Detail atau daftar bukti dari kartu. | Pembanding nol, sumber parsial, atau bukti terlalu sedikit. |
| Product Detail / Social Stream | Baris berisi konten, akun, tipe, waktu, metrik interaksi yang tersedia, sentimen, dan objek pantauan. | Pengguna memfilter, mengurutkan, memilih kolom, atau membuka detail konten. | Komentar tanpa metrik post, profil tidak tersedia, dan hasil kosong setelah filter. |
| Product Detail / Reviews | Rating listing, rata-rata pada periode aktif, distribusi bintang, jumlah review, tema, dan daftar ulasan. | Pengguna membuka review menurut toko, listing, varian, rating, atau tema. | Akun tersamarkan, review tanpa varian, dan rating total tanpa rincian review. |
| Review Detail / Reviewer | Aplikasi menampilkan isi, rating, tanggal, listing, identitas publik, dan metadata sumber. | Pengguna membuka profil reviewer atau listing jika sumber menyediakan link yang boleh ditampilkan. | Profil tersamarkan, media tidak tersedia, dan link sudah tidak aktif. |
| Product Detail / Listings | Toko, SKU, varian, volume, dan status monitoring. | Pengguna memeriksa dan mengedit mapping. | SKU ganda, toko belum dipilih, atau sumber belum tersedia. |
| Integrations | Sumber, jangkauan periode, waktu sinkronisasi, serta jumlah record masuk, ditolak, atau belum terpetakan. | Pengguna membuka penyebab data kosong dan mengoreksi mapping jika memiliki izin. | Sumber berizin tetapi belum menerima data, atau hanya sebagian field tersedia. |

Tabel Social Stream menampilkan konten, akun, tipe, waktu, dan metrik interaksi utama pada viewport yang memadai. Pada layar kecil, detail row memuat field lanjutan. UI memberi label pada profil atau metrik yang tidak tersedia. Filter serta pagination mempertahankan run dan scope awal dari kartu.

| Layar | Data utama | Interaksi | Kondisi khusus |
|---|---|---|---|
| Market Trends | Jumlah, pangsa dan konsentrasi topik | Buka utas dan peluang terkait | Periode berbeda atau histori kurang |
| Opportunity Discovery | Kebutuhan, SKU, bukti pro dan kontra | Simpan tindakan ke AI Insights → Decisions | SKU belum cocok atau bukti lemah |
| Audience Insights | Kelompok kebutuhan dan contoh | Filter produk dan segmen pelanggan | Tanpa ID stabil, sembunyikan pola pembelian |
| Customer Discovery | Kutipan, niat, status, petugas | Koreksi filter, tugaskan dan buka sumber | Akses dicabut atau komentar selesai |

| Layar | Interaksi utama | Batas dan pemulihan |
|---|---|---|
| Overview | Cakupan statis, perubahan utama, peluang, tugas jatuh tempo. Pilih angka untuk membuka bukti. | Tampilkan waktu sinkronisasi per sumber dan label data parsial. |
| Market Trends → Opportunity Discovery | Pilih topik, periksa utas dominan, lalu buka Opportunity Matrix. Klik titik untuk melihat kedua sampel melalui **View Evidence**. | Sediakan tabel setara. Kelompok **Insufficient Data** tetap bisa dibuka. |
| Products → Listings | Bandingkan unit, ukuran, judul, atribut dan bukti pada dua toko. | Ketidakcocokan menghalangi peringkat harga. Tawarkan koreksi. |
| AI Insights → Analysis Library | Pilih **Product Complaints**, **Competitor Comparison**, atau **Variant Opportunities**. Konfirmasi kategori, produk bila relevan, kanal, toko bila relevan dan tanggal. | Parameter kosong ditandai sebelum proses. Tampilkan batas kuota dan pilihan batal. |
| Ask AI → Decisions | Periksa konteks, ajukan pertanyaan lanjutan dan simpan tindakan melalui konfirmasi terpisah. | Jika AI gagal, angka terhitung dan bukti tetap tersedia. AI tidak menulis ke toko. |
| Reports → Pemantauan | Atur produk, pemicu, jadwal, zona waktu dan penerima. Periksa riwayat, jeda atau lanjutkan. | Sumber terlambat menghasilkan status sinkronisasi, tanpa kesimpulan perubahan pasar. |

### 5.4 Navigation and Filter Contract

Overview mewariskan workspace, brand, periode, dan data mode ke Product Detail. Product Detail menambahkan product ID, sumber sosial, dan pilihan toko. Periode sosial memakai timestamp mention, periode penjualan memakai tanggal transaksi agregat, dan periode review memakai tanggal publikasi.

Scope dashboard mencakup workspace, brand, Product bila dipilih, rentang tanggal, timezone workspace, data mode, platform sosial, dan toko. Scope Evidence menyimpan run ID dan kondisi yang membentuk kartu asal, misalnya bucket tanggal, topik, atau sentimen. Filter Include, Exclude, dan sentimen dalam Conversation Explorer hanya mempersempit daftar dari Evidence tersebut. Saat Explorer dibuka ulang dari kartu lain, gunakan scope baru tanpa filter lokal sebelumnya.

Filter yang aktif terlihat sebelum pengguna membandingkan angka. Halaman Evidence mempertahankan konteks hasil yang dirujuk, termasuk versi analisis dan denominator. Saat kembali, pengguna tetap berada pada konteks sebelumnya. Jika akses hilang saat membuka link langsung, tampilkan status akses tanpa memuat nama produk, isi evidence, atau metrik workspace.

Panel bukti mempertahankan filter global, urutan, posisi gulir dan fokus saat ditutup. Pada layar sempit, gunakan halaman rincian dengan tombol kembali. Sediakan navigasi keyboard, label selain warna dan tabel alternatif. Gunakan angka lokal seperti Rp75.000 dan 4,5. Uji istilah menu Indonesia terhadap menu Inggris sebelum mengganti bahasa standar.

| Istilah | Arti di NEXORA |
|---|---|
| Analysis Scope | Filter yang dipilih, seperti kategori, toko, kanal dan periode. |
| Data Coverage | Sumber, periode dan field yang benar-benar tersedia di dalam Analysis Scope. |
| Analysis Job | Proses yang berjalan dengan status, progres dan penanganan kegagalan. |
| Analysis Run | Hasil dari satu eksekusi, dengan versi input, filter dan bukti yang digunakan. |
| Baseline | Nilai acuan sebelum tindakan. Baseline Period adalah rentang waktu yang dipakai untuk menghitungnya. |
| Review Date | Tanggal yang dijadwalkan untuk meninjau tindakan dan hasilnya. |
| Actual / Simulated | Label data aktual atau data simulasi. |
| Unavailable / Insufficient Data | Unavailable untuk data yang tidak dapat diakses. Insufficient Data untuk sampel atau pembagi yang belum cukup. |

### 5.5 Monitoring Coverage, Conversation Explorer, and Product Comparison

| Area | Tujuan dan isi | Interaksi yang disyaratkan |
|---|---|---|
| **Monitoring Coverage** di Monitored Assets | Tampilkan target brand atau produk, keyword atau hashtag, akun sosial, platform, status konfigurasi, dan hasil terakhir bila tersedia. Kelompokkan berdasarkan Product agar pengguna mengetahui sumber yang membentuk cakupannya. | Bedakan **kelola konfigurasi aktif** dari **pilih cakupan tampilan**. Mengubah selection untuk membaca hasil tidak menonaktifkan rule, mengganti kuota, atau memulai job. |
| **Conversation Explorer** di Product Detail | Daftar mention untuk satu produk dengan waktu, platform, jenis konten bila tersedia, topik, sentimen, dan istilah yang cocok. Tampilkan jumlah hasil dan label data mode. | Akses dari poin tren, baris platform, atau kartu tema. Pertahankan run, Product, tanggal, dan filter asal. Pengguna dapat membuka satu mention dan kembali dengan scope yang sama. |
| **Product Comparison** di Product Detail | Own Product dan satu Competitor Product dengan periode, platform, jumlah mention, dan persentase tema pada tiap sisi. Tautkan kedua sisi ke Evidence. | Tampilkan perbandingan pada scope yang sama. Commerce tetap menjadi konteks toko sendiri di Product Detail. Pembanding tanpa data yang sebanding menampilkan status cakupannya. |

Filter teks Include dan Exclude tampil di Conversation Explorer. Filter utama produk, periode, platform, dan sentimen tetap dapat dipakai tanpa membuka pengaturan lanjutan. Scope asal tidak berubah ketika pengguna menyaring daftar bukti.

Jalankan perbandingan pada versi data yang sama. Perubahan cakupan di panel Ask AI hanya memengaruhi pertanyaan itu sampai pengguna memilih terapkan ke halaman. Tampilkan filter lokal sebagai label yang bisa dihapus.

## 6. User Journeys & Customer Flows

### 6.1 Setup & Monitoring

1) Owner memilih brand di Settings, menambahkan toko di Monitored Assets, lalu membuat master product di Products.
2) Owner menentukan keyword, hashtag, dan sumber yang akan dipantau. Owner juga menambahkan profil kompetitor dan memilih produk pembanding.
3) Owner memilih impor berizin, memeriksa SKU mapping dan menjalankan analisis. Dataset bawaan hanya tersedia pada mode simulasi.

**Jalur tanpa toko.** Pilih kategori yang tersedia → tinjau sumber dan periode → jalankan Market Trends → simpan kebutuhan. Saat katalog dihubungkan, jalankan pencocokan baru dan pertahankan versi riset awal. Jika tidak ada sumber berizin, arahkan ke Integrations.

### 6.2 Product Review & Decision

1) Pengguna membuka Overview dan memilih produk serta periode untuk review.
2) Pengguna memeriksa tema percakapan dan ukuran sampelnya di Product Detail. Pengguna kemudian melihat produk pembanding serta memeriksa volume penjualan di toko sendiri.
3) Pengguna membuka Insight dan memeriksa Evidence. Setelah membaca buktinya, pengguna memilih satu tindakan untuk dibahas bersama tim dan satu indikator untuk mengukur hasilnya.

### 6.3 Empty & Error States

Saat sumber atau filter tidak memiliki data, aplikasi menunjukkan cakupan yang kosong. Pengguna dapat meninjau SKU yang belum dipetakan sebelum menjalankan ulang analisis. Jika proses gagal, aplikasi menampilkan status gagal, waktu hasil terakhir yang berhasil jika ada, dan opsi untuk mencoba lagi.

### 6.4 Detailed Onboarding and Catalog Flow

**Prasyarat.** Owner memiliki akses ke workspace demo dan dataset tersedia. Workspace dapat berisi fixture Luma atau katalog yang diatur dari awal melalui aplikasi.

1) Owner memilih brand untuk dianalisis, lalu memeriksa atau membuat produk dan varian sesuai katalog.
2) Owner membuka daftar koneksi toko simulasi. Aplikasi menampilkan kanal, ID toko, SKU, dan nama produk jika SKU sudah memiliki pemetaan.
3) Owner memilih produk yang sesuai untuk setiap SKU, termasuk SKU dengan kode berbeda di toko lain. Aplikasi menyimpan pemetaan dan menampilkannya kembali setelah halaman dimuat ulang.
4) Sebelum menjalankan analisis, Owner memeriksa jumlah SKU yang sudah memiliki pemetaan dan jumlah SKU yang masih perlu ditinjau.
5) Jika sistem menemukan konflik, aplikasi menunjukkan SKU dan pemetaan yang sedang berlaku. Owner dapat meninjau pemetaan tersebut sebelum mengonfirmasi perubahan.
6) Sistem menyimpan pemetaan baru sebagai revisi konfigurasi. Hasil analisis sebelumnya tetap merujuk pada pemetaan yang digunakan saat job dibuat.

### 6.5 Run, Retry, and Refresh Insight

**Pemicu.** Owner atau Editor memilih jalankan analisis setelah meninjau sumber dan konfigurasi.

1) Sistem memvalidasi target, dataset, periode, dan aturan yang aktif.
2) Setelah sistem menerima permintaan analisis, aplikasi menampilkan status job dan cakupan input.
3) Pengguna tetap dapat membuka Overview dari analisis sebelumnya. Aplikasi menampilkan waktu pembuatan hasil lama dan status job baru.
4) Saat job berhasil, aplikasi menawarkan hasil baru dengan versi dan periode yang dicatat. Perubahan terakhir menjadi tampilan utama setelah hasil yang sesuai tersedia.
5) Jika job gagal, aplikasi menunjukkan tahap yang gagal dan tindakan yang tersedia. Saat pengguna memilih retry, sistem menggunakan input lama jika input tersebut masih valid. Pengguna dapat memulai job baru untuk memakai konfigurasi terbaru.
6) Jika hanya tahap rekomendasi yang gagal, metrik yang sudah siap tetap bisa diperiksa untuk run tersebut. Pengguna melihat status AI gagal dan dapat mencoba ulang tahap itu.

**Analisis berulang.** Simpan definisi kueri dan periode relatif, misalnya tujuh hari terakhir. Tiap run menyimpan tanggal efektif, zona waktu, versi data, aturan dan pemetaan. Tampilkan tahap, durasi, batal dan kembali ke hasil. Jika pengguna kehilangan akses, hentikan proses sebelum hasil dikirim.

### 6.6 Compare and Drill Down

Pilih Serum A sebagai produk sendiri dan Serum B sebagai pembanding. Sistem menentukan irisan periode dan sumber sesuai pilihan pengguna. Tampilkan jumlah mention dan denominator kedua produk sebelum persentase. Jika pembanding tidak memiliki bukti pada cakupan yang sama, tampilkan konteks masing-masing dan status bahwa perbandingan langsung belum tersedia.

Pengguna membuka tema kemasan untuk membaca mention pendukung. Pengguna memeriksa volume per SKU melalui Listings dan pengalaman pembeli melalui Stores. Aplikasi mempertahankan konteks produk saat pengguna berpindah tab.

### 6.7 Pilot Purchase and Upgrade Flow

1) Founder mencatat channel, pemicu kebutuhan dan jadwal. Saat discovery, minta satu contoh keputusan terakhir, pihak yang menyetujui dan waktu kerja saat ini.
2) Founder dan calon pelanggan membedah satu produk sesuai Appendix D. Catat keputusan sebelum dan sesudah melihat bukti serta kondisi yang membuat pelanggan menunda.
3) Analyst memeriksa contoh struktur ekspor dua toko, isi ulasan, ID varian, sumber sosial dan izin penggunaan. Sepakati baseline, indikator serta tanggal review. Jika akses belum siap, catat sumber yang terhambat dan jadwal tindak lanjut.
4) Founder menyampaikan ruang lingkup pilot kepada pembeli sebelum aktivasi. Setelah persetujuan, tim memverifikasi pembayaran pertama dan membuka akses. Tanggal ketika keduanya terpenuhi menjadi hari pertama pilot.
5) Customer Success mendampingi impor aktual dan SKU mapping. Periksa Data Ready pada hari ketujuh. Saat mendekati batas kapasitas, Owner dapat mengarsipkan objek atau mengajukan add-on.
6) Sebelum downgrade berlaku, aplikasi menunjukkan dampak perubahan terhadap setiap satuan dan meminta Owner memilih objek yang akan tetap aktif. Selama billing masih berjalan secara manual, tim NEXORA menangani pengajuan yang belum memiliki pilihan.

### 6.8 Find a Relevant Complaint from a Chart

1) Pengguna memilih periode dan platform di Product Detail, lalu membuka kartu keluhan kemasan.
2) Conversation Explorer menampilkan daftar mention pendukung sesuai run, produk, tema, dan periode pada kartu. Aplikasi juga menampilkan jumlah mention dan filter dari kartu tersebut.
3) Pengguna memilih **Include** untuk mencari mention yang menyebut “tutup” dan **Exclude** untuk mengeluarkan mention yang menyebut “giveaway”. Aplikasi menampilkan jumlah hasil setelah filter dan jumlah bukti pada cakupan awal.
4) Pengguna membuka satu mention untuk memeriksa teks, sumber, waktu, dan alasan pencocokan. Aplikasi menampilkan link asli jika sumber menyediakannya.
5) Saat pengguna kembali dari detail mention, Explorer memulihkan cakupan awal, filter lokal, dan posisi pengguna pada daftar. Pengguna dapat memilih **Reset filter** untuk membuka kembali daftar awal. Jika filter tidak menemukan mention, aplikasi menunjukkan jumlah awal, filter aktif, dan tombol **Reset filter**.

Filter eksplorasi hanya memengaruhi hasil dalam Explorer. Tampilan dapat meminta filter ke API untuk seluruh himpunan Evidence sebelum pagination. Pengguna yang ingin mengganti istilah pantauan tersimpan kembali ke Monitored Assets dan menjalankan analisis baru.

### 6.9 Reuse a Product Comparison

Pengguna memilih satu produk kompetitor dari Product Detail. Aplikasi menggunakan periode dan platform yang sama untuk kedua produk. Pengguna membuka bukti dari setiap sisi, lalu melihat bagaimana temuan tersebut dapat dipertimbangkan bersama volume penjualan produk sendiri. Mengganti pembanding saat review berlaku pada sesi tampilan. Owner atau Editor dapat memilih **Save as default** untuk mengganti relasi pembanding Product. Viewer tetap dapat mencoba pembanding lain tanpa mengubah default. Saat Product Detail dibuka pada sesi baru, gunakan default aktif jika tersedia. Jika pembanding default diarsipkan, tampilkan bahwa pengguna perlu memilih pembanding lain. Selama pilot, tim menguji apakah pengguna perlu menyimpan beberapa pembanding dengan nama tersendiri dan membukanya kembali pada review berikutnya.

### 6.10 Review Produk dari Penjualan ke Ulasan

1) Owner membuka Serum A dan memilih periode serta toko. Product Detail menampilkan unit terjual, rating, ringkasan review marketplace, dan percakapan sosial dalam cakupan masing-masing.

2) Owner membuka Listings dan mencocokkan volume penjualan setiap SKU dengan total per toko pada tab Stores.

3) Owner membuka kelompok review berbintang rendah pada listing Shopee. Aplikasi menampilkan isi ulasan, rating, tanggal, dan varian jika sumber menyediakannya. Dari detail review, Owner membuka nama tampilan atau profil reviewer jika izin dan data mendukung akses.

4) Owner membandingkan tema kemasan pada review marketplace dengan tema pada social mentions. Aplikasi menunjukkan jumlah sampel tiap sumber secara terpisah. Owner memeriksa apakah review dan mention berasal dari produk serta periode yang relevan.

5) Owner membaca Insight, membuka bukti untuk setiap klaim, lalu memilih tindakan dan indikator evaluasi. Pada pilot, Owner dapat mencatat keputusannya beserta penanggung jawab dan Review Date.

**Penemuan peluang dan tindak lanjut**

Pemilik menghubungkan dua toko dan sumber percakapan berizin, lalu mengonfirmasi pasangan SKU. Overview menampilkan kartu peluang. Tim membuka bukti, memeriksa calon pembeli, memilih tindakan, dan menjadwalkan evaluasi.

**Contoh ilustratif.** Permintaan sunscreen ukuran kecil naik. Varian 15 ml tersedia di katalog, tetapi judul listing salah satu toko tidak menyebut ukuran. Tim memperbarui judul, menjawab pertanyaan yang relevan, dan membandingkan klik sebelum dan sesudah jika datanya tersedia. Tim mencatat perubahan lain yang mungkin memengaruhi hasil.

**Peluang** bergerak dari baru ke diperiksa, lalu dipantau, ditolak dengan alasan, atau diuji. Uji memerlukan pemilik dan tanggal evaluasi. Saat evaluasi, pilih lanjutkan, ubah, atau hentikan. Simpan riwayat bila dibuka ulang.

**Percakapan** bergerak dari baru ke ditugaskan, dijawab, lalu selesai. Pengguna dapat menandai tidak relevan atau mengalihkan masalah pesanan ke layanan pelanggan. Buka utas asli untuk menjawab. Jika status dari platform tidak tersedia, admin mencatat respons secara manual dan sistem menandai asal catatan.

**Kasus lintas modul · Parfum ukuran mini**

1) Analis melihat permintaan ukuran mini naik dari 6% ke 12%. Setelah video terbesar dikeluarkan, pangsa kembali ke 6%. Analis menandai konsentrasi, lalu memeriksa alasan mencoba aroma atau bepergian.
2) Tim menemukan varian 10 ml di dua toko. Toko B hanya mencantumkan ukuran di deskripsi. Bundel 2 × 10 ml dipisahkan. Jika katalog lengkap tanpa varian cocok, tawarkan uji minat. Jika pemetaan ambigu, minta konfirmasi.
3) Admin mengambil pertanyaan ukuran yang masih aktif, lalu meneruskan kendala pengiriman ke layanan pelanggan. Jangan kirim balasan otomatis.
4) Owner memilih uji judul listing B atau menunda. Simpan alasan, petugas, perubahan, baseline dan Review Date. Tim mengubah judul di marketplace.
5) Pada Review Date, bandingkan proporsi dan jumlah pertanyaan ukuran untuk listing yang sama. Catat perubahan promosi. Jika atribusi listing hilang, tahan penilaian hasil dan tawarkan perbaikan data.

**Serah terima.** Analis mengusulkan perubahan judul listing. Owner menyetujui dan menunjuk petugas. Petugas menjalankan perubahan di marketplace dan mencatat waktu efektif di Decisions. Tim menilai hasil pada periode setara. Dalam Customer Discovery, admin membuka utas asli, mencatat jawaban manusia pertama dengan rujukan, atau mengalihkan kendala pesanan. Waktu membuka utas tidak mengubah status respons menjadi terverifikasi.

## 7. Epics, User Stories & Acceptance Criteria

Aktor pada cerita menunjukkan pekerjaan pengguna. Sebutan Owner, Editor dan Viewer menetapkan kewenangan hanya ketika tindakan memerlukan hak tertentu. Prioritas Must Have berlaku untuk MVP komersial pada sumber yang disetujui. Skenario demo hanya untuk pengujian. Uji lintas modul tercantum pada Appendix C.

### 7.1 Epic 1: Workspace dan katalog produk

| User Story | Acceptance Criteria | Prioritas |
|---|---|---|
| **CAT-01** Sebagai Brand Owner, saya ingin menyimpan profil dan katalog agar pemantauan terhubung ke produk. | Profil bisnis, brand, produk, dan alias dapat ditambah atau diperbarui lalu tampil kembali setelah halaman dimuat ulang. | Must Have |
| **CAT-02** Sebagai E-commerce Manager, saya ingin memetakan SKU toko agar produk yang sama muncul bersama. | Dua toko dapat memetakan SKU masing-masing ke satu produk. SKU yang belum dipetakan muncul pada daftar pengecekan. | Must Have |
| **CAT-03** Sebagai Editor, saya ingin melihat mapping yang belum lengkap agar angka per produk bisa saya periksa. | Daftar menampilkan kanal, toko, SKU, jumlah baris terkait, dan status mapped atau unmapped. Baris tanpa mapping muncul di rekap toko dan terpisah dari agregat produk. | Must Have |
| **CAT-04** Sebagai Owner, saya ingin memperbarui mapping tanpa mengubah hasil lama yang sudah dibuka. | Setelah mapping diubah, job berikutnya memakai mapping baru. Job sebelumnya tetap membuka Product dan mapping dari revisinya. | Must Have |
| **CAT-05** Sebagai Owner, saya ingin membatasi siapa yang bisa mengelola workspace. | Editor dapat memperbarui katalog. Viewer hanya dapat membuka hasil. Percobaan mengubah objek dengan role Viewer atau dari workspace lain ditolak oleh API. | Must Have untuk isolasi, Should Have untuk administrasi anggota |
| **CAT-06** Sebagai pengelola katalog, saya ingin menambah produk agar listing dapat dipetakan. | Nama dan kategori wajib. Tolak nama kosong atau duplikat dalam brand. Produk baru memiliki ID stabil. Perubahan identitas mengikuti CAT-13 dan penghapusan mengikuti CAT-09. | Must Have |
| **CAT-07** Sebagai Editor, saya ingin mengelola toko melalui Monitored Assets. | Pengguna dapat menambahkan nama toko dan platform, mengedit identitas, menjeda, mengaktifkan kembali, dan menghapus toko. Dua toko pada platform yang sama memiliki ID berbeda. Toko yang dijeda tetap menyimpan mapping. | Must Have |
| **CAT-08** Sebagai Editor, saya ingin mengelola listing di dalam produk. | Pengguna dapat menambah, melihat, mengedit, dan menghapus pasangan toko, SKU, serta varian. Sistem menolak SKU ganda pada toko yang sama. Toko berbeda boleh menggunakan kode yang sama. Input volume demo menerima bilangan bulat nonnegatif. | Must Have |
| **CAT-09** Sebagai Owner, saya ingin membatalkan penghapusan yang keliru. | Cancel mempertahankan seluruh data. Setelah konfirmasi, aplikasi menghapus relasi aktif terkait tanpa menghapus produk di toko lain. Penghapusan produk mempertahankan toko. Penghapusan toko mempertahankan master product. Sistem produksi menyimpan revisi untuk bukti historis sesuai kebijakan retensi. | Must Have |
| **CAT-10** Sebagai pengguna, saya ingin melihat hasil perubahan setelah reload. | Perubahan produk, toko, dan mapping langsung memperbarui tampilan aktif. Perubahan keyword, hashtag, dan akun memerlukan Run analysis again. Aplikasi menandai perubahan yang belum diterapkan. | Must Have |
| **CAT-11** Sebagai Editor, saya ingin membandingkan kemasan setara. | Pisahkan ukuran, isi per unit, jumlah, konsentrasi dan tester. Tahan pasangan meragukan. | Must Have |
| **CAT-12** Sebagai Brand Owner, saya ingin memberi admin akses tugas agar percakapan dapat ditangani dengan izin terbatas. | Petugas membuka utas yang ditugaskan dan atribut publik SKU, lalu mencatat atau mengalihkan respons. Server menolak tugas dari toko lain, edit katalog, transaksi, ekspor dan tagihan. Pencabutan berlaku pada permintaan berikutnya dan tugas muncul untuk dialihkan. | Must Have |
| **CAT-13** Sebagai pengelola katalog, saya ingin memperbaiki identitas produk agar analisis membaca nama yang benar. | Perubahan nama atau kategori mempertahankan ID dan relasi. Tolak nama kosong atau duplikat. Riwayat run tetap menampilkan versi asal. | Must Have |

**Epic Acceptance Criteria**

 Pengguna dapat memetakan satu produk yang tersedia di dua toko dan membukanya dari Products dengan kedua pemetaan tersimpan.

### 7.2 Epic 2: Social listening

| User Story | Acceptance Criteria | Prioritas |
|---|---|---|
| **SL-01** Sebagai Brand Owner, saya ingin memantau keyword dan hashtag agar dapat menemukan percakapan yang relevan. | Pengguna dapat menyimpan aturan dengan sumber dan target. Menjalankan ulang analisis setelah keyword berubah menghasilkan kumpulan mention yang sesuai. | Must Have |
| **SL-02** Sebagai Marketing Manager, saya ingin melihat sentimen dan tema untuk menemukan keluhan serta keunggulan produk. | Pengguna melihat sentimen, tren, tema, dan jumlah sampel. Filter periode, produk, dan sumber berlaku pada angka serta daftar mention. | Must Have |
| **SL-03** Sebagai pengguna, saya ingin memeriksa percakapan asli agar dapat memastikan konteks temuan. | Bukti menampilkan isi mention, sumber, waktu, dan tautan atau ID data demo. Rekaman yang cocok dengan beberapa keyword muncul sekali pada agregat yang sama. | Must Have |
| **SL-04** Sebagai Editor, saya ingin mengetahui status pemrosesan agar dapat membedakan hasil lama dan terbaru. | Job menampilkan status queued, running, completed, completed with AI error, atau failed. Jika hanya rekomendasi gagal, metrik masih dapat dibuka. | Must Have |
| **SL-05** Sebagai pengguna, saya ingin sentimen ambigu ditandai agar ukuran sampelnya jelas. | Mention tanpa klasifikasi tampil sebagai belum terklasifikasi dan dikeluarkan dari denominator distribusi sentimen. | Must Have |
| **SL-06** Sebagai pengguna, saya ingin melihat data yang sedang saya tinjau. | Overview dan Evidence menampilkan periode, platform, label **Actual** atau **Simulated**, versi hasil, dan waktu pembaruan. | Must Have |
| **SL-07** Sebagai Owner, saya ingin melihat cakupan monitoring per produk agar tahu data apa yang masuk. | Overview atau Monitored Assets menampilkan sumber, target, dan status. Memilih sumber untuk tampilan tidak mengubah konfigurasi tersimpan, kuota, atau status job. | Must Have |
| **SL-08** Sebagai Marketing Manager, saya ingin menyaring mention pendukung agar dapat memeriksa konteks keluhan. | Saat pengguna memilih chart atau tema, aplikasi membuka daftar mention dengan cakupan yang sama. Filter Include, Exclude, dan sentimen serta tombol reset hanya mengubah isi dan jumlah hasil di Explorer. Aplikasi memulihkan filter lokal saat pengguna kembali dari detail Evidence. Chart tetap menampilkan angka sesuai cakupan awal. | Must Have |
| **SL-09** Sebagai Marketing Manager, saya ingin melihat konten beserta konteks akunnya untuk memahami asal percakapan. | Stream menampilkan teks, tipe konten, waktu publikasi, akun, link sumber atau ID fixture, serta matched objects. Aplikasi membedakan konteks konten induk dari item yang sedang dibuka. | Must Have |
| **SL-10** Sebagai Editor, saya ingin mengurutkan mention menurut interaksi agar dapat memeriksa konten yang relevan. | Aplikasi menyediakan kolom like, comment, share, view, engagement, dan follower sesuai data. Sistem membedakan nol dari nilai kosong. Sorting berlaku pada semua hasil sebelum pagination dan meletakkan nilai kosong di akhir. | Must Have |
| **SL-11** Sebagai pengguna, saya ingin melihat pujian dan keluhan yang muncul pada satu mention. | Fixture berisi satu mention yang memuji tekstur tetapi mengeluhkan kemasan. Aplikasi menampilkan kedua aspek dengan sentimennya. Overview menghitung mention satu kali. | Must Have |
| **SL-12** Sebagai pengguna, saya ingin mengetahui apakah kenaikan percakapan berasal dari satu thread. | Jika hubungan konten induk tersedia, aplikasi memperlihatkan kontribusi masing-masing thread dan membuka item pendukung. Record tanpa hubungan induk tetap tercatat dalam total mention. | Must Have pada sumber berizin |

**Epic Acceptance Criteria**

 Pengguna menjalankan pemantauan dari aplikasi, memfilter hasil pada satu produk, dan membuka bukti untuk satu keluhan serta satu keunggulan.

| User Story | Acceptance Criteria | Prioritas |
|---|---|---|
| **SEG-01** Sebagai Marketer, saya ingin memahami kebutuhan tiap kelompok. | Segmen audiens menyertakan contoh. Segmen pembelian memerlukan transaksi dan ID stabil. | Must Have |
| **DISC-01** Sebagai Sales Admin, saya ingin menemukan permintaan yang masih terbuka. | Kueri bahasa alami menghasilkan filter yang bisa diedit, alasan klasifikasi **Buying Intent**, SKU kandidat dan status penugasan berlabel **Assignment Status**. | Must Have |
| **DISC-02** Sebagai Sales Admin, saya ingin menghindari respons ganda. | Status bersama diperbarui sebelum menjawab. Pertanyaan selesai tidak memicu pengingat. | Must Have |
| **DISC-03** Sebagai Sales Admin, saya ingin membedakan niat campuran. | Kenali slang, negasi, promosi dan permintaan selesai. Prioritaskan layanan untuk kendala pesanan. | Must Have |
| **DISC-04** Sebagai Sales Admin, saya ingin mencatat waktu jawaban pertama agar petugas lain mengetahui status pertanyaan. | Simpan waktu jawaban, waktu pencatatan, pelaku dan asal bukti secara terpisah. Klik, penugasan dan bot tidak dianggap jawaban manusia. Tolak waktu sebelum pertanyaan atau melewati waktu server. Deduplikasi kejadian sumber. Jawaban berikutnya tidak mengganti jawaban pertama. Waktu yang belum terverifikasi dilaporkan terpisah. | Must Have |
| **SEG-02** Sebagai Marketer, saya ingin memahami konteks penggunaan. | Segmen kebutuhan menampilkan kutipan, jumlah unik dan tumpang tindih. | Must Have |
| **SL-13** Sebagai Analyst, saya ingin memeriksa peran kreator. | Pisahkan kontribusi kreator dan kampanye jika tersedia. Jangan simpulkan hubungan afiliasi tanpa bukti. | Could Have setelah validasi |

### 7.3 Epic 3: Commerce analytics

| User Story | Acceptance Criteria | Prioritas |
|---|---|---|
| **COM-01** Sebagai E-commerce Manager, saya ingin melihat performa per produk dan toko agar bisa membandingkan kanal. | Pada dataset bawaan, unit terjual dan rating tampil per periode, produk, serta toko. Total dapat dicocokkan dengan data sumber. | Must Have |
| **COM-02** Sebagai E-commerce Manager, saya ingin membandingkan rating toko untuk produk yang sama. | Aplikasi menghitung rata-rata seluruh review berating dalam cakupan, menampilkan ukuran sampel, dan menandai data yang belum tersedia. | Must Have |
| **COM-03** Sebagai Editor, saya ingin dapat mengulang proses sumber yang sama tanpa menggandakan penjualan. | Ingestion ulang dengan ID baris dan versi dataset sama mempertahankan sekali hitung. Perubahan data yang sah disimpan sebagai revisi baru. | Must Have |
| **COM-04** Sebagai Owner, saya ingin membuka rincian angka penjualan. | Saat pengguna memilih metrik, aplikasi menampilkan toko, SKU, periode, dan total yang sama dengan angka pada kartu. Pengguna dapat melihat apakah ada SKU di luar agregat produk. | Must Have |
| **COM-05** Sebagai Owner, saya ingin melihat order hanya ketika cakupan datanya cukup. | Total order muncul dengan metode hitung yang dapat ditelusuri. Dataset tanpa order ID atau total yang sah menampilkan **Unavailable**. | Must Have |
| **COM-06** Sebagai E-commerce Manager, saya ingin menelusuri unit terjual sampai ke SKU dan varian. | Total Serum A pada fixture sama dengan jumlah baris dua toko. Pengguna melihat SKU, varian, periode, sumber, dan definisi unit terjual. Sistem menampilkan catatan terpisah untuk SKU yang belum terpetakan. | Must Have |
| **COM-07** Sebagai Owner, saya ingin membuka ulasan marketplace dari Product Detail. | Ringkasan rating pada scope aktif membuka daftar review dengan rating, isi, waktu, listing, dan varian jika tersedia. Filter bintang, tema, toko, dan varian memengaruhi daftar serta denominator pada ringkasan dengan cara yang konsisten. | Must Have |
| **COM-08** Sebagai Owner, saya ingin memeriksa profil reviewer yang tampil pada ulasan. | Detail review menunjukkan display name dan profil publik apabila sumber mengizinkannya. Aplikasi mempertahankan label reviewer anonim atau tersamarkan. Review tanpa varian tetap muncul pada ringkasan produk. | Must Have |
| **COM-09** Sebagai Editor, saya ingin melihat kualitas dan cakupan data toko. | Aplikasi menampilkan rentang data, waktu data terakhir, dan jumlah SKU yang belum terpetakan. Aplikasi membedakan volume nol dari data yang belum tersedia. | Must Have |
| **COM-10** Sebagai Owner, saya ingin memahami perubahan setelah pembatalan atau refund. | Sistem menampilkan order, pembatalan, retur, dan refund hanya pada cakupan yang mendukungnya. Setiap rasio menampilkan definisi dan denominator. | Should Have pada pilot |
| **COM-11** Sebagai Sales Admin, saya ingin memeriksa informasi listing. | Bandingkan pertanyaan berulang dengan judul dan deskripsi pada snapshot yang relevan. Tampilkan usulan dan bukti. | Must Have |
| **COM-12** Sebagai Analyst, saya ingin menilai alasan memilih produk. | Pisahkan motivasi membeli, alasan menghindari dan permintaan varian dengan bukti per aspek. | Should Have |
| **COM-13** Sebagai Owner, saya ingin melihat alasan retur. | Gunakan transaksi retur terverifikasi untuk hitungan. Keluhan retur tetap sebagai tema percakapan. | Could Have setelah validasi |

**Epic Acceptance Criteria**

 Pengguna membuka satu produk dan menelusuri volume penjualan dari dua toko sampai ke SKU. Pengguna membuka daftar review pada listing terpilih dan memeriksa profil reviewer, termasuk satu reviewer tersamarkan pada fixture.

### 7.4 Epic 4: Competitor intelligence

| User Story | Acceptance Criteria | Prioritas |
|---|---|---|
| **CI-01** Sebagai Brand Owner, saya ingin memilih kompetitor dan produk pembanding agar perbandingannya relevan. | Pengguna dapat menyimpan profil brand atau toko kompetitor, produk pembanding, dan aturan pantauan. | Must Have |
| **CI-02** Sebagai Brand Owner, saya ingin membandingkan tema percakapan agar bisa menemukan peluang perbaikan. | Tampilan dua produk menyajikan volume, distribusi sentimen, dan tema pada periode serta sumber yang sama. Jika cakupan kedua produk berbeda, aplikasi menjelaskan perbedaannya dan menampilkan data masing-masing. | Must Have |
| **CI-03** Sebagai Marketing Manager, saya ingin mengetahui kapan pembanding tidak memiliki cakupan setara. | Jika produk pembanding tidak punya data di periode atau sumber yang dipilih, sistem menandai cakupan yang hilang dan menahan klaim perbandingan langsung. | Must Have |
| **CI-04** Sebagai Owner, saya ingin mengganti pembanding sesuai kategori produk. | Sistem menampilkan produk pembanding yang dipilih pengguna selama sesi review. Hasil analisis sebelumnya tetap memuat ID serta revisi produk pembanding yang digunakan pada saat analisis. | Must Have |
| **CI-05** Sebagai Owner, saya ingin menyimpan pembanding yang dapat dipakai pada review berikutnya. | Owner atau Editor dapat menyimpan satu pembanding aktif sebagai default per Product. Pergantian pembanding selama review tidak menimpa default tanpa Save as default. Viewer dapat memilih pembanding sementara tanpa mengubah default. Jika pembanding default sudah diarsipkan, aplikasi meminta pengguna memilih pembanding lain. | Must Have |
| **CI-06** Sebagai Marketing Manager, saya ingin memeriksa apakah dua listing layak dibandingkan. | Detail memperlihatkan marketplace, varian, ukuran, harga atau rating yang tersedia, waktu snapshot, dan link atau ID sumber. Sistem menahan klaim perbandingan langsung ketika ketidaksetaraan membuat klaim tidak valid. | Must Have pada sumber berizin |
| **CI-07** Sebagai Owner, saya ingin melihat peluang berdasarkan pujian sendiri dan keluhan kompetitor. | Setiap tema per produk menampilkan jumlah, denominator, dan daftar bukti. Sistem menjelaskan kemungkinan peluang sebagai hipotesis tindakan. | Must Have pada sumber berizin |

**Epic Acceptance Criteria**

 Pengguna memilih satu produk pembanding dan membuka bukti untuk tema keluhan yang muncul pada salah satu produk.

| User Story | Acceptance Criteria | Prioritas |
|---|---|---|
| **TRD-01** Sebagai Analyst, saya ingin mengenali perubahan kebutuhan kategori. | Jumlah, pangsa, periode dan konsentrasi utas dapat diperiksa. | Must Have |
| **OPP-01** Sebagai Brand Owner, saya ingin mengetahui apakah produk yang cocok sudah tersedia agar tim menghindari pengujian varian yang sudah dijual. | Tanpa toko tampilkan status katalog belum terhubung. Sebut toko yang gagal dan batasi klaim pada hasil impor yang valid. Arahkan pasangan ambigu ke pemeriksaan varian. Untuk SKU cocok tampilkan bukti dan tindakan. Usulkan uji minat hanya setelah katalog cakupan relevan dikonfirmasi lengkap dan tidak ada pasangan. Pilihan pantau menyimpan alasan dan filter. | Must Have |
| **CI-08** Sebagai Analyst, saya ingin membandingkan harga setara. | Tampilkan harga normal, promo, satuan dan waktu pengamatan. Bandingkan varian setara. | Should Have |
| **TRD-02** Sebagai Analyst, saya ingin menguji ketahanan tren. | Hitung ulang pembilang dan pembagi tanpa utas terbesar. Jelaskan perubahan promosi dan cakupan. | Must Have |
| **OPP-02** Sebagai Owner, saya ingin melihat kebutuhan yang belum terpenuhi. | Matriks menampilkan dua sampel, sumber dan bukti penyanggah. Jangan memberi skor jika dukungan data kurang. | Must Have |

### 7.5 Epic 5: Dashboard dan AI insights

| User Story | Acceptance Criteria | Prioritas |
|---|---|---|
| **AI-01** Sebagai Brand Owner, saya ingin melihat temuan per produk agar bisa menentukan prioritas. | Overview mengarah ke Product Detail. Insight menyebut produk, periode, temuan, tindakan, dan indikator evaluasi. | Must Have |
| **AI-02** Sebagai Brand Owner, saya ingin membuka dasar rekomendasi agar dapat memeriksa klaim AI. | Setiap klaim faktual yang tampil merujuk bukti yang dapat dibuka dan cocok dengan angka, sumber, serta periode. Kekurangan bukti menghasilkan status data belum cukup. | Must Have |
| **AI-03** Sebagai Owner, saya ingin dashboard menunjukkan hasil terakhir saat provider AI bermasalah. | Kegagalan AI tampil sebagai status tersendiri. Metrik run yang valid dan hasil lama yang masih tersedia diberi label periode serta versi. | Must Have |
| **AI-04** Sebagai pengguna, saya ingin rekomendasi menghormati konteks periode dan data. | Evidence ID harus berada pada workspace, cakupan kategori atau produk, dan run yang benar. Klaim dengan angka, periode, atau scope yang bertentangan tidak ditampilkan. | Must Have |
| **AI-05** Sebagai pengguna, saya ingin tindakan bisa saya evaluasi setelah dijalankan. | Insight menyertakan indikator dengan denominator atau satuan jika relevan, serta perimeter waktu atau filter yang perlu dipertahankan pada review berikutnya. | Must Have |
| **AI-06** Sebagai Owner, saya ingin menyimpan tindakan untuk rapat berikutnya. | Simpan insight, bukti, indikator awal, petugas dan tanggal. Buka kembali dari Decisions pada sesi kedua dengan versi awal yang sama. | Must Have |
| **AI-07** Sebagai Owner, saya ingin melihat perubahan yang memiliki pembanding valid agar dapat membaca prioritas produk. | Delta memakai metrik, platform, data mode, dan periode dengan durasi yang sebanding. Jika nilai pembanding nol, aplikasi menampilkan nilai awal dan nilai akhir tanpa persentase pertumbuhan. Jika cakupan berbeda, aplikasi menampilkan status pembanding tidak tersedia. | Must Have |
| **AI-08** Sebagai Owner, saya ingin mengetahui produk mana yang perlu diperiksa lebih dahulu. | Overview mencantumkan sinyal prioritas beserta perubahan absolut, cakupan, ukuran sampel, dan link ke rincian. Perubahan dengan bukti tidak cukup tampil sebagai observasi atau status data belum cukup. | Must Have |
| **AI-09** Sebagai Owner, saya ingin membedakan perubahan yang terlihat dari kemungkinan penyebabnya. | Insight memisahkan temuan, kemungkinan penjelasan, dan tindakan. Sistem membuka evidence per klaim serta menahan kesimpulan sebab-akibat jika data hanya menunjukkan kejadian bersamaan. | Must Have |
| **AI-10** Sebagai Owner, saya ingin meninjau hasil tindakan pada periode berikutnya. | Owner dapat mencatat keputusan, penanggung jawab, dan Review Date. Aplikasi menampilkan baseline dan hasil tindak lanjut dengan definisi yang sama atau menunjukkan aspek cakupan yang berubah. | Must Have |
| **AI-11** Sebagai Analyst, saya ingin membedakan volume dan masalah. | Sediakan tiga urutan sesuai §9.2. Tampilkan pembilang, pembagi dan bukti per aspek. | Must Have |
| **AI-12** Sebagai Editor, saya ingin menjalankan analisis terpandu. | Tiga template §5.3 memiliki parameter bertipe, validasi dan pratinjau cakupan. | Must Have |
| **AI-13** Sebagai Analyst, saya ingin bertanya tentang hasil aktif. | Pertanyaan mewarisi konteks dan bukti run. Perubahan konteks ditampilkan sebelum dijalankan. | Must Have |
| **AI-14** Sebagai pemilik, saya ingin menentukan kapan pemantauan berjalan agar hasil tersedia sebelum rapat. | Simpan pemicu, frekuensi, zona waktu dan penerima. Pratinjau jadwal dan izin. Pengiriman mengikuti AI-16 dan penghentian mengikuti AI-17. | Must Have |
| **AI-15** Sebagai Store Operator, saya ingin mengonfirmasi perubahan listing agar evaluasi memakai tanggal pelaksanaan. | Rencana tetap direncanakan sampai petugas berizin mencatat listing, waktu efektif dan rujukan bukti. Pembatalan dan penundaan menyimpan alasan. Koreksi menyimpan versi dan menandai evaluasi lama untuk dihitung ulang. Jendela harian mengecualikan hari pelaksanaan parsial dan menahan klaim saat kanal tidak sebanding. | Must Have |
| **AI-16** Sebagai penerima peringatan, saya ingin melihat satu pesan per kejadian agar perubahan penting mudah diperiksa. | Pesan memuat alasan dan bukti. Retry tidak menggandakan pengiriman. Data kedaluwarsa memberi status sinkronisasi sesuai Bab 10.5. | Must Have |
| **AI-17** Sebagai pemilik, saya ingin menjeda pemantauan agar tim berhenti menerima temuan yang tidak lagi diperlukan. | Jeda mencegah run baru. Pembatalan sebelum publikasi mencegah hasil dikirim. Riwayat berizin tetap tersedia. | Must Have |

**Epic Acceptance Criteria**

 Dari Overview, pengguna membuka satu produk, meninjau rekomendasi yang dihasilkan melalui aplikasi, membuka bukti, lalu menyebut tindakan dan cara mengevaluasinya.

### 7.6 Epic 6: Paket, kuota, dan add-on

| User Story | Acceptance Criteria | Prioritas |
|---|---|---|
| **BIL-01** Sebagai calon pelanggan, saya ingin memahami isi paket agar bisa memilih kapasitas. | Pilihan paket menampilkan definisi satuan, contoh perhitungan lintas kanal, dan kuota per paket. | Must Have |
| **BIL-02** Sebagai pemilik workspace, saya ingin melihat sisa kuota agar tahu kapan perlu menambah kapasitas. | Pemakaian dan batas tampil per satuan. Satu produk dengan beberapa SKU dan satu keyword lintas platform mengikuti aturan hitung yang sama pada tampilan dan saat aktivasi. | Must Have |
| **BIL-03** Sebagai pemilik workspace, saya ingin melihat dampak perubahan paket sebelum mengajukannya. | Rincian menunjukkan perubahan kapasitas, waktu berlaku, biaya yang telah disetujui, dan objek yang perlu disesuaikan bila kapasitas berkurang. | Should Have |
| **BIL-04** Sebagai Owner, saya ingin tahu apa yang terjadi saat slot penuh. | Aktivasi ditolak dengan unit, pemakaian, dan batas yang relevan. Objek yang sudah aktif tetap dapat dipakai. Dua operasi yang berjalan bersamaan tidak menembus kuota. | Must Have pada rilis komersial |
| **BIL-05** Sebagai Owner, saya ingin menambah kapasitas tanpa mengubah paket utama. | Add-on menambah satuan yang dipilih setelah berlaku. Pengulangan aktivasi add-on yang sama tidak menaikkan kapasitas ganda. | Should Have pada rilis komersial |
| **BIL-06** Sebagai Owner, saya ingin melihat apakah histori tersedia setelah objek dinonaktifkan. | Objek aktif berkurang dan pengambilan data baru berhenti. Histori tetap bisa dibuka sesuai retensi dan izin. Aktivasi ulang mengecek kapasitas saat itu. | Must Have pada rilis komersial |
| **BIL-07** Sebagai Owner, saya ingin mengetahui biaya analisis. | Tampilkan hak sumber, kuota dan tambahan biaya sebelum eksekusi. Retry tidak menggandakan biaya. | Must Have |
| **BIL-08** Sebagai Brand Owner, saya ingin melihat periode yang sudah dibayar agar mengetahui masa akses tim. | Sistem memverifikasi pembayaran lanjutan melalui DOKU. Petugas penagihan internal menangani verifikasi manual bila diperlukan. Kedua jalur mencatat referensi, periode serta waktu verifikasi melalui operasi yang sama. Owner dapat melihat status. Hak sebagai anggota workspace tidak memberi kewenangan untuk mengesahkan pembayaran. Referensi berulang tidak memperpanjang akses dua kali. Tagihan dan pembayaran pertama tidak dihitung sebagai perpanjangan. Evaluasi pilot memakai irisan brand yang menjalankan tindakan, meninjau tindakan tersebut dan membayar perpanjangan. | Must Have |

**Epic Acceptance Criteria**

 Pada rilis komersial, Owner dapat melihat pemakaian, mengetahui kuota yang menahan aktivasi, dan menyelesaikan aktivasi setelah mengurangi objek aktif atau menambah kapasitas.

### 7.7 Error and Recovery Matrix

| Kondisi yang diuji | Perilaku minimum | Requirement |
|---|---|---|
| Config tidak punya keyword atau sumber aktif | Tunjukkan field terkait. Pertahankan konfigurasi yang sudah disimpan. | SL-01 |
| SKU sama di dua toko | Simpan mapping terpisah berdasarkan toko. Pilihan valid untuk toko A tidak mengubah toko B. | CAT-02 |
| Produk diarsipkan ketika analysis job berjalan | Simpan versi input job. Arsipkan produk dari daftar aktif. Hasil lama tetap mengikuti aturan akses dan retensi. | CAT-04, SL-04 |
| Produk own dan competitor punya nama mirip | Tahan atribusi produk yang ambigu dan simpan status untuk review. | SL-02, CI-02 |
| Filter menghasilkan nol mention | Tampilkan volume nol untuk dataset dengan cakupan valid. Distribusi sentimen tidak memiliki denominator. | SL-02, SL-05 |
| Toko aktif belum menerima review | Aplikasi menampilkan **Unavailable** pada rating dan menyediakan akses ke mapping listing. | COM-02 |
| Pengguna memulai job yang sama dua kali | Tampilkan job yang sudah diterima untuk request identik. | SL-04, COM-03 |
| Hasil job lama datang terlambat | Simpan sebagai hasil historis jika valid. Jangan mengganti run terbaru yang sedang digunakan. | CAT-04, SL-04 |
| Evidence sementara tidak dapat dibuka | Tampilkan status dan referensi yang masih sah. Tahan klaim jika bukti wajib tidak dapat divalidasi. | AI-02, AI-04 |
| Dataset campuran aktual dan simulasi | Tampilkan agregat berdasarkan data mode. Perbandingan lintas mode ditahan. | SL-06, CI-03 |
| Pengguna lintas workspace membuka job atau evidence | Tolak akses. Respons tidak membawa isi dan metadata workspace sumber. | CAT-05 |
| Add-on belum efektif | Kapasitas tetap mengikuti paket yang berlaku saat aktivasi. | BIL-04, BIL-05 |

## 8. Business Model, Pricing & Quotas

### 8.1 Go-to-Market & Revenue Model

**Business Model Canvas**

| Komponen | Konsep NEXORA |
|---|---|
| Customer Segments | Brand konsumen Indonesia yang mengelola beberapa toko dan rutin menerima pertanyaan atau ulasan. Brand Owner atau penanggung jawab e-commerce menjadi calon pembeli. |
| Value Propositions | Brand Owner memilih tindakan, Analyst memeriksa bukti lintas toko dan Sales Admin menemukan pertanyaan yang memerlukan jawaban. |
| Channels | Komunitas seller, referral mitra dan sesi analisis kasus nyata mengarahkan calon pelanggan ke pilot. |
| Customer Relationships | Assisted onboarding untuk dua impor pertama, review mingguan, lalu analisis mandiri dan dukungan saat sumber gagal. |
| Revenue Streams | Subscription B2B per workspace dengan opsi tambahan kapasitas dan bantuan onboarding atau SKU mapping. |
| Key Partners | Calon mitra mencakup penyedia data berizin, penyedia AI dan cloud, serta komunitas seller. |
| Key Activities | Rekonsiliasi katalog, analisis bahasa lokal, pemeriksaan bukti, pemantauan dan dukungan pelanggan. |
| Key Resources | Katalog berversi, data berizin, label lokal, riwayat keputusan serta tim produk dan engineering. |
| Cost Structure | Komponen utama meliputi pengembangan produk, akses data, pemrosesan AI, infrastruktur dan dukungan pelanggan. |

Tim memperagakan satu kasus pelanggan dan menyepakati ruang lingkup sebelum aktivasi. Pilot berbayar menggunakan satu workspace per brand. Pilot dimulai ketika pembayaran pertama terverifikasi dan akses aktif. Tim memeriksa pelaksanaan tindakan sebelum mengevaluasi penggunaan berulang dan renewal. Catat uji coba gratis sebagai cohort tersendiri.

**Distribution Channels dan Sales Motion**

| Channel | Peran dan aktivitas | Ukuran evaluasi |
|---|---|---|
| Founder-led Sales | Founder mengundang Brand Owner dengan satu kasus listing yang relevan. | Qualified Session per brand terjangkau. |
| Referral dan komunitas seller | Mitra pengelola marketplace memperkenalkan brand dengan izin. Klinik bersama memakai simulasi, data aktual dibahas secara privat. | Brand aktif per mitra, jumlah pengantar independen. |
| Content dan inbound | Publikasikan contoh analisis dua listing dengan tautan booking setelah materi disetujui. | Klik per impression, booking per pengunjung unik dan kualitas peserta. |
| Product-led referral | Setelah review pertama, tawarkan ringkasan berizin untuk dibagikan pelanggan. | Brand baru yang diperkenalkan. Undangan rekan satu workspace dikecualikan. |
| Paid acquisition | Uji satu pesan dan landing page setelah channel organik menghasilkan peserta yang lolos dan onboarding stabil. | Qualified Session dan aktivasi per channel. |

Uji pesan A tentang varian baru dan pesan B tentang pertanyaan pembeli pada Brand Owner yang sebanding. Gunakan kedua versi secara bergantian dalam setiap channel, dengan CTA dan durasi sama. Bandingkan Qualified Session per brand terjangkau, lalu Data Fit dan aktivasi. Catat alasan menolak dan pihak yang hadir. Gunakan hasil sampel kecil untuk memilih pertanyaan wawancara berikutnya.

### 8.2 Package Tiers

Starter, Growth dan Scale adalah konsep pengelompokan layanan sesuai kompleksitas tim di §8.5. Seluruhnya menyediakan akses ke bukti dan evaluasi keputusan sesuai izin sumber. Saat tiga pekerjaan dipegang orang berbeda, berikan akun individual kepada Sales Admin dengan izin CAT-12. Ukur kebutuhan akses berdasarkan orang yang benar-benar melakukan tugas.

### 8.3 Quota Units & Counting Rules

| Istilah | Definisi dan aturan hitung |
|---|---|
| **Workspace** | Satu ruang kerja perusahaan yang memiliki langganan, anggota, katalog, dan data sendiri. Kuota paket berlaku untuk workspace tersebut. |
| **Brand sendiri** | Satu identitas merek yang dikelola dan memiliki katalog sendiri. Satu brand dengan akun Instagram dan TikTok atau beberapa toko tetap memakai satu slot brand. |
| **Kanal atau platform** | Nama layanan, misalnya Instagram, X, TikTok, Shopee, TikTok Shop, Tokopedia, atau website. Kanal menunjukkan lokasi sumber data dan menyaring laporan. Kuota mengukur akun sosial dan koneksi toko yang aktif di kanal tersebut. |
| **Akun media sosial** | Satu profil yang dipantau langsung, diidentifikasi dengan platform dan ID profil. Satu profil Instagram dan satu profil TikTok menggunakan dua slot meskipun nama pengguna sama. Profil brand sendiri dan kompetitor memakai kuota yang sama apabila dipantau langsung. Akun penulis yang kebetulan muncul lewat pencarian keyword tidak memakai slot. |
| **Koneksi toko** | Satu toko, merchant, atau properti penjualan milik pengguna pada satu kanal, diidentifikasi dengan kanal dan ID toko. Dua toko Shopee memakai dua slot. Unggah ulang ekspor atau sambung ulang toko yang sama memakai slot yang sama. Satu profil TikTok dan satu TikTok Shop terkait memakai masing-masing satu slot dari dua jenis kuota. |
| **Keyword atau hashtag** | Satu istilah pantauan aktif, berupa kata, frasa, atau hashtag. Sistem merapikan spasi dan menyamakan huruf besar–kecil saat menghitung istilah unik dalam workspace. Satu istilah yang dipasang di tiga platform atau dikaitkan ke beberapa entitas tetap memakai satu slot. Variasi ejaan yang ditambahkan sebagai istilah pantauan tersendiri memakai slot sendiri. Frasa dan hashtag adalah dua jenis istilah, misalnya `Serum A` dan `#SerumA`. |
| **Produk sendiri** | Satu entri produk induk dalam katalog brand. Serum A tetap satu produk saat punya varian 15 ml dan 30 ml atau dijual di beberapa toko. Produk pembanding memakai kuota produk kompetitor. |
| **Varian, SKU, dan listing** | Varian adalah pilihan produk seperti ukuran atau warna. SKU adalah kode barang yang dipetakan dalam konteks toko. Listing adalah halaman penawaran di kanal. Ketiganya dipakai untuk pemetaan dan tidak mengambil slot produk tambahan. Alias katalog untuk pemetaan tidak memakai slot keyword sampai diaktifkan sebagai istilah pantauan. |
| **Kompetitor** | Satu profil pembanding yang dipilih pengguna, berupa brand atau toko. Toko yang menjadi referensi dari profil kompetitor yang sama tidak mengambil slot profil tambahan. Jika dipantau sebagai profil kompetitor terpisah, toko itu menggunakan satu slot. Mendaftarkan toko kompetitor tidak memakai kuota koneksi toko milik pengguna. |
| **Produk kompetitor** | Satu produk pembanding di bawah satu profil kompetitor. Produk yang dibandingkan dengan beberapa produk sendiri tetap memakai satu slot selama mengacu ke entri yang sama. |
| **Pengguna** | Satu anggota aktif pada workspace, termasuk pemilik. Satu orang dengan beberapa izin memakai satu slot. Undangan yang belum diterima belum memakai slot. Pemeriksaan kuota dilakukan saat undangan diterima. |
| **Mention** | Satu posting, komentar, atau ulasan yang tersedia dari sumber yang digunakan. Satu rekaman sumber yang cocok dengan tiga keyword tetap satu mention unik. Mention merupakan ukuran volume pemrosesan. Batas bulanan baru ditambahkan ke penawaran jika diperlukan setelah pilot. |

**Contoh hitung.** Brand Luma memantau Instagram dan TikTok, mengimpor data satu toko Shopee dan satu TikTok Shop, serta menjual Serum A ukuran 15 ml dan 30 ml di kedua toko. Luma menggunakan **1 brand, 2 akun sosial, 2 koneksi toko, dan 1 produk**. Jika `Serum A` dan `#SerumA` dipantau, keduanya menggunakan **2 keyword** meskipun dijalankan di beberapa platform. Empat SKU mapping toko tidak menambah jumlah produk. Pemilik dan satu manajer memakai **2 pengguna**.

**Pemakaian analisis.** Hitung satu run sukses sekali per workspace dan kunci idempotensi. Retry gagal, proses batal dan pengiriman ulang tidak menambah pemakaian. Saat batas akses tercapai, jeda jadwal dan beri tahu Owner. Histori mengikuti retensi dan izin.

### 8.4 Quota Enforcement & Plan Changes

Sistem menghitung slot berdasarkan objek aktif. Saat Owner menonaktifkan objek, sistem membebaskan slot dan menghentikan pengambilan data baru untuk objek tersebut. Pengguna masih dapat membaca riwayat sesuai kebijakan retensi. Saat Owner mengaktifkan kembali objek, sistem memeriksa batas paket yang berlaku dan menghitung satu slot untuk objek tersebut.

Jika kuota penuh, aplikasi menunjukkan jenis kuota, jumlah slot yang terpakai, dan batas paket. Pengguna masih dapat memakai objek yang sudah aktif.

Server memeriksa kuota saat pengguna mengaktifkan kembali objek, menerima undangan, atau menyambungkan ulang akun. Server menghitung objek yang sama satu kali meskipun pengguna mengulang permintaan. Server juga menjaga agar permintaan yang masuk bersamaan tidak melampaui kapasitas.

Sistem menambahkan kapasitas saat add-on mulai berlaku. Sebelum downgrade, aplikasi menunjukkan objek yang melampaui kapasitas paket baru dan meminta Owner memilih objek yang akan tetap aktif agar paket baru dapat berlaku pada akhir periode. Tim NEXORA menetapkan penanganan untuk pilihan yang belum lengkap sebelum mengotomatiskan proses.

### 8.5 Package Selection and Commercial Offer

| Paket | Pola pemakaian yang dituju | Alasan beralih |
|---|---|---|
| Starter | Satu brand dengan katalog terbatas, dua toko, dan review oleh anggota sesuai pembagian pekerjaan. | Perlu menambah toko atau anggota yang ikut review secara rutin. |
| Growth | Tim e-commerce dan marketing meninjau beberapa toko, katalog lebih besar, dan lebih banyak kompetitor. | Memerlukan beberapa brand atau volume objek pantauan yang melampaui kuota Growth. |
| Scale | Beberapa brand dalam satu workspace dengan pembagian tanggung jawab serta kebutuhan monitoring lebih luas. | Butuh penawaran kapasitas tambahan atau dukungan onboarding yang disepakati khusus. |

Penawaran pilot mencantumkan identitas pembeli, data source yang disetujui, cakupan toko, dukungan onboarding, masa pakai, dan cara menilai hasil. Penawaran berlangganan menambahkan harga dalam rupiah, periode tagihan, kuota awal, add-on, frekuensi refresh yang tersedia, batas histori, serta prosedur pembatalan dan perpanjangan. Tim belum menjanjikan SLA atau akses data yang belum dikonfirmasi.

### 8.6 Subscription and Quota Lifecycle

| Keadaan | Kapasitas efektif | Tindakan yang tersedia |
|---|---|---|
| Pilot | Sesuai penawaran pilot | Owner menilai pemakaian dan meminta perubahan secara manual. |
| Langganan aktif | Kuota paket aktif ditambah add-on yang efektif | Owner melihat pemakaian dan mengajukan kapasitas baru. |
| Perubahan dalam proses | Kuota mengikuti paket berjalan | Tampilkan perubahan yang diminta, jadwal berlaku, dan perubahan pemakaian yang diperlukan. |
| Downgrade dijadwalkan | Kuota paket berjalan hingga waktu efektif | Owner memilih objek aktif jika kapasitas baru lebih rendah. Tim menyelesaikan pengecualian sebelum menerapkan perubahan. |
| Berakhir | Status dan akses mengikuti penawaran serta aturan retensi yang disetujui | Hentikan pemrosesan baru saat periode akses selesai. Tangani akses histori, download, atau penghapusan berdasarkan ketentuan pilot. |

Backend mengambil keputusan kuota dari langganan efektif pada waktu operasi dan objek aktif di workspace. Pembuatan resource, aktivasi ulang, penerimaan undangan, penerapan add-on, dan perubahan paket memakai pemeriksaan yang sama. UI menampilkan pemakaian dari hasil backend.

Petugas penagihan internal memverifikasi pembayaran lanjutan setelah dana tercatat. Simpan referensi unik, workspace, brand pilot jika berlaku, periode layanan, waktu pembayaran dan verifikasi, serta pelaku. Owner melihat periode dan referensi tagihan. Penerbitan tagihan, transaksi pertama, dan pembayaran yang masih menunggu verifikasi tidak memenuhi metrik perpanjangan.

### 8.7 Pricing Validation

Pembahasan pricing dan unit economics dijadwalkan untuk revisi tersendiri. Bab ini memakai konsep layanan dan aturan operasional untuk pengujian pilot.

## 9. Data, Analytics & AI Requirements

### Aturan perbandingan produk dan toko

| Metrik | Dasar perhitungan dan batas interpretasi |
|---|---|
| Volume | Sistem menghitung unit terjual, bukan jumlah pesanan. Sistem hanya menggabungkan SKU yang terpetakan dan memiliki periode serta definisi unit yang sama. |
| Rating | Sistem membagi jumlah seluruh bintang dengan jumlah review unik yang memiliki rating valid. Sistem membulatkan hasil akhir ke satu angka desimal dan menyertakan ukuran sampel. Rating keseluruhan listing dari platform tetap terpisah. |
| Sentimen review | Mockup memakai rating sebagai indikator. Bintang 1 dan 2 masuk Negative, 3 masuk Neutral, serta 4 dan 5 masuk Positive. Aplikasi menjelaskan metode ini. Review tanpa rating tetap dapat dibaca dan tidak ikut dalam distribusi berbasis bintang. |
| Sentimen sosial | Sistem mengklasifikasikan teks per mention dan target. Filter toko hanya berlaku untuk review dan volume. Sistem tidak mengaitkan mention dengan toko berdasarkan nama produk saja. |
| Keyword | Sistem menghitung jumlah dokumen unik yang memuat kata setelah normalisasi dan penyaringan kata umum. Pengulangan dalam satu dokumen dihitung sekali. Sistem memisahkan keyword hasil ekstraksi dari aturan di Monitored Assets. |
| Perbaikan | Sistem mengurutkan topik keluhan berdasarkan jumlah bukti unik per sumber. Pengguna dapat memeriksa sumber, toko bila diketahui, periode, kutipan, dan tindakan yang disarankan. Sistem tidak menyimpulkan bahwa keluhan menyebabkan perubahan penjualan. |
| Perbandingan | Pengguna membandingkan produk yang sama di beberapa toko atau sejumlah produk di satu toko. Aplikasi menyertakan jumlah ulasan, cakupan waktu, dan status data. Data yang tidak tersedia tidak boleh ditampilkan sebagai nol. |



### 9.1 Data Identity & Mapping

**Mention** dihitung satu kali oleh sistem dalam agregat workspace berdasarkan platform dan ID sumber. Beberapa keyword dapat merujuk ke mention yang sama. Mention dengan atribusi produk yang belum jelas dapat tampil di level brand jika relevan.

Sistem melakukan **SKU mapping** berdasarkan kombinasi kanal, ID toko, dan SKU. Sistem menggabungkan penjualan dari seluruh SKU yang terhubung ke produk yang sama. Sistem menampilkan SKU yang belum memiliki pemetaan untuk diperiksa dan mengeluarkan nilainya dari total per produk. Baris penjualan yang valid tetap dapat masuk ke rekap per toko.

Untuk **data provenance**, sistem menyimpan asal data, periode, waktu pembaruan, dan label **Actual** atau **Simulated**. Dashboard menampilkan agregat aktual dan simulasi secara terpisah. Dashboard menggunakan status **Unavailable** saat data tidak ada.

### 9.2 Metric Definitions

| Metrik | Aturan hitung |
|---|---|
| Mention dan sentimen | Volume menghitung mention unik. Persentase positif, negatif, atau netral menggunakan jumlah mention terklasifikasi pada filter yang sama. Tampilkan jumlah sampel dan jumlah mention yang belum terklasifikasi. |
| Keluhan dan keunggulan | Hitung mention unik per tema. Satu mention dapat mendukung lebih dari satu tema. |
| Perbandingan kompetitor | Gunakan periode dan sumber yang sama. Tampilkan ukuran sampel tiap produk. Jika cakupan berbeda, tampilkan data masing-masing beserta cakupannya. |
| Unit terjual | Sistem menjumlahkan unit per SKU dari toko aktif pada periode terpilih. Sistem menghitung setiap baris valid satu kali. Sistem menampilkan **Unavailable** jika sumber belum menyediakan volume. |
| Total order | Gunakan ID order unik dalam satu toko atau total resmi pada level toko. |

**Opportunity Matrix dan urutan topik.** Cantumkan kategori, kanal, periode dan jumlah sampel untuk setiap sumbu. Hindari penjumlahan lintas sumber yang berbeda satuan.

| Ukuran | Definisi |
|---|---|
| Permintaan eksplisit | Percakapan unik yang meminta kebutuhan tertentu dibagi semua percakapan kategori relevan pada kanal dan periode yang sama. |
| Kepuasan aspek | Ulasan unik positif pada aspek dibagi ulasan unik dengan label aspek positif, netral atau negatif. Konflik label tanpa penyelesaian ditampilkan terpisah. |
| Paling dibahas | Urutkan jumlah ulasan unik yang menyebut aspek, termasuk yang belum terklasifikasi. Pangsa memakai semua ulasan relevan. |
| Paling dikeluhkan | Urutkan jumlah ulasan unik negatif khusus aspek. Tampilkan juga proporsi dari ulasan aspek terklasifikasi. |
| Selisih terburuk | Urutkan kepuasan produk dikurangi kepuasan aspek yang sama pada sampel kategori pembanding dari terendah. Gunakan periode dan sumber setara serta keluarkan produk fokus. |

Gunakan satu label akhir per pasangan ulasan–aspek. Satu ulasan dapat menyebut beberapa aspek. Bila seri, gunakan ID aspek untuk urutan stabil. Jika sampel kurang atau pembagi nol, tampilkan **Insufficient Data** beserta alasan. Jika sumber tidak tersedia atau izin tidak aktif, tampilkan **Unavailable** tanpa membuka isi sumber. Sebelum ambang ditetapkan, tampilkan angka deskriptif tanpa label tinggi/rendah atau skor peluang otomatis.

**Aturan perhitungan North Star**

Gunakan 28 hari kalender lengkap sampai kemarin dengan zona waktu Asia/Jakarta. Bandingkan dengan 28 hari sebelumnya. Untuk pilot, gunakan jendela tersendiri dari hari pertama hingga hari ke-28 tiap brand. Tandai hari aktivasi parsial. Gunakan brand ID stabil dan akses yang berlaku saat tindakan dilakukan.

Hubungkan persetujuan, evidence ID, indikator awal, pelaksana, waktu efektif serta rujukan pelaksanaan pada action ID yang sama. Hitung tindakan yang sudah terkonfirmasi dengan waktu efektif di dalam jendela. Keluarkan akun internal, simulasi, klik, jawaban rutin, rencana, penundaan, pembatalan dan bukti yang dinyatakan tidak valid. Hitung ulang jendela terdampak saat koreksi diterima dan simpan versi hasil. Churn setelah pelaksanaan tetap mempertahankan histori agregat sesuai izin.

**Validasi sebagai leading indicator.** Bandingkan renewal untuk workspace satu brand dengan dan tanpa tindakan selama 28 hari penuh sebelum jatuh tempo. Amati pembayaran terverifikasi hingga tujuh hari sesudah jatuh tempo. Gunakan cohort dengan observasi lengkap dan tampilkan n/N per kelompok. Jika satu kelompok kosong, tandai hubungan belum teruji. Evaluasi ini terpisah dari target gabungan hari ke-56.

### 9.3 AI Analysis, Evidence & Evaluation

Analisis menerima mention yang sudah dikelompokkan menurut sumber, entitas, dan periode. Keluaran terstruktur memuat sentimen, tema, keluhan, dan keunggulan. Tim menguji bahasa Indonesia informal, slang, dan negasi secara manual pada dataset berlabel. Tim mencatat jumlah sampel dan hasil per kelas.

Penyusun insight menerima hasil analisis dan agregat toko yang telah dihitung. Keluaran terdiri dari temuan, produk, periode, jumlah sampel, rekomendasi, indikator evaluasi, dan ID bukti. Sistem memeriksa kecocokan rujukan dan angka sebelum menampilkan klaim faktual. Perubahan keluhan dan penjualan yang bersamaan diperlakukan sebagai observasi untuk diteliti. Perbandingan sampel kecil ditampilkan dengan ukuran sampel dan diberi konteks ketidakpastian. Ambang sampel ditetapkan dari hasil evaluasi pilot.

### 9.4 Ingestion, Normalization, and Revision Rules

| Tahap | Input | Output dan keputusan ketika data bermasalah |
|---|---|---|
| Register dataset | Workspace, deklarasi sumber, mode, zona waktu, dan versi | Dataset tercatat sebelum diproses. Data tanpa identitas sumber ditahan dari agregat. |
| Validate schema | Baris mention, sales, dan review sesuai Appendix A | Baris valid dilanjutkan. Baris tidak valid menyimpan kode dan nomor baris untuk diperiksa. |
| Normalize | Isi asli, ID, tanggal, mata uang, serta nama platform | Format konsisten untuk pencarian dan agregasi. Teks asli dan waktu sumber disimpan sesuai retensi. |
| Deduplicate | Natural key dan provenance | Mention unik per platform dan source ID. Sales row dan review memakai identitas record masing-masing. |
| Resolve entities | Keyword, alias, katalog, dan mapping sesuai versi | Reference ke brand, Product, Competitor Product, dan toko. Status ambiguous atau unmapped tersedia. |
| Analyze | Mention relevan beserta konteks produk jika valid | Sentimen, tema, confidence bila tersedia, serta versi model dan aturan. |
| Aggregate | Data yang telah divalidasi dan metadata run | Metrik yang konsisten dengan filter. Catat sampel, baris yang dikeluarkan, dan cakupan periode. |
| Generate insight | Metrik dan daftar evidence yang diizinkan | Keluaran terstruktur. Klaim yang gagal validasi ditahan dan dicatat untuk review. |

**Identitas dan revisi.** Dataset demo diperlakukan sebagai input berversi. Jika versi dataset berikutnya mengubah nilai pada record yang sama, sistem menyimpan input sebagai versi baru dan menggunakannya pada run berikutnya. Setiap run menggunakan versi sumber yang disetujui untuk tiap toko dan periode. Sistem menghindari perhitungan ganda pada ekspor dengan periode yang tumpang tindih. Fixture demo pada Appendix A menetapkan sales row harian per toko dan SKU. Data pilot dengan format order line memerlukan identitas line terpisah sebelum digunakan.

Untuk **pencocokan keyword**, sistem menyeragamkan huruf besar dan kecil serta spasi sebelum membandingkan istilah. Pada MVP, frasa menggunakan pencocokan kata berurutan dengan batas token, sedangkan hashtag dicocokkan sebagai hashtag utuh. Sistem menggunakan alias sesuai konteks target untuk mengaitkan mention dengan produk. Kata umum yang kebetulan sama dengan nama produk dapat memicu relevansi brand, tetapi atribusi Product memerlukan petunjuk tambahan jika konteks ambigu.

Untuk **tanggal dan waktu**, sistem menyimpan zona waktu sumber atau timestamp dengan offset. Sistem mengonversi waktu tersebut ke zona waktu workspace sebelum mengelompokkan data per hari. Fixture demo memakai Asia/Jakarta dan periode tanggal inklusif. Untuk query internal, batas akhir dapat dinyatakan sebagai awal hari setelah tanggal terakhir. Sistem menyatakan periode setiap sumber.

### 9.5 Comparison and Aggregation Examples

| Kasus | Perhitungan | Tampilan yang diharapkan |
|---|---|---|
| 4 mention tema tutup bocor dari 20 mention relevan | 4 ÷ 20 = 20% | Tampilkan 4 dari 20, disertai produk, sumber, dan periode. |
| Periode sebelumnya 1 dari 20 | 1 ÷ 20 = 5% | Selisih 15 poin persentase. Evidence mengarah ke dua agregat yang dapat dibuka. |
| 20 mention relevan, 18 terklasifikasi, 6 negatif | 6 ÷ 18 ≈ 33,3% dari mention terklasifikasi | Tampilkan 18 terklasifikasi dan 2 belum terklasifikasi. Denominator berbeda dari rasio tema. |
| Sumber cakupan berbeda | Gunakan sumber dan periode yang sama jika tersedia | Jika irisan tidak punya data, tampilkan hasil masing-masing dengan keterangannya. |
| Satu mention menyebut dua produk secara eksplisit | Mention dapat muncul di tiap detail bila atribusi valid | Overview brand menghitung source ID satu kali. Total mention per produk dapat melebihi total mention unik brand. |
| Satu Product punya dua SKU di dua toko | Jumlahkan sales row valid sesuai mapping terpilih | Tampilkan total lintas toko dan breakdown per toko. Sistem mempertahankan identitas toko pada setiap baris. |

### 9.6 AI Contracts and Fallback

| Tahap AI | Input minimum | Output minimum | Aturan validasi dan fallback |
|---|---|---|---|
| Sentiment | Teks, bahasa jika diketahui, target, dan konteks yang boleh digunakan | Label positif, negatif, netral, atau belum terklasifikasi, versi metode | Jika ambigu atau payload invalid, simpan sebagai belum terklasifikasi. Netral tetap berarti klasifikasi yang sah. |
| Topic | Mention relevan, kategori produk, target | Topic label, jenis keluhan atau keunggulan, dan mention ID | Kelompokkan sinonim untuk agregasi tanpa mengubah isi asli. Satu mention boleh mendukung beberapa tema. |
| Insight | Versi run, metrik terhitung, evidence ID yang sah, periode, data mode | Temuan, rekomendasi, indikator, daftar evidence ID, status | Validasi jumlah, satuan, denominator, data mode, dan scope. Bukti kurang menghasilkan status data tidak cukup. |
| Rewrite untuk tampilan | Insight terverifikasi dan template bahasa | Ringkasan yang dapat dibaca pengguna | Identitas produk, angka, dan periode tetap mengikuti hasil validasi. |

Teks mention diperlakukan sebagai input analisis. Instruksi dalam teks tidak mengubah konfigurasi, akses, atau cakupan data yang diberikan ke model. Rekomendasi tidak dapat mengubah harga, akun, atau konfigurasi monitoring. AI menyampaikan korelasi sesuai bukti. Perubahan penjualan yang kebetulan terjadi bersama kenaikan keluhan dapat menjadi alasan untuk memeriksa kemungkinan penyebab.

**Bukti yang diperlukan.** Klaim tren memakai minimal dua periode sebanding. Klaim tentang perbandingan kompetitor menyebut masing-masing ukuran sampel. Klaim angka merujuk agregat terhitung. Contoh kutipan merujuk mention yang mendukung tema dan boleh ditampilkan. Jika hanya periode berjalan yang tersedia, insight dapat menyebut fakta periode itu dan menyarankan review tanpa menyatakan adanya perubahan.

Sebagai **fallback**, sistem menyimpan status tahap yang gagal dan metrik yang sudah valid. Jika provider AI gagal atau output tidak lolos validasi, aplikasi menampilkan agregat yang tersedia dan opsi retry sesuai status job. Hasil lama dapat dilihat melalui konteks run lamanya. Fixture seed boleh menyediakan benchmark uji, dengan status simulasi. Demo utama harus memperlihatkan pembuatan hasil dari input melalui aplikasi.

### 9.7 Evaluation Protocol

Penilai menetapkan label positif, negatif, dan netral berdasarkan sentimen terhadap target. Penilai memisahkan contoh ambigu untuk review. Tim mencatat cara menyelesaikan perbedaan penilaian.

Tim menggunakan minimal 60 mention berlabel untuk evaluasi awal. Tim memisahkan mention tersebut dari data tuning dan mengupayakan contoh yang mencakup slang, negasi, tema campuran, dan ungkapan yang memerlukan konteks.

Tim menguji topic extraction menggunakan daftar tema yang sudah ditinjau. Tim melaporkan jumlah mention yang dipetakan dengan benar ke tema utama dan mendokumentasikan false positive yang paling sering muncul.

Tim memeriksa setiap insight pada fixture utama secara manual. Tim meninjau angka, jenis klaim, validitas referensi, kemungkinan penjelasan lain, dan indikator untuk menilai tindakan.

Tim mencatat versi dataset, parameter, metode analisis, waktu selesai, error, dan hasil tiap tahap. Tim menilai hasil demo dan pilot secara terpisah.

Uji per kanal dengan contoh berlabel manusia untuk negasi “nggak bocor”, niat campuran, singkatan, bundel dan insentif komentar. Pisahkan data penyetelan dan pengujian. Catat salah klasifikasi per aspek dan kasus yang membalik rekomendasi. Untuk promo 12.12, Ramadan dan payday, bandingkan fase sepadan jika histori tersedia. Jika tidak, ungkapkan keterbatasannya.

### 9.8 Exploration Filter and Change Indicators

Untuk **filter eksplorasi**, sistem menerapkan Include dan Exclude setelah menentukan cakupan run dan Evidence. Include mencocokkan minimal satu frasa, sedangkan Exclude mengeluarkan mention yang cocok dengan salah satu frasa pengecualian. Exclude berlaku jika sebuah mention cocok dengan kedua kelompok. Field kosong tidak membatasi scope. Sistem menormalisasi kata, frasa, atau hashtag sesuai Bab 9.4. Pencarian MVP mencakup teks yang tersedia. Mode AND/OR tambahan, pencarian transcript, dan label kustom adalah opsi pilot setelah kebutuhan terbukti.

Filter eksplorasi tidak memakai slot **kuota** karena sistem hanya menyaring rekaman yang sudah tersedia. Jika pengguna menyimpan istilah sebagai rule aktif untuk pemantauan, istilah tersebut memakai aturan kuota keyword pada Bab 8.

Sistem menggunakan run, waktu, data mode, produk, sumber, dan filter yang sama untuk **chart dan Evidence** awal. Setelah pengguna menerapkan filter lokal, aplikasi menampilkan jumlah hasil tersaring secara terpisah dari jumlah Evidence awal.

Sistem menghitung **delta** untuk dua periode yang memiliki jumlah hari sama, sumber sebanding, dan definisi metrik yang konsisten. Dashboard menampilkan selisih proporsi dalam poin persentase. Untuk metrik volume, sistem hanya menghitung persentase perubahan jika nilai pembanding lebih dari nol. Jika periode pembanding memiliki nilai nol dengan cakupan valid, dashboard menampilkan nilai awal dan nilai periode berjalan. Jika data pembanding tidak tersedia, dashboard tidak menampilkan delta. Dashboard dapat menampilkan selisih absolut nol jika kedua periode memiliki nilai nol dan cakupan yang valid.

### 9.9 Data Contract dan Agregasi Lintas Sumber

| Kontrak | Aturan penghitungan dan tampilan |
|---|---|
| Konten dan post induk | Sistem menyimpan identitas item, tipe konten, serta relasi induk jika sumber menyediakannya. Metrik milik post induk tidak masuk sebagai interaksi setiap komentar. |
| Profil sosial dan snapshot | Jumlah follower melekat pada akun serta waktu pengukuran. Snapshot interaksi melekat pada satu item konten dan waktu pengamatan. Sistem tidak menjumlahkan beberapa snapshot dari item yang sama untuk satu total. |
| Engagement | Fixture menghitung engagement dari like, comment, dan share. View tampil secara terpisah. Jika salah satu komponen kosong, aplikasi memberi label parsial atau menampilkan tidak tersedia. Engagement rate hanya tampil jika denominator diketahui. |
| Review marketplace | Sistem menghitung review unik dalam scope. Rata-rata review tersaring menggunakan review yang mempunyai rating valid. Aplikasi memberi label terpisah pada rating keseluruhan listing dari sumber. |
| Listing dan SKU | Review merujuk listing asal. Sistem menampilkan varian jika tersedia dan valid. Review tanpa varian tetap masuk agregat produk, tetapi tidak dimasukkan ke kelompok varian tertentu. |
| Profil reviewer | Sistem mempertahankan identitas yang tampil pada marketplace. Sistem tidak menggabungkan akun antarplatform berdasarkan nama atau avatar. Hubungan review dengan order memerlukan referensi dan akses yang sah. |
| Penjualan | Sistem mengelompokkan sales row menurut toko, listing jika tersedia, SKU, varian, dan tanggal. Sistem mencatat definisi unit terjual setiap sumber dan menahan perbandingan langsung jika basisnya berbeda. |
| Tema dan sentimen per aspek | Satu review atau mention dapat mendukung beberapa aspek. Sistem menghitung item sekali dalam total, dan sekali per aspek pada agregat tema terkait. |
| Pembanding | Sistem menyandingkan periode, platform, jenis record, marketplace, dan varian sejauh relevan terhadap metrik. Aplikasi menampilkan ukuran sampel dan perbedaan cakupan. |

Sistem menyimpan nilai tidak tersedia sebagai nilai kosong dengan alasan jika sumber menyediakannya. Aplikasi menampilkan nol hanya ketika sumber mencatat nol atau ketika cakupan yang valid menunjukkan tidak ada kejadian. Aplikasi membedakan waktu publikasi, waktu snapshot, dan waktu ingest agar pengguna dapat menafsirkan kondisi dengan benar.

### 9.10 Prioritas, Evidence, dan Evaluasi Tindakan

1) Overview mengurutkan temuan yang memenuhi aturan cakupan berdasarkan perubahan, jumlah bukti, atau kebutuhan review. Pada demo, tim menggunakan aturan yang dapat diperiksa dan menampilkan alasan prioritas. Tim menetapkan ambang alert terjadwal setelah mendapat data pilot.

2) Sistem menghitung angka dari data terstruktur. AI menggunakan nilai tersebut serta evidence ID dari scope yang sama. Aplikasi menampilkan observasi, kemungkinan penjelasan, dan rekomendasi sebagai bagian tersendiri.

3) Setiap klaim mempunyai nilai, satuan, periode, denominator jika relevan, sumber, dan record pendukung. Jika angka sosial, review, dan penjualan berbeda cakupan, aplikasi menampilkan masing-masing dengan batas datanya. Sistem tidak menyimpulkan dampak keluhan terhadap penjualan dari waktu kejadian saja.

4) Insight menyertakan tindakan yang bisa diuji, unit yang dinilai, dan metrik review berikutnya. Selama pilot, Owner dapat menyimpan tindakan, baseline, penanggung jawab, dan Review Date. Perbandingan tindak lanjut menunjukkan perbedaan cakupan jika filter, sumber, atau versi katalog berubah.

- Hitung pangsa topik dari percakapan unik yang relevan dalam kategori dan kanal yang sama. Saat pembagi nol, tampilkan **Insufficient Data**. Jika periode awal nol, tampilkan jumlah baru tanpa persentase pertumbuhan relatif.
- Bandingkan periode dengan durasi, cakupan kanal, zona waktu dan definisi sama. Tampilkan perbedaan saat sumber hilang. Jangan mencampur jumlah komentar, ulasan dan unit terjual menjadi satu pembagi.
- Tampilkan dua daftar terpisah untuk peluang yang siap diuji dan topik yang perlu dipantau. Untuk prioritas awal, dahulukan kebutuhan dengan bukti independen lintas sumber, kemudian kecocokan SKU terkonfirmasi, lalu upaya uji terendah menurut tim. Jika setara, tampilkan bukti terbaru lebih dulu. Simpan alasan bila pengguna mengubah urutan.
- Jika kenaikan hilang setelah utas terbesar dikeluarkan, tandai “Terkonsentrasi pada satu utas”. Minta pemeriksaan tambahan sebelum merekomendasikan investasi. Satu pertanyaan eksplisit masih dapat masuk antrean respons.
- AI menampilkan observasi, dugaan, dan usulan uji secara terpisah. Angka berasal dari perhitungan yang bisa dibuka. Jika bukti tidak cukup atau tautan tak lagi diizinkan, sembunyikan klaim yang tidak dapat diperiksa. Tampilkan data yang masih tersedia saat layanan AI gagal.
- Pencarian bahasa sehari-hari memperlihatkan interpretasi filter yang bisa disunting. Urutkan pertanyaan terbuka berdasarkan kejelasan permintaan, kecocokan produk dan kebaruan. Tidak ada skor probabilitas membeli tanpa validasi.
- Segmen audiens menyebut kebutuhan yang diungkapkan. Hitung transaksi berulang hanya dalam ruang identitas pelanggan yang sah. Hindari penyimpulan atribut sensitif dan penyatuan identitas antarsumber tanpa dasar yang sah.

Evaluasi memakai waktu efektif tindakan terkonfirmasi. Status ditunda dan dibatalkan menyimpan alasan. Koreksi waktu menyimpan revisi dan menandai hasil sebelumnya untuk dihitung ulang. Tanpa bukti pelaksanaan atau dengan cakupan yang berubah, tampilkan keterbatasan dan tahan penilaian hasil.

## 10. Technical Design & Nonfunctional Requirements

### 10.1 Arsitektur Teknis dan Tech Stack

MVP menggunakan modular monolith dengan Go untuk backend dan React untuk dashboard. API dan worker berjalan sebagai proses terpisah dari satu image backend. Detail batas modul, deployment, dan kriteria scaling mengikuti [Arsitektur NEXORA](architecture.md).

| Komponen | Tanggung jawab |
|---|---|
| Web app | React, TypeScript dan Vite untuk dashboard pada origin yang sama dengan API. React Router, TanStack Query dan Table, serta Apache ECharts mendukung navigasi, data, tabel dan grafik. |
| API dan database | Go dengan net/http, chi, pgx dan sqlc. PostgreSQL menyimpan data operasional dan hasil analisis. Migrasi SQL berversi dan OpenAPI menghasilkan kontrak untuk client TypeScript. |
| Ingestion dan analysis job | River menyimpan antrean di PostgreSQL. Worker menormalisasi data, memetakan entitas, dan menghasilkan agregat. Object storage privat kompatibel S3 menyimpan input dan ekspor. |
| Identity dan akses | Managed OIDC dan cookie sesi. Backend memvalidasi membership dan izin tugas. PostgreSQL row-level security membatasi akses berdasarkan workspace. |
| AI dan pencarian | Adapter AI memvalidasi hasil terhadap Evidence. PostgreSQL full-text search dan pg_trgm menjadi baseline. Evaluasi hybrid retrieval dengan pgvector untuk pencarian makna. |
| Deployment dan observability | Container, managed PostgreSQL, object storage, log terstruktur dan OpenTelemetry. Redis dan Kafka dievaluasi berdasarkan pengukuran beban. |

Dashboard dan Evidence membaca snapshot dengan run ID yang sama. Worker menerbitkan run yang valid secara atomik. Jika run baru gagal, dashboard mempertahankan snapshot valid terakhir dan menampilkan statusnya.

### 10.2 Integrasi Sistem dan API

| Integrasi | Mekanisme MVP | Rencana pilot dan rilis berikutnya |
|---|---|---|
| Social listening | Dataset bawaan untuk Instagram, X, dan TikTok dengan ID rekaman serta label **Simulated**. | Tentukan satu sumber berizin. Konfirmasi cakupan, metode autentikasi, frekuensi, dan batas akses sebelum membangun adapter. |
| Commerce | Dataset bawaan untuk dua toko. Data masuk melalui kontrak volume dan review. | Mulai dari ekspor yang dapat diulang. Gunakan konektor resmi jika akses tersedia. Satu konektor membawa identitas kanal dan toko serta waktu sinkronisasi. |
| Review marketplace | Dataset review, listing, dan reviewer sintetis. API internal membuka metadata sesuai akses Evidence. | Tim memvalidasi izin penayangan profil, media, dan review. Tim menggunakan identitas tersamarkan sesuai sumber bila berlaku. |
| AI | Adapter untuk klasifikasi dan penyusunan insight. | Evaluasi kualitas, biaya, dan batas data yang dapat diproses sebelum memilih konfigurasi pilot. |
| Pembayaran | DOKU Checkout hosted non-SNAP untuk pembayaran awal dan renewal manual. Satu invoice per periode. | Uji sandbox untuk webhook, signature, duplikasi dan rekonsiliasi melalui Check Status sebelum produksi. |

Redirect checkout memicu pembacaan status. Backend memverifikasi signature webhook, lalu menyimpan notifikasi dan job secara atomik. Worker mencocokkan transaksi dengan invoice dan memberi entitlement sekali per periode. Petugas penagihan menangani verifikasi manual dan konflik dengan audit trail sesuai BIL-08.

Kontrak API berbasis OpenAPI mencakup pembuatan analysis job, pembacaan status job, pembacaan metrik produk, dan pembukaan bukti. API memeriksa akses workspace pada setiap operasi. Untuk kondisi gagal, respons menyebut apakah pengguna dapat mencoba ulang. Contoh payload ada di Appendix B.

### 10.3 Nonfunctional Requirements

Sistem menyimpan jenis sumber, pemilik workspace, waktu pencatatan, serta ID rekaman pada data dan rujukan. Analisis ulang dengan input yang sama tidak menggandakan mention atau penjualan.

Sistem membatasi akses data workspace kepada anggota yang berwenang dan menyimpan token integrasi di penyimpanan rahasia. Sistem hanya mengirim data yang diperlukan untuk analisis ke layanan AI. Server memeriksa izin pada rute detail dan Evidence. Tim menetapkan kebijakan retensi sebelum menggunakan data aktual.

Target dashboard adalah ≤3 detik dari halaman dibuka hingga metrik utama tampil pada dataset demo yang sudah diproses. Tim menguji filter, akses ke Evidence, kondisi data kosong, kegagalan analisis, dan keterbacaan tabel pada layar kecil.

### 10.4 Minimal Data Model

| Relasi atau tabel | Field inti | Constraint atau tujuan |
|---|---|---|
| `workspaces`, `memberships` | workspace ID, timezone, user ID, role, status | Membership aktif unik per user dan workspace. |
| `brands`, `products`, `variants` | workspace ID, parent ID, nama, status, revision | Product dan Variant mengikuti kepemilikan parent dalam workspace yang sama. |
| `product_aliases` | product ID, normalized alias, status | Alias lintas produk dapat menghasilkan ambiguitas yang tercatat. |
| `social_accounts` | platform, external profile ID, target, status | Satu profil aktif unik menurut workspace dan identitas sumber. |
| `store_connections`, `sku_mappings` | channel, external store ID, SKU, product/variant ID, revision | Mapping aktif unik per toko dan SKU. Simpan revisi yang dipakai run. |
| `keywords`, `monitoring_rules` | normalized term, kind, source, target, active, config revision | Slot keyword dihitung pada tingkat workspace. Rule menentukan konteks pemakaian. |
| `competitors`, `competitor_products`, `comparison_links` | profile type, parent ID, own product ID, comparator ID | Pembanding tersimpan terpisah dari katalog brand. |
| `datasets`, `import_batches`, `import_issues` | version, data mode, coverage, timezone, checksum, stage, error code | Batas cakupan dan baris yang ditolak dapat ditelusuri. |
| `social_profiles`, `profile_snapshots`, `engagement_snapshots` | platform, profile ID atau content ID, timestamp, nilai metrik, cakupan | Sistem menyimpan jumlah follower per profil dan interaksi per konten. Status field menunjukkan tersedia, parsial, atau tidak tersedia. |
| `marketplace_listings`, `listing_snapshots` | marketplace, store ID, listing ID, product ID, variant ID opsional, timestamp, harga, rating listing | Sistem menghubungkan SKU dan listing ke katalog atau ke produk pembanding. Snapshot mempertahankan basis harga dan rating sumber. |
| `marketplace_reviews`, `reviewer_profiles` | marketplace, review ID, listing ID, reviewer ID opsional, rating, waktu, visibility, version | Sistem menghitung review sekali pada scope aktif. Profil publik tunduk pada izin sumber dan workspace. |
| `mentions`, `mention_matches` | source ID, platform, timestamp, text, dataset version, target, rule ID | Rekaman unik pada dataset versi terkait. Satu mention dapat memiliki beberapa match. |
| `sales_rows` | store ID, listing ID, SKU, source record ID, period, units_sold, dataset version | Sistem mencegah penghitungan ganda saat pemrosesan ulang. |
| `analysis_jobs`, `analysis_runs` | request ID, status, config revision, dataset revision, Analysis Scope, error, timestamps | Status pekerjaan terpisah dari hasil analisis yang sudah diterbitkan. |
| `mention_analyses`, `metric_results` | run ID, target, label atau metric key, period, sample size, filter context | Satu run menyimpan konteks untuk drill-down. |
| `insight_actions` | workspace, insight ID, keputusan, owner ID, Review Date, baseline, status | Selama pilot, tim mencatat tindakan dan membandingkan hasilnya dengan baseline yang tersimpan. |
| `insights`, `insight_evidence` | run ID, claim, action, evaluation metric, evidence type dan ID, status | Evidence merupakan record atau agregat yang divalidasi sebelum tampil. |
| `plans`, `subscriptions`, `entitlements` | plan version, quota unit, effective period, status, add-on | Model komersial. Kapasitas efektif dapat ditelusuri menurut waktu. |
| `audit_events` | workspace, actor, action, resource, timestamp, result | Catat perubahan konfigurasi dan akses operasional yang diperlukan tanpa menyimpan token atau teks private di log. |

| Entitas tambahan | Relasi dan data |
|---|---|
| trend_snapshots, opportunities | Versi analisis, topik, cakupan, referensi bukti, SKU kandidat dan status. |
| audience_segments, conversation_tasks | Jenis segmen, aturan, hak akses, ID percakapan, petugas dan histori status. |
| decisions, outcome_reviews | Peluang, tindakan, indikator, periode, hasil, pembuat dan tenggat. |
| analysis_contexts | workspace, actor, scope, run, filter, timezone, resolved dates, mapping version, template version dan asal bukti. |
| listing_snapshots, aspect_labels | Listing, waktu, atribut, revisi dan label akhir per pasangan review–aspek. |
| monitors, monitor_events | Pembuat, pemicu, penerima, periode, jadwal dan status. Unik per monitor, versi aturan, kejadian dan penerima. |
| usage_ledger | Satu debit per workspace, jenis biaya dan run logis. |

| Rekaman | Data minimum |
|---|---|
| Izin petugas | Workspace, anggota, toko, tugas atau tindakan, pemberi izin dan waktu pencabutan. |
| Respons | ID utas, ID kejadian sumber jika tersedia, waktu pertanyaan, waktu jawaban, waktu catat, asal bukti, rujukan dan identitas pencatat. |
| Pelaksanaan | ID tindakan dan listing, status, waktu efektif, pelaku, rujukan serta revisi. |
| Perpanjangan | Workspace, brand pilot, referensi unik, periode, status, tanggal pembayaran dan verifikasi serta petugas. |

**Product Analytics.** Gunakan event ID unik, workspace ID, brand ID, waktu efektif, waktu pencatatan, mode data, identitas pelaku dan versi sumber. Sertakan decision ID, action ID serta referensi bukti jika relevan. Kirim event setelah perubahan tersimpan. Deduplikasi retry berdasarkan ID kejadian asal. Gunakan ID untuk penelusuran internal dan lindungi isi komentar melalui izin workspace.

| Event | Pemicu dan sumber |
|---|---|
| workspace_activated, import_reconciled | Aktivasi akses dan hasil rekonsiliasi impor per toko. Simpan juga status sumber sosial. |
| evidence_opened | Bukti peluang berhasil ditampilkan kepada pengguna pelanggan. Abaikan pratinjau otomatis. |
| decision_approved, execution_confirmed | Persetujuan Owner dan pelaksanaan terverifikasi pada Decisions. |
| review_completed, response_verified | Evaluasi hasil AI-10 dan respons manusia pertama DISC-04. |
| renewal_verified | Verifikasi perpanjangan BIL-08. Sertakan referensi periode layanan dan waktu jatuh tempo. |
| record_corrected, record_invalidated | Koreksi atau pembatalan dengan referensi event asal. |

Gunakan PostgreSQL sebagai sumber agregasi dan Metabase sebagai opsi tampilan internal. Batasi akses melalui izin tim internal. Role pelanggan pada §3.2 berlaku untuk workspace pelanggan.

**Acquisition Tracking.** Selama pilot, Founder dapat memakai CRM atau lembar kerja internal. Gunakan prospect ID stabil per brand sebelum workspace tersedia. Satukan duplikat dari beberapa komunitas. Simpan first-touch channel, assisted channels, referral ID, pemicu, versi pesan, waktu tiap tahap, alasan kehilangan prospek, petugas dan tanggal tindak lanjut. Hubungkan prospect ID ke brand ID dan workspace ID saat aktivasi.

Catat reached, booked, attended, qualified, data_fit_confirmed, offer_sent dan initial_payment_verified. Gabungkan pembayaran dengan workspace_activated untuk menghitung aktivasi pada waktu terakhir dari kedua kejadian. Gunakan waktu pertama yang valid per tahap, simpan riwayat koreksi dan abaikan duplikasi. Jadwal ulang tidak menambah brand. Hanya first-touch mendapat atribusi akuisisi. Trial gratis dan peserta riset tanpa toko dilaporkan terpisah. Bila sebuah tahap belum tercatat, tandai celah pencatatan untuk diperiksa.

Tambahkan funnel di dashboard internal sebelum Data Ready. Tampilkan n/N, median hari dari undangan ke aktivasi, alasan kehilangan peserta dan filter versi pesan serta channel. Founder memeriksa setiap minggu. Bila booking tertinggal, evaluasi pesan. Bila Data Fit rendah, evaluasi seleksi dan akses. Bila aktivasi rendah, periksa proses persetujuan dan kesiapan onboarding.

### 10.5 Job and Result Lifecycle

| State | Pemicu | Dampak |
|---|---|---|
| Queued | Request lolos validasi dan job tersimpan | Input, konfigurasi, dataset, dan idempotency key terikat pada job. |
| Running | Worker mengambil job | Perbarui tahap proses. Simpan progress yang bermakna tanpa membuka konteks dari workspace lain. |
| Completed | Agregat tersedia dan tahap wajib selesai | Terbitkan run yang koheren. Status insight dapat ready atau insufficient evidence. |
| Completed with AI error | Agregat valid, tahap AI gagal | Terbitkan metrik dan status AI error. Siapkan retry tahap AI sesuai versi input. |
| Failed | Tahap wajib gagal | Pertahankan hasil terakhir yang valid. Catat error code untuk UI dan diagnosis. |
| Historical | Run selesai untuk revisi yang sudah digantikan | Run dapat dibuka melalui histori atau evidence sesuai izin. Pointer hasil aktif tidak berpindah ke versi lama. |

**Penerbitan hasil.** Worker menulis hasil ke run tertentu sebelum backend mengubah pointer hasil aktif. Perubahan pointer memeriksa revisi dan urutan request. Jika worker terputus setelah menulis sebagian data, job yang belum selesai dapat dilanjutkan atau diulang tanpa menambahkan record ganda. Pengulangan dengan idempotency key hanya diterima jika payload, workspace, dan endpoint identik. Perbedaan payload menghasilkan conflict.

Pada tiap eksekusi jadwal, periksa izin, biaya dan kesegaran sebelum membaca sumber. Kirim sekali saat kondisi berubah dari tidak terpenuhi menjadi terpenuhi. Aktifkan kembali setelah kondisi pulih pada data valid. Kegagalan impor tidak mereset pemicu. Saat pembatalan diterima sebelum publikasi, hentikan keluaran dan lepaskan reservasi kuota. Hapus turunan data yang dicabut sesuai perjanjian, termasuk indeks dan konteks tersimpan.

### 10.6 API Conventions and Integration Handling

Prefix kontrak internal yang dipakai pada PRD adalah `/api/workspaces/{workspaceId}`. API menggunakan JSON, pagination untuk daftar panjang, dan field error yang konsisten untuk hasil validasi.

Server mengikat identitas pengguna pada sesi. Input seperti workspace ID, product ID, actor role, atau plan tidak memberikan izin dengan sendirinya.

API menggunakan tanggal berformat ISO untuk filter harian dan timestamp dengan offset untuk waktu sumber. Respons menyediakan sumber, data mode, run ID, dan cakupan saat relevan.

Saat menyediakan konektor aktual, sistem menyimpan token secara terpisah untuk setiap toko atau akun, mencatat cakupan izin, dan memungkinkan pengguna mencabut koneksi. Polling, webhook, dan refresh mengikuti kemampuan yang telah dikonfirmasi untuk sumber tersebut.

Retry untuk kegagalan sementara memakai backoff dan batas percobaan yang dapat dikonfigurasi. Error izin dan schema perlu tindakan pengguna atau operator sebelum diulang.

Data pilot menggunakan import batch berversi, provenance, dan status validasi. Aplikasi menampilkan ringkasan baris diterima, ditolak, atau masih membutuhkan mapping.

### 10.7 Testable Nonfunctional Targets

| Area | Kriteria penerimaan |
|---|---|
| Performance | Overview mencapai target maksimal tiga detik pada fixture yang sudah diproses. Catat perangkat, jaringan, ukuran fixture, dan waktu dari navigasi sampai metrik utama tampil. |
| Reliability | Dua request identik menghasilkan satu job efektif. Retry mengembalikan hasil yang koheren dan tidak menggandakan angka. |
| Access control | Pengguna workspace kedua tidak dapat membuka catalog, store data, job, atau Evidence workspace pertama melalui navigasi maupun ID langsung. |
| Privacy | Log operasional menyimpan kode error serta ID yang diperlukan untuk diagnosis. Token konektor dan teks privat hanya tersedia di penyimpanan dan proses yang mendapat izin. |
| Accessibility | Filter, tab, tombol retry, dan evidence link dapat digunakan via keyboard. Status sentimen dan job terbaca tanpa mengandalkan warna saja. |
| Observability | Satu analysis job bisa ditelusuri dari request ke import atau konfigurasi, tahap worker, dan hasil melalui job ID. |
| Retention | Untuk data aktual, workspace mendapat kebijakan retensi dan penghapusan yang disepakati sebelum pilot. Jika bukti sudah dihapus, status ketersediaannya terlihat pada hasil terkait. |

## 11. Commercial Delivery & Validation Plan

### 11.1 Delivery Milestones

Urutan pengerjaan mengikuti alur yang bisa diuji dari awal sampai akhir:

1) Tim data menyiapkan dataset, definisi metrik, katalog, dan SKU mapping.
2) Tim pengembang membuat halaman pengaturan, proses analisis mention, dan ringkasan toko.
3) Tim membangun Product Detail, perbandingan kompetitor, penemuan peluang, pencarian dan evaluasi tindakan.
4) Tim menguji seluruh epic, termasuk tagihan, izin dan peninjauan keputusan dengan data berizin.

### 11.2 Demo Dataset & Script

Dataset demo berisi satu brand, dua produk sendiri, satu produk kompetitor, dua toko, dan dua periode tujuh hari. Fixture juga memuat metrik konten sosial, review listing, profil reviewer, dan rincian penjualan per SKU sesuai Appendix A. Tim menambahkan mention duplikat, keluhan dengan negasi, SKU tanpa pemetaan, dan review tanpa rating untuk menguji perilaku sistem pada setiap kondisi tersebut.

**Skenario demo**

Presenter membuka prioritas review Serum A saat keluhan tutup bocor naik dari 1 dari 20 menjadi 4 dari 20 mention. Presenter membuka Social Stream, lalu memeriksa satu video dengan metrik terisi dan satu komentar dengan data parsial. Di Product Detail, presenter memeriksa review bintang rendah, profil reviewer yang tersedia, serta volume penjualan per SKU. Presenter melihat pembanding Serum B pada cakupan yang setara. Setelah membaca bukti, Owner memilih untuk menguji kemasan dan mengukur proporsi keluhan serupa pada periode berikutnya.

### 11.3 Release Gates & QA

**Syarat kelulusan demo.** Epic 1 hingga Epic 5 dan BIL-01 berjalan dari aplikasi dengan dataset bawaan. Angka pada bukti cocok dengan tampilan, data simulasi terlabel, dan kasus tanpa bukti menunjukkan status yang sesuai. Tim mencatat hasil aktual dan membandingkannya dengan target di Bab 2.

Tim QA menggunakan skenario pada Appendix C untuk memeriksa alur utama, penanganan data kosong, dan cakupan komersial.

**Syarat rilis komersial.** Semua Must Have dan uji Appendix C yang berlaku harus lulus. Sebelum aktivasi, verifikasi izin dan dua siklus impor nyata per sumber yang dijanjikan. Uji isolasi pelanggan, pencabutan akses, pemulihan cadangan dan kegagalan impor. Sumber yang gagal tidak ditawarkan. Bila dua toko tidak dapat dibandingkan, pengujian manfaat lintas toko belum lulus.

Audit relevansi 20 hasil teratas per kueri dan sampel komentar yang terlewat. Bandingkan dengan pencarian keyword pada data sama. Periksa salah SKU, salah tema, negasi dan slang. Setiap angka rekomendasi harus cocok dengan bukti yang diizinkan.

**Launch Readiness.** Founder menyiapkan daftar prospek, materi berlabel Simulated, formulir booking dan penanggung jawab tindak lanjut. Product dan Data memeriksa dua siklus impor pada dua toko, satu sumber percakapan berizin, isolasi workspace, penelusuran bukti, respons dan konfirmasi tindakan. Customer Success mengukur beban onboarding pada dua peserta pertama. Jika syarat produksi belum terpenuhi, jalankan wawancara dan klinik simulasi sambil menunda aktivasi aktual. Catat tanggal evaluasi ulang.

### 11.4 Workstreams and Milestones

| Workstream | Deliverable | Bukti selesai |
|---|---|---|
| Product dan UX | Product review flow, screen states, serta skenario paket | Flow utama serta empty, error, dan stale state sejalan dengan kebutuhan demo. |
| Frontend | Settings, Overview, Product Detail, Evidence, dan Pricing | Pengguna dapat menyelesaikan demo tanpa perubahan database manual. |
| Backend dan data | Workspace isolation, catalog, versioned fixture, jobs, dan API | Fixture dapat diulang. Angka dan record tetap konsisten setelah proses diulang atau config berubah. |
| AI dan analytics | Evaluasi sentimen, topik, insight dengan evidence, dan fallback | Hasil uji, versi model, dan contoh error tercatat. |
| QA dan demo | Regression matrix, demo reset, rehearsal, dan paket presentasi | Fixture bisa ditata ulang, skenario diulang, dan hasil tiap gate terdokumentasi. |

Jika jadwal pengembangan berubah, tim mendahulukan alur dari Product Detail ke Evidence dengan satu produk. Tim dapat menyederhanakan visualisasi dan variasi fixture terlebih dahulu. Tim mencatat setiap perubahan pada requirement Must Have beserta dampaknya terhadap demo.

### 11.5 QA Checklist per Domain

**Workspace dan data setup**

Penguji membuat atau memilih brand di workspace demo, menyimpan produk, varian, dan alias, lalu memuat ulang halaman.

Penguji mendaftarkan kembali dataset dengan versi yang sama dan memeriksa jumlah record.

Penguji membandingkan SKU dengan kode yang sama di dua toko dan memeriksa bahwa sistem menyimpan mapping secara terpisah.

Penguji masuk sebagai anggota workspace B dan memeriksa apakah sistem menolak akses ke dataset, job, serta Evidence milik workspace A.

**Monitoring, metrik, dan perbandingan**

Penguji mengubah keyword, menjalankan ulang analisis, dan memeriksa perubahan jumlah mention pada run baru.

Penguji memeriksa duplikat, atribusi ambigu, volume nol, review kosong, toko yang dijeda, dan SKU tanpa mapping.

Penguji membandingkan dua produk pada periode yang sama, lalu mengubah sumber di salah satu sisi untuk menguji perbedaan cakupan.

Penguji membuka Evidence lalu kembali ke halaman asal untuk memastikan bahwa aplikasi mempertahankan cakupan dan nilai metrik.

**Jobs dan AI**

Penguji mengulang request yang sama, memeriksa job ID, lalu menyimulasikan kegagalan tahap AI.

Penguji menjalankan dua job dengan revisi konfigurasi berbeda dan membuat job lama selesai setelah job baru.

Penguji memberikan contoh insight dengan referensi dari produk, periode, atau data mode yang berbeda. Sistem tidak menampilkan klaim tersebut.

Penguji mencatat hasil pada dataset evaluasi terpisah, lalu meninjau seluruh klaim pada skenario demo utama.

**Komersial dan presentasi**

Penguji mencocokkan jumlah kuota setiap paket dengan definisi pada Bab 8.

Presenter menggunakan satu contoh lintas kanal untuk menjelaskan kuota. Halaman Pricing menandai kapasitas paket sebagai usulan.

Tim menyiapkan alur alternatif jika sumber atau provider gagal saat demo. Presenter menampilkan status kegagalan atau hasil simulasi yang sudah dicatat sesuai keadaan sesi.

Presenter membedakan skenario yang lulus dari skenario yang belum diuji saat menyampaikan hasil uji internal.

### 11.6 Intelligence Release Gates

| Gate | Bukti pada demo |
|---|---|
| Social Stream | Pengguna membuka konten, akun, tipe, waktu, matched objects, dan metrik interaksi. Fixture memperlihatkan perbedaan nilai nol dan field kosong. |
| Product Detail | Pengguna menelusuri 70 unit hingga ke empat SKU. Pengguna membuka review dari satu listing dan melihat contoh profil publik serta akun tersamarkan. |
| Comparison | Pengguna dapat membuka bukti dari dua produk dengan cakupan setara. Contoh listing berbeda ukuran menampilkan perbedaan cakupan sebelum perbandingan langsung. |
| Insight | Aplikasi menunjukkan perubahan terhitung, bukti pendukung, batas klaim, saran tindakan, dan satu indikator review ulang. Saat bukti review kosong, aplikasi tetap menampilkan fakta sosial yang valid serta status data review. |
| Data Health | Pengguna dapat melihat sumber, periode yang tercakup, waktu pembaruan, dan alasan data belum tersedia tanpa menafsirkan nilai kosong sebagai nol. |

**Gerbang produksi.** Pertahankan regresi Serum A dan tambah skenario parfum. Cocokkan hasil API, grafik, tabel, panel AI dan laporan pada run identik. Jalankan uji hak akses, kuota, retry, kanal hilang dan perubahan mapping. Blokir rilis sumber terdampak jika ada kebocoran izin, debit ganda, pasangan SKU salah pada fixture atau angka rekomendasi yang tidak dapat ditelusuri. Catat hasil pilot terpisah dari hasil simulasi.

**Internal Metrics Dashboard**

Founder, Product, Customer Success dan Engineering menggunakan dashboard internal ini. Tampilkan waktu pembaruan, filter cohort, kanal akuisisi, kategori dan tingkat pendampingan. Pisahkan data aktual dan simulasi. Setiap nilai membuka daftar ID sumber sesuai izin. Tampilkan Unavailable bila pembagi kosong.

| Layer / Metric | Definisi dan jendela | Sumber | Visual | Target | Alert |
|---|---|---|---|---|---|
| North Star | Brand unik sesuai §9.2 | Decisions dan executions | Angka, x/N dan tren mingguan 12 titik | ≥4/6 hari ke-28 | <4/6 setelah cohort matang atau turun dua minggu berturut-turut |
| Input Metrics | Empat tahap §2.4 pada hari 7, 10, 14 dan 28 | Event §10.4 | Funnel dan daftar brand tertahan | Sesuai §2.4 | Tahap di bawah target setelah tenggat |
| Health · Decision Time | Jumlah brand dengan (durasi lama − baru) / durasi lama ≥30% pada hari ke-14. Ikutkan impor dan koreksi. | Catatan tugas awal, waktu keputusan | Tabel berpasangan | ≥4/6 PRD | <4/6 atau baseline hilang |
| Health · First Response | Median perubahan relatif median menit respons manusia per akun, minggu keempat dibanding minggu sebelum pilot, baseline positif | DISC-04 | Tabel per akun | ≤−25% PRD | >−25% atau tidak ada akun terukur |
| Health · Unanswered 24h | Pertanyaan relevan tanpa jawaban terverifikasi dalam 24 jam / seluruh pertanyaan relevan yang sudah berumur 24 jam, per minggu | DISC-04 dan waktu masuk | Garis | Tidak naik dari baseline PRD | Kenaikan sekecil apa pun membatalkan klaim sukses respons |
| Health · Evidence Integrity | Klaim numerik yang salah sumber, cakupan atau angka / seluruh klaim numerik diperiksa per hari | Validasi run dan audit sampel | Daftar insiden | 0 | ≥1 kesalahan atau pemeriksaan gagal |
| Health · SKU Error | Pasangan salah / pasangan diperiksa per minggu, per toko | Riwayat koreksi dan audit admin | Tabel | 0 salah kritis yang mengubah rekomendasi | ≥1 salah kritis atau tanpa sampel |
| Health · On-time Review | Tindakan dievaluasi tepat waktu / tindakan terkonfirmasi jatuh tempo dalam 28 hari | AI-10 dan Review Date | Bar per cohort | ≥80% | <80% |
| Business · Pilot Outcome | Brand dengan pelaksanaan dan review pada tindakan sama serta renewal terverifikasi dalam 56 hari / 6 | AI-15, AI-10, BIL-08 | Tabel 6 baris | ≥3/6 PRD | <3/6 |
| Business · Renewal Rate | Workspace membayar periode lanjutan dalam 7 hari setelah jatuh tempo / workspace jatuh tempo bulan tersebut dengan observasi lengkap | Subscription dan pembayaran | Cohort | ≥50% untuk uji awal | <50% |

Tampilkan jumlah brand yang menjalankan, mengevaluasi dan memperpanjang secara terpisah serta irisan ketiganya. Jika keputusan banyak disetujui tetapi sedikit dilaksanakan, cocokkan tanggal perubahan aktual, kendala akses dan alasan penundaan sebelum menyimpulkan pelanggan berhenti memakai produk.

**Review cadence dan alert.** Engineering memeriksa insiden data setiap hari melalui kanal internal. Tinjau kesalahan bukti kritis dalam satu jam dan kendala impor dalam satu hari kerja. Product dan Customer Success memeriksa funnel tiap minggu dan mengusut hambatan dalam dua hari kerja. Founder meninjau North Star dan renewal bulanan. Evaluasi relevansi metrik dan ambang setiap kuartal. Target tambahan adalah hipotesis pilot.

## 12. Risks, Dependencies & Open Decisions

| Risiko atau keputusan | Tindak lanjut |
|---|---|
| Akses kanal aktual terbatas | Konfirmasi sumber, cakupan data, dan izin sebelum menetapkan kanal yang dijual. |
| Sampel kecil atau SKU mapping buruk | Tampilkan cakupan, cek manual sampel, dan sediakan daftar SKU belum terpetakan. |
| Harga dan kuota meleset dari kebutuhan | Ukur pemakaian, biaya data dan AI, serta kesediaan membayar pada pilot. Putuskan aturan pergantian paket sebelum checkout otomatis. |
| Interpretasi insight terlalu pasti | Periksa bukti dan kecocokan periode. Gunakan rekomendasi yang dapat diuji. |
| Kapasitas dan durasi uji internal belum ditetapkan | Susun jadwal setelah waktu dan peran tim diketahui. Prioritaskan alur keputusan utama. |
| Kategori demo dan kebutuhan izin tim | Validasi skincare sebagai kategori contoh dan tentukan granularitas akses dari pengujian pengguna. |

### 12.1 Confirmed Scope and Open Decisions

| Keputusan | Status | Kapan diselesaikan |
|---|---|---|
| Fokus produk | MVP menghubungkan percakapan pelanggan, pembanding, dan data toko per produk. | Dipakai pada pemilihan fitur dan demo. |
| Data demo | Dataset simulasi, dengan sumber dan coverage yang dapat dibaca. | Tetapkan fixture dan expected values sebelum integrasi UI. |
| Unit kuota | Objek aktif dihitung per workspace. Keyword lintas platform memakai satu slot. | Definisi dipakai di halaman Pricing. Angka diuji pada pilot. |
| Segmentasi paket | Starter, Growth, dan Scale sebagai usulan. | Uji pemakaian dan biaya sebelum menerbitkan harga. |
| Tech stack dan provider | Go, React dan TypeScript, PostgreSQL, River, object storage privat, dan DOKU Checkout sesuai architecture.md. | Tentukan hosting, provider OIDC dan AI, serta validasi konfigurasi DOKU di sandbox. |
| Sumber aktual | Akses field sosial, data toko, review, dan profil reviewer belum dikonfirmasi pada platform aktual. | Tim memilih sumber pilot setelah memverifikasi izin, cakupan field, format data, dan kebijakan pemakaian. |
| Histori dan freshness | Interval snapshot, ambang data lama, dan ambang sinyal belum ditetapkan untuk sumber aktual. | Tim mengukurnya pada pilot sebelum mengaktifkan peringatan reguler. |
| Perluasan akses per role | Matriks awal tersedia. Pembatasan data penjualan terpisah masih perlu diuji. | Sesi kebutuhan dengan calon pengguna pilot. |
| Pemrosesan data aktual | Retensi, format transfer, serta pihak yang bisa mengakses memerlukan kesepakatan. | Sebelum menerima dataset pelanggan. |
| Pemakaian setelah downgrade atau masa akses berakhir | Rancangan alur manual tersedia. Detail keputusan belum final. | Sebelum beralih ke billing otomatis. |

Apakah dua toko mengubah keputusan? Apakah pengguna pencarian komentar dan pembeli riset pasar berbagi anggaran? Sumber mana yang mengizinkan analisis komersial dan penyimpanan kutipan dengan biaya yang layak? Konfirmasi lewat impor nyata, uji kerja berdampingan dan penawaran tertulis per workspace.

| Risiko atau keputusan | Penanggung jawab dan bukti | Jalur cadangan |
|---|---|---|
| Lisensi kategori dan hak menampilkan kutipan | Product memeriksa kontrak per sumber sebelum aktivasi. | Batasi ke sumber berizin dan sembunyikan teks terlarang. |
| Bias kanal dan ambang sampel | Data membandingkan hasil lintas kanal, musim dan utas sebelum merilis skor. | Tampilkan angka deskriptif serta cakupan. |
| Salah niat atau salah SKU | QA dan admin meninjau label lokal dan pasangan barang sebelum aktivasi. | Koreksi manual dan penundaan rekomendasi. |
| Kapasitas pemantauan dan AI | Product memeriksa volume run dan kegagalan saat pilot. | Jeda jadwal terdampak dan tampilkan hasil terakhir yang masih valid. |

### 12.2 Escalation Criteria

Angkat keputusan scope bila satu sumber utama tidak layak diperoleh, SKU mapping memerlukan pekerjaan manual yang tidak masuk kapasitas, atau kualitas rekomendasi tidak mencapai ambang evaluasi. Gunakan demo simulasi yang terlabel sampai akses aktual tersedia. Jika model belum bisa memberikan bukti yang cocok, tampilkan temuan analitik dan status insight sesuai hasil validasi. Dokumentasikan dampak ke acceptance criteria dan demo script.

## 13. Pilot & Roadmap

**Pilot.**

- **Persiapan, estimasi 2–4 minggu.** Validasi izin dan dua impor berulang, rekam cara kerja awal, serta sepakati cakupan dan biaya. Kalender pembangunan bergantung pada akses sumber dan kapasitas tim.
- **MVP berbayar, uji delapan minggu setelah siap.** Rilis seluruh modul Bab 4.1 untuk sumber terverifikasi. Impor dan penagihan dapat didampingi tim. Evaluasi target Bab 2.3 sebelum memperluas distribusi.

**Rilis komersial.** Aktivasi paket dan kuota, laporan pemakaian, add-on, opsi perpanjangan, dan perluasan integrasi resmi sesuai akses. Pemantauan harga dan ulasan kompetitor, forecasting, serta chat umum mengikuti kebutuhan dan data yang tervalidasi.

### 13.1 Pilot Starter Checklist

1) Tim NEXORA memilih brand dengan katalog yang dapat dipetakan serta kebutuhan review produk berkala.
2) Tim NEXORA dan pelanggan menyepakati cakupan pilot, akses metadata, periode data, metode transfer, dan retensi.
3) Tim NEXORA mencatat durasi dan cara pengguna meninjau keluhan serta penjualan sebelum pilot.
4) Tim NEXORA menjalankan minimal dua sesi review sesuai durasi pilot yang disepakati. Tim mencatat tindakan pengguna dan langkah yang mereka lewati.
5) Catat siapa yang mengerjakan tiap tugas, siapa yang merangkap peran serta bantuan yang dibutuhkan pada impor kedua.

6) Bandingkan beranda peluang dengan beranda chat pada tugas setara. Tukar urutan antarbrand. Catat waktu hingga keputusan benar, kesalahan pembagi dan bukti yang dibuka.
7) Jalankan tugas keluhan dan penemuan peluang pada data aktual. Tinjau target §2.3 pada hari ke-14, minggu keempat dan minggu kedelapan. Jika akses dua toko gagal, laporkan hipotesis sebagai belum teruji. Jika penggunaan berulang rendah, periksa tahap yang paling banyak kehilangan peserta sebelum ekspansi.

Sebelum pilot, uji serah terima analis ke Owner lalu ke petugas pada satu brand uji. Verifikasi bukti respons, pelaksanaan dan perpanjangan secara terpisah. Amati pembagian kerja saat dua impor dan satu pergantian petugas. Jika analis dan pengelola katalog rutin menjalankan pekerjaan terpisah, catat untuk evaluasi segmentasi berikutnya.

Hari ke-7 dan ke-10, periksa kesiapan data dan pembukaan bukti. Hari ke-14, ukur waktu keputusan dan persetujuan. Hari ke-28, rekonsiliasi North Star dan respons admin. Hari ke-56, tinjau hasil gabungan dan renewal. Tanyakan alasan renewal pada pelanggan yang terutama memakai riset kategori atau layanan pembeli agar tim dapat menguji cakupan North Star.

**Roadmap GTM 90 hari**

Hari GTM dihitung sejak persiapan dimulai. H7–H56 mengikuti tanggal aktivasi masing-masing brand. Jadwal berikut mengasumsikan alur inti siap diuji. Jika persiapan memerlukan empat minggu, sesuaikan tanggal aktivasi dan evaluasi dengan kesiapan produk.

| Hari GTM | Penanggung jawab | Milestone |
|---|---|---|
| 1–7 | Founder dan Product | Siapkan 60 prospek, undang 20 pertama, mulai wawancara dan siapkan demo. |
| 8–14 | Product dan Data | Lengkapi 10 wawancara, cek booking, lakukan uji impor dan gerbang §11.3. |
| 15 | Founder dan Analyst | Limited launch melalui klinik simulasi, Q&A dan booking privat. Catat pertanyaan yang membingungkan peserta. |
| 16–21 | Founder dan Customer Success | Aktifkan dua brand pertama yang memenuhi syarat. Catat waktu persiapan dan bantuan per impor. |
| 22–34 | Founder dan Customer Success | Targetkan enam aktivasi. Periksa kemampuan mitra menghasilkan pengantar berulang. |
| 35–48 | Product dan Data | Rekonsiliasi H7, H10 dan H14. Tangani masalah akses dan serah terima tugas. |
| 49–62 | Product dan Customer Success | Tinjau H28, North Star, kualitas respons dan alasan tindakan tertunda. |
| 63–90 | Founder dan Product | Tinjau H56, renewal, hambatan serta studi kasus yang diizinkan. Putuskan cohort berikutnya. |

Tinjau tiap milestone saat jatuh tempo meski peserta aktif lebih awal. Hari ke-34 merupakan batas perencanaan dengan satu hari cadangan. Jika aktivasi terlambat, tunggu seluruh peserta mencapai H56 sebelum menilai cohort. Laporkan hasil sementara pada hari ke-90.

| Keputusan | Kondisi |
|---|---|
| Go | ≥4/6 mencapai North Star, ≥4/6 menghemat waktu sesuai §2.3, ≥3/6 memenuhi hasil gabungan, bukti terverifikasi, dan satu channel menghasilkan dua aktivasi dari kasus atau pengantar berbeda. Klaim manfaat respons memerlukan kelulusan target Sales Admin. |
| Iterate | Jika target gagal, identifikasi tahap yang tertahan. Uji perbaikan onboarding, kewenangan pelaksana atau pesan untuk pembeli sesuai alasan peserta. |
| Hold | Tahan perluasan jika izin bermasalah, klaim kritis keliru atau cohort belum matang. Tentukan pemilik masalah dan tanggal review. Kondisi ini mengesampingkan Go. |

### 13.2 Roadmap by Exit Criteria

| Tahap | Deliverable | Sinyal untuk melanjutkan |
|---|---|---|
| Persiapan | Dua impor dari dua toko, satu sumber percakapan berizin, baseline dan kontrak akses | Data dapat direkonsiliasi dan izin terverifikasi. |
| MVP berbayar | Peluang, pencarian, analisis, tagihan dan evaluasi tindakan | Ukur keputusan, respons dan perpanjangan sesuai Bab 2. |
| Commercial release awal | Paket dan kuota efektif, onboarding yang terdokumentasi, dan dukungan per workspace | Biaya dan kesediaan membayar dapat dijelaskan. Penanganan data, kuota, dan insiden teruji. |
| Channel expansion | Koneksi resmi tambahan dan laporan kompetitor yang sesuai sumber | Kanal baru mengurangi pekerjaan manual atau memperluas analisis pada pelanggan aktif. |
| Advanced intelligence | Agen pemantau peluncuran, kreator dan mutu, chat umum serta prediksi | Hak sumber terverifikasi, histori memadai, biaya layak dan akurasi peringatan memenuhi ambang pilot yang disepakati. |

## Appendix A: Data Contracts and Demo Fixture

### A.1 Input Contracts

Semua input memiliki `workspace_id`, `dataset_version`, `data_mode`, `source`, dan waktu ingest dalam metadata batch. Tabel berikut menunjukkan persyaratan unik per jenis data.

| Input | Field wajib | Field tambahan | Aturan validasi |
|---|---|---|---|
| Social content | `platform`, `source_mention_id`, `published_at`, `content_type` | `text`, `author_profile_id`, `source_url`, `parent_id`, `language`, referensi media | Sistem menyimpan konten tanpa caption jika ada bukti sumber lain yang layak ditampilkan. Analisis teks hanya memakai isi yang tersedia. |
| Social profile snapshot | `platform`, `source_profile_id`, `captured_at` | `display_name`, `handle`, `profile_url`, `followers` | Sistem menampilkan atribut profil sesuai izin. Angka follower melekat pada waktu pengamatan profil. |
| Engagement snapshot | `platform`, `source_mention_id`, `captured_at` | `likes`, `comments`, `shares`, `views`, alasan data kosong | Setiap metrik menyimpan nilai nol atau null dengan cakupan yang sesuai. Snapshot konten induk terpisah dari snapshot komentar. |
| Marketplace Listing | `marketplace`, `source_listing_id`, `captured_at` | `store_id`, `product_id`, `variant_id`, `price`, `currency`, `rating_snapshot`, `review_count`, `source_url` | Sistem hanya membandingkan snapshot jika unit, mata uang, dan basis harga sebanding. Rating listing menyimpan waktu pencatatan. |
| Marketplace Review | `marketplace`, `source_review_id`, `source_listing_id`, `published_at` | `rating`, `text`, `variant_id`, `reviewer_profile_id`, `verified_purchase`, media, balasan seller | Review tanpa rating boleh muncul pada daftar. Rata-rata rating dan distribusi bintang hanya menghitung rating valid. |
| Reviewer Profile | `marketplace`, `reviewer_profile_id`, `visibility` | `display_name`, `handle`, `avatar_url`, `profile_url` | Sistem menjaga informasi yang disamarkan sumber dan tidak menghubungkan identitas lintas marketplace tanpa referensi sah serta izin. |
| Sales daily aggregate | `channel`, `store_id`, `business_date`, `sku`, `units_sold` | `source_record_id`, `listing_id`, `variant_id`, referensi file | Fixture unik per toko, tanggal, dan SKU dalam versi dataset. Nilai harus dapat dikonversi ke satuan deklarasi. |
| SKU mapping | `store_id`, `sku`, `product_id` | `variant_id`, `revision`, status | Product dan Variant harus milik workspace yang sama. Variant harus berada di bawah Product terpilih. |
| Competitor link | `own_product_id`, `competitor_product_id` | Catatan kategori dan alasan pemilihan | Target harus aktif dan dapat digunakan oleh workspace yang sama. |


Kontrak masukan tren, segmen, percakapan dan hasil keputusan mengikuti tabel Bab 5.2. Data simulasi selalu dipisahkan dari workspace pelanggan.

### A.2 Fixture Specification

| Fixture | Identitas dan cakupan |
|---|---|
| Workspace | `ws_demo`, timezone Asia/Jakarta, data mode **Simulated**. |
| Brand dan own products | Luma dengan Serum A dan Cleanser C. Serum A memiliki Variant 15 ml dan 30 ml. |
| Stores | `shopee_luma` dan `tiktokshop_luma`. Kedua toko menjual Serum A. |
| SKU mapping | Shopee `SA-15` dan `SA-30`. TikTok Shop `LUMA-SA15` dan `LUMA-SA30`. Keempat SKU dipetakan ke Serum A melalui Variant masing-masing. |
| Kompetitor | Nara dengan Serum B sebagai pembanding Serum A. Fixture memuat satu listing berukuran setara serta satu listing dengan ukuran berbeda untuk uji cakupan. |
| Social Stream | Fixture memuat video dengan metrik lengkap, komentar dengan view kosong, item dengan like nol, dan satu konten yang cocok dengan dua objek. |
| Review | Fixture memuat 8 review berating dari listing Serum A di Shopee pada Periode B. Satu akun tampil dengan profil demo publik, satu reviewer tersamarkan, dan satu review tidak mencantumkan varian. |
| Evidence | Fixture menghubungkan tema kemasan ke mention dan review yang terpisah. Sistem menyimpan record penjualan per SKU untuk tiap toko. |
| Periode A | 1–7 Desember 2026, contoh periode pembanding. |
| Periode B | 8–14 Desember 2026, periode yang dibuka saat demo. |
| Rule awal | Serum A dan #SerumA untuk Luma, Serum B untuk Nara. Sumber dipilih dari Instagram, X, dan TikTok. |
| Kasus pengecualian | Satu row mention impor duplikat, satu mention ambigu di level brand, satu SKU belum dipetakan, satu snapshot nol, dan satu snapshot tidak tersedia. |

### A.3 Expected Values for Main Demo

| ID metrik | Periode dan cakupan | Expected value |
|---|---|---|
| `m_a_prev` | Serum A pada Periode A dengan cakupan seluruh sumber sosial pada fixture | 20 mention unik. |
| `m_a_current` | Serum A pada Periode B dengan cakupan seluruh sumber sosial pada fixture | 20 mention unik. |
| `t_pack_prev` | Serum A pada Periode A untuk tema keluhan tutup bocor | 1 dari 20 mention, setara 5%. |
| `t_pack_current` | Serum A pada Periode B untuk tema keluhan tutup bocor | 4 dari 20 mention, setara 20%. |
| `m_b_current` | Serum B pada Periode B dengan cakupan sosial yang sama | 16 mention unik, termasuk 1 mention tema tutup bocor. |
| `s_shopee` | Serum A di Shopee pada Periode B | 40 unit. |
| `s_tiktok` | Serum A di TikTok Shop pada Periode B | 30 unit. |
| `s_combined` | Serum A di kedua toko pada Periode B | 70 unit. |
| `reviews_serum_a_shopee_b` | Serum A, listing Shopee, Periode B | 8 review berating. Distribusi 1, 2, 3, 4, dan 5 bintang masing-masing 1, 1, 1, 1, dan 4 review. |
| `low_reviews_serum_a_shopee_b` | Review bintang satu dan dua dari daftar yang sama | 2 dari 8 review. Daftar menampilkan satu profil demo publik dan satu identitas tersamarkan. |
| `avg_review_serum_a_shopee_b` | Rata-rata rating dari 8 ulasan berating | 3,75 dari 5. Aplikasi tidak menggunakan nilai ini sebagai rating keseluruhan listing. |
| `reviews_serum_a_tiktok_b` | Serum A di TikTok Shop | Tiga review memberikan 5, 4, dan 2 bintang. Rata-rata yang ditampilkan adalah 3,7. |
| `reviews_serum_a_all_b` | Serum A di kedua toko | Sebelas review memberikan total 41 bintang. Aplikasi menampilkan 3,7 dari 5. Tujuh review positif, satu netral, dan tiga negatif. |
| `stores_all_b` | Seluruh produk pada Periode B | Shopee mencatat 62 unit dan 10 review. TikTok Shop mencatat 45 unit dan 5 review. Kedua toko mencatat 107 unit dan 15 review. |


| Toko dan SKU pada Periode B | Varian | Unit |
|---|---|---:|
| Shopee SA-15 | 15 ml | 24 |
| Shopee SA-30 | 30 ml | 16 |
| TikTok Shop LUMA-SA15 | 15 ml | 20 |
| TikTok Shop LUMA-SA30 | 30 ml | 10 |

Keempat baris adalah expected values untuk revisi fixture. Jumlah per toko dan total lintas toko sesuai dengan metrik di atas. Review bintang rendah dapat menunjukkan asosiasi pada listing yang sama. Demo tidak mengaitkan review dengan order tertentu.

**Fixture parfum mini · Simulasi terpisah dari Serum A**

| Rekaman | Input | Hasil yang diharapkan |
|---|---|---|
| F1 dan F2 | Dua periode 7 hari, kanal sama. 12/200 lalu 36/300 permintaan mini. Video V menyumbang 24/100 pada F2. F1 tidak mengandung V. | 6% → 12%, naik 6 poin. Tanpa V, (36−24)/(300−100) = 6%. Tandai konsentrasi. |
| L-A, L-B, L-C | A dan B menjual M10 satuan. Judul A dan deskripsi B menyebut 10 ml. C berisi dua botol 10 ml. | A dan B setara. Keluarkan C. Uji judul B. |
| Q1–Q3 | “Ada yg mini ga kak?”, “udah CO tapi blm dikirim”, “mini buat coba dan dibawa traveling”. | Permintaan aktif, layanan, serta dua konteks penggunaan dari satu bukti. |
| Evaluasi B | Pertanyaan ukuran dari seluruh pertanyaan relevan di B, 8/40 sebelum dan 6/60 sesudah perubahan pada periode sama panjang. | 20% → 10%, turun 10 poin dan dua pertanyaan. Tanpa ID listing, tahan kesimpulan. |

Dari 100 ulasan relevan produk M10, gunakan data aspek berikut. Pembanding terpisah berisi 100 ulasan terklasifikasi per aspek pada kategori setara. Nilai berikut menguji hitungan deskriptif.

| Aspek | Positif / netral / negatif | Dibahas | Kepuasan | Pembanding | Selisih |
|---|---|---|---|---|---|
| Ukuran | 48 / 4 / 8 | 60 | 80% | 82% | −2 poin |
| Tutup | 24 / 4 / 12 | 40 | 60% | 65% | −5 poin |
| Harga | 10 / 4 / 6 | 20 | 50% | 75% | −25 poin |

Opportunity Matrix untuk aspek ukuran menampilkan 36/300 percakapan dan 48/60 ulasan aspek. Jika 60 label ukuran dihapus, pertahankan sumbu permintaan dan pindahkan kebutuhan ke **Insufficient Data**.

### A.4 Insight Payload Example

```json
{
  "run_id": "run_demo_01",
  "product_id": "product_serum_a",
  "data_mode": "simulated",
  "status": "ready",
  "finding": {
    "text": "Keluhan tutup bocor muncul pada 4 dari 20 mention minggu ini dan 1 dari 20 mention minggu lalu.",
    "evidence_ids": ["t_pack_current", "t_pack_prev"]
  },
  "context": {
    "text": "Unit terjual tercatat 70 dari dua toko. Dua dari delapan review pada listing Shopee mendapat satu atau dua bintang.",
    "evidence_ids": ["s_combined", "low_reviews_serum_a_shopee_b"]
  },
  "limitations": "Data tidak menetapkan hubungan sebab-akibat antara keluhan dan penjualan.",
  "recommended_action": "Periksa kemasan Serum A dan uji perubahan pada listing yang relevan.",
  "evaluation_metric": {
    "name": "Proporsi mention bertema tutup bocor",
    "numerator": "Jumlah mention unik Serum A bertema tutup bocor",
    "denominator": "Jumlah mention unik Serum A pada cakupan yang sama",
    "follow_up": "Tinjau periode tujuh hari berikutnya dengan sumber yang sama."
  }
}
```

## Appendix B: API Inventory and Contract Examples

### B.1 Endpoint Inventory

Path relatif terhadap `/api/workspaces/{workspaceId}`, kecuali `POST /webhooks/doku`. Tahap pilot atau komersial dicantumkan saat endpoint belum menjadi bagian demo.

| Domain | Method dan path | Kontrak utama |
|---|---|---|
| Workspace | `GET /` | Identitas workspace, timezone, role, dan status dataset. |
| Catalog | `GET /brands`, `POST /brands` | Daftar dan pembuatan brand. |
| Product | `GET /products`, `POST /products`, `PATCH /products/{productId}`, `DELETE /products/{productId}` | Katalog, varian, alias, dan revisi perubahan. |
| Store | `GET /stores`, `POST /stores`, `PATCH /stores/{id}`, `DELETE /stores/{id}` | Daftar toko, kanal, status, dan waktu data terakhir. |
| SKU mapping | `GET /sku-mappings`, `PUT /stores/{storeId}/sku-mappings/{sku}`, `DELETE /stores/{storeId}/sku-mappings/{sku}` | Daftar pemetaan dan pembaruan mapping tunggal. |
| Monitoring | `GET /monitoring-rules`, `POST /monitoring-rules`, `PATCH /monitoring-rules/{ruleId}`, `DELETE /monitoring-rules/{ruleId}` | Rule, keyword, platform, status, dan target. |
| Competitors | `GET /competitors`, `POST /competitors`, `POST /competitors/{competitorId}/products` | Profil kompetitor dan produk pembanding. |
| Compare | `GET /products/{productId}/comparison`, `PUT /products/{productId}/comparison` | GET membaca pembanding default atau pembanding sementara dari query. PUT menyimpan default dan memerlukan akses Owner atau Editor. |
| Dataset | `GET /datasets`, `GET /datasets/{datasetId}` | Mode, cakupan, versi, dan status dataset. |
| Import | `POST /imports`, `POST /imports/{importId}/finalize`, `GET /imports/{importId}` | Buat manifest dan URL upload sementara. Finalisasi mengembalikan 202 dan job ID. Status impor menampilkan validasi dan masalah pemetaan. |
| Analysis orchestration | `POST /analysis-runs`, `GET /jobs/{jobId}` | Pembuatan run mengembalikan 202 dengan run_id dan job_id. Status job memuat tahap, versi input, dan referensi hasil. |
| Retry | `POST /jobs/{jobId}/retry` | Memulai percobaan baru untuk tahap yang dapat diulang pada input yang sama. |
| Export | `POST /exports` | Buat ekspor dari snapshot yang ditentukan dan kembalikan 202 dengan job ID. |
| Checkout | `POST /billing/checkout` | Buat atau gunakan kembali invoice dan kembalikan status atau URL checkout. |
| DOKU webhook | `POST /webhooks/doku` | Verifikasi signature dan akui setelah notifikasi tersimpan. |
| Overview | `GET /overview` | Agregat brand dan ringkasan produk dengan scope dan run ID. |
| Product Detail | `GET /products/{productId}/metrics` | Metrik social dan commerce yang dapat ditelusuri ke run. |
| Evidence | `GET /evidence` | Gunakan run_id dan scope metrik. Kembalikan bukti atau daftar pendukung dengan pagination berbasis cursor dan pemeriksaan akses workspace. |
| Conversation Explorer | `GET /analysis-runs/{runId}/mentions` | Gunakan evidence ID untuk menentukan daftar dasar. API menerapkan filter Include, Exclude, dan sentimen pada seluruh daftar sebelum pagination serta mengembalikan jumlah awal dan jumlah setelah filter. |
| Sales evidence | `GET /analysis-runs/{runId}/sales` | API mengembalikan sales rows sesuai evidence ID, toko, periode, listing, dan SKU. Respons menyertakan definisi unit terjual dan total. |
| Reviews | `GET /products/{productId}/reviews`, `GET /reviews/{reviewId}` | API menyajikan review menurut run, listing, toko, tanggal, bintang, tema, dan varian. Respons memuat jumlah total serta aturan denominator. |
| Reviewer | `GET /reviewers/{reviewerId}` | API mengembalikan atribut publik yang boleh tampil sesuai sumber dan izin workspace. Atribut yang disamarkan tetap disamarkan. |
| Data Health | `GET /datasets/{datasetId}/coverage` | API menyajikan cakupan periode, field, ketepatan waktu, masalah mapping, dan indikator kelengkapan. |
| Insight | `GET /products/{productId}/insights` | Insight, status, evidence, dan indikator evaluasi. |
| Plan | `GET /plans` | Paket ilustratif pada demo. Akses dan pricing efektif mengikuti tahap rilis. |
| Entitlement | `GET /entitlements` | Kapasitas, pemakaian, add-on, dan periode komersial yang berlaku. |

| Metode dan path relatif | Fungsi |
|---|---|
| GET /trends, GET /opportunities | Daftar menurut kategori, sumber, produk dan periode. |
| GET /opportunities/{id}, GET /audiences | Bukti peluang atau segmen sesuai izin. |
| GET /conversations | Kembalikan filter interpretasi, kandidat SKU, alasan dan status. |
| PATCH /conversation-tasks/{id} | Periksa versi dan peran sebelum perubahan. Konflik mengembalikan 409. |
| POST /actions, POST /actions/{id}/reviews | Simpan tindakan dan evaluasi dengan kunci idempotensi. |
| GET /opportunities/{id}/matrix | Ambil bukti dua sumbu, pembanding, jumlah sampel dan status cakupan per run. |
| GET /products/{productId}/listings/{listingId}/check | Periksa atribut, kutipan dan kesetaraan pada versi snapshot yang dipilih. |
| POST /jobs/{jobId}/cancel | Hentikan pekerjaan aktif secara idempoten. |
| POST /monitors, PATCH /monitors/{id}, GET /monitors/{id}/events | Simpan, jeda dan audit pemicu serta pengiriman. |

| Operasi | Kontrak tambahan |
|---|---|
| PATCH /conversation-tasks/{id} | Terima konfirmasi jawaban manusia pertama dengan waktu, asal dan rujukan. Periksa cakupan tugas, versi dan deduplikasi. |
| POST /actions/{id}/executions | Catat pelaksanaan, penundaan atau pembatalan. Validasi listing, waktu, izin dan revisi. |
| Ringkasan billing workspace | Sertakan status pembayaran terverifikasi dan periode efektif bagi Owner. Konfirmasi berasal dari DOKU atau operasi manual petugas penagihan. Grant periode memakai referensi idempoten. |

### B.2 Status and Error Responses

| Status | Contoh kode | Penanganan klien |
|---|---|---|
| 202 | `JOB_ACCEPTED` | Simpan job ID dan tampilkan indikator proses. |
| 400 atau 422 | `INVALID_INPUT`, `SKU_MAPPING_INVALID` | Sorot field, jelaskan input yang harus diperbaiki, dan pertahankan draft. |
| 401 | `AUTH_REQUIRED` | Arahkan ke login lalu kembali ke route yang sesuai. |
| 403 | `ACCESS_DENIED` | Tampilkan akses ditolak tanpa membocorkan resource. |
| 404 | `RESOURCE_NOT_FOUND` | Tampilkan resource tidak tersedia. |
| 409 | `REVISION_CONFLICT`, `QUOTA_EXCEEDED`, `IDEMPOTENCY_CONFLICT` | Ambil state terbaru, tampilkan kuota, atau minta request baru sesuai kode. |
| 503 | `SOURCE_UNAVAILABLE`, `AI_PROVIDER_UNAVAILABLE` | Tampilkan kegagalan sementara. Retry hanya tersedia jika status dan aturan proses mengizinkan. |

### B.3 Analysis Job Example

Contoh berikut menggambarkan pembuatan analysis job dalam workspace demo. ID dan payload bersifat ilustratif.

```http
POST /api/workspaces/ws_demo/analysis-runs
Content-Type: application/json
Idempotency-Key: demo-skincare-run-01

{
  "brand_id": "brand_luma",
  "dataset_id": "demo_skincare",
  "from": "2026-12-01",
  "through": "2026-12-14"
}
```

```json
{
  "job_id": "job_demo_01",
  "run_id": "run_demo_01",
  "status": "queued"
}
```

`GET /api/workspaces/ws_demo/jobs/job_demo_01` menyediakan status dan referensi hasil jika pemrosesan selesai. Pengulangan request dengan ID request yang sama mengembalikan referensi job sebelumnya. Filter periode mencakup kedua tanggal dalam zona waktu workspace. Evidence tetap terbatas pada anggota workspace yang memiliki akses ke isi buktinya.

Contoh respons status untuk run yang selesai:

```json
{
  "job_id": "job_demo_01",
  "status": "completed",
  "run_id": "run_demo_01",
  "dataset_version": "demo_skincare_v1",
  "config_revision": 3,
  "data_mode": "simulated",
  "insight_status": "ready"
}
```

### B.4 Conversation Explorer Query Contract

`GET /api/workspaces/{workspaceId}/analysis-runs/{runId}/mentions?evidenceId=t_pack_current&include=tutup&exclude=giveaway`

| Bagian | Kontrak |
|---|---|
| Base scope | `evidenceId` wajib merujuk kumpulan mention pada run yang sama. Backend mengambil produk, tanggal, platform, tema, dan data mode dari evidence tersebut. |
| Filter | `include` dan `exclude` dapat diulang untuk beberapa frasa. `sentiment` opsional. Gunakan urutan waktu terbaru dengan source ID sebagai penentu saat timestamp sama. |
| Pagination | Filter diterapkan sebelum `limit` dan `cursor`. Gunakan cursor sesuai kombinasi Evidence dan filter. Reset cursor setiap filter berubah. |
| Respons | Kembalikan `runId`, `evidenceId`, `baseCount`, `filteredCount`, `items`, dan `nextCursor`. Count mencakup semua hasil pada scope tersebut, termasuk hasil di halaman lain. |
| Ketidaksesuaian scope | Jika Evidence tidak termasuk run yang diminta, kembalikan 404. Jika pengguna kehilangan akses workspace, terapkan aturan akses Bab 10.6. |

**Contoh expected result**

Fixture `t_pack_current` berisi empat mention bertema tutup bocor dengan ID M01 hingga M04. M01 dan M02 memuat “tutup” tanpa “giveaway”. M03 memuat “tutup” dan “giveaway”. M04 membahas “penutup” dengan frasa lain tanpa token “tutup” sebagai kata utuh. Query di atas menghasilkan `baseCount: 4`, `filteredCount: 2`, dan item M01 serta M02. Tanpa query filter, daftar kembali memuat empat mention. Kartu tema tetap 4 dari 20 pada periode tersebut.

### B.5 Review dan Commerce Evidence

Contoh query review adalah `GET /api/workspaces/ws_demo/products/product_serum_a/reviews?runId=run_demo_01&listingId=listing_shopee_serum_a&stars=1&stars=2`. API menggunakan batas periode dari run dan memeriksa bahwa listing termasuk cakupan produk. API menghitung hasil setelah filter sebelum menerapkan pagination. Pada fixture, API mengembalikan dua review dari delapan dalam cakupan listing dan periode tersebut. Aplikasi membuka atribut publik reviewer jika tersedia. Jika varian tidak diketahui, detail review tetap dapat dibuka.

Endpoint sales menerima evidence ID terikat pada run. API memvalidasi ID workspace, produk, toko, dan cakupan waktu sebelum mengembalikan data. Jika pengguna membuka total lintas toko, respons memuat jumlah per toko dan rincian SKU pendukung. Aplikasi menampilkan periode setiap toko secara terpisah.

**Contoh kontrak parfum.** Semua path relatif terhadap workspace. Kirim kunci idempotensi untuk operasi tulis. Server memeriksa izin pada setiap akses dan menolak ID dari workspace lain.

| Operasi | Contoh masukan | Contoh keluaran |
|---|---|---|
| POST /analysis-runs | `{"template":"variant","scope":"market","category":"perfume","period":"F2","sources":["social","reviews"]}` | `{"jobId":"J2","contextId":"C2","status":"queued"}` |
| GET /opportunities/O2/matrix | `?runId=R2&aspect=size` | `{"demand":[36,300],"satisfaction":[48,60],"withoutTopThread":[12,200],"evidenceIds":["V","Q1"],"flag":"concentrated"}` |
| GET /products/M10/listings/L-B/check | `?runId=R2` | `{"titleSize":null,"descriptionMl":10,"action":"check_title"}` |
| POST /analysis-runs | `{"contextId":"C2","parentRunId":"R2","question":"Apakah tren bertahan tanpa video utama?"}` | `{"jobId":"J3","contextId":"C3","status":"queued"}` |
| POST /monitors | `{"contextId":"C2","metric":"demandShare","threshold":0.1,"schedule":"weekly","timezone":"Asia/Jakarta","recipient":"owner"}` | `{"id":"MON2","status":"active"}` |

F2 merujuk periode fixture. Dalam produksi, simpan tanggal efektif dan mode periode. Pasangan angka berurutan berarti pembilang lalu pembagi. Pemicu contoh aktif saat pangsa mencapai minimal 10% pada data segar. Parameter wajib kosong menghasilkan 422, izin ditolak 403. Jika sumber parsial, sertakan daftar sumber terdampak dan alasan.

## Appendix C: Acceptance Test Mapping

### Uji regresi navigasi dan pengelolaan data

| Skenario | Referensi | Hasil yang diharapkan |
|---|---|---|
| Pengguna menambahkan produk dan menghubungkan dua SKU dari dua toko. | CAT-06, CAT-08 | By product memuat satu produk. By store memuat dua toko. Setiap toko hanya menampilkan volume dan review miliknya. |
| Pengguna mengganti nama produk, menyimpan perubahan, lalu memuat ulang halaman. | CAT-13, CAT-10 | Semua tampilan memakai nama baru dan mempertahankan ID, mapping, serta teks sumber asli. |
| Pengguna menjeda TikTok Shop pada Periode B. | CAT-07, COM-01 | Serum A menampilkan 40 unit dan 8 review. Saat toko aktif kembali, angka kembali menjadi 70 unit dan 11 review. Jumlah mention sosial tetap sama. |
| Pengguna membatalkan penghapusan listing, lalu mengonfirmasi penghapusan SKU SA-15. | CAT-08, CAT-09 | Pembatalan mempertahankan 70 unit. Setelah konfirmasi, Serum A mencatat 46 unit dan SKU lain tetap tersedia. |
| Pengguna mengunduh laporan untuk semua toko aktif pada data awal. | COM-01, COM-02 | CSV memuat 62 dan 45 unit, rating, serta jumlah review per sentimen. Angka sesuai dengan By store. |


| Skenario uji | Requirement | Hasil yang diperiksa |
|---|---|---|
| Satu produk di dua toko dengan beberapa SKU | CAT-01, CAT-02, COM-01 | Katalog punya satu produk. Angka penjualan tampil per toko dan dapat ditelusuri ke SKU masing-masing. |
| Ganti keyword dan jalankan ulang | SL-01, SL-02, SL-03 | Hasil mengikuti aturan baru. Rekaman yang cocok dengan beberapa istilah hanya dihitung sekali pada agregat. |
| Buka produk pembanding dan periksa sampel | CI-01, CI-02 | Periode dan sumber setara. Cakupan yang berbeda terlihat. |
| Bandingkan rating lintas toko | COM-02 | Sistem menghitung rating berdasarkan seluruh review berating dan menampilkan ukuran sampel. |
| Buka rekomendasi dan bukti di baliknya | AI-01, AI-02 | Klaim cocok dengan data. Jika bukti kurang, tampilkan status yang sesuai. |
| Tinjau halaman Pricing saat demo | BIL-01 | Paket menampilkan satuan, batas kapasitas, dan contoh hitung lintas kanal. |
| Cek pemakaian dan coba aktifkan objek saat kuota penuh pada rilis komersial | BIL-02 | Satu produk dengan beberapa SKU memakai satu slot. Aktivasi berlebih ditolak dan batas kuota ditampilkan. |
| Ajukan perubahan paket pada rilis komersial | BIL-03 | Pratinjau menyebut biaya, kapasitas, waktu berlaku, dan objek yang perlu disesuaikan. |

### C.1 Dashboard Benchmark Tests

| Kasus uji | Requirement | Expected behavior |
|---|---|---|
| Pilih satu sumber dari cakupan monitoring | SL-07 | Scope tampilan berubah. Konfigurasi dan kuota aktif tetap sama. |
| Buka tema keluhan dengan 4 mention | SL-08 | Daftar awal memuat 4 referensi dari run, produk, dan periode yang sama. |
| Terapkan Include “tutup” dan Exclude “giveaway” pada `t_pack_current` | SL-08 | Sesuai fixture Appendix B.4, jumlah awal 4 dan hasil filter 2. M03 keluar karena Exclude, M04 keluar karena Include. Kartu asal tetap 4 dari 20. |
| Uji filter dengan `limit=1` | SL-08 | Kedua halaman menampilkan satu item per halaman. `filteredCount` tetap 2 dan `baseCount` tetap 4. |
| Kembali dari detail mention lalu pilih Reset filter | SL-08 | Saat kembali, filter sebelumnya tetap aktif. Reset mengembalikan daftar ke empat mention. |
| Viewer mencoba pembanding lain lalu membuka ulang Product Detail dalam sesi baru | CI-02, CI-05 | Pilihan sementara tidak mengubah pembanding default. Viewer tidak dapat menyimpan default melalui API. |
| Bandingkan 1 dari 20 dengan 4 dari 20 | AI-07 | Dashboard menampilkan 5% dan 20% dengan selisih 15 poin persentase. |
| Bandingkan 0 dan 4 pada cakupan yang valid | AI-07 | Dashboard menampilkan perubahan dari nol menjadi empat tanpa persentase pertumbuhan. |
| Hapus cakupan sumber dari salah satu periode | AI-07, CI-03 | Dashboard menampilkan status perbandingan tidak tersedia beserta cakupan setiap sisi. |

### C.2 Product Intelligence dan Evidence Tests

| Kasus uji | Requirement | Hasil yang diharapkan |
|---|---|---|
| Buka video lengkap dan komentar parsial dalam Stream | SL-09, SL-10 | Pengguna menemukan akun, tipe, tanggal, dan objek pantauan. Aplikasi menampilkan nol jika sumber mencatat nol dan menampilkan tidak tersedia pada field kosong. |
| Satu mention memuji tekstur dan mengeluhkan tutup | SL-11 | Daftar tema memuat kedua aspek. Dashboard menghitung satu mention pada agregat produk. |
| Post induk mempunyai beberapa komentar | SL-12 | Sistem menunjukkan kontribusi thread pada tren tanpa menggandakan interaksi post pada baris komentar. |
| Pengguna membuka 70 unit hingga rincian SKU | COM-06 | Baris rincian menghasilkan 40 unit di Shopee serta 30 unit di TikTok Shop. |
| Filter review bintang satu dan dua | COM-07, COM-08 | UI menampilkan dua review dari cakupan delapan review. Listing, isi, rating, dan waktu dapat diperiksa. Aplikasi mempertahankan identitas reviewer tersamarkan. |
| Buka review tanpa varian | COM-07, COM-08 | Ulasan tetap tampil pada cakupan produk. Filter varian tertentu tidak menarik ulasan yang belum mempunyai pemetaan varian. |
| Buka pembanding dengan ukuran berbeda | CI-06, CI-07 | Aplikasi menunjukkan ukuran dan perbedaan cakupan, lalu menahan klaim perbandingan harga langsung. |
| Review belum tersedia saat mention dan sales tersedia | AI-08, AI-09 | Insight menampilkan fakta yang dapat diperiksa dan status ulasan tidak tersedia. Aplikasi tidak menyimpulkan penyebab penjualan. |
| Review ulang memakai daftar platform berbeda | AI-10 | Aplikasi menunjukkan perubahan cakupan. Jika irisan cakupan tersedia, aplikasi menawarkan perbandingan pada cakupan bersama. |

| ID | Skenario | Hasil wajib |
|---|---|---|
| DATA-01 | Impor dua periode dari dua toko, ulangi berkas dengan baris bertumpang tindih dan satu varian ambigu. | Total tidak berlipat. Baris gagal dapat diunduh oleh pengguna berizin. Koreksi SKU bertahan pada impor berikutnya, bisa dibatalkan, dan tercatat. |
| DATA-02 | Jalankan ulang fixture Serum A Appendix A v1.9. | Total 70 unit, 11 ulasan, rating 3,7. Tema tutup bocor naik dari 1/20 ke 4/20 mention sosial. Sistem tidak menghitung 4/70 sebagai tingkat cacat. |
| TREND-01 | Topik naik dari 10/100 menjadi 30/500. | Jumlah naik 200%, pangsa turun dari 10% ke 6%. Kedua perubahan terlihat. Tidak ada kesimpulan otomatis bahwa permintaan pasar meningkat. |
| TREND-02 | Hilangkan satu video yang memuat seluruh tambahan komentar. | Status konsentrasi tampil. Jika ID utas tidak ada, sistem menyatakan konsentrasi belum bisa diperiksa. |
| OPP-01 | Konsumen mencari ukuran mini. Uji katalog dengan SKU 15 ml, tanpa SKU, lalu dengan SKU ambigu. | Berturut-turut sarankan pemeriksaan listing, uji minat varian, dan konfirmasi pemetaan. Bukti pesaing yang kosong tidak dianggap sebagai celah pasar. |
| SEG-01 | Data awal hanya unit harian. Tambahkan transaksi berizin dengan ID stabil. | Awalnya hanya segmen kebutuhan tersedia. Setelah impor, pembelian berulang dapat diperiksa terhadap baris transaksi tanpa menghitung ulang pesanan yang sama. |
| SEARCH-01 | Cari “sunscreen mini minggu ini kecuali giveaway”. Masukkan “spill link ukuran kecil”, “udah dapet”, dan komentar berinsentif. | Pertanyaan aktif muncul beserta alasan. Kebutuhan selesai dan giveaway tidak masuk antrean prioritas. Filter dan rentang tanggal dapat diubah. |
| SEARCH-02 | Dua admin membuka pertanyaan yang sama. Satu menugaskan dan menjawab. | Admin kedua melihat status terbaru sebelum menindaklanjuti. Pengingat berhenti setelah selesai. Tautan dibuka tidak dihitung sebagai respons. |
| DEC-01 | Simpan tindakan, kirim pengingat, lalu hilangkan satu kanal saat evaluasi. | Pengguna melihat data awal, hasil dan peringatan cakupan. Sistem tidak menyatakan tindakan berhasil. Kiriman ulang tidak menggandakan pengingat. |
| ACCESS-01 | Cabut peran atau koneksi lalu buka tautan lama, pencarian, unduhan dan laporan terjadwal. | Periksa izin pada setiap akses dan pengiriman. Hentikan impor saat izin dicabut. Terapkan penghapusan sesuai perjanjian termasuk indeks pencarian. |
| BILL-01 | Pengguna meninjau penawaran, mencapai kuota lalu membatalkan langganan. | Sebelum menyetujui, pengguna melihat harga per workspace, sumber, histori, kuota, bantuan dan tanggal tagihan. Tidak ada biaya tambahan otomatis. Tanggal akhir akses dan prosedur ekspor terlihat. |

| Kasus uji | Requirement | Expected behavior |
|---|---|---|
| Bandingkan 10 ml dengan 2 × 10 ml | CAT-11 | Bundel tidak otomatis bergabung. Koreksi pengguna bertahan saat impor ulang. |
| Cari “spill link” dan “udah CO tapi blm dikirim” | DISC-03 | Pertanyaan pertama masuk penjualan, kedua masuk layanan. Tanpa akses komentar, hasil tertutup. |
| Satu komentar menyebut mencoba dan bepergian | SEG-02 | Dua kelompok berbagi satu bukti. Total unik tetap satu. |
| Hilangkan atribut afiliasi | SL-13 | Status tidak diketahui, bukan organik. |
| Judul B tanpa ukuran, deskripsi memuat 10 ml | COM-11 | Sarankan uji judul. Tanpa snapshot, minta pemeriksaan manual. |
| “Beli karena murah, tapi botol bocor” | COM-12 | Harga masuk motivasi, kemasan masuk keluhan. |
| Hanya ada komentar “mau retur” | COM-13 | Tidak ada klaim retur aktual. |
| Harga promo tanpa ukuran | CI-08 | Tahan harga per ml dan peringkat. |
| Keluarkan video utama parfum | TRD-02 | Pangsa kembali 6%. Tanpa ID utas, konsentrasi tidak terukur. |
| Hapus semua ulasan aspek ukuran | OPP-02 | Permintaan tetap terlihat. Kepuasan masuk **Insufficient Data**. |
| Urutkan topik fixture parfum | AI-11 | Ukuran paling dibahas, tutup paling dikeluhkan, harga memiliki selisih terburuk. |
| Kosongkan tanggal lalu gunakan periode relatif | AI-12 | Pengiriman awal ditolak. Run berikut menyimpan tanggal efektif. |
| Ubah filter toko di panel lalu cabut izin | AI-13 | Halaman asal tidak berubah. Bukti dan jawaban yang izinnya dicabut tidak dapat dibuka. |
| Simpan jadwal, ulangi pengiriman, buat sumber kedaluwarsa, lalu jeda dan batalkan run | AI-14, AI-16, AI-17 | Satu peringatan per kejadian. Data lama memberi status sinkronisasi. Jeda menghentikan run baru dan batal sebelum publikasi mencegah kiriman. |
| Kirim ulang satu run gagal lalu sukses | BIL-07 | Satu debit paling banyak. Jika kuota habis, blokir run baru dan pertahankan bukti yang masih berizin. |
| Buka kembali tindakan pada sesi kedua dan hilangkan ID listing | AI-06, AI-10 | Baseline tetap tersimpan. Sistem menahan evaluasi per listing. |

| Uji lintas versi | Requirement | Hasil yang diharapkan |
|---|---|---|
| Impor ulang baris identik dan sisakan satu SKU tanpa pasangan | CAT-03, COM-03, COM-04, COM-09 | Total tidak ganda. Rincian cocok dengan kartu. SKU tanpa pasangan muncul di rekap toko dan tidak masuk agregat produk. Tampilkan waktu sinkronisasi. |
| Ubah SKU dan pembanding lalu jalankan ulang | CAT-04, CI-04 | Run lama mempertahankan kedua revisi, run baru memakai perubahan terkonfirmasi. |
| Viewer mencoba menyunting dan membuka bukti workspace lain | CAT-05, AI-04 | Tolak akses dan keluarkan bukti dari jawaban. |
| Putuskan AI setelah agregasi | SL-04, SL-06, AI-03 | Tampilkan status gagal AI, angka valid, periode, kanal, mode, versi dan waktu pembaruan. |
| Dua dari 20 mention tidak terklasifikasi | SL-05 | Pembagi sentimen 18, total mention tetap 20. |
| Cari permintaan ukuran lalu tugaskan dari dua sesi | DISC-01, DISC-02 | Filter bisa dikoreksi, alasan niat terlihat. Versi lama ditolak, pengingat berhenti setelah dijawab. |
| Hapus ID order dan total resmi lalu berikan komentar retur | COM-05, COM-10 | Order dan rasio retur tidak tersedia. |
| Simpan uji dari tren F2 | TRD-01, AI-05 | Tampilkan volume, pangsa, konsentrasi, indikator, Analysis Scope dan Baseline Period. |
| Aktifkan dua objek saat tersisa satu slot | BIL-04 | Hanya satu berhasil. Tampilkan kuota dan pertahankan akses objek aktif. |
| Ulangi aktivasi add-on lalu jeda toko | BIL-05, BIL-06 | Kapasitas bertambah sekali, slot toko kembali bebas, histori mengikuti izin serta retensi. |

| Kasus uji v2.2 | Requirement | Hasil yang diharapkan |
|---|---|---|
| Admin membuka tugas A dan mencoba membuka B melalui ID langsung atau mengekspor transaksi | CAT-12 | A dapat ditangani. B, edit katalog dan ekspor ditolak. Setelah pencabutan, tugas A dapat dialihkan pengelola. |
| Pertanyaan 09.00, jawaban 09.12, catat 09.40 | DISC-04 | Waktu respons 12 menit. Klik dan bot diabaikan. Retry tidak menggandakan kejadian. Waktu kosong tidak dianggap terverifikasi. Jawaban setelah 24 jam tetap terlambat. |
| Rencana Senin, pelaksanaan Kamis, lalu koreksi waktu | AI-15, AI-10 | Evaluasi memakai waktu efektif. Viewer tanpa izin ditolak. Hari parsial dikeluarkan. Koreksi menandai hasil lama. Batal tidak menambah tindakan terlaksana. |
| Tiga brand memperpanjang, dua dari ketiganya menjalankan tindakan dan hanya satu meninjau tindakan yang sama | BIL-08 | Hasil gabungan satu brand. Tagihan, pembayaran awal dan referensi berulang tidak menambah hitungan. |
| Riset tanpa toko, impor parsial, pasangan bundel, lalu katalog lengkap tanpa pasangan | OPP-01 | Tampilkan status dan batas klaim yang sesuai. Uji minat hanya ditawarkan pada kasus terakhir. |
| Ganti nama produk lalu buka run lama | CAT-13 | ID dan relasi tetap. Run lama membuka versi asal. |
| Jeda jadwal dan coba kirim hasil run yang dibatalkan | AI-14, AI-16, AI-17 | Jadwal berhenti membuat run. Pembatalan sebelum publikasi mencegah kiriman. Riwayat berizin tetap dapat dibuka. |

| Uji Metrics Dashboard | Hasil yang diharapkan |
|---|---|
| Enam brand pilot. A menjalankan dua tindakan, B satu, C hanya menyimpan rencana. Tambahkan akun simulasi dan event A duplikat. | North Star 2/6. |
| Hanya A mengevaluasi tindakan yang sama. A dan C membayar perpanjangan. | Pelaksanaan 2/6, review 1/6, renewal 2/6 dan hasil gabungan 1/6. |
| B baru siap hari ke-8 dan melaksanakan tindakan hari ke-24. | B masuk North Star dan ditandai di luar funnel tepat waktu. |
| Waktu efektif B dikoreksi ke hari ke-29. | North Star 28 hari pertama menjadi 1/6. Riwayat perhitungan tersimpan. |
| Satu tahap tidak memiliki peserta atau periode observasi belum selesai. | Pembagi nol menghasilkan Unavailable. Cohort belum matang diberi label sementara. |

| Kasus uji GTM | Hasil yang diharapkan |
|---|---|
| Brand dikenalkan mitra lalu hadir dari komunitas dan menjadwalkan ulang | Satu brand dan satu booking. Mitra mendapat first-touch, komunitas tercatat sebagai assisted channel. |
| Akses aktif hari ke-19, pembayaran awal diverifikasi hari ke-21 dan event dikirim ulang | Satu aktivasi hari ke-21. Pembayaran awal tidak menambah renewal. |
| Ada 60 undangan, 24 booking, 18 hadir, 12 qualified, 8 penawaran yang lolos dan 6 aktivasi | Konversi ujung ke ujung 10%. Funnel input mulai dari 6 brand. |
| Empat brand menyetujui keputusan dan tiga melaksanakan tepat waktu | Execution Rate 75%, di bawah ambang 80%. Hitung North Star secara independen. |
| Peserta terakhir aktif hari GTM ke-40 | Pada hari ke-90 cohort belum matang. H56 peserta itu jatuh pada hari ke-95. |

## Appendix D: Demo Script and Rehearsal

| Langkah | Aksi presenter | Yang harus terlihat | Jika ada gangguan |
|---|---|---|---|
| 1) Konteks | Buka Overview Luma dan jelaskan pertanyaan tentang Serum A. | Label **Simulated**, sumber, periode, dan daftar Product. | Gunakan workspace demo yang sudah disiapkan. |
| 2) Setup | Tunjukkan dua toko, empat SKU Serum A, dan keyword terpilih. | Empat mapping ke satu Product, aturan monitoring dapat diperiksa. | Jika draft setting belum tersimpan, cek field error dan fixture. |
| 3) Analysis run | Jalankan analisis dan buka status. | Job ID, cakupan input, dan hasil yang diterbitkan setelah selesai. | Buka run simulasi sebelumnya dengan waktu dan versi terlihat. Jelaskan tahap gagal jika terpaksa berpindah. |
| 4) Investigasi | Buka Serum A dan bandingkan keluhan tutup bocor. | 4 dari 20 dibandingkan 1 dari 20. Bukti dapat dibuka. | Cek data mode, periode, dan platform sebelum mengulang. |
| 5) Pembanding | Pilih Serum B pada periode berjalan. | Sampel 16 mention dan satu keluhan bertema sama pada cakupan yang dipilih. | Arahkan ke scope yang benar atau tampilkan cakupan yang kurang. |
| 6) Stores | Presenter membandingkan Serum A di dua toko. | Empat SKU menghasilkan 70 unit. Sebelas review menghasilkan rating 3,7 dari 5. | Presenter memeriksa mapping dan cakupan periode. |
| 7) Review marketplace | Presenter membuka review bintang rendah dari listing Shopee untuk Serum A. | Daftar menampilkan dua dari delapan review, termasuk satu profil demo publik dan satu akun tersamarkan. | Presenter memeriksa filter listing dan rating atau menunjukkan status sumber review jika belum tersedia. |
| 8) Keputusan | Presenter membuka rekomendasi dan evidence per klaim. | Owner melihat usulan untuk menguji kemasan serta indikator evaluasi pada periode berikutnya. | Jika tahap AI gagal, presenter menunjukkan metrik yang valid dan status AI. |
| 9) Kesepakatan pilot | Tinjau keputusan awal, bukti dan langkah berikutnya. | Sumber, petugas dan tanggal review disepakati. | Catat akses yang belum tersedia dan jadwalkan pemeriksaan ulang. |

**Rehearsal**

Sebelum simulasi, tim mengatur ulang fixture, memeriksa expected values, dan menjalankan satu skenario kegagalan. Tim dapat menyimpan tangkapan layar atau rekaman demo untuk presentasi. Saat menjelaskan hasil, presenter menyebutkan apakah job baru selesai pada saat demo atau apakah gangguan membuat tim beralih ke hasil sebelumnya.

**Skenario tambahan.** Uji alur ukuran mini pada Bab 6.10. Ulangi tanpa SKU cocok, lalu tanpa izin transaksi. Pastikan rekomendasi dan segmen yang tersedia berubah sesuai bukti.

**Skenario parfum.** Mulai tanpa toko. Buka F2 dan keluarkan V. Hubungkan katalog, koreksi L-C dan periksa L-B. Tugaskan Q1, alihkan Q2, lalu simpan uji judul. Buka kembali pada sesi kedua. Cabut izin, lalu cek bahwa panel AI, CSV dan laporan terjadwal tidak membocorkan data. Ulangi dengan satu sumber terlambat dan satu proses yang dibatalkan.

**Sales Playbook · Sesi 30 menit**

| Menit | Pertanyaan dan keluaran |
|---|---|
| 0–5 | “Keputusan apa yang perlu diambil bulan ini?” Catat tindakan awal dan siapa yang menyetujui. |
| 5–12 | Periksa periode, sumber dan utas dominan menggunakan skenario parfum. |
| 12–20 | Bandingkan listing ukuran 10 ml dan pisahkan bundel. |
| 20–25 | “Apa yang berubah setelah melihat katalog?” Pilih indikator serta bukti penyanggah. |
| 25–30 | Pastikan pembeli, pelaksana, kelayakan data, tanggal review dan keputusan tindak lanjut. |

Dalam satu hari kerja, Founder menyiapkan ringkasan bagi prospek yang menyetujui tindak lanjut. Catat alasan berhenti atau jadwal berikutnya di CRM.

## Appendix E: Revision and Decision Traceability

| Keputusan sebelumnya | Lokasi v1.4 | Detail yang ditambahkan |
|---|---|---|
| Enam bab pertama mengikuti Tenara | Bab 1–6 | Keputusan produk, matriks akses, screen contracts, dan alur dengan cabang. |
| Format requirement mengikuti Billing NoLimit | Bab 7 | User story, acceptance criteria, prioritas, epic gates, dan error matrix. |
| Akun sosial, koneksi toko, keyword, dan produk adalah satuan berbeda | Bab 8 | Lifecycle langganan, contoh penjualan paket, cara menghitung, dan penegakan kuota. |
| Struktur entitas dan pemrosesan data memiliki bab masing-masing | Bab 5 dan 9 | Relasi bisnis di Bab 5. Normalisasi, revisi, perhitungan, dan kontrak AI di Bab 9. |
| Desain teknis dan integrasi menjadi bagian eksplisit | Bab 10 dan Appendix B | Model data, state job, izin API, serta inventory endpoint. |
| Data demo harus terlabel | Bab 4, Bab 11, dan Appendix A | Matriks cakupan kanal, fixture, expected values, dan skenario fallback demo. |

Referensi penyusunan. Struktur spesifikasi mengambil acuan dari Tenara PRD. Format User Stories dan Acceptance Criteria mengikuti PRD Billing NoLimit. Keputusan tentang domain, data, dan scope pada dokumen ini berlaku untuk NEXORA.

v2.0 mempertahankan susunan v1.9. [Kriteria penerimaan](SPESIFIKASI-NEXORA-v2.md) tersedia pula sebagai lembar uji terpisah.

Pada v2.1, Bab 1–6 menambahkan dua cakupan dan alur parfum, Bab 7–10 memperinci data, biaya dan akses, Bab 11–13 memisahkan pengujian dari evaluasi komersial. Appendix A–D memuat contoh dan pengujian yang terkait. [Hierarki halaman](NEXORA-PAGE-HIERARCHY.md) mengikuti §5.

v2.2 menerapkan audit persona dan cerita. Perubahan mencakup pekerjaan dan izin admin, bukti jawaban pertama, konfirmasi tindakan, perpanjangan dan status katalog. Pengujian tercantum di Appendix C.

v2.3 mengadopsi Business Model Canvas, North Star, input dan health metrics dari audit bisnis dan metrik. Target tambahan memerlukan validasi pilot.

v2.4 menerapkan audit GTM. Target akuisisi adalah hipotesis. Bab 2 dan 10 mengatur atribusi, Bab 6 dan 8 mengatur akuisisi hingga aktivasi, Bab 11 dan 13 mengatur peluncuran, Appendix C dan D memuat uji serta sales playbook.

## Appendix F: Benchmark Dashboard NoLimit

Review menggunakan dashboard pengembangan melalui browser T3 Code. Halaman **Overview**, **Conversation** pada menu **Social Media**, **Manage Objects**, **Advanced Search**, dan dialog awal **Comparison** dapat ditinjau. Workspace menampilkan status plan kedaluwarsa dan panel analitik tanpa data. Observasi ini mencakup kontrol dan label yang terlihat. Isi hasil dengan data, perilaku report, dan output AI belum dapat diverifikasi.

| Observasi di NoLimit | Penyesuaian untuk NEXORA | Tahap |
|---|---|---|
| Manage Objects membedakan Social Profile, Keyword, dan Hashtag serta menyediakan pilihan sumber. | Tampilkan cakupan monitoring per produk. Pisahkan pemilihan cakupan tampilan dari perubahan rule dan kuota. Store Connection tetap menjadi objek commerce tersendiri. | MVP |
| Overview menampilkan pencarian keyword atau brand, Include dan Exclude, tren percakapan, serta distribusi per media. Conversation menyediakan filter konten, sentimen, dan tipe mention. | Gunakan Conversation Explorer pada Product Detail. Pengguna dapat membuka daftar bukti dari kartu tema atau chart, lalu menyaring daftar tanpa mengubah angka asal. | MVP |
| Overview dan Conversation menampilkan angka ringkasan, indikator perubahan, serta label periode. | Tambahkan aturan delta dengan periode yang sebanding. Saat basis nol atau pembanding kosong, tampilkan nilai dan status cakupan yang tepat. | MVP |
| Dialog Comparison menawarkan sumber Object, Group, atau Label. | Gunakan Own Product dan Competitor Product sebagai unit pembanding. Bukti dibandingkan pada cakupan yang sama, dengan volume penjualan menjadi konteks produk sendiri. | MVP |
| Conversation menampilkan AI Summary, Word Cloud, dan opsi report. | Hubungkan insight ke klaim, tindakan, dan indikator review. Uji kebutuhan report ringkas per produk setelah pola review mingguan terlihat. | Insight pada MVP, report pada pilot |

Halaman yang ditinjau: [Overview](https://dev.dashboard.nolimit.id/overview), [Conversation](https://dev.dashboard.nolimit.id/social_media/conversation), [Comparison](https://dev.dashboard.nolimit.id/social_media/comparison).


**Pembanding tambahan.** Audit Revuze mendasari pemilihan konteks katalog, pustaka analisis dan pertanyaan lanjutan. Untuk NEXORA, tampilkan volume topik dan keluhan berdampingan serta ganti parameter teks dengan kontrol yang dapat divalidasi.

## Appendix G: Rujukan Audit dan Keputusan v1.8

Revisi ini menggunakan Audit dan Rencana Perbaikan PRD NEXORA untuk memperluas detail Social Stream, volume, rating, dan review. Product Detail menyatukan konteks produk. Daftar Evidence mengikuti hak akses dan cakupan tiap sumber. Fitur pilot seperti alert otomatis, review tindak lanjut, histori promo, saved view, dan profil aktual menunggu validasi penggunaan serta akses sumber.

**Rujukan v2.1.** Pengamatan langsung Vee mencakup satu template dan demo kategori. [CI Hub](https://www.revuze.it/ci-hub/), [Product Hub](https://www.revuze.it/product-hub/), [Social Hub](https://www.revuze.it/social-hub/), [eComm Hub](https://www.revuze.it/ecomm-hub/) dan [AI Agents](https://www.revuze.it/revuze-ai/agentic-ai/) adalah deskripsi vendor. Keunggulan bahasa Indonesia, nilai dua toko dan kemauan membayar merupakan hipotesis pilot NEXORA.
