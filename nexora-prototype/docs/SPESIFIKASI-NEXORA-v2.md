# NEXORA · Kriteria penerimaan MVP komersial v2.4

Pendamping [PRD utama](PRD-NEXORA.md). Gunakan PRD utama dan [arsitektur NEXORA](architecture.md) sebagai acuan teknis. Pertahankan matriks akses §3, filter dan deduplikasi §9, isolasi workspace §10, serta kasus regresi Appendix A–C. Jika terjadi perbedaan, PRD utama v2.4 berlaku. Data simulasi hanya untuk pengujian. Status fitur, batas demo, tahapan pilot, dan kuota ilustratif versi lama tidak menjadi batas rilis komersial.

## 1. Kontrak data dan alur kerja

Setiap rekaman membawa workspace, sumber, ID asal, waktu kejadian, waktu impor, versi data, dan status izin. Simpan Analysis Scope, Data Coverage dan versi pemetaan saat analisis dijalankan agar angka lama tetap bisa dijelaskan. Semua halaman menggunakan filter dan indeks bukti yang sama.

| Objek | Data minimum dan aturan |
|---|---|
| Sumber | Pemilik akses, metode impor, kolom tersedia, izin komersial, batas penggunaan, histori, retensi, pembaruan terakhir dan kegagalan. Verifikasi akses ulasan, transaksi dan komentar secara terpisah. |
| Produk | Produk induk, varian, toko, listing, SKU, atribut, status pemetaan, riwayat koreksi. SKU yang belum pasti masuk antrean pemeriksaan. Ketersediaan listing tidak membuktikan stok. |
| Tren | Topik, kategori, sumber, wilayah jika tersedia, dua periode setara, jumlah unik, pembagi, pangsa, jumlah utas dan kontribusi utas terbesar jika tersedia. |
| Peluang | Kebutuhan, segmen, produk terkait atau status tanpa pasangan, bukti pro dan kontra, cakupan, prioritas, alasan, tindakan yang disarankan dan versi analisis. |
| Percakapan | Kutipan sesuai izin, tautan atau ID bukti, waktu, utas, jenis Buying Intent, alasan, kandidat SKU, petugas dan status. Catat koreksi manusia tanpa mengubah teks asli. |
| Keputusan | Peluang, tindakan, penanggung jawab, Review Date, indikator, pembilang, pembagi jika relevan, Baseline Period, sumber, hasil dan catatan perubahan cakupan. |

**Peluang** bergerak dari baru ke diperiksa, lalu dipantau, ditolak dengan alasan, atau diuji. Uji memerlukan pemilik dan tanggal evaluasi. Saat evaluasi, pilih lanjutkan, ubah, atau hentikan. Simpan riwayat bila dibuka ulang.

**Percakapan** bergerak dari baru ke ditugaskan, dijawab, lalu selesai. Pengguna dapat menandai tidak relevan atau mengalihkan masalah pesanan ke layanan pelanggan. Buka utas asli untuk menjawab. Jika status dari platform tidak tersedia, admin mencatat respons secara manual dan sistem menandai asal catatan.

## 2. Aturan keputusan

- Hitung pangsa topik dari percakapan unik yang relevan dalam kategori dan kanal yang sama. Saat pembagi nol, tampilkan **Insufficient Data**. Jika periode awal nol, tampilkan jumlah baru tanpa persentase pertumbuhan relatif.
- Bandingkan periode dengan durasi, cakupan kanal, zona waktu dan definisi sama. Tampilkan perbedaan saat sumber hilang. Jangan mencampur jumlah komentar, ulasan dan unit terjual menjadi satu pembagi.
- Tampilkan dua daftar terpisah untuk peluang yang siap diuji dan topik yang perlu dipantau. Untuk prioritas awal, dahulukan kebutuhan dengan bukti independen lintas sumber, kemudian kecocokan SKU terkonfirmasi, lalu upaya uji terendah menurut tim. Jika setara, tampilkan bukti terbaru lebih dulu. Simpan alasan bila pengguna mengubah urutan.
- Jika kenaikan hilang setelah utas terbesar dikeluarkan, tandai “Terkonsentrasi pada satu utas”. Minta pemeriksaan tambahan sebelum merekomendasikan investasi. Satu pertanyaan eksplisit masih dapat masuk antrean respons.
- AI menampilkan observasi, dugaan, dan usulan uji secara terpisah. Angka berasal dari perhitungan yang bisa dibuka. Jika bukti tidak cukup atau tautan tak lagi diizinkan, sembunyikan klaim yang tidak dapat diperiksa. Tampilkan data yang masih tersedia saat layanan AI gagal.
- Pencarian bahasa sehari-hari memperlihatkan interpretasi filter yang bisa disunting. Urutkan pertanyaan terbuka berdasarkan kejelasan permintaan, kecocokan produk dan kebaruan. Tidak ada skor probabilitas membeli tanpa validasi.
- Segmen audiens menyebut kebutuhan yang diungkapkan. Hitung transaksi berulang hanya dalam ruang identitas pelanggan yang sah. Hindari penyimpulan atribut sensitif dan penyatuan identitas antarsumber tanpa dasar yang sah.

## 3. Uji penerimaan lintas modul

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

## 4. Pengukuran dan kesiapan rilis

1. Rekam waktu penerimaan data, pemetaan selesai, bukti dibuka, keputusan disimpan, tindakan dimulai, evaluasi selesai, respons terkonfirmasi dan perpanjangan dibayar. Gunakan ID objek tanpa menyalin teks pribadi ke log.
2. Untuk waktu keputusan, gunakan kasus sebanding dengan cara lama. Hitung waktu impor dan koreksi. Laporkan jam bantuan penyedia terpisah. Untuk respons, hitung median per akun dari waktu pertanyaan masuk sampai jawaban manusia pertama, lalu median perubahan persentase antar akun yang memiliki baseline positif. Hitung proporsi tak terjawab setelah 24 jam memakai semua pertanyaan relevan yang sudah berumur 24 jam. Jika proporsi ini memburuk, jangan nyatakan target respons tercapai.
3. Tampilkan jumlah akun yang memenuhi syarat, yang tidak terukur dan alasannya. Jika tidak ada akun terukur, tandai hasil belum tersedia. Untuk perpanjangan, hitung setiap brand sekali dan hanya setelah pembayaran diterima.
4. Sebelum aktivasi, verifikasi izin dan dua siklus impor nyata per sumber yang dijanjikan. Uji isolasi pelanggan, pencabutan akses, pemulihan cadangan dan kegagalan impor. Sumber yang gagal tidak ditawarkan. Bila dua toko tidak dapat dibandingkan, pengujian manfaat lintas toko belum lulus.
5. Audit relevansi 20 hasil teratas per kueri dan sampel komentar yang terlewat. Bandingkan dengan pencarian keyword pada data sama. Periksa salah SKU, salah tema, negasi dan slang. Setiap angka rekomendasi harus cocok dengan bukti yang diizinkan.
6. Tinjau pendapatan bersih bulanan per workspace dikurangi biaya sumber, AI, infrastruktur dan dukungan rutin. Laporkan biaya onboarding terpisah. Putuskan perluasan berdasarkan penggunaan berulang, pembayaran dan kontribusi aktual.

## 5. Regresi parfum dan persyaratan v2.1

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
| Ulangi pengiriman, lalu buat sumber kedaluwarsa | AI-14 | Satu peringatan per kejadian. Data lama hanya memberi status sinkronisasi. |
| Kirim ulang satu run gagal lalu sukses | BIL-07 | Satu debit paling banyak. Jika kuota habis, blokir run baru dan pertahankan bukti yang masih berizin. |
| Buka kembali tindakan pada sesi kedua dan hilangkan ID listing | AI-06, AI-10 | Baseline tetap tersimpan. Sistem menahan evaluasi per listing. |

Jalankan kasus Must Have sebelum aktivasi sumber terkait. Catat kasus bersyarat yang tidak bisa diuji beserta penyebabnya. Cocokkan angka dashboard, bukti, laporan dan respons AI untuk run yang sama.

## 6. Pengukuran respons, pelaksanaan dan perpanjangan

Gunakan definisi di Bab 2.4 PRD v2.4. Konfirmasi izin petugas, pisahkan waktu jawaban dari waktu pencatatan, dan cocokkan evaluasi dengan ID tindakan yang terlaksana. Gunakan kelompok enam brand yang ditetapkan pada awal pilot.

| Kasus uji v2.4 | Requirement | Hasil yang diharapkan |
|---|---|---|
| Admin membuka tugas A dan mencoba membuka B melalui ID langsung atau mengekspor transaksi | CAT-12 | A dapat ditangani. B, edit katalog dan ekspor ditolak. Setelah pencabutan, tugas A dapat dialihkan pengelola. |
| Pertanyaan 09.00, jawaban 09.12, catat 09.40 | DISC-04 | Waktu respons 12 menit. Klik dan bot diabaikan. Retry tidak menggandakan kejadian. Waktu kosong tidak dianggap terverifikasi. Jawaban setelah 24 jam tetap terlambat. |
| Rencana Senin, pelaksanaan Kamis, lalu koreksi waktu | AI-15, AI-10 | Evaluasi memakai waktu efektif. Viewer tanpa izin ditolak. Hari parsial dikeluarkan. Koreksi menandai hasil lama. Batal tidak menambah tindakan terlaksana. |
| Tiga brand memperpanjang, dua dari ketiganya menjalankan tindakan dan hanya satu meninjau tindakan yang sama | BIL-08 | Hasil gabungan satu brand. Tagihan, pembayaran awal dan referensi berulang tidak menambah hitungan. |
| Riset tanpa toko, impor parsial, pasangan bundel, lalu katalog lengkap tanpa pasangan | OPP-01 | Tampilkan status dan batas klaim yang sesuai. Uji minat hanya ditawarkan pada kasus terakhir. |
| Ganti nama produk lalu buka run lama | CAT-13 | ID dan relasi tetap. Run lama membuka versi asal. |
| Jeda jadwal dan coba kirim hasil run yang dibatalkan | AI-14, AI-16, AI-17 | Jadwal berhenti membuat run. Pembatalan sebelum publikasi mencegah kiriman. Riwayat berizin tetap dapat dibuka. |

## 7. Internal Metrics Dashboard

Acuan PRD §2.4, §9.2, §10.4 dan §11.6. Uji menggunakan data simulasi terisolasi dan periksa bahwa seluruh fixture dikecualikan dari angka produksi.

| Uji Metrics Dashboard | Hasil yang diharapkan |
|---|---|
| Enam brand pilot. A menjalankan dua tindakan, B satu, C hanya menyimpan rencana. Tambahkan akun simulasi dan event A duplikat. | North Star 2/6. |
| Hanya A mengevaluasi tindakan yang sama. A dan C membayar perpanjangan. | Pelaksanaan 2/6, review 1/6, renewal 2/6 dan hasil gabungan 1/6. |
| B baru siap hari ke-8 dan melaksanakan tindakan hari ke-24. | B masuk North Star dan ditandai di luar funnel tepat waktu. |
| Waktu efektif B dikoreksi ke hari ke-29. | North Star 28 hari pertama menjadi 1/6. Riwayat perhitungan tersimpan. |
| Satu tahap tidak memiliki peserta atau periode observasi belum selesai. | Pembagi nol menghasilkan Unavailable. Cohort belum matang diberi label sementara. |

## 8. Acquisition Funnel dan Launch Readiness

Gunakan aturan atribusi §10.4 dan target §2.3. Uji tanggal aktivasi sebelum menilai cohort §13.

| Kasus uji GTM | Hasil yang diharapkan |
|---|---|
| Brand dikenalkan mitra lalu hadir dari komunitas dan menjadwalkan ulang | Satu brand dan satu booking. Mitra mendapat first-touch, komunitas tercatat sebagai assisted channel. |
| Akses aktif hari ke-19, pembayaran awal diverifikasi hari ke-21 dan event dikirim ulang | Satu aktivasi hari ke-21. Pembayaran awal tidak menambah renewal. |
| Ada 60 undangan, 24 booking, 18 hadir, 12 qualified, 8 penawaran yang lolos dan 6 aktivasi | Konversi ujung ke ujung 10%. Funnel input mulai dari 6 brand. |
| Empat brand menyetujui keputusan dan tiga melaksanakan tepat waktu | Execution Rate 75%, di bawah ambang 80%. Hitung North Star secara independen. |
| Peserta terakhir aktif hari GTM ke-40 | Pada hari ke-90 cohort belum matang. H56 peserta itu jatuh pada hari ke-95. |
