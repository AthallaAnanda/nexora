# NEXORA · Referensi Design System & Mapping Screen (Mobbin)

Dokumen ini memetakan referensi design system dan pola antarmuka web B2B SaaS dari Mobbin ke seluruh halaman NEXORA berdasarkan [hierarki halaman v2.4](NEXORA-PAGE-HIERARCHY.md), [PRD v2.4](PRD-NEXORA.md), dan [arsitektur](architecture.md). Semua catatan visual diambil dari pratinjau layar yang sudah diperiksa langsung.

**Keputusan terkunci saat ini:**
- **Arah visual (Struktur & Komponen)**: **Opsi A** (hybrid **Searchable + Customer.io** dipadu garis hairline **Stripe** dan meter kuota/AI thread **Braintrust**).
- **Koleksi Mobbin**: [NEXORA · referensi](https://mobbin.com/collections/f4969c4b-f46b-4c15-85f1-b9f3a2541bdd/mobile/screens?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp) (koleksi privat, hanya dapat dibuka oleh Anda dan rekan satu tim; 32 dari 33 layar tersimpan).
- **Color system**: **Terkunci: Crisp Cool Neutral (ala Stripe & Braintrust, tanpa aksen royal indigo/cobalt)**. Spesifikasi token lengkap, kontras terukur, tipografi, palet Apache ECharts netral/desaturated, dan starter CSS tersedia di [DESIGN.md](DESIGN.md).

---

## 1. Kandidat Referensi Design System (4 Produk Web B2B SaaS)

### 1.1 Searchable
- Contoh layar:
  - [Searchable (AEO Insights Overview)](https://mobbin.com/screens/5d40e6f3-a645-48e6-a650-c4de0f194ba4?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)
  - [Searchable (Funnel, Heatmap & Responses Table)](https://mobbin.com/screens/ae6b23e0-9917-4bde-8f06-a1ee36240d00?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)
  - [Searchable (Sentiment Evidence Drawer)](https://mobbin.com/screens/eeff9b60-42a9-423b-8538-9a4f206e4e3e?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)
  - [Searchable (Topic Detail Drawer)](https://mobbin.com/screens/4a7a0b88-05a8-4ce6-97eb-cdcc1e59a1eb?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)
  - [Searchable (Reports Grid)](https://mobbin.com/screens/609e6e12-be82-464d-a5cf-fa192fe0c61d?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)
- Karakter visual teramati:
  - Latar putih dengan batas garis tipis abu-abu netral antar kartu dan sidebar kiri abu-abu sangat terang.
  - Sidebar kiri terkelompok (`Analytics`, `Prompts`, `Actions`, `On Page`) dengan badge jumlah pada menu (`Opportunities 33`), indikator progres setup, switcher workspace di atas, dan segmented control `Dashboard | Agent`.
  - Baris tab horizontal di atas area konten, diikuti baris filter global (`Last 7 days`, `Daily`, `Branded & Unbranded`, `All Models`, `All Topics`, `Locations`) dan tombol `Export` hitam solid di kanan atas.
  - Angka metrik menggunakan ukuran besar tebal dengan delta persen merah/hijau di sebelahnya. Tabel memakai ikon merek bulat, angka rata kanan, badge status (`Needs work`, `Competitive`, `Leading`), dan baris muted untuk data tidak tersedia (`Response content unavailable`).
  - Panel slide-over bukti memakai cincin skor sentimen, denominator tertulis jelas (`54 responses across 28 prompts`), batang distribusi sentimen bertumpuk, legenda cara membaca sorotan warna, dan teks kutipan dengan span hijau/merah.
- Kecocokan untuk NEXORA: Sangat kuat untuk struktur analitik lintas kanal, halaman **Opportunities**, **Market Trends**, **Competitors**, **Customer Voice**, dan **Evidence Drawer**.
- Yang perlu disesuaikan: Kurangi variasi warna heatmap pelangi default ke palet semantik terbatas agar sesuai ECharts dan kontras WCAG. Ganti tombol floating kanan bawah dengan panel kontekstual yang terikat filter aktif.

### 1.2 Customer.io
- Contoh layar:
  - [Customer.io (Analysis Chart & Table Toggle)](https://mobbin.com/screens/5b39d859-dff3-4fae-a110-08d20b7e9622?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)
- Karakter visual teramati:
  - Sidebar kiri panjang dengan grup label tipis (`Review`, `Send messages`, `Manage audience`, `Create content`, `Configure data`) yang menampung belasan tujuan navigasi tanpa terlihat penuh.
  - Banner peringatan kuning tipis di paling atas untuk status verifikasi akun.
  - Panel filter berlapis di atas grafik: checkbox sumber data, dropdown `Tags`, input `Name contains`, `Date range`, dropdown `Channels`, serta checkbox pengecualian (`Exclude archived`).
  - Segmented toggle eksplisit `Table | Chart` dan `Count | Percentage`, tombol `Metric definitions` berikon tanda tanya, grafik multi-garis dengan tooltip tabular, dan legenda checkbox di kanan.
- Kecocokan untuk NEXORA: Paling relevan untuk navigasi 15 menu sidebar, toggle tabel sebagai alternatif grafik (kewajiban aksesibilitas PRD), pemisahan tampilan jumlah dan proporsi (`TREND-01`), dan banner status sinkronisasi atau verifikasi billing.
- Yang perlu disesuaikan: Padatkan tinggi panel filter default menjadi satu baris kontrol utama + popover filter lanjutan agar grafik tetap terlihat tanpa scroll di layar laptop.

### 1.3 Stripe
- Contoh layar:
  - [Stripe (Billing Benchmarks Grid)](https://mobbin.com/screens/0fe51e19-0041-4562-a91c-3e57ca0afacf?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)
- Karakter visual teramati:
  - Sidebar putih dengan garis pemisah kanan tipis, submenu yang dapat dibuka/tutup (`Connect`, `Payments`, `Billing`, `Reporting`, `Apps`), dan teks tautan aktif biru solid.
  - Area konten tanpa kartu tebal: grafik ditaruh dalam grid 2x2 yang dipisahkan garis hairline abu-abu tipis.
  - Setiap grafik menampilkan angka utama, nilai pembanding (`0% median`), label info kecil, pil persentil hijau muda, dan pita area abu-abu muda sebagai rentang referensi.
- Kecocokan untuk NEXORA: Cocok untuk gaya tipografi padat, navigasi bertingkat, dan visualisasi perbandingan dua periode atau benchmark terhadap kompetitor di **Overview**, **Products Benchmark**, dan **Internal Dashboard**.
- Yang perlu disesuaikan: Warna garis oranye dan hijau terang di Stripe terlalu kontras bila ditumpuk di banyak seri; batasi satu warna aksen utama ditambah skala abu-abu dan warna semantik positif/negatif.

### 1.4 Braintrust
- Contoh layar:
  - [Braintrust (Billing & Usage Analytics)](https://mobbin.com/screens/dbdfbea8-9952-418a-ba6a-ce0c09e19d0c?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)
  - [Braintrust (AI Analysis Thread)](https://mobbin.com/screens/76c1da8d-57e2-4fe8-8fee-18486e8a78d4?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)
- Karakter visual teramati:
  - Palet sangat netral: sidebar kiri putih abu-abu dengan batas kanan tipis, aksen biru indigo terbatas pada grafik dan indikator aktif, serta kartu batas 1px dengan sudut membulat kecil.
  - Di kaki sidebar ada ringkasan penggunaan kuota paket yang ringkas (`Model credits`, `Logs`, `Scores`) dengan progress bar tipis dan tautan `Explore plans`.
  - Halaman Billing menggabungkan kartu paket saat ini, meter kuota, banner pembatasan fitur (`PRO`), dan grafik pemakaian harian dengan toggle `Daily | Cumulative` serta tombol `CSV`.
  - Layar AI (`Loop`) menampilkan context chip di atas prompt, langkah pemakaian alat (`Used 5 tools`), tautan langsung ke trace/bukti, dan composer di bawah dengan dukungan `@ for context`.
- Kecocokan untuk NEXORA: Cocok sebagai acuan komponen teknis untuk **Settings -> Billing** (kuota analisis, batas retensi), **Ask AI** yang selalu terikat konteks workspace/run ID, dan tabel/log padat berbasis TanStack Table.
- Yang perlu disesuaikan: Tone warna sangat teknis untuk developer; tambahkan kejelasan label bahasa bisnis untuk persona Brand Owner dan Sales Admin.

### Rekomendasi Arah Design System Awal untuk NEXORA

Untuk implementasi React + TypeScript + TanStack Table + Apache ECharts, kombinasi dua referensi berikut paling langsung menjawab kebutuhan PRD v2.4:

1. **Basis shell, tabel, dan pola bukti: Searchable + Customer.io.**
   - Sidebar terkelompok yang menampung 15 menu dari `NEXORA-PAGE-HIERARCHY.md` (meniru keterbacaan grup Customer.io dan kepadatan kompak Searchable).
   - Toggle wajib `Table | Chart` dan `Count | Percentage` ala Customer.io di setiap grafik utama.
   - Panel slide-over bukti (**Evidence Drawer**) dan highlight sentimen kutipan ala Searchable.
2. **Aksen kuota, benchmark, dan AI thread: Stripe + Braintrust.**
   - Garis hairline abu-abu, angka tabular (`font-variant-numeric: tabular-nums`), dan pita pembanding median ala Stripe.
   - Kartu kuota, state `CSV` export, dan context tagging `@` untuk **Ask AI** ala Braintrust.

---

### 1.5 Referensi Color System dari Mobbin untuk NEXORA

NEXORA menampilkan warna semantik hampir di setiap layar: hijau untuk sentimen positif dan status terhubung/lunas, abu-abu untuk netral dan data tidak tersedia, amber untuk peringatan (`Pending`, pasangan SKU ambigu, konsentrasi satu utas, label `Simulated`), serta merah untuk sentimen negatif dan gap. Karena itu, warna aksen brand perlu dipisahkan dari hijau, amber, dan merah (selisih hue yang jelas atau memakai aksen akromatik) agar angka sentimen tidak tertukar dengan tombol atau seri grafik utama.

Berdasarkan layar web B2B yang sudah diperiksa di Mobbin, berikut tiga arah color system yang cocok untuk NEXORA:

#### Arah Warna 1: Carbon Ink + Indigo Data Accent
- Contoh layar:
  - [Midday (Revenue Monochrome)](https://mobbin.com/screens/73c5c723-5409-481c-b88d-4770186a6325?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)
  - [Searchable (AEO Insights Overview)](https://mobbin.com/screens/5d40e6f3-a645-48e6-a650-c4de0f194ba4?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)
  - [Plain (Settings Members)](https://mobbin.com/screens/432bd718-912e-4871-8e08-b850777071d5?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)
  - [Mercor (Earnings Indigo Charts)](https://mobbin.com/screens/8cebd1ce-423c-4752-a403-0e8cd26d1156?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)
- Ciri warna teramati:
  - Permukaan putih dan abu-abu sangat terang dengan batas tipis; tombol aksi utama berwarna hitam arang pekat (`Export` di Searchable, `+ Invite member` di Plain).
  - Grafik dasar memakai kontras hitam vs abu-abu muda plus garis rata-rata putus-putus (Midday), atau satu keluarga biru-indigo untuk seri utama dan lavender muda untuk seri pembanding (Mercor).
  - Warna hijau, amber, dan merah hanya muncul untuk status koneksi, sentimen, dan delta angka.
- Trade-off: Risiko salah baca warna paling kecil dan sangat serasi dengan shell **Searchable**. Identitas brand pada tombol terasa tenang namun tidak terlalu mencolok tanpa logo/ikon aksen.

#### Arah Warna 2: Deep Forest Teal / Pine + Warm Neutral
- Contoh layar:
  - [Customer.io (Analysis Chart & Table Toggle)](https://mobbin.com/screens/5b39d859-dff3-4fae-a110-08d20b7e9622?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)
  - [AirOps (Team Settings & Pending Toast)](https://mobbin.com/screens/1722c6f1-6c78-48d7-b459-3dfef04cdf12?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)
- Ciri warna teramati:
  - Permukaan putih dan off-white hangat dengan tombol utama hijau pinus / teal sangat gelap (`Export` di Customer.io, `Invite New Members` di AirOps).
  - Indikator tab aktif, checkbox terpilih, dan tautan memakai warna gelap yang sama, sementara peringatan memakai banner kuning lembut (Customer.io) atau pil `Pending` amber pucat (AirOps).
- Trade-off: Karakter visual terasa lebih hangat untuk persona Brand Owner produk beauty/personal care. Namun, karena tombol dan status positif sama-sama berada di spektrum hijau-biru, kita wajib mengunci hue teal lebih kebiruan dan gelap agar tetap terpisah jelas dari hijau sentimen positif.

#### Arah Warna 3: Royal Indigo / Cobalt + Crisp Neutral
- Contoh layar:
  - [Braintrust (Cost & Quality Dashboard)](https://mobbin.com/screens/976aa1bc-a6ed-47aa-aa04-0f225605dce6?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)
  - [Stripe (Billing Benchmarks Grid)](https://mobbin.com/screens/0fe51e19-0041-4562-a91c-3e57ca0afacf?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)
  - [Plausible Analytics (Period Comparison KPI Strip)](https://mobbin.com/screens/731dedd2-b39a-4269-95b8-b644cad077f2?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)
  - [Shopify (Analytics Sky-Blue Accent)](https://mobbin.com/screens/7483aa3e-31eb-470c-bbe2-477a81106422?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)
- Ciri warna teramati:
  - Aksen biru kobalt/indigo tunggal untuk tombol utama (`+ Clone dashboard` di Braintrust), tautan sidebar aktif (Stripe), outline filter aktif (Braintrust), dan seri grafik pertama (Braintrust biru + ungu muda, Plausible biru-ungu, Mercor indigo + lavender).
  - Sub-varian **Shopify** memakai header bar gelap arang di atas sidebar abu-abu terang dengan aksen biru langit untuk grafik perbandingan dua periode.
- Trade-off: Jarak hue dari hijau sentimen, amber, dan merah sangat jauh sehingga aman untuk grafik multi-seri. Memberi kesan produk analitik AI yang tegas, meskipun nuansa biru cukup umum dipakai SaaS B2B.

#### Perbandingan Singkat

| Dimensi | Arah 1: Carbon Ink + Indigo | Arah 2: Deep Teal + Warm Neutral | Arah 3: Royal Indigo / Cobalt |
|---|---|---|---|
| Tombol aksi utama | Hitam arang | Teal/pinus sangat gelap | Biru kobalt/indigo |
| Nav / tab / fokus aktif | Abu-abu gelap + border/tint indigo tipis | Teal gelap | Biru kobalt/indigo |
| Seri grafik #1 (vs periode lalu) | Indigo solid (vs abu-abu muda) | Teal gelap (vs abu-abu hangat) | Biru kobalt (vs lavender/biru pucat) |
| Risiko tabrakan sentimen hijau | Sangat rendah | Sedang (perlu jarak hue & lightness ketat) | Sangat rendah |
| Referensi utama | Midday, Searchable, Plain, Mercor | Customer.io, AirOps | Braintrust, Stripe, Plausible, Shopify |

**Rekomendasi awal**: **Arah Warna 1 (Carbon Ink + Indigo Data Accent)** karena paling sejalan dengan Opsi A (**Searchable** + **Stripe** + **Braintrust**), menjaga kontras warna sentimen tetap jelas di seluruh grafik dan Evidence Drawer, dan tetap memberi identitas visual lewat aksen indigo pada grafik serta fokus interaktif. Jika ingin warna brand lebih terasa di tombol utama sejak pandangan pertama, pilih **Arah Warna 3**.

---

## 2. Mapping Lengkap Screen NEXORA ke Referensi Mobbin

Urutan mengikuti [NEXORA-PAGE-HIERARCHY.md](NEXORA-PAGE-HIERARCHY.md). Setiap tautan mengarah ke layar Mobbin yang sudah diperiksa.

### 2.0 App Shell & Global Controls
- **Tugas utama**: Memuat 15 menu sidebar dalam 6 grup (`Summary`, `Analysis`, `Monitoring`, `Management`, `Reporting`, `Workspace`), pemilih workspace/brand, kontrol cakupan `Market Data` vs `My Business Data`, filter periode & zona waktu (`Asia/Jakarta`), status sinkronisasi per sumber, serta label `Simulated` bila memakai fixture.
- **Referensi Mobbin**:
  - [Searchable (Grouped Sidebar & Global Filter Bar)](https://mobbin.com/screens/5d40e6f3-a645-48e6-a650-c4de0f194ba4?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)
  - [Customer.io (Long Grouped Sidebar & Top Status Banner)](https://mobbin.com/screens/5b39d859-dff3-4fae-a110-08d20b7e9622?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)
  - [Canny (Workspace Switcher Popover)](https://mobbin.com/screens/85ad4765-0a53-48d3-830b-6c30efe3725b?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)
- **Pola yang diambil**: Segmented switcher di bagian atas untuk pindah mode (`Market Data | My Business Data`, menggantikan `Dashboard | Agent`), dropdown workspace di header sidebar, badge hitung pada menu antrean (`Opportunities`, `Customer Discovery`), serta banner atas penuh untuk pemberitahuan sinkronisasi/parsial.
- **Adaptasi PRD wajib**: Pertahankan workspace, brand, periode, zona waktu, data mode, produk, platform, dan toko di URL pada setiap pindah halaman. Sediakan tombol refresh saat `analysis run` baru tersedia dan label `Simulated` yang selalu terlihat pada dataset demo.

---

### 2.1 Grup Summary

| Halaman & Route | Tugas Utama | Referensi Mobbin | Pola yang Diambil | State & Adaptasi PRD Wajib |
|---|---|---|---|---|
| **Overview** `/overview` | Periksa perubahan sentimen, volume mention, unit terjual, rating, peluang prioritas, dan tugas jatuh tempo. | [Plausible Analytics (Period Comparison KPI Strip)](https://mobbin.com/screens/731dedd2-b39a-4269-95b8-b644cad077f2?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)<br>[Klaviyo (Performance Summary & Flow Table)](https://mobbin.com/screens/f6c1c1d1-fffc-49eb-a930-a48b4a5b3103?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)<br>[Canny (Overview KPI & Sources Split)](https://mobbin.com/screens/85ad4765-0a53-48d3-830b-6c30efe3725b?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp) | Strip KPI satu baris dengan perbandingan dua tanggal berdampingan (Plausible), kartu ringkasan dengan delta persen terhadap periode lalu plus tabel prioritas di bawahnya (Klaviyo), dan bar horizontal cakupan sumber `Sources` (Canny). | Setiap angka dapat diklik untuk membuka **Evidence Drawer** terikat `run_id`. Tampilkan waktu sinkronisasi per sumber, label data parsial, ukuran sampel, dan jangan campur pembagi komentar vs unit terjual. |
| **Opportunity Discovery** `/opportunities` | Periksa peluang, baca Opportunity Matrix (permintaan vs kepuasan aspek), dan pilih tindakan atau opsi pantau. | [Searchable (Funnel, Heatmap Matrix & Grouped Table)](https://mobbin.com/screens/ae6b23e0-9917-4bde-8f06-a1ee36240d00?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)<br>[Searchable (Topic Priorities & Gaps Drawer)](https://mobbin.com/screens/4a7a0b88-05a8-4ce6-97eb-cdcc1e59a1eb?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp) | Matriks distribusi berwarna dengan kontrol legenda/skema warna di atas tabel detail, serta drawer rincian yang membagi temuan menjadi `Aligned`, `Strength`, dan `Gap` beserta jumlah kutipan. | Gunakan Apache ECharts scatter/bubble untuk Opportunity Matrix dengan tabel setara di sebelahnya/tab. Kelompok **Insufficient Data** tetap bisa dibuka. Bedakan 5 status katalog (`katalog belum terhubung`, `impor parsial`, `pasangan ambigu`, `SKU cocok`, `katalog lengkap tanpa pasangan`). |
| **AI Insights** `/insights` | Buka **Analysis Library** (3 template), hasil tersimpan, dan pelacak **Decisions** (usulan, persetujuan, pelaksanaan, evaluasi). | [Braintrust (AI Thread & Context Tags)](https://mobbin.com/screens/76c1da8d-57e2-4fe8-8fee-18486e8a78d4?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)<br>[Searchable (Reports/Library Card Grid)](https://mobbin.com/screens/609e6e12-be82-464d-a5cf-fa192fe0c61d?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)<br>[Productboard (Feedback Detail w/ AI Summary)](https://mobbin.com/screens/af1236ba-580a-469a-9601-11d2c41e81a3?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp) | Grid kartu library dengan tile tambah baru `+` dan toggle grid/list (Searchable), blok `AI summary` terpisah dari metadata dan tab `History` (Productboard), serta penanda konteks run dan tautan bukti inline (Braintrust). | Pisahkan **Observation**, **Hypothesis**, dan **Suggested Test**. Tandai parameter kosong sebelum submit (`AI-12`). Tampilkan batas kuota dan tombol batal. Koreksi waktu efektif menandai evaluasi lama pada Decisions. Jika AI gagal, angka terhitung dan bukti tetap tampil. |

---

### 2.2 Grup Analysis

| Halaman & Route | Tugas Utama | Referensi Mobbin | Pola yang Diambil | State & Adaptasi PRD Wajib |
|---|---|---|---|---|
| **Market Trends** `/trends` | Telusuri perubahan topik di luar nama brand dalam kategori terpantau dan cek konsentrasi utas terbesar. | [Customer.io (Table/Chart & Count/Percentage Toggle)](https://mobbin.com/screens/5b39d859-dff3-4fae-a110-08d20b7e9622?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)<br>[Searchable (Visibility Trend & Annotation)](https://mobbin.com/screens/5d40e6f3-a645-48e6-a650-c4de0f194ba4?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp) | Toggle `Count | Percentage` dan `Table | Chart` untuk membandingkan volume absolut vs pangsa topik (Customer.io), serta fitur anotasi titik lonjakan pada grafik garis (Searchable). | Wajib menampilkan kedua perubahan (jumlah & pangsa, `TREND-01`). Bila kenaikan hilang setelah satu utas terbesar dikeluarkan, tampilkan badge `Concentrated in 1 thread` dan opsi toggle mengecualikan video/utas dominan (`TREND-02`). |
| **Audience Insights** `/audiences` | Bandingkan kebutuhan dari percakapan dan buka tab **Customer Segments** untuk transaksi berizin. | [Dovetail (Themes Bar Chart Dashboard)](https://mobbin.com/screens/1f4303db-ec17-4a56-bd65-2b8ea7cb63ec?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)<br>[Klaviyo (Segment Metric Cards)](https://mobbin.com/screens/4b6332f1-45d2-4155-b943-51da52d5c781?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp) | Grafik batang horizontal tema teratas dengan angka langsung di ujung batang (Dovetail), serta subjudul definisi pembagi di bawah judul kartu grafik seperti `Total opens, not unique` (Klaviyo). | Satu komentar dengan dua konteks kebutuhan dihitung satu total unik (`SEG-02`). Tab `Customer Segments` untuk pembelian ulang dinonaktifkan dengan penjelasan bila data transaksi ber-ID pelanggan stabil belum tersedia (`SEG-01`). |
| **Products (By product & By store)** `/products`, `/products?view=stores` | Kelola master product, bandingkan performa lintas toko, dan buka detail produk dengan filter terbawa. | [Bonsai (Catalog Tabs & Filter Table)](https://mobbin.com/screens/08c3ebae-0202-4708-a6fe-6b3e99ee0a90?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)<br>[Klaviyo (Metric Table w/ Status & Percent Change)](https://mobbin.com/screens/f6c1c1d1-fffc-49eb-a930-a48b4a5b3103?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp) | Tab underline di bawah judul halaman (`By product | By store`, mengadaptasi `Services | Categories` di Bonsai), input pencarian + tombol `Filter`, pill kategori, dan kolom numerik rata kanan dengan badge delta (Klaviyo). | Tombol `Manage stores` menuju `/monitoring/stores`. Saat klik baris menuju `/products/{productId}`, bawa parameter toko dan periode aktif. Sediakan empty/import summary (`accepted`, `rejected`, `needs mapping`). |
| **Product Detail (6 Tab)** `/products/{productId}` | Tab `Overview`, `Stores`, `Listings`, `Feedback`, `Benchmark`, `AI Insights` untuk satu master product. | [Searchable (Tab Bar & Rankings Table)](https://mobbin.com/screens/5d40e6f3-a645-48e6-a650-c4de0f194ba4?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)<br>[Bonsai (Listings/Services Table)](https://mobbin.com/screens/08c3ebae-0202-4708-a6fe-6b3e99ee0a90?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)<br>[Stripe (Benchmark 2x2 Grid)](https://mobbin.com/screens/0fe51e19-0041-4562-a91c-3e57ca0afacf?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)<br>[Searchable (Sentiment Breakdown Drawer)](https://mobbin.com/screens/eeff9b60-42a9-423b-8538-9a4f206e4e3e?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp) | Baris tab horizontal konsisten di atas (Searchable), tabel mapping SKU/varian (Bonsai), grid pembanding median dan persentil untuk tab `Benchmark` (Stripe), serta pecahan sentimen per platform untuk tab `Feedback` (Searchable). | Di tab `Listings`, tandai ketidakcocokan ukuran/bundel (`10 ml` vs `2 x 10 ml`) dan blokir peringkat harga per ml sampai dikoreksi (`CAT-11`, `CI-08`). Tampilkan dampak koreksi dan status analisis ulang. Di layar sempit gunakan halaman detail dengan tombol `Back`. |
| **Customer Voice** `/voice` | Bandingkan tema keluhan, pujian, dan sentimen antarproduk lalu buka review atau mention terkait. | [Searchable (Sentiment Breakdown & Quote Highlights)](https://mobbin.com/screens/eeff9b60-42a9-423b-8538-9a4f206e4e3e?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)<br>[Dovetail (Themes Bar Chart)](https://mobbin.com/screens/1f4303db-ec17-4a56-bd65-2b8ea7cb63ec?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp) | Batang distribusi sentimen bertumpuk (positif/netral/negatif), split bar per platform, daftar kutipan yang dikelompokkan per topik dengan span warna alasan positif/negatif, dan tautan `View full response`. | Pisahkan alasan membeli, alasan menghindari, permintaan varian, dan keluhan mutu (`COM-12`). Komentar niat retur tidak boleh dihitung sebagai retur aktual (`COM-13`). |
| **Competitors** `/competitors` | Bandingkan persepsi publik terhadap produk sejenis pada periode dan platform yang sama. | [Searchable (Rankings Table & Share of Voice)](https://mobbin.com/screens/5d40e6f3-a645-48e6-a650-c4de0f194ba4?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)<br>[Stripe (Median Reference Charts)](https://mobbin.com/screens/0fe51e19-0041-4562-a91c-3e57ca0afacf?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp) | Tabel peringkat brand/produk dengan badge penanda milik sendiri (`You`), kolom `SOV`, `Sentiment` ikon ekspresi, dan diagram donat Share of Voice (Searchable); pita referensi pembanding pada grafik tren (Stripe). | Nonaktifkan perbandingan volume penjualan kompetitor (di luar scope MVP). Tampilkan peringatan cakupan parsial bila ukuran sampel atau varian ukuran kedua sisi tidak setara. |

---

### 2.3 Grup Monitoring & Panel Lintas Halaman

| Halaman & Route | Tugas Utama | Referensi Mobbin | Pola yang Diambil | State & Adaptasi PRD Wajib |
|---|---|---|---|---|
| **Customer Discovery** `/discovery` | Cari pertanyaan berniat beli dan kelola antrean respons admin dengan `Assignment Status`. | [Quo (3-Pane Support Inbox)](https://mobbin.com/screens/22447f0e-e9aa-4a11-9927-cb23c9c54cc2?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp) | Tata letak 3 panel: daftar antrean dengan chip status (`Open`, `Unread`, `Unresponded`, `Filter`), stream percakapan dengan catatan internal `@mention` agar admin tidak bentrok, serta panel kanan metadata kontak dan pembuatan tugas. | Gunakan label **Assignment Status**. Tampilkan hasil interpretasi pencarian bahasa alami yang bisa disunting (`SEARCH-01`). Pisahkan antrean penjualan dari kendala pesanan (`DISC-03`). Tampilkan asal waktu respons (sumber asli vs catatan manual belum terverifikasi, `DISC-04`). Batasi Sales Admin hanya pada tugas dan toko yang ditugaskan (`CAT-12`). |
| **Social Stream** `/streams/social` | Telusuri post, komentar, akun, dan metrik engagement sampai ke rekaman sumber. | [Typefully (Posts Engagement Table)](https://mobbin.com/screens/a97ad0c1-9277-48b5-81b6-3a555b53a364?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)<br>[Searchable (All Responses Table)](https://mobbin.com/screens/ae6b23e0-9917-4bde-8f06-a1ee36240d00?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp) | Toggle `All | Replies` dan kolom engagement tabular (`Impressions`, `Likes`, `Replies`, `Reposts`, `% Eng. rate`) di Typefully, serta tombol `Details` per baris dan tampilan baris muted untuk konten yang tidak tersedia di Searchable. | Tangani field parsial (komentar tanpa metrik post induk, nilai nol vs kosong, profil tidak tersedia). Status afiliasi tanpa atribut ditulis `Unknown`, bukan organik (`SL-13`). |
| **Review Stream** `/streams/reviews` | Periksa review marketplace berdasarkan produk, toko, rating, varian, dan periode. | [Productboard (Feedback Detail Modal)](https://mobbin.com/screens/af1236ba-580a-469a-9601-11d2c41e81a3?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)<br>[Shopify (Dense Filterable List)](https://mobbin.com/screens/60c99ad3-212d-4383-9a10-afe66d0facfa?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp) | Tabel padat dengan chip filter dropdown di atas baris (Shopify), dan modal/drawer detail ulasan dengan tag tema, ringkasan, riwayat/komentar, dan tautan sumber asli (Productboard). | Dukung tampilan reviewer tersamarkan, review tanpa varian, dan rating total tanpa rincian teks review. Tampilkan indikator sumber toko dan periode. |
| **Evidence Drawer / Conversation Explorer** (lintas halaman) | Tampilkan daftar bukti terikat `run_id`, denominator, dan filter asal kartu. | [Searchable (Sentiment Evidence Drawer)](https://mobbin.com/screens/eeff9b60-42a9-423b-8538-9a4f206e4e3e?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp) | Panel slide-over lebar dengan breadcrumb konteks asal, ringkasan denominator di bagian atas, kontrol pencarian dan pengurutan lokal (`By Prompt`, `Most mentions`), serta daftar bukti yang bisa diperluas. | Filter `Include`, `Exclude`, dan sentiment hanya mempersempit daftar aktif dan di-reset saat pengguna membuka kartu lain. Saat ditutup, pulihkan filter, urutan, posisi gulir, dan fokus keyboard. Bila izin dicabut, tampilkan status akses tanpa membocorkan teks sumber. |
| **Contextual Ask AI Panel** (lintas halaman) | Ajukan pertanyaan lanjutan atas hasil analisis aktif dan simpan keputusan melalui konfirmasi terpisah. | [Superhuman Docs (Right-Docked AI Side Panel)](https://mobbin.com/screens/9b2afe85-a016-4caa-8f10-ba9d3db97973?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)<br>[Braintrust (Structured AI Output & `@` Context)](https://mobbin.com/screens/76c1da8d-57e2-4fe8-8fee-18486e8a78d4?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp) | Panel kanan berdampingan (bukan modal yang menutupi tabel/grafik), kartu pertanyaan klarifikasi bertahap, tombol feedback/undo, dan chip konteks `@` pada input (Superhuman Docs & Braintrust). | Mewarisi filter halaman asal tanpa mengubah state halaman asal (`AI-13`). Menyimpan tindakan ke **Decisions** selalu melalui konfirmasi eksplisit terpisah. Tidak ada fungsi menulis ke toko. |

---

### 2.4 Grup Management

| Halaman & Route | Tugas Utama | Referensi Mobbin | Pola yang Diambil | State & Adaptasi PRD Wajib |
|---|---|---|---|---|
| **Monitored Assets** `/monitoring` & `/monitoring/stores` | Atur `Keyword`, `Hashtag`, `Social account`, dan `Stores` beserta cakupan rule dan run terakhir. | [Bonsai (Tabbed Resource Table)](https://mobbin.com/screens/08c3ebae-0202-4708-a6fe-6b3e99ee0a90?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)<br>[Unify (Connected Status Rows)](https://mobbin.com/screens/e7f3ece5-0453-47b2-8565-64e396ec44a9?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp) | Tab underline untuk 4 tipe aset (`Keywords`, `Hashtags`, `Social accounts`, `Stores`), filter + tombol tambah utama (Bonsai), serta indikator status titik hijau `Connected` dan catatan prasyarat inline per baris (Unify). | Viewer hanya dapat membaca cakupan (nonaktifkan aksi edit). Tampilkan status rule tidak valid, job sedang berjalan, dan hasil run lama yang masih berlaku. Tab `Stores` juga terhubung dari `Manage stores` di halaman **Products**. |
| **Integrations** `/integrations` | Periksa ketersediaan sumber dan izin koneksi (satu integrasi dapat menyediakan beberapa toko). | [folk (Categorized Integrations Grid)](https://mobbin.com/screens/30c05bfa-f906-45a9-96f0-290e00aa6e54?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)<br>[Unify (Row List w/ Constraint Notice)](https://mobbin.com/screens/e7f3ece5-0453-47b2-8565-64e396ec44a9?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp) | Pengelompokan kartu berdasarkan kategori kanal (`Social media`: Instagram, X, TikTok, ditambah grup `Marketplaces` untuk Shopee/TikTok Shop) dengan badge `Connected` (folk), serta catatan kendala bila konektor butuh putus-sambung ulang (Unify). | Otorisasi konektor aktual hanya untuk role `Owner`. Sediakan ringkasan pasca-impor (`accepted`, `rejected`, `needs mapping`) dan tautan langsung ke **Products -> Listings** untuk koreksi SKU. |

---

### 2.5 Grup Reporting

| Halaman & Route | Tugas Utama | Referensi Mobbin | Pola yang Diambil | State & Adaptasi PRD Wajib |
|---|---|---|---|---|
| **Reports** `/reports` | Tinjau dan unduh perbandingan toko dalam CSV, atur jadwal pemantauan, pemicu, zona waktu, dan penerima. | [Shopify (Filterable Reports Table)](https://mobbin.com/screens/60c99ad3-212d-4383-9a10-afe66d0facfa?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)<br>[Searchable (Report Cards Grid)](https://mobbin.com/screens/609e6e12-be82-464d-a5cf-fa192fe0c61d?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)<br>[Braintrust (CSV Export & Granularity Bar)](https://mobbin.com/screens/dbdfbea8-9952-418a-ba6a-ce0c09e19d0c?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp) | Tabel daftar laporan dengan filter `Created by` dan `Category`, kolom `Last viewed`, pagination (Shopify), opsi tampilan kartu dengan timestamp pembaruan terakhir (Searchable), serta tombol ekspor `CSV` jelas (Braintrust). | Tampilkan kontrol jeda/lanjutkan jadwal, riwayat pengiriman, dan status sumber terlambat (`sync status only` tanpa menyimpulkan perubahan pasar, `AI-14`). Periksa izin pembuat dan penerima sebelum mengirim atau mengunduh. |

---

### 2.6 Grup Workspace (Settings)

| Sub-halaman & Route | Tugas Utama | Referensi Mobbin | Pola yang Diambil | State & Adaptasi PRD Wajib |
|---|---|---|---|---|
| **Settings -> Workspace, Brands, Notifications** `/settings` | Kelola identitas workspace, daftar brand, zona waktu default, dan aturan notifikasi. | [Plain (Dual-Rail Settings Navigation)](https://mobbin.com/screens/432bd718-912e-4871-8e08-b850777071d5?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)<br>[Dovetail (Grouped Settings Rail)](https://mobbin.com/screens/c8289e0b-a256-4802-ac4b-c19e869ccdab?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp) | Panel navigasi settings kedua yang terkelompok (`General`, `Team management`, `Notifications`, `Billing`) dengan pencarian cepat di dalam settings (Plain & Dovetail). | Tandai workspace baru, status dataset (`Simulated` vs `Licensed`), dan akses yang dicabut. |
| **Settings -> Members** `/settings?tab=members` | Atur role `Owner`, `Editor`, `Viewer` serta izin tambahan terbatas `Sales Admin` per penugasan dan toko. | [Bonsai (Members/Roles/Permissions Tabs)](https://mobbin.com/screens/67907945-c64d-4323-92d6-dfbb6b676603?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)<br>[AirOps (Role Dropdown & Pending Invite)](https://mobbin.com/screens/1722c6f1-6c78-48d7-b459-3dfef04cdf12?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)<br>[Plain (Active/Invited Segmented Filter)](https://mobbin.com/screens/432bd718-912e-4871-8e08-b850777071d5?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp) | Sub-tab `Members | Roles | Permissions` dan baris muted untuk anggota nonaktif (Bonsai), pil `Pending`, dropdown role inline, `Resend invite`, dan toast konfirmasi (AirOps), serta chip filter `Active / Invited` (Plain). | Tambahkan drawer/baris konfigurasi cakupan `Store scope` dan izin konfirmasi pelaksanaan listing khusus untuk `Sales Admin`. Perubahan role atau pencabutan akses berlaku pada request berikutnya. |
| **Settings -> Billing** `/settings?tab=billing` | Lihat paket, penggunaan kuota, invoice, periode efektif, riwayat pembayaran, dan alur manual DOKU Checkout. | [Braintrust (Plan, Quota & Usage Analytics)](https://mobbin.com/screens/dbdfbea8-9952-418a-ba6a-ce0c09e19d0c?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)<br>[Browserbase (Usage Summary & Past Invoices)](https://mobbin.com/screens/e53c8b1d-85e9-4bde-a820-97da8cbf0720?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)<br>[Productboard (Credit Utilization & Refresh Date)](https://mobbin.com/screens/2f12b892-93c8-40d3-be29-00c245eb287d?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)<br>[Productboard (Trial Banner & Plan Card)](https://mobbin.com/screens/3ef86ca0-0222-4548-a33d-f767e991f06c?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp) | Kartu paket + meter kuota + tanggal reset (Braintrust & Productboard), tabel `Past invoices` berisi `Date`, `Invoice ID`, `Plan`, `Total`, `Status`, `Actions` (Browserbase), dan grafik konsumsi harian kuota AI (Productboard). | Wajib memodelkan 5 status alur DOKU Checkout dari hierarki halaman: **Checkout** (URL DOKU valid, nominal dari server), **Pending** (tombol `Check status` saat verifikasi), **Open / Method switch** (invoice tetap terbuka), **Paid** (periode efektif & waktu verifikasi), dan **Under review** (konflik/terlambat, rujukan ke verifikasi manual internal `BIL-08`). Nonaktifkan form kartu kredit karena MVP memakai hosted checkout. |

---

### 2.7 Dashboard Internal NEXORA (di luar sidebar pelanggan)

- **Tampilan**: `Acquisition Funnel`, `Pilot Progress` (H7/H10/H14/H28), `North Star` (`Brands Taking Evidence-Based Action`), `Health`, `Pilot Outcome` (H56), `Renewal Rate`.
- **Referensi Mobbin**:
  - [Searchable (Funnel Chart)](https://mobbin.com/screens/ae6b23e0-9917-4bde-8f06-a1ee36240d00?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp) untuk **Acquisition Funnel** (`Reached -> Activated` dengan rasio `n/N`).
  - [Stripe (Benchmark Line Charts)](https://mobbin.com/screens/0fe51e19-0041-4562-a91c-3e57ca0afacf?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp) untuk tren mingguan 12 titik **North Star** dan metrik **Health**.
  - [Klaviyo (Status Table)](https://mobbin.com/screens/f6c1c1d1-fffc-49eb-a930-a48b4a5b3103?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp) untuk matriks 6 baris brand **Pilot Outcome** (pelaksanaan, review, renewal, irisan ketiganya).
- **Adaptasi PRD wajib**: Akses terpisah khusus internal (Founder, Product, CS, Engineering). Pisahkan data aktual dan simulasi secara tegas. Tampilkan `Unavailable` saat pembagi nol dan label `Provisional` untuk cohort yang belum mencapai tenggat.

---

## 3. Inventaris Komponen Design System Inti (`apps/web/`)

| Kategori | Komponen Inti | Kebutuhan Fungsional dari PRD & Stack |
|---|---|---|
| **Layout & Navigasi** | `AppShell`, `GroupedSidebar`, `WorkspaceBrandSwitcher`, `ScopeSegmentedControl`, `GlobalFilterBar` | 15 menu tetap dalam 6 grup, kontrol `Market Data | My Business Data`, sinkronisasi parameter URL (`workspace`, `brand`, `period`, `tz`, `platform`, `store`), status `run_id` terbaru, banner peringatan atas. |
| **Metrik & Visualisasi** | `KpiMetricCard`, `DeltaPill`, `ChartCard`, `ViewModeToggle` (`Table | Chart`), `UnitToggle` (`Count | Percentage`), `SentimentBreakdownBar`, `EChartsContainer` | Angka `tabular-nums`, wajib menyertakan pembagi/sampel dan waktu sinkronisasi, tombol info definisi metrik, alternatif tabel aksesibel untuk setiap grafik ECharts (termasuk Opportunity Matrix). |
| **Tabel & Antrean** | `DataTable` (TanStack Table), `SortableHeader`, `ColumnFilterBar`, `EntityLinkCell`, `InlineStatusBadge`, `PaginationFooter`, `InboxListPane`, `ConversationThread` | Sorting/filtering/pagination di sisi server, baris muted untuk `Insufficient Data` atau konten tak tersedia, dukungan baris **SKU ambiguous**, antrean 3-pane untuk **Customer Discovery** dengan catatan internal `@mention`. |
| **Panel & Overlay** | `EvidenceDrawer` (slide-over), `AskAiSidePanel` (right-docked), `ConfirmActionDialog`, `ImportSummaryBanner` | Drawer bukti mengikat `run_id` dan memulihkan posisi scroll/fokus saat ditutup; halaman penuh dengan tombol `Back` di viewport sempit; konfirmasi terpisah sebelum menyimpan ke **Decisions**. |
| **Status & Feedback** | `StatusPill` (`Leading`, `Competitive`, `Needs work`, `Pending`, `Paid`, `Under review`, `Connected`, `Simulated`), `ConcentrationWarningBadge`, `QuotaMeter`, `EmptyState`, `PartialCoverageBanner`, `PermissionRevokedView`, `SyncErrorFallback` | Membedakan sumber simulasi vs berizin, menampilkan hasil snapshot valid terakhir bila run gagal, dan menyembunyikan teks sumber saat akses dicabut. |

---

## 4. Keputusan Terkunci & Langkah Berikutnya

1. **Arah visual utama**: **Terkonfirmasi: Opsi A** (hybrid Searchable + Customer.io + Stripe + Braintrust).
2. **Koleksi Mobbin**: **Terkonfirmasi: Dibuat** di [NEXORA · referensi](https://mobbin.com/collections/f4969c4b-f46b-4c15-85f1-b9f3a2541bdd/mobile/screens?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp) (privat, 32 dari 33 layar tersimpan).
3. **Color system**: **Terkonfirmasi: Crisp Cool Neutral** (ala **Stripe** & **Braintrust**, tanpa aksen royal indigo/cobalt). Token hex, rasio kontras WCAG 2.1 terukur, tipografi, dan tema ECharts sudah ditulis di [DESIGN.md](DESIGN.md).
4. **Langkah berikutnya**: Commit baseline `docs/` lalu lanjut scaffolding `apps/web/` (React + TypeScript + Vite + Tailwind v4 + `tokens.css` + AppShell 15 menu) sesuai [architecture.md](architecture.md) dan [RENCANA-IMPLEMENTASI-NEXORA.md](RENCANA-IMPLEMENTASI-NEXORA.md).
