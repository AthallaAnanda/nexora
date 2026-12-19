# NEXORA Design System (`DESIGN.md`)

**Versi 1.1** | **Status**: Terkunci untuk implementasi `apps/web/` | **Acuan produk**: [PRD v2.4](PRD-NEXORA.md), [Page Hierarchy v2.4](NEXORA-PAGE-HIERARCHY.md), [Arsitektur](architecture.md), [Referensi Mobbin](DESIGN-SYSTEM-REFERENCES.md).

Dokumen ini menjadi sumber kebenaran token warna, tipografi, spasi, layout shell, tema Apache ECharts, komponen inti, dan aturan state untuk dashboard web B2B SaaS NEXORA.

---

## 1. Arah Desain & Referensi Terkunci

- **Arsitektur visual (Opsi A)**:
  - Shell navigasi terkelompok, segmented control cakupan data, baris tab horizontal, filter global di URL, toggle `Table | Chart` dan `Count | Percentage`, serta **Evidence Drawer** mengikuti pola **Searchable** dan **Customer.io**.
  - Grid benchmark bergaris hairline dan pita area referensi median mengikuti **Stripe**.
  - Meter kuota di kaki sidebar, grafik konsumsi harian dengan ekspor `CSV`, dan input konteks `@` pada **Ask AI** mengikuti **Braintrust**.
- **Color system (Crisp Cool Neutral ala Stripe & Braintrust)**:
  - Permukaan putih bersih dan abu-abu sejuk netral (`#ffffff`, `#f9fafc`, `#f0f2f6`, hairline `#e2e5ea`), tombol aksi primer dan penekanan aktif menggunakan tinta gelap arang (`#14171d` / `#24282f`).
  - Tidak ada warna aksen biru di chrome antarmuka. Warna kromatik (`emerald`, `amber`, `red`) hanya dipakai untuk makna semantik: sentimen, status koneksi/billing, dan peringatan integritas data.
- **Koleksi referensi**: [NEXORA · referensi](https://mobbin.com/collections/f4969c4b-f46b-4c15-85f1-b9f3a2541bdd/mobile/screens?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp) (privat, 32 layar tersimpan).
- **Stack target**: React, TypeScript, Vite, Tailwind CSS v4, React Router, TanStack Query, TanStack Table, Apache ECharts, `lucide-react`.

---

## 2. Color System (2-Tier Tokens & Matriks Kontras Terverifikasi)

Seluruh ramp di bawah dihitung dari OKLCH dengan hue konstan per ramp dan seluruh langkah berada 100% di dalam gamut sRGB (`in-gamut`). Notasi produksi menggunakan **hex** (`#rrggbb`) agar konsisten di CSS, Tailwind v4, dan konfigurasi Apache ECharts.

### 2.1 Tier 1: Primitives (Jangan Dipakai Langsung di Komponen)

#### Neutral (`H = 260°`)
| Token | Hex | OKLCH Sumber | Gamut sRGB | Peran Umum |
|---|---|---|---|---|
| `--neutral-0` | `#ffffff` | `oklch(1.000 0.000 260)` | OK | Latar halaman utama, kartu teratas, teks di atas tombol gelap |
| `--neutral-50` | `#f9fafc` | `oklch(0.985 0.003 260)` | OK | Sidebar, surface sekunder, header tabel |
| `--neutral-100` | `#f0f2f6` | `oklch(0.962 0.005 260)` | OK | Well/sunken, item nav aktif, baris hover, pill netral |
| `--neutral-200` | `#e2e5ea` | `oklch(0.922 0.007 260)` | OK | Garis separator dan border halus |
| `--neutral-300` | `#ccd0d6` | `oklch(0.855 0.010 260)` | OK | Border default kartu & pembatas grid |
| `--neutral-400` | `#8a8f98` | `oklch(0.650 0.014 260)` | OK | Border input kontrol (`>= 3.0:1`), teks disabled, seri grafik #2 |
| `--neutral-500` | `#6b707a` | `oklch(0.545 0.016 260)` | OK | Teks muted, label sumbu grafik, ikon sekunder |
| `--neutral-600` | `#515760` | `oklch(0.455 0.016 260)` | OK | Teks sekunder, subjudul kartu |
| `--neutral-700` | `#3a3f47` | `oklch(0.365 0.015 260)` | OK | Label form kuat |
| `--neutral-800` | `#24282f` | `oklch(0.275 0.014 260)` | OK | Hover tombol primer, focus ring, seri grafik #1 |
| `--neutral-900` | `#14171d` | `oklch(0.205 0.013 260)` | OK | Teks utama, angka KPI, tombol aksi primer |
| `--neutral-950` | `#070a0f` | `oklch(0.145 0.012 260)` | OK | Pressed tombol primer, scrim basis (dengan alpha) |

#### Semantic Status Ramps (Khusus Status, Sentimen & Peringatan)
| Hue | `50` (Subtle Bg) | `100` | `200` (Border) | `500` | `600` (Solid / Graphic) | `700` (Text) | `800` (Strong Text) |
|---|---|---|---|---|---|---|---|
| **Emerald** (`H=155°`) | `#ecf9f0` | `#d4f2dd` | `#ace6bf` | `#269258` | `#197746` | `#165f38` | `#12472a` |
| **Amber** (`H=75°`) | `#fef5ea` | `#fee8ca` | `#fdd194` | `#c88a1e` | `#996810` | `#744e09` | `#583a05` |
| **Red** (`H=25°`) | `#fff2f0` | `#fee0dd` | `#fdbfb9` | `#d03c3c` | `#b02429` | `#8d1f22` | `#6c1a1a` |

#### Extra Muted Categorical Chart Hues (Khusus ECharts Multi-Seri)
| Nama | Hex | OKLCH Sumber | Gamut sRGB | Kontras vs `#ffffff` |
|---|---|---|---|---|
| `chart-steel` | `#4e6c81` | `oklch(0.515 0.048 240)` | OK | `5.55:1` |
| `chart-sage-teal` | `#42706a` | `oklch(0.510 0.052 185)` | OK | `5.59:1` |
| `chart-ochre` | `#8e6c35` | `oklch(0.555 0.085 78)` | OK | `4.83:1` |
| `chart-rose-clay` | `#8f5755` | `oklch(0.520 0.075 22)` | OK | `5.73:1` |

### 2.2 Tier 2: Semantic Tokens (Wajib Dipakai di Komponen)

Konvensi penamaan: `accent` untuk penekanan aksi/state aktif berbasis netral dingin, `primary` khusus untuk tingkat penekanan teks/aksi. Jangan pernah memakai `--color-primary` berdampingan dengan `--color-text-primary`.

| Grup | Token Semantik | Nilai Referensi | Hex | Penggunaan |
|---|---|---|---|---|
| **Surfaces** | `--color-bg-page` | `--neutral-0` | `#ffffff` | Kanvas konten utama |
| | `--color-bg-surface` | `--neutral-50` | `#f9fafc` | Sidebar, panel sekunder, header tabel |
| | `--color-bg-raised` | `--neutral-0` | `#ffffff` | Popover, dropdown, modal, drawer |
| | `--color-bg-sunken` | `--neutral-100` | `#f0f2f6` | Latar segmented control, hover baris, well filter |
| | `--color-bg-overlay` | `rgba(7, 10, 15, 0.42)` | (alpha) | Scrim belakang modal/drawer |
| **Text** | `--color-text-primary` | `--neutral-900` | `#14171d` | Judul, isi utama, angka KPI |
| | `--color-text-secondary` | `--neutral-600` | `#515760` | Subjudul, deskripsi kartu, metadata |
| | `--color-text-muted` | `--neutral-500` | `#6b707a` | Label sumbu grafik, waktu sinkronisasi, caption |
| | `--color-text-disabled` | `--neutral-400` | `#8a8f98` | Kontrol nonaktif, baris unavailable |
| | `--color-text-inverse` | `--neutral-0` | `#ffffff` | Teks di atas tooltip gelap |
| | `--color-text-on-accent` | `--neutral-0` | `#ffffff` | Teks di atas tombol `accent-solid` |
| **Borders** | `--color-separator` | `--neutral-200` | `#e2e5ea` | Pemisah baris tabel & grid hairline Stripe |
| | `--color-border-subtle` | `--neutral-200` | `#e2e5ea` | Pembatas kartu ringan |
| | `--color-border-default` | `--neutral-300` | `#ccd0d6` | Outline kartu & panel |
| | `--color-border-input` | `--neutral-400` | `#8a8f98` | Outline form input & select (`>= 3:1`) |
| | `--color-border-focus` | `--neutral-800` | `#24282f` | Focus ring keyboard (`2px` + offset `2px`) |
| **Accent (Cool Neutral)** | `--color-accent-subtle` | `--neutral-100` | `#f0f2f6` | Item sidebar aktif, pill filter aktif |
| | `--color-accent-subtle-hover` | `--neutral-200` | `#e2e5ea` | Hover item aktif |
| | `--color-accent-border` | `--neutral-300` | `#ccd0d6` | Outline pill aktif & callout netral |
| | `--color-accent-solid` | `--neutral-900` | `#14171d` | Satu tombol aksi primer per view |
| | `--color-accent-solid-hover` | `--neutral-800` | `#24282f` | Hover tombol aksi primer |
| | `--color-accent-solid-active` | `--neutral-950` | `#070a0f` | Active/pressed tombol aksi primer |
| | `--color-accent-text` | `--neutral-900` | `#14171d` | Label tab aktif & tautan inline (dengan underline) |
| **Positive** | `--color-positive-subtle` | `--emerald-50` | `#ecf9f0` | Badge `Connected`, `Paid`, `Leading`, sentimen positif |
| | `--color-positive-border` | `--emerald-200` | `#ace6bf` | Border badge/banner sukses |
| | `--color-positive-solid` | `--emerald-600` | `#197746` | Ikon sukses, seri sentimen positif |
| | `--color-positive-text` | `--emerald-700` | `#165f38` | Teks di atas `positive-subtle` atau putih |
| **Warning** | `--color-warning-subtle` | `--amber-50` | `#fef5ea` | Banner/pill `Pending`, SKU ambigu, `Concentrated`, `Simulated` |
| | `--color-warning-border` | `--amber-200` | `#fdd194` | Border peringatan |
| | `--color-warning-solid` | `--amber-600` | `#996810` | Ikon peringatan, garis batas ambang |
| | `--color-warning-text` | `--amber-700` | `#744e09` | Teks peringatan di atas `warning-subtle` atau putih |
| **Danger** | `--color-danger-subtle` | `--red-50` | `#fff2f0` | Badge `Gap`, `Needs work`, `Under review`, error validasi |
| | `--color-danger-border` | `--red-200` | `#fdbfb9` | Border error |
| | `--color-danger-solid` | `--red-600` | `#b02429` | Aksi destruktif, seri sentimen negatif |
| | `--color-danger-text` | `--red-700` | `#8d1f22` | Teks error di atas `danger-subtle` atau putih |

### 2.3 Matriks Kontras WCAG 2.1 Terukur

Seluruh rasio di bawah dihitung secara programatis (bukan estimasi).

| Pasangan Foreground / Background | Hex Fg | Hex Bg | Rasio Terukur | Ambang WCAG 2.1 | Status |
|---|---|---|---|---|---|
| `text-primary` / `bg-page` | `#14171d` | `#ffffff` | **17.95:1** | `>= 7.0:1` (AAA) | PASS |
| `text-primary` / `bg-surface` | `#14171d` | `#f9fafc` | **17.19:1** | `>= 7.0:1` (AAA) | PASS |
| `text-primary` / `bg-sunken` | `#14171d` | `#f0f2f6` | **16.01:1** | `>= 7.0:1` (AAA) | PASS |
| `text-secondary` / `bg-page` | `#515760` | `#ffffff` | **7.29:1** | `>= 4.5:1` (AA) | PASS |
| `text-secondary` / `bg-surface` | `#515760` | `#f9fafc` | **6.98:1** | `>= 4.5:1` (AA) | PASS |
| `text-secondary` / `bg-sunken` | `#515760` | `#f0f2f6` | **6.50:1** | `>= 4.5:1` (AA) | PASS |
| `text-muted` / `bg-page` | `#6b707a` | `#ffffff` | **4.97:1** | `>= 4.5:1` (AA) | PASS |
| `text-on-accent` / `accent-solid` | `#ffffff` | `#14171d` | **17.95:1** | `>= 7.0:1` (AAA) | PASS |
| `text-on-accent` / `accent-solid-hover` | `#ffffff` | `#24282f` | **14.79:1** | `>= 7.0:1` (AAA) | PASS |
| `text-on-accent` / `accent-solid-active` | `#ffffff` | `#070a0f` | **19.82:1** | `>= 7.0:1` (AAA) | PASS |
| `accent-text` / `bg-page` | `#14171d` | `#ffffff` | **17.95:1** | `>= 7.0:1` (AAA) | PASS |
| `accent-text` / `accent-subtle` | `#14171d` | `#f0f2f6` | **16.01:1** | `>= 7.0:1` (AAA) | PASS |
| `positive-text` / `bg-page` | `#165f38` | `#ffffff` | **7.70:1** | `>= 4.5:1` (AA) | PASS |
| `positive-text` / `positive-subtle` | `#165f38` | `#ecf9f0` | **7.10:1** | `>= 4.5:1` (AA) | PASS |
| `warning-text` / `bg-page` | `#744e09` | `#ffffff` | **7.40:1** | `>= 4.5:1` (AA) | PASS |
| `warning-text` / `warning-subtle` | `#744e09` | `#fef5ea` | **6.86:1** | `>= 4.5:1` (AA) | PASS |
| `danger-text` / `bg-page` | `#8d1f22` | `#ffffff` | **8.93:1** | `>= 4.5:1` (AA) | PASS |
| `danger-text` / `danger-subtle` | `#8d1f22` | `#fff2f0` | **8.17:1** | `>= 4.5:1` (AA) | PASS |
| `border-input` / `bg-page` | `#8a8f98` | `#ffffff` | **3.25:1** | `>= 3.0:1` (UI) | PASS |
| `border-focus` / `bg-page` | `#24282f` | `#ffffff` | **14.79:1** | `>= 3.0:1` (UI) | PASS |
| `border-focus` / `bg-surface` | `#24282f` | `#f9fafc` | **14.16:1** | `>= 3.0:1` (UI) | PASS |
| `positive-solid` / `bg-page` | `#197746` | `#ffffff` | **5.57:1** | `>= 3.0:1` (graphic) | PASS |
| `warning-solid` / `bg-page` | `#996810` | `#ffffff` | **4.84:1** | `>= 3.0:1` (graphic) | PASS |
| `danger-solid` / `bg-page` | `#b02429` | `#ffffff` | **6.71:1** | `>= 3.0:1` (graphic) | PASS |
| `accent-solid` / `bg-page` | `#14171d` | `#ffffff` | **17.95:1** | `>= 3.0:1` (graphic) | PASS |

### 2.4 Aturan Penggunaan Warna & Penanda Interaksi Tanpa Aksen Biru
1. **Penanda elemen interaktif**: Karena tidak memakai aksen biru pada chrome UI, bedakan kontrol interaktif melalui bentuk dan bobot:
   - **Tombol primer**: latar solid gelap `--color-accent-solid` (`#14171d`) dengan teks putih (maksimal 1 per view).
   - **Tab aktif**: teks `--color-accent-text` bobot `600` + garis bawah `2px solid var(--color-neutral-900)`.
   - **Item sidebar aktif**: latar `--color-accent-subtle` (`#f0f2f6`) + teks `--color-text-primary` bobot `600`.
   - **Tautan teks inline**: warna `--color-accent-text` + `underline` dengan `text-underline-position: from-font` dan `text-decoration-color: var(--color-neutral-400)` (gelap saat hover).
2. **Satu warna, satu makna**: `positive`/`warning`/`danger` hanya untuk status, sentimen, dan peringatan integritas data.
3. **Bukan satu-satunya penanda**: Setiap status warna wajib disertai ikon atau label teks (`Leading`, `Pending`, `Gap`, `Insufficient Data`).
4. **Dilarang memakai alpha pada teks**: Gunakan token solid untuk teks dan badge agar rasio kontras tidak bergeser saat bertumpuk.
5. **Mode gelap**: Ditunda pasca-MVP. Saat diaktifkan nanti, cukup repoint token semantik di dalam blok `.dark` terpisah tanpa mengubah komponen.

---

## 3. Typography System

- **Font UI utama**: `Inter` (muat bobot `400`, `500`, `600`, `700`; jangan gunakan bobot `<400` di bawah `18px`).
- **Font monospace**: `JetBrains Mono` (bobot `400`, `500`) khusus untuk SKU code, `run_id`, `invoice_id`, ID eksternal, dan ekspresi filter pencarian.
- **Root smoothing**: Pasang `antialiased` (`-webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale`) satu kali saja pada `<html>`/`<body>`.

| Role Token | Ukuran (`rem` / `px`) | Weight | Line-height (unitless) | Letter-spacing (`em`) | Penggunaan |
|---|---|---|---|---|---|
| `page-title` | `1.5rem` (`24px`) | `600` | `1.25` | `-0.02em` | Judul halaman (`Overview`, `Products`) |
| `section-title` | `1.125rem` (`18px`) | `600` | `1.3` | `-0.015em` | Judul blok besar & header drawer |
| `card-title` | `0.9375rem` (`15px`) | `600` | `1.35` | `-0.005em` | Judul kartu grafik & panel |
| `kpi-lg` | `1.75rem` (`28px`) | `600` | `1.15` | `-0.02em` | Angka utama KPI (`tabular-nums`) |
| `kpi-md` | `1.25rem` (`20px`) | `600` | `1.2` | `-0.01em` | Angka sekunder KPI & kartu ringkasan |
| `body` | `0.875rem` (`14px`) | `400` | `1.5` | `0` | Isi kutipan review/komentar, teks AI (`max-w-[70ch]`) |
| `ui` | `0.8125rem` (`13px`) | `500` | `1.4` | `0` | Menu sidebar, tombol, sel tabel, tab |
| `caption` | `0.75rem` (`12px`) | `400` | `1.4` | `0` | Metadata waktu sinkronisasi, denominator, subjudul |
| `overline` | `0.6875rem` (`11px`) | `600` | `1.3` | `0.05em` | Label grup sidebar (uppercase via CSS `text-transform`) |
| `mono` | `0.75rem` (`12px`) | `500` | `1.4` | `0` | SKU, `run_id`, `invoice_id` (`JetBrains Mono`) |

**Aturan tipografi wajib:**
- Terapkan `font-variant-numeric: tabular-nums` pada semua angka KPI, persentase delta, kolom angka tabel, tanggal perbandingan, dan tooltip grafik.
- `text-wrap: balance` hanya untuk heading pendek; `text-wrap: pretty` untuk paragraf.
- `text-align: start` untuk semua teks UI; angka kolom tabel rata kanan (`text-end`).
- Form `<input>` memakai `text-base sm:text-sm` (`16px` di mobile untuk mencegah auto-zoom iOS Safari).
- Simpan teks dalam *natural case*; ubah ke uppercase hanya dengan CSS `text-transform`.
- Untuk teks panjang di sel tabel, pakai `truncate` atau `line-clamp-2` beserta tooltip atau drawer detail agar teks lengkap selalu dapat dibuka.

---

## 4. Spacing, Radius, Elevation & Ikon

- **Skala spasi (basis `4px`)**: `4`, `8`, `12`, `16`, `20`, `24`, `32`, `40`, `48px`.
  - Jarak antar kartu dashboard: `16px` (`gap-4`).
  - Padding kartu standar: `16px` (`p-4`) atau `20px` (`p-5`).
  - Padding konten halaman: `24px` (`p-6`) di desktop, `16px` di mobile.
- **Border radius konsentris** (`outer = inner + padding`):
  - Pill status & avatar: `9999px`.
  - Kontrol kecil, tombol, badge, segmen dalam: `6px` (`rounded-md`).
  - Kartu, container input, segmented track luar: `8px` (`rounded-lg`).
  - Modal, drawer header corner, popover besar: `12px` (`rounded-xl`).
- **Elevation vs border**:
  - Gunakan border `1px` untuk struktur (`--color-border-default` pada kartu, `--color-separator` pada grid hairline ala Stripe dan baris tabel).
  - Gunakan `box-shadow` berlapis hanya pada permukaan melayang (dropdown, popover, modal, drawer), selalu dengan `border: 1px solid transparent` agar tetap terlihat pada mode *forced colors*.
    - `--shadow-raised`: `0 1px 2px rgba(20, 23, 29, 0.05), 0 4px 12px rgba(20, 23, 29, 0.08)`
    - `--shadow-overlay`: `0 8px 30px rgba(20, 23, 29, 0.14)`
- **Scroll & hover**:
  - Semua dialog, drawer, side panel, dan menu yang bisa di-scroll wajib memakai `overscroll-behavior: contain`.
  - Efek hover hanya aktif pada pointer `@media (hover: hover)` (default Tailwind v4).
- **Ikon**:
  - Satu library tunggal: `lucide-react`.
  - `strokeWidth={1.5}` sebagai default (sesuai bobot teks `400`–`500`), warna selalu `currentColor`.
  - Ukuran: `16px` pada menu/tombol/badge, `20px` pada header kartu dan empty state.

---

## 5. Layout Shell, Navigasi 15 Menu & Responsivitas

### 5.1 Ukuran Shell Tetap
| Area | Ukuran | Catatan |
|---|---|---|
| Sidebar (expanded) | `240px` | Latar `--color-bg-surface`, border kanan `--color-separator` |
| Sidebar (collapsed rail) | `60px` | Mode tablet/pilihan user, ikon dengan tooltip label |
| Top Global Filter Bar | `52px` (sticky) | Workspace/Brand switcher, `Market Data \| My Business Data`, periode, `tz`, status `run_id` |
| Konten Utama | fluid, max `1440px` | Latar `--color-bg-page`, padding `24px` |
| `EvidenceDrawer` | `560px` (slide-over kanan) | Full-page dengan tombol `Back` di layar `<768px` |
| `AskAiSidePanel` | `380px` (right-docked) | Duduk di samping konten tanpa menutupi filter asal |

### 5.2 Struktur 6 Grup, 15 Menu Sidebar
Urutan dan label bahasa Inggris wajib mengikuti [NEXORA-PAGE-HIERARCHY.md](NEXORA-PAGE-HIERARCHY.md):
1. **Summary**: `Overview` (`/overview`), `Opportunity Discovery` (`/opportunities`), `AI Insights` (`/insights`)
2. **Analysis**: `Market Trends` (`/trends`), `Audience Insights` (`/audiences`), `Products` (`/products`), `Customer Voice` (`/voice`), `Competitors` (`/competitors`)
3. **Monitoring**: `Customer Discovery` (`/discovery`), `Social Stream` (`/streams/social`), `Review Stream` (`/streams/reviews`)
4. **Management**: `Monitored Assets` (`/monitoring`), `Integrations` (`/integrations`)
5. **Reporting**: `Reports` (`/reports`)
6. **Workspace**: `Settings` (`/settings`)

*(Kaki sidebar menampilkan ringkasan kuota ringkas ala Braintrust untuk Owner/Editor.)*

### 5.3 Kontrak Parameter URL Global
Pertahankan di query string saat berpindah halaman: `workspace`, `brand`, `mode` (`market` | `business` | `combined`), `period`, `tz` (default `Asia/Jakarta`), `product`, `platform`, `store`.

### 5.4 Breakpoint Responsif
- **`>= 1280px` (Desktop)**: Sidebar expanded `240px`, grid analitik 2 kolom atau 3 kolom, `EvidenceDrawer` slide-over, `AskAiSidePanel` docked.
- **`768px`–`1279px` (Laptop kecil / Tablet)**: Sidebar dapat diciutkan ke `60px`, tabel scroll horizontal dengan kolom identitas *sticky* kiri.
- **`< 768px` (Mobile)**: Sidebar menjadi drawer menu; saat klik `View Evidence`, buka halaman penuh dengan tombol `Back` dan pulihkan posisi gulir + fokus saat kembali.

---

## 6. Tema Visualisasi Data (Apache ECharts)

### 6.1 Palet ECharts
| Peran Seri | Hex | Token Semantik | Keterangan |
|---|---|---|---|
| **Seri #1 (Periode Aktif / Brand Sendiri)** | `#24282f` | `--neutral-800` | Garis `2px` solid, bar primer (`14.79:1` vs putih) |
| **Seri #2 (Periode Lalu / Pembanding)** | `#8a8f98` | `--neutral-400` | Garis putus-putus atau bar sekunder (`3.25:1` vs putih) |
| **Pita Area Median (ala Stripe)** | `#f0f2f6` | `--neutral-100` | Area referensi netral tanpa border keras |
| **Seri Kategorikal (maks 6 seri)** | `#24282f`, `#515760`, `#4e6c81`, `#42706a`, `#8e6c35`, `#8f5755` | Charcoal, Slate, Steel, Sage-teal, Ochre, Rose-clay | Palet netral & desaturated, semua `in-gamut` dan `>= 4.83:1` vs putih |
| **Sentimen Positif** | `#197746` | `--emerald-600` | Bar tumpuk / delta positif |
| **Sentimen Netral** | `#8a8f98` | `--neutral-400` | Bar tumpuk / netral |
| **Sentimen Negatif** | `#b02429` | `--red-600` | Bar tumpuk / delta negatif |
| **Cluster `Insufficient Data`** | `#ccd0d6` | `--neutral-300` | Scatter titik abu-abu beroutline putus-putus di Opportunity Matrix |
| **Gridline / Axis** | `#e2e5ea` / `#6b707a` | `--color-separator` / `--color-text-muted` | Horizontal gridline tipis, tanpa garis vertikal berlebih |

### 6.2 Kontrol Wajib Setiap Kartu Grafik
1. Subjudul eksplisit berisi **pembagi (denominator), ukuran sampel, dan rentang tanggal efektif**.
2. Segmented toggle **`Chart | Table`** agar setiap visualisasi punya alternatif tabel yang dapat diakses keyboard dan screen reader.
3. Toggle **`Count | Percentage`** pada grafik tren topik (`TREND-01`).
4. Tombol info kecil (`?`) yang menjelaskan definisi metrik.
5. Anotasi **`Concentrated in 1 thread`** dengan warna `--color-warning-text` di atas `--color-warning-subtle` bila kenaikan hilang saat utas terbesar dikeluarkan (`TREND-02`).

---

## 7. Spesifikasi Komponen Inti (`apps/web/`)

| Komponen | Spesifikasi Ringkas & State Wajib |
|---|---|
| `KpiMetricCard` | Judul `caption`, angka `kpi-lg` (`tabular-nums`), pill delta (`positive`/`negative`/`neutral`), baris denominator (`n/N`), timestamp sinkronisasi per sumber. Seluruh angka dapat diklik untuk membuka `EvidenceDrawer`. |
| `DataTable` (TanStack Table) | Header sticky `36px` (`--color-bg-surface`), baris standar `40px` (`compact`: `36px`), divider `--color-separator`, kolom angka `text-end tabular-nums`. Baris data tidak tersedia memakai teks `--color-text-disabled`; baris SKU ambigu menampilkan pill amber `Needs mapping` dengan aksi koreksi. |
| `EvidenceDrawer` | Slide-over `560px`, menampilkan breadcrumb kartu asal, `run_id`, denominator, filter lokal (`Include`, `Exclude`, `Sentiment`) yang **di-reset saat pindah kartu**, dan daftar bukti kutipan dengan highlight span hijau/merah. Tutup mengembalikan filter, urutan, posisi gulir, dan fokus keyboard. |
| `AskAiSidePanel` | Panel kanan `380px`, mewarisi filter halaman asal tanpa memodifikasi URL/filter halaman asal (`AI-13`). Menampilkan context chip `@`, memisahkan blok **Observation**, **Hypothesis**, dan **Suggested Test**, serta dialog konfirmasi terpisah sebelum menyimpan tindakan ke **Decisions**. |
| `DiscoveryInbox` | Tata letak 3 panel: antrean kiri dengan chip **Assignment Status** (`Open`, `Assigned`, `Unresponded`, `Transferred`), thread tengah dengan catatan internal `@mention`, panel kanan metadata SKU & status verifikasi waktu respons (`Verified` vs `Manual unverified`). |
| `BillingStatusCard` | Menampilkan 5 status alur DOKU Checkout: **Checkout** (URL valid, nominal server), **Pending** (tombol `Check status`), **Open / Method switch**, **Paid** (periode efektif & waktu verifikasi), **Under review** (konflik/terlambat, rujukan `BIL-08`). |

---

## 8. State Wajib PRD (Integritas Data & Akses)

| State | Perlakuan Visual |
|---|---|
| **Simulated** | Pill tetap `--color-warning-subtle` / `--color-warning-text` + ikon flask kecil di top bar dan footer kartu metrik/bukti. |
| **Insufficient Data / Unavailable** | Tidak menampilkan `0%` atau kesimpulan palsu. Tampilkan ikon info, label tegas `Insufficient Data` atau `Unavailable`, dan penjelasan pembagi kosong. |
| **Partial Coverage / Stale Snapshot** | Banner atas `--color-warning-subtle` dengan daftar sumber yang terlambat/gagal + waktu snapshot valid terakhir; tawarkan tombol `Refresh` saat `analysis run` baru selesai. |
| **Permission Revoked** | Tampilkan kartu kosong netral dengan ikon gembok (`Access unavailable`) dan penjelasan izin dicabut tanpa merender teks kutipan atau metadata sumber. |
| **AI Service Failed** | Blok ringkasan AI menampilkan status `Summary unavailable` + tombol `Retry`, sementara angka SQL terverifikasi dan tautan **View Evidence** tetap bisa dipakai penuh. |

---

## 9. Starter Token CSS (`apps/web/src/styles/tokens.css`)

Salin blok berikut ke `apps/web/src/styles/tokens.css` saat scaffolding Tailwind CSS v4 (tanpa `inline` agar variabel semantik selalu terbaca saat runtime):

```css
@import "tailwindcss";

@theme {
  /* Typography */
  --font-sans: "Inter", ui-sans-serif, system-ui, -apple-system, sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace;

  /* Tier 1: Primitives (Do not reference directly inside components) */
  --color-neutral-0: #ffffff;
  --color-neutral-50: #f9fafc;
  --color-neutral-100: #f0f2f6;
  --color-neutral-200: #e2e5ea;
  --color-neutral-300: #ccd0d6;
  --color-neutral-400: #8a8f98;
  --color-neutral-500: #6b707a;
  --color-neutral-600: #515760;
  --color-neutral-700: #3a3f47;
  --color-neutral-800: #24282f;
  --color-neutral-900: #14171d;
  --color-neutral-950: #070a0f;

  --color-emerald-50: #ecf9f0;
  --color-emerald-100: #d4f2dd;
  --color-emerald-200: #ace6bf;
  --color-emerald-500: #269258;
  --color-emerald-600: #197746;
  --color-emerald-700: #165f38;
  --color-emerald-800: #12472a;

  --color-amber-50: #fef5ea;
  --color-amber-100: #fee8ca;
  --color-amber-200: #fdd194;
  --color-amber-500: #c88a1e;
  --color-amber-600: #996810;
  --color-amber-700: #744e09;
  --color-amber-800: #583a05;

  --color-red-50: #fff2f0;
  --color-red-100: #fee0dd;
  --color-red-200: #fdbfb9;
  --color-red-500: #d03c3c;
  --color-red-600: #b02429;
  --color-red-700: #8d1f22;
  --color-red-800: #6c1a1a;

  /* Extra muted categorical chart hues (ECharts only) */
  --color-chart-steel: #4e6c81;
  --color-chart-sage-teal: #42706a;
  --color-chart-ochre: #8e6c35;
  --color-chart-rose-clay: #8f5755;

  /* Tier 2: Semantic tokens (Components consume ONLY these) */
  --color-bg-page: var(--color-neutral-0);
  --color-bg-surface: var(--color-neutral-50);
  --color-bg-raised: var(--color-neutral-0);
  --color-bg-sunken: var(--color-neutral-100);

  --color-text-primary: var(--color-neutral-900);
  --color-text-secondary: var(--color-neutral-600);
  --color-text-muted: var(--color-neutral-500);
  --color-text-disabled: var(--color-neutral-400);
  --color-text-inverse: var(--color-neutral-0);
  --color-text-on-accent: var(--color-neutral-0);

  --color-separator: var(--color-neutral-200);
  --color-border-subtle: var(--color-neutral-200);
  --color-border-default: var(--color-neutral-300);
  --color-border-input: var(--color-neutral-400);
  --color-border-focus: var(--color-neutral-800);

  --color-accent-subtle: var(--color-neutral-100);
  --color-accent-subtle-hover: var(--color-neutral-200);
  --color-accent-border: var(--color-neutral-300);
  --color-accent-solid: var(--color-neutral-900);
  --color-accent-solid-hover: var(--color-neutral-800);
  --color-accent-solid-active: var(--color-neutral-950);
  --color-accent-text: var(--color-neutral-900);

  --color-positive-subtle: var(--color-emerald-50);
  --color-positive-border: var(--color-emerald-200);
  --color-positive-solid: var(--color-emerald-600);
  --color-positive-text: var(--color-emerald-700);

  --color-warning-subtle: var(--color-amber-50);
  --color-warning-border: var(--color-amber-200);
  --color-warning-solid: var(--color-amber-600);
  --color-warning-text: var(--color-amber-700);

  --color-danger-subtle: var(--color-red-50);
  --color-danger-border: var(--color-red-200);
  --color-danger-solid: var(--color-red-600);
  --color-danger-text: var(--color-red-700);

  /* Radii */
  --radius-control: 0.375rem;
  --radius-card: 0.5rem;
  --radius-panel: 0.75rem;

  /* Elevation */
  --shadow-raised: 0 1px 2px rgba(20, 23, 29, 0.05), 0 4px 12px rgba(20, 23, 29, 0.08);
  --shadow-overlay: 0 8px 30px rgba(20, 23, 29, 0.14);
}

:root {
  --color-bg-overlay: rgba(7, 10, 15, 0.42);
}

@layer base {
  html {
    font-family: var(--font-sans);
    background-color: var(--color-bg-page);
    color: var(--color-text-primary);
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
  }

  .tabular-nums {
    font-variant-numeric: tabular-nums;
  }
}
```
