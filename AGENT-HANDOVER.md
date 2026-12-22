# NEXORA · Agent Handover

Terakhir diperbarui: **22 Desember 2026**
Branch: `main` | Repositori: `/home/athallananda/projects/personal/nexora`

Dokumen ini merangkum status terkini, keputusan terkunci, struktur kode, aturan yang wajib dipatuhi, batasan verifikasi, dan langkah berikutnya agar agent baru dapat langsung melanjutkan pengembangan tanpa membaca ulang seluruh riwayat percakapan.

---

## Status pengembangan terkini

Gunakan [Master Development Plan](docs/plan.md) dan [matriks requirement](docs/requirement-matrix.md) untuk melanjutkan implementasi. Working tree sudah memiliki backend Go, OpenAPI, workspace login, katalog, ingestion, dan Overview berbasis analysis run. Tahap 6 dimulai dengan Social Stream dan Review Stream yang membaca snapshot Evidence. Terapkan migrasi 030–036 melalui perintah migrasi Nexora. Analysis run dapat memakai mention yang telah diterbitkan oleh adapter native X, TikTok Display, Instagram, dan YouTube. Customer Voice menyimpan tema berbasis aturan frasa dan Social Stream menampilkan kontribusi utas dari snapshot run. Overview Owner menampilkan bukti pesanan, pembatalan penuh, dan kasus terkait dari snapshot. Profil order dengan catalog_store_id dapat memetakan item ke listing toko dan membuka cakupan transaksi per produk atau toko. Kasus retur atau refund dapat muncul pada produk ketika item kasus terhubung ke item pesanan terpetakan. Run yang sudah diterbitkan mempertahankan metadata historisnya.

Feed sosial berlisensi dengan kontrak NEXORA sudah dapat masuk ke analysis run. Terapkan migrasi 037 untuk penarikan konten, 038 untuk profil publik X dan YouTube, 039 untuk bukti paket retur Shopee, 040 untuk rekonsiliasi unit neto, 041–043 untuk pemeriksaan listing, dan 044 untuk kontribusi kreator serta kampanye. Social Stream mengelompokkan atribusi eksplisit dari feed dan membuka mention pendukung pada run yang sama. Customer Voice menangkap pertanyaan ukuran, cara pakai, dan komposisi dari ulasan Shopee, TikTok Shop, dan Tokopedia. Tahap 6 masih memerlukan validasi provider dan ledger aktual. Pengembangan dengan fixture dapat berlanjut ke Market Trends pada Tahap 7. [Status akses provider](docs/source-access.md)

Tahap 7 mencakup Market Trends, benchmark, Audience Insights, dan Opportunity Discovery di workspace login. Fixture Parfum Mini menghasilkan tren 6% → 12% → 6%, permintaan eksplisit 36/300, dan kepuasan aspek 48/60. Terapkan migrasi 045 untuk benchmark percakapan, 046 untuk observasi listing manual, 047 untuk label kebutuhan, 048 untuk pemeriksaan katalog dan Monitor List, 049 untuk segmen pembelian ulang, serta 050 untuk prioritas peluang pada run. Validasi feed transaksi berizin aktual masih terbuka. Tahap 8 mencakup AI Insights, Analysis Library, dan Ask AI. [Master Development Plan](docs/plan.md)

Tahap 8 dimulai dengan Analysis Library dan Saved Results. Migrasi 051 menyimpan laporan SQL beserta konteks dan tautan bukti. Migrasi 052 menambahkan periode relatif, kuota bulanan per workspace, pembatalan, dan retry snapshot dari Analysis Library. Ask AI tersedia untuk pratinjau dan hasil tersimpan dengan provider opsional untuk memilih fokus. Migrasi 053 menambahkan klasifikasi konten opsional dengan persetujuan pemilik, hitungan SQL, dan Evidence per label. Evaluator macro-F1 tersedia. Uji penerimaan masih memerlukan set held-out berisi minimal 60 mention berlabel manusia. [Master Development Plan](docs/plan.md#8--ai-insights-analysis-library-dan-ask-ai)

Tahap 9 dimulai dengan Customer Discovery di workspace login. Terapkan migrasi 054 untuk koreksi Buying Intent. Pencarian membaca snapshot sumber berizin, menginterpretasikan filter Indonesia, menampilkan kandidat SKU, dan menyediakan mode kata kunci untuk pembanding alias. Migrasi 055 menghubungkan penugasan di Customer Discovery ke Sales Admin Inbox, termasuk pengalihan tugas, pengelolaan grant toko, dan pengecekan izin sumber. Migrasi 056 mencatat respons manusia pertama, verifikasi rujukan manual, dan metrik respons untuk tugas pada snapshot. Migrasi 057 menambahkan catatan internal dan @mention dengan status baca per penerima serta akses sesuai tugas dan izin sumber. Migrasi 058 menambahkan pencarian hybrid berbasis pgvector, indeks embeddings atas persetujuan Owner, fallback alias, dan evaluator pencarian offline. Migrasi 059 menambahkan sinkronisasi balasan manusia terverifikasi dari feed sosial berlisensi yang terikat ke akun dan toko. Penerimaan Tahap 9 masih menunggu audit relevansi dengan data aktual berlabel dan validasi feed produksi. [Master Development Plan](docs/plan.md#9--customer-discovery-dan-sales-admin)

Tahap 10 dimulai dengan Decisions di AI Insights. Migrasi 060 menyimpan usulan dari Saved Results dan prioritas peluang tersimpan dengan baseline serta Evidence dari snapshot awal. Owner menyetujui dan mengelola keputusan. Owner atau petugas yang ditunjuk mencatat pelaksanaan dan koreksi, dengan versi perubahan serta tanggal hari penuh pertama. Migrasi 061 menyimpan evaluasi Owner dari snapshot sebanding dan menandai hasil lama setelah koreksi. Migrasi 062 menambahkan perbandingan toko di Reports, saved views pribadi, izin ekspor Editor, dan CSV snapshot melalui River. Migrasi 063 menambahkan jadwal pemeriksaan snapshot, riwayat, dan notifikasi dalam aplikasi. Migrasi 064 menambahkan snapshot Market terjadwal melalui pipeline analisis dengan reservasi kuota dan pembatalan terhubung. Migrasi 065 menambahkan email opsional dan riwayat status SMTP per penerima. Migrasi 066 menambahkan pengingat dalam aplikasi untuk tugas, evaluasi, dan kuota analisis. Pengingat renewal memerlukan data langganan Tahap 11. [Master Development Plan](docs/plan.md#10--decisions-reporting-dan-automation)

Tahap 11 dimulai dengan migrasi 067, Pricing, dan Settings → Billing. Petugas bisa mencatat penawaran workspace dan memberi akses pilot melalui perintah internal. Kapasitas periode efektif dipakai oleh pembatas katalog, penerimaan anggota, dan reservasi analisis. Migrasi 068 menambahkan checkout DOKU untuk invoice workspace simulasi, rekonsiliasi Check Status, dan grant akses setelah verifikasi. Migrasi 069 menambahkan verifikasi petugas untuk invoice sandbox dengan audit bukti. Lanjutkan dengan uji langsung DOKU sandbox dan perubahan paket. [Master Development Plan](docs/plan.md#11--billing-dan-subscription)

Bagian berikut mencatat handover pada baseline commit 16c9ad7.

## 1. Ringkasan Status & Git History

Semua **15 menu sidebar pelanggan** beserta `/monitoring/stores` dan `/products/:productId` (6 tab) sudah selesai diimplementasikan di `apps/web/` menggunakan data simulasi (`Simulated`). **Backend (`backend/`), kontrak HTTP (`contracts/openapi/`), dan dashboard internal NEXORA belum dibuat.**

Commit di branch `main` (sebelum dokumen ini):
- `96acb17` `docs: add NEXORA PRD, architecture, and verified design system`
- `3d34235` `feat(web): scaffold React app shell, crisp cool neutral tokens, and overview slice`
- `a719322` `feat(web): build Products, Opportunity Discovery, and Customer Discovery views`
- `b2c0449` `feat(web): complete all remaining NEXORA workspace screens`

---

## 2. Dokumen Sumber Kebenaran

| File | Isi & Fungsi |
|---|---|
| [PRD-NEXORA.md](docs/PRD-NEXORA.md) | PRD v2.4: kebutuhan produk, peran & izin (§3), ruang lingkup MVP (§4), entitas, kontrak layar, kuota, dan aturan data. |
| [SPESIFIKASI-NEXORA-v2.md](docs/SPESIFIKASI-NEXORA-v2.md) | Kriteria penerimaan MVP v2.4 (`DATA-01/02`, `TREND-01/02`, `OPP-01/02`, `SEG-01/02`, `SEARCH-01/02`, `DISC-03/04`, `CAT-11/12`, `COM-11/12/13`, `CI-08`, `AI-10–15`, `BIL-07/08`). |
| [NEXORA-PAGE-HIERARCHY.md](docs/NEXORA-PAGE-HIERARCHY.md) | Hierarki 6 grup / 15 menu sidebar, alur kerja pelanggan, Evidence Drawer, Settings → Billing (DOKU), dan dashboard internal. |
| [architecture.md](docs/architecture.md) | Arsitektur greenfield modular monolith (Go + PostgreSQL + River + React SPA + S3-compatible storage + DOKU Checkout hosted). |
| [RENCANA-IMPLEMENTASI-NEXORA.md](docs/RENCANA-IMPLEMENTASI-NEXORA.md) | Urutan tahap implementasi dari Tahap 0 (Validasi) hingga Tahap 6 (Pilot). |
| [DESIGN.md](docs/DESIGN.md) | **Terkunci (v1.1)**: Design system **Crisp Cool Neutral** murni, ramp warna OKLCH in-gamut sRGB, matriks kontras WCAG 2.1 terukur, tipografi, layout shell, tema Apache ECharts, dan starter `tokens.css`. |
| [DESIGN-SYSTEM-REFERENCES.md](docs/DESIGN-SYSTEM-REFERENCES.md) | Mapping seluruh layar ke referensi web B2B SaaS Mobbin. Koleksi privat: [NEXORA · referensi](https://mobbin.com/collections/f4969c4b-f46b-4c15-85f1-b9f3a2541bdd/mobile/screens?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp) (32/33 layar tersimpan; 1 layar `folk` gagal disimpan oleh endpoint Mobbin). |

---

## 3. Keputusan Desain & Produk yang Terkunci

1. **Arah visual (Opsi A)**:
   - Shell navigasi terkelompok, segmented control cakupan data, baris tab horizontal, filter URL global, toggle `Chart | Table` dan `Count | Percentage`, serta **Evidence Drawer** mengikuti pola **Searchable** dan **Customer.io**.
   - Grid KPI/benchmark bergaris hairline dan pita referensi median mengikuti **Stripe**.
   - Meter kuota di kaki sidebar, grafik pemakaian, dan input konteks `@` pada **Ask AI** mengikuti **Braintrust**.
2. **Color system: Crisp Cool Neutral murni (tanpa royal indigo/cobalt)**:
   - Permukaan: `#ffffff` (`bg-page`), `#f9fafc` (`bg-surface`), `#f0f2f6` (`bg-sunken` / `accent-subtle`), separator `#e2e5ea`.
   - Aksi primer & penekanan aktif: tinta gelap arang `#14171d` (`accent-solid`), hover `#24282f`, active `#070a0f`. **Dilarang menambahkan aksen biru/indigo/cobalt di chrome UI.**
   - Status semantik hanya untuk makna status, sentimen, dan peringatan: Emerald (`positive`), Amber (`warning`), Red (`danger`).
   - Penanda interaksi tanpa biru: tombol primer gelap solid, garis bawah `2px` pada tab aktif, latar `#f0f2f6` + bobot `600` di sidebar aktif, class `.nexora-link` (`underline` `from-font`) pada tautan inline.
3. **Disiplin token warna**:
   - Komponen (`apps/web/src/components/` dan `apps/web/src/features/`) **hanya** boleh memakai utility Tier 2 semantic token (`bg-bg-page`, `text-text-primary`, `border-separator`, `bg-positive-subtle`, dsb.). Jangan gunakan utility warna primitif mentah (`neutral-*`, `indigo-*`, `cobalt-*`, `emerald-*`, `amber-*`, `red-*`).
4. **Pembayaran**:
   - MVP memakai **DOKU Checkout hosted non-SNAP** (satu invoice per periode, renewal manual). **Tidak ada form kartu kredit di aplikasi NEXORA.**

---

## 4. Peta Implementasi `apps/web/`

Stack: React 19, TypeScript strict, Vite 7, Tailwind CSS v4 (`@tailwindcss/vite`), React Router v7, TanStack Query v5, TanStack Table v8, Apache ECharts v6 (`echarts/core`), `lucide-react`.

### Core & Shell
- `apps/web/src/styles/tokens.css` — Token Tailwind v4 `@theme`, `:root`, `.tabular-nums`, `.nexora-link`.
- `apps/web/src/lib/navigation.ts` — Definisi 6 grup, 15 menu sidebar, dan 6 tab Product Detail.
- `apps/web/src/lib/scope.ts` — Hook `useGlobalScope()` dan helper `buildScopedPath()` (sinkronisasi URL: `workspace`, `brand`, `mode`, `period`, `tz`, `product`, `platform`, `store`).
- `apps/web/src/lib/echarts-theme.ts` — Registrasi tree-shaken `LineChart`, `BarChart`, `ScatterChart`, `MarkAreaComponent`, `MarkLineComponent`, dan `NEXORA_CHART_COLORS`.
- `apps/web/src/components/ui/` — `Button.tsx`, `Badge.tsx`, `Card.tsx`, `SegmentedControl.tsx`.
- `apps/web/src/components/layout/` — `AppShell.tsx` (context `useShellOverlays()`), `GroupedSidebar.tsx` (`240px` / `60px` rail + quota footer), `GlobalFilterBar.tsx` (`52px` sticky, `Simulated` badge, `run_id`, `Ask AI`).
- `apps/web/src/components/overlays/` — `EvidenceDrawer.tsx` (`560px` slide-over, full-page dengan `Back` di mobile, filter lokal di-reset saat pindah kartu, fokus dipulihkan saat tutup), `AskAiSidePanel.tsx` (`380px` right-docked, mewarisi filter tanpa mengubah URL asal, `Observation`/`Hypothesis`/`Suggested Test`, konfirmasi simpan ke `Decisions`).
- `apps/web/src/App.tsx` — Seluruh rute terhubung langsung (tidak ada lagi `RoutePlaceholderPage.tsx`).

### Halaman & Modul Fitur (15 Menu + Sub-rute)
| Route | Komponen | Mock Data | Catatan Perilaku Utama |
|---|---|---|---|
| `/overview` | `features/overview/OverviewPage.tsx` | `mockData.ts` | 4 KPI hairline (`Serum A` 70 unit, 11 review, 3.7 rating, 4/20 tutup bocor; `Parfum Mini` 36/300), `TrendChartCard` (`Chart \| Table`, `Count \| Percentage`, `Exclude Video V`), `PriorityProductsTable`. |
| `/opportunities` | `features/opportunities/OpportunitiesPage.tsx` | `mockOpportunitiesData.ts` | `OpportunityMatrixCard` ECharts scatter + toggle `Chart \| Table`, cluster `Insufficient Data` terpisah, filter 5 status katalog (`OPP-01/02`), `Ready to test` vs `Monitor list`. |
| `/insights` | `features/insights/AiInsightsPage.tsx` | `mockInsightsData.ts` | Tab `Analysis Library` (3 template, tolak tanggal kosong `AI-12`), `Saved Results` (toggle pratinjau gagal AI), `Decisions` (koreksi tanggal efektif menandai `Needs re-evaluation`). |
| `/trends` | `features/analysis/MarketTrendsPage.tsx` | `mockAnalysisData.ts` | Memakai ulang `TrendChartCard`, tabel perubahan jumlah & pangsa bersamaan (`TREND-01`), status konsentrasi utas termasuk `Not measurable` (`TREND-02`). |
| `/audiences` | `features/analysis/AudienceInsightsPage.tsx` | `mockAnalysisData.ts` | Tab `Conversation Needs` (`SEG-02` unique count) & `Customer Segments` (toggle `Daily units only` vs `Licensed tx IDs connected`, `SEG-01`). |
| `/products` | `features/products/ProductsPage.tsx` | `mockProductsData.ts` | Tab `By product` / `By store` (`?view=stores`), banner ringkasan impor, inline `Add product`, tautan `Manage stores`. |
| `/products/:productId` | `features/products/ProductDetailPage.tsx` | `mockProductsData.ts` | 6 tab `?tab=`: `Overview`, `Stores`, `Listings` (resolusi `L-C` bundle `CAT-11`/`CI-08`), `Feedback` (`COM-12`/`COM-13`), `Benchmark`, `AI Insights`. |
| `/voice` | `features/analysis/CustomerVoicePage.tsx` | `mockAnalysisData.ts` | Matrix tema & sentimen lintas produk (`COM-12`), catatan `COM-13` (`"mau retur"` bukan retur aktual). |
| `/competitors` | `features/analysis/CompetitorsPage.tsx` | `mockAnalysisData.ts` | Pembanding produk setara vs size mismatch, catatan volume kompetitor di luar MVP. |
| `/discovery` | `features/discovery/CustomerDiscoveryPage.tsx` | `mockDiscoveryData.ts` | Inbox 3 panel ala Quo, chip interpretasi pencarian (`SEARCH-01`), pratinjau izin `Sales Admin (Toko A)` (`CAT-12`), kutipan read-only + koreksi intent, catatan `@mention` (`SEARCH-02`), `Log reply` (`DISC-04`). |
| `/streams/social` | `features/streams/SocialStreamPage.tsx` | `mockStreamsData.ts` | `All \| Replies`, `—` untuk field tak tersedia vs `0` nyata, afiliasi `Unknown` (`SL-13`), profil tak tersedia. |
| `/streams/reviews` | `features/streams/ReviewStreamPage.tsx` | `mockStreamsData.ts` | Distribusi bintang, reviewer tersamarkan, review tanpa varian, rating tanpa teks. |
| `/monitoring`, `/monitoring/stores` | `features/management/MonitoredAssetsPage.tsx` | `mockManagementData.ts` | 4 tab (`Keywords`, `Hashtags`, `Social accounts`, `Stores`), `/monitoring/stores` langsung buka `Stores`, mode `Viewer` read-only. |
| `/integrations` | `features/management/IntegrationsPage.tsx` | `mockManagementData.ts` | Direktori `Social media` & `Marketplaces`, notice Owner-only, tautan `Fix in Listings`. |
| `/reports` | `features/reports/ReportsPage.tsx` | `mockManagementData.ts` | Jadwal & pemicu laporan, status sumber terlambat (`AI-14`), tombol `Download CSV` nyata (`nexora-store-comparison.csv`). |
| `/settings` | `features/settings/SettingsPage.tsx` | `mockSettingsData.ts` | Dual-rail: `Workspace`, `Brands`, `Members` (RBAC + panel `Sales Admin` scope), `Notifications`, `Billing` (5 status DOKU Checkout + tabel invoice). |

---

## 5. Verifikasi & Catatan Lingkungan

Yang **sudah diverifikasi**:
- Typecheck & build produksi:
  ```bash
  ./apps/web/node_modules/.bin/tsc -b apps/web/tsconfig.json && ./apps/web/node_modules/.bin/vite build apps/web
  ```
  Exit code `0` (`dist/assets/index-CJihG83a.css` `27.75 kB`, `vendor-react` `51.80 kB`, `index` `491.09 kB`, `vendor-echarts` `566.12 kB`).
- Disiplin token warna:
  ```bash
  grep -rnE '(bg|text|border|ring|outline)-(neutral|indigo|cobalt|emerald|amber|red)-[0-9]' apps/web/src/components apps/web/src/features
  ```
  Hasil: **0 temuan**.

Yang **belum diverifikasi / catatan teknis**:
- **Belum dibuka dan diklik langsung di browser** (hanya verifikasi statis `tsc`, `vite build`, dan `grep`). Lakukan visual & interaction QA di browser saat menjalankan `pnpm --dir apps/web dev`.
- Di lingkungan sandbox, `pnpm run build` gagal dengan `EROFS` karena symlink store pnpm read-only; gunakan biner `./apps/web/node_modules/.bin/tsc` dan `vite` langsung bila bekerja di sandbox. Di terminal lokal normal, `pnpm --dir apps/web dev` dapat dipakai langsung.
- Vite masih menampilkan peringatan chunk >500 kB pada `vendor-echarts` (bisa ditangani nanti dengan lazy-loading chart atau per-route code splitting).
- Seluruh data di `apps/web/` saat ini adalah **mock/fixture lokal** (belum ada HTTP client generated dari OpenAPI maupun state persistence backend).

---

## 6. Aturan Domain yang Tidak Boleh Dilanggar

1. **Jangan campur pembagi metrik**: unit terjual (`70`), review (`11`), dan mention sosial (`20`) selalu memiliki denominator terpisah (jangan hitung `4/70` sebagai tingkat cacat).
2. **Isolasi tenant (`workspace_id`)**: setiap tabel tenant wajib membawa `workspace_id`, gunakan composite FK, dan PostgreSQL RLS dengan role non-owner tanpa `BYPASSRLS`.
3. **Konsistensi publikasi (`analysis run`)**: Overview, drill-down Evidence, export, dan Decisions harus terikat pada `run_id` yang sama.
4. **Integritas bukti & teks sumber**: jangan memodifikasi teks asli kutipan pelanggan; koreksi manusia disimpan terpisah. Jika izin dicabut, jangan tampilkan teks atau metadata sumber.
5. **Kejujuran data kosong**: `null` / pembagi nol tidak boleh dirender sebagai `0` atau `0%`; gunakan `Insufficient Data`, `Unavailable`, atau `—` (field tidak disediakan sumber).
6. **Pembayaran DOKU**: redirect browser hanya membaca status invoice. Webhook dengan tanda tangan valid menjadwalkan rekonsiliasi `Check Status`. Backend memberi akses maksimal sekali per periode setelah rekonsiliasi berhasil.

---

## 7. Prioritas Langkah Berikutnya

1. **Tahap 1 Backend & Kontrak** (sesuai [architecture.md](docs/architecture.md) §2–5 & [RENCANA-IMPLEMENTASI-NEXORA.md](docs/RENCANA-IMPLEMENTASI-NEXORA.md)):
   - Buat `contracts/openapi/` untuk route utama (`/api/workspaces/{workspaceId}/*` dan `POST /webhooks/doku`) + generate TypeScript client untuk `apps/web/`.
   - Inisialisasi `backend/` (Go module, `chi`, `pgx`, `sqlc`, migrasi SQL berversi, `River` queue, mode `nexora api` dan `nexora worker`).
   - Implementasikan modul fondasi: `platform`, `identity` (OIDC, session cookie HttpOnly/Secure/SameSite, CSRF, membership + Sales Admin grant, PostgreSQL RLS).
2. **Tahap 2 Alur Pertama End-to-End**:
   - `catalog` + `ingestion` + `intelligence` untuk fixture `Serum A` (`70` unit, `11` review, rating `3.7`, `1/20` → `4/20`).
   - Ganti mock data `Overview`, `Products`, dan `EvidenceDrawer` di `apps/web/` dengan TanStack Query + OpenAPI client.
3. **Validasi Sandbox DOKU** melalui `POST /api/webhooks/doku` dan Check Status dengan akun sandbox.
4. **Dashboard Internal NEXORA** (di luar sidebar pelanggan: Acquisition Funnel, Pilot Progress, North Star, Health, Pilot Outcome, Renewal Rate) dan **QA browser** pada `apps/web/`.

### Keputusan Terbuka yang Perlu Dikonfirmasi User
- Provider OIDC dan provider/model AI yang akan dipakai di MVP.
- Ketersediaan sampel ekspor nyata dua toko (Shopee & TikTok Shop) serta izin komersial setiap sumber.
- Metode pembayaran DOKU aktif, aturan pembayaran terlambat, refund, dan apakah verifikasi manual `BIL-08` tetap wajib di produksi.
