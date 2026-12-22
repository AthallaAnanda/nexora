# Validasi akses sumber

Hasil pemeriksaan dokumentasi publik. Status akses NEXORA untuk ketujuh kanal masih menunggu verifikasi dengan akun atau kontrak penyedia. Sinkronisasi aktual memerlukan aplikasi, izin akun yang sesuai, dan sampel yang dapat direkonsiliasi.

| Kanal | Jalur yang diperiksa | Bukti yang masih dibutuhkan |
|---|---|---|
| Shopee | [Shopee Open Platform](https://open.shopee.com/documents) | Izin partner dan toko Indonesia, contoh listing, pesanan, penjualan per SKU dan review. |
| TikTok Shop | [Partner Center onboarding](https://partner.tiktokshop.com/docv2/page/6789f73f18828103147a8ca1), [Development Shops](https://partner.tiktokshop.com/docv2/page/64f199a2dc7f3e028d383538) | Izin seller Indonesia, katalog dan transaksi, akses review, serta relasi produk dengan konten. |
| Tokopedia | [Ketentuan seller Indonesia terintegrasi](https://seller-id.tiktok.com/university/article/agreement?identity=1&knowledge_id=10001020) | Konfirmasi integrasi yang memberi akses ke order dan listing Tokopedia, identitas kanal yang dapat dibedakan, serta review. |
| TikTok | [Research API FAQ](https://developers.tiktok.com/docs/en/research-api-faq/) | Research API bukan jalur komersial. Validasi penyedia berlisensi untuk pencarian pasar, komentar dan balasan, histori, dan penyimpanan kutipan. |
| Instagram | [Dokumentasi API Meta](https://www.postman.com/meta/instagram/documentation/6yqw8pt/instagram-api?entity=request-23987686-d785a76f-5a0d-4766-ba59-8b587770422c) | Akun profesional, izin aplikasi dan komentar, cakupan hashtag, pemantauan kompetitor, serta celah pencarian pasar. |
| X | [Post Search](https://docs.x.com/x-api/posts/search/introduction) | Paket yang mencakup histori dan volume yang dibutuhkan, sampel percakapan, serta hak menyimpan dan menampilkan data. |
| YouTube | [YouTube Data API](https://developers.google.com/youtube/v3/docs) | Kuota pencarian dan komentar, pagination balasan, histori, serta ketentuan penyimpanan dan penayangan. |

Untuk setiap jalur, rekam akun dan scope, field tersedia, parsial, atau kosong, histori, rate limit, pagination, biaya, retensi, hak komersial, bukti cabut akses, dan hasil dua siklus sinkronisasi. Verifikasi akses review terpisah dari akses katalog dan transaksi. Catat alternatif API berlisensi untuk setiap kekurangan fitur wajib. Kriteria aktivasi mengikuti [master plan](plan.md).

Fondasi sinkronisasi sudah diuji dengan feed lokal. Pengujian tersebut mencakup dua siklus checkpoint, respons tumpang tindih, batas laju, token ditolak, dan pencabutan izin saat permintaan berjalan. Status akses tujuh kanal tetap mengikuti bukti pada tabel di atas. Lihat [kontrak feed](../backend/README.md#sinkronisasi-api-sumber).


Profil retur Shopee memakai [Get Return List](https://open.shopee.com/documents/v2/v2.returns.get_return_list?module=102&type=1). Profil TikTok Shop dan Tokopedia memakai [Search Returns](https://partner.tiktokshop.com/docv2/page/search-returns-202610) serta [Get Order Detail](https://ttspa.docs.isaackogan.com/openapi/reference/operations/getorderdetail/) untuk memastikan kanal pesanan. Pada akun Indonesia, uji akses dengan data pending, dibatalkan, refund selesai, refund sebagian, dan retur fisik. Rekonsiliasi ID pesanan dan SKU, status akhir, waktu, nilai, serta mata uang dengan Seller Center sebelum memakai data untuk agregat neto.

Shopee juga dapat membaca bukti logistik balik untuk retur normal dengan validasi seller. Uji akun Indonesia perlu mencakup paket yang mencapai seller, paket yang berhenti di gudang, dan kasus yang status logistiknya berubah setelah kasus refund selesai. Jumlah per SKU memerlukan bukti penerimaan item dan cakupan sinkronisasi yang telah direkonsiliasi. [Status logistik balik Shopee](https://partner.quantri360.com/docs/shopee/get-api-v2-returns-get-reverse-tracking-info) · [Alur retur TikTok Shop](https://partner.tiktokshop.com/docv2/page/650b2001bace3e02b76db38a)


## Ulasan TikTok Shop dan Tokopedia

Partner Center mencantumkan kategori aplikasi Customer Reviews dan mengarahkan partner untuk mengonfirmasi scope pada **App & Service → Manage → Manage API**. Kontrak publik yang diperiksa belum mengonfirmasi endpoint seller dan field ulasan yang tersedia untuk toko Indonesia. Research Tools membatasi akses komersial. Panduan ekspor Product Ratings yang ditemukan berlaku untuk wilayah AS. Ketersediaan ekspor dan izin pemrosesan oleh NEXORA untuk toko Indonesia perlu dikonfirmasi melalui akun seller dan ketentuan sumber. [Panduan kategori Partner Center](https://partner.tiktokshop.com/docv2/page/hulvi36o) · [FAQ TikTok Research Tools](https://developers.tiktok.com/docs/en/research-api-faq/) · [Panduan Product Ratings AS](https://seller-us.tiktok.com/university/essay?knowledge_id=6599730126833451)

Adapter feed ulasan dapat diuji secara lokal. Untuk produksi, sumber harus menyediakan ID ulasan, ID listing, kanal asal ulasan, waktu publikasi, status visibilitas, dan revisi. Verifikasi rating, teks, varian, atribut reviewer yang diizinkan, media, serta balasan seller sesuai cakupan PRD. Rekonsiliasi listing lintas kanal dengan Seller Center, termasuk apakah ulasan ditampilkan secara agregat, berasal dari kanal tertentu, atau hilang setelah moderasi. [Kontrak feed ulasan](../backend/README.md#feed-ulasan-marketplace)


## Katalog TikTok Shop dan Tokopedia

Adapter Search Products menyimpan ID produk Partner Center, judul, status pada kanal yang dipilih, dan SKU yang tersedia. Pada akun seller Indonesia, cocokkan dua siklus dengan produk TikTok Shop saja, Tokopedia saja, produk dua kanal, perubahan status, dan kanal yang dilepas. Periksa SKU, kelengkapan histori, serta apakah perubahan status kanal selalu memperbarui timestamp produk. Untuk menghubungkan ulasan, verifikasi pemetaan antara ID listing Tokopedia dan ID produk Partner Center. Periksa harga, stok per kanal, dan deskripsi detail sebagai cakupan terpisah. [Search Products](https://partner.tiktokshop.com/docv2/page/search-products) · [Panduan integrasi Indonesia dan pemetaan produk](https://kgcang.com/library/doc/sources%2Ftiktok_shop%2Fprofile.tiktok.docs_api%2Fchangelog%2Fother%2Fid-market-tokopedia-shop-open-api-integration-one-pager)


## Katalog Shopee

Adapter katalog membaca daftar listing, detail produk, dan detail model melalui Open Platform. Dengan akun seller Indonesia, cocokkan dua siklus untuk produk tunggal, produk bervarian, perubahan deskripsi, item tersembunyi, dan item terhapus. Bandingkan mata uang, harga terkini, serta stok tersedia per model dengan Seller Center. Periksa perubahan harga dan stok tanpa perubahan atribut produk untuk menentukan cakupan update inkremental dan kebutuhan webhook atau pengambilan ulang terjadwal. [Konfigurasi dan cakupan katalog Shopee](../backend/README.md#katalog-shopee)

## Referensi pelanggan untuk segmen pembelian

Adapter lokal menerima feed berizin yang memasangkan pesanan native dengan referensi pelanggan pseudonim dalam satu toko. Aktivasi aktual memerlukan kontrak sumber, pemetaan ke akun seller yang benar, serta contoh pelanggan dengan beberapa pesanan dan pasangan yang ditarik kembali. Cocokkan cakupan pesanan dengan sumber sebelum menggunakan angka pembelian ulang. [Kontrak feed transaksi](../backend/README.md#segmen-pembelian-ulang)

## Bukti kelulusan Tahap 4

Workspace uji lokal memakai profil yang terhubung ke fixture loopback. Hasilnya membuktikan alur worker dan UI pada data simulasi. Siklus aktual tercatat setelah hasil dari API berizin dibandingkan dengan data sumber yang sama, termasuk jumlah rekaman, ID, status, rentang, dan field yang kosong atau disamarkan.

| Kanal | Siklus API aktual yang sudah direkonsiliasi | Cakupan yang perlu diverifikasi |
|---|---:|---|
| Shopee | 0/2 | Katalog, listing, SKU, stok dan harga, pesanan, pembatalan, retur, refund, serta ulasan pada toko Indonesia. Periksa perubahan stok atau harga tanpa perubahan listing. |
| TikTok Shop | 0/2 | Listing, penjualan, retur, ulasan, serta relasi produk dengan konten yang tersedia untuk seller. |
| Tokopedia | 0/2 | Listing dan transaksi dalam kanal Tokopedia, pemetaan ID listing, serta ulasan seller yang sah. |
| TikTok | 0/2 | Akun dan video berizin, cakupan komentar dan balasan, pencarian pasar, histori, kreator, metrik, serta kompetitor dari API resmi atau provider berlisensi. |
| Instagram | 0/2 | Akun profesional, media, komentar, balasan, hashtag Recent Media, dan cakupan kompetitor yang diizinkan. |
| X | 0/2 | Keyword, akun, percakapan, relasi balasan, dan metrik dalam paket akses yang disetujui. |
| YouTube | 0/2 | Pencarian, channel, video dan statistik, komentar dan balasan, kuota, serta aturan penyimpanan atau penyegaran data untuk penggunaan aktual. |

Untuk setiap kanal, rekam profil, aplikasi atau kontrak sumber yang memberi izin, cakupan field, serta waktu dan hasil dua siklus. Siklus pertama mencatat data awal dan cakupan histori. Siklus kedua memeriksa pembaruan inkremental, overlap, deduplikasi, dan perubahan atau penghapusan yang bisa direkonsiliasi. Uji hak baca setelah pencabutan akses. Bila API langsung tidak memenuhi cakupan wajib, verifikasi API provider berlisensi dengan field setara sebelum menandai kanal lulus.
