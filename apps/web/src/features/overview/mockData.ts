import type { EvidenceRecord } from '@/components/overlays/EvidenceDrawer';
import type { DataScopeMode } from '@/lib/scope';

export interface KpiMetricItem {
  id: string;
  scope: DataScopeMode;
  label: string;
  value: string;
  deltaLabel: string;
  deltaTone: 'positive' | 'negative' | 'neutral';
  denominator: string;
  syncNote: string;
  evidenceTitle: string;
  evidenceIds: string[];
}

export interface PriorityProductRow {
  productId: string;
  name: string;
  category: string;
  unitsSold: number;
  reviewCount: number;
  avgRating: number;
  mentionCount: number;
  negativeMentions: number;
  topTheme: string;
  status: 'needs-review' | 'sku-ambiguous' | 'concentrated';
  statusLabel: string;
  evidenceIds: string[];
}

export interface TrendPoint {
  date: string;
  currentCount: number;
  previousCount: number;
  currentSharePct: number;
  previousSharePct: number;
  medianSharePct: number;
  withoutDominantThreadCount: number;
  withoutDominantThreadPct: number;
}

export const OVERVIEW_EVIDENCE: EvidenceRecord[] = [
  {
    id: 'EV-PAR-04',
    source: 'Instagram',
    authorLabel: '@jelajah.rani',
    productName: 'Parfum Mini 10 ml',
    timestamp: '2026-12-11 15:30 WIB',
    sentiment: 'positive',
    theme: 'Ukuran travel',
    quote: 'Ukuran 10 ml praktis dibawa buat liburan akhir pekan.',
    highlightedPhrase: 'praktis dibawa',
    isSimulated: true,
    sourceUrlLabel: 'instagram/post/ev-par-04',
  },
  {
    id: 'EV-SER-01',
    source: 'Shopee',
    authorLabel: 'Masked buyer',
    productName: 'Serum A 30 ml',
    timestamp: '2026-12-17 14:12 WIB',
    sentiment: 'negative',
    theme: 'Tutup bocor',
    quote: 'Kualitas serumnya cocok di kulit, tapi pas sampai tutup botol agak bocor di dalam pouch.',
    highlightedPhrase: 'tutup botol agak bocor',
    isSimulated: true,
    sourceUrlLabel: 'shopee/review/ev-ser-01',
  },
  {
    id: 'EV-SER-02',
    source: 'TikTok',
    authorLabel: '@skincare.nadia',
    productName: 'Serum A 30 ml',
    timestamp: '2026-12-16 19:40 WIB',
    sentiment: 'negative',
    theme: 'Tutup bocor',
    quote: 'Udh repurchase kedua kali, serumnya aman tapi tutup pipetnya bocor pas dibawa traveling.',
    highlightedPhrase: 'tutup pipetnya bocor',
    isSimulated: true,
    sourceUrlLabel: 'tiktok/comment/ev-ser-02',
  },
  {
    id: 'EV-SER-03',
    source: 'TikTok Shop',
    authorLabel: 'Masked buyer',
    productName: 'Serum A 30 ml',
    timestamp: '2026-12-15 09:05 WIB',
    sentiment: 'positive',
    theme: 'Tekstur cepat meresap',
    quote: 'Tekstur ringan dan cepat meresap, pengiriman aman pakai bubble wrap tebal.',
    highlightedPhrase: 'ringan dan cepat meresap',
    isSimulated: true,
    sourceUrlLabel: 'tiktokshop/review/ev-ser-03',
  },
  {
    id: 'EV-PAR-01',
    source: 'TikTok',
    authorLabel: '@wangiharian',
    productName: 'Parfum Mini 10 ml',
    timestamp: '2026-12-18 20:15 WIB',
    sentiment: 'positive',
    theme: 'Ukuran mini 10 ml',
    quote: 'Ada yg mini ga kak? Pengen coba dulu varian 10 ml buat dibawa traveling.',
    highlightedPhrase: 'mini buat dibawa traveling',
    isSimulated: true,
    sourceUrlLabel: 'tiktok/comment/ev-par-01',
  },
  {
    id: 'EV-PAR-02',
    source: 'Instagram',
    authorLabel: '@dina.r',
    productName: 'Parfum Mini 10 ml',
    timestamp: '2026-12-17 11:20 WIB',
    sentiment: 'neutral',
    theme: 'Kejelasan ukuran listing',
    quote: 'Spill link ukuran kecil dong, di judul toko B belum ditulis 10 ml soalnya.',
    highlightedPhrase: 'belum ditulis 10 ml',
    isSimulated: true,
    sourceUrlLabel: 'instagram/comment/ev-par-02',
  },
  {
    id: 'EV-PAR-03',
    source: 'TikTok',
    authorLabel: '@raka.m',
    productName: 'Parfum Mini 10 ml',
    timestamp: '2026-12-14 16:08 WIB',
    sentiment: 'negative',
    theme: 'Tutup sprayer',
    quote: 'Wanginya enak tapi semprotan tutup kadang macet setelah seminggu pakai.',
    highlightedPhrase: 'semprotan tutup kadang macet',
    isSimulated: true,
    sourceUrlLabel: 'tiktok/comment/ev-par-03',
  },
];

export const OVERVIEW_KPIS: KpiMetricItem[] = [
  {
    id: 'kpi-mentions',
    scope: 'market',
    label: 'Mention Volume (Mini / Travel)',
    value: '36',
    deltaLabel: '+200% count · +6 pp share',
    deltaTone: 'neutral',
    denominator: '36 / 300 percakapan kategori (prev: 12 / 200)',
    syncNote: 'Social sources synced 12m ago',
    evidenceTitle: 'Mention Volume · Parfum Mini 10 ml',
    evidenceIds: ['EV-PAR-01', 'EV-PAR-02', 'EV-PAR-03'],
  },
  {
    id: 'kpi-sentiment',
    scope: 'combined',
    label: 'Aspect Satisfaction (Ukuran)',
    value: '80%',
    deltaLabel: '-2 pp vs category',
    deltaTone: 'negative',
    denominator: '48 positif / 60 ulasan aspek (pembanding: 82%)',
    syncNote: 'Reviews synced 18m ago',
    evidenceTitle: 'Aspect Satisfaction · Ukuran',
    evidenceIds: ['EV-PAR-01', 'EV-PAR-02', 'EV-SER-03'],
  },
  {
    id: 'kpi-units',
    scope: 'business',
    label: 'Units Sold (My Business Data)',
    value: '70',
    deltaLabel: 'Read-only commerce',
    deltaTone: 'neutral',
    denominator: 'Serum A 30 ml · 2 toko terpetakan',
    syncNote: 'CSV import verified 19 Dec 2026',
    evidenceTitle: 'Units Sold & Listing Context · Serum A',
    evidenceIds: ['EV-SER-01', 'EV-SER-03'],
  },
  {
    id: 'kpi-rating',
    scope: 'business',
    label: 'Average Store Rating',
    value: '3.7',
    deltaLabel: 'Verified store reviews',
    deltaTone: 'neutral',
    denominator: '11 ulasan terverifikasi (pembagi terpisah dari unit)',
    syncNote: 'Shopee & TikTok Shop synced',
    evidenceTitle: 'Store Rating · Serum A',
    evidenceIds: ['EV-SER-01', 'EV-SER-03'],
  },
];

export const TREND_SERIES: TrendPoint[] = [
  { date: 'Day 1', currentCount: 2, previousCount: 2, currentSharePct: 5.5, previousSharePct: 5.8, medianSharePct: 6.0, withoutDominantThreadCount: 2, withoutDominantThreadPct: 5.5 },
  { date: 'Day 2', currentCount: 3, previousCount: 2, currentSharePct: 6.2, previousSharePct: 5.5, medianSharePct: 6.0, withoutDominantThreadCount: 3, withoutDominantThreadPct: 6.2 },
  { date: 'Day 3', currentCount: 3, previousCount: 1, currentSharePct: 6.5, previousSharePct: 5.2, medianSharePct: 6.0, withoutDominantThreadCount: 2, withoutDominantThreadPct: 5.9 },
  { date: 'Day 4', currentCount: 4, previousCount: 2, currentSharePct: 7.4, previousSharePct: 6.0, medianSharePct: 6.0, withoutDominantThreadCount: 2, withoutDominantThreadPct: 6.0 },
  { date: 'Day 5', currentCount: 11, previousCount: 2, currentSharePct: 18.2, previousSharePct: 6.1, medianSharePct: 6.0, withoutDominantThreadCount: 2, withoutDominantThreadPct: 6.0 },
  { date: 'Day 6', currentCount: 8, previousCount: 2, currentSharePct: 14.5, previousSharePct: 6.3, medianSharePct: 6.0, withoutDominantThreadCount: 1, withoutDominantThreadPct: 5.8 },
  { date: 'Day 7', currentCount: 5, previousCount: 1, currentSharePct: 11.8, previousSharePct: 6.0, medianSharePct: 6.0, withoutDominantThreadCount: 0, withoutDominantThreadPct: 6.0 },
];

export const PRIORITY_PRODUCTS: PriorityProductRow[] = [
  {
    productId: 'serum-a-30ml',
    name: 'Serum A 30 ml',
    category: 'Skincare',
    unitsSold: 70,
    reviewCount: 11,
    avgRating: 3.7,
    mentionCount: 20,
    negativeMentions: 4,
    topTheme: 'Tutup bocor (1/20 → 4/20)',
    status: 'needs-review',
    statusLabel: 'Needs review',
    evidenceIds: ['EV-SER-01', 'EV-SER-02', 'EV-SER-03'],
  },
  {
    productId: 'parfum-mini-10ml',
    name: 'Parfum Mini 10 ml',
    category: 'Fragrance',
    unitsSold: 124,
    reviewCount: 100,
    avgRating: 4.3,
    mentionCount: 36,
    negativeMentions: 6,
    topTheme: 'Permintaan ukuran mini (36/300)',
    status: 'concentrated',
    statusLabel: '1 thread spike',
    evidenceIds: ['EV-PAR-01', 'EV-PAR-02', 'EV-PAR-03'],
  },
  {
    productId: 'parfum-bundle-2x10ml',
    name: 'Parfum M10 Duo Bundle (2 × 10 ml)',
    category: 'Fragrance',
    unitsSold: 18,
    reviewCount: 9,
    avgRating: 4.1,
    mentionCount: 7,
    negativeMentions: 1,
    topTheme: 'Ukuran 10 ml vs bundel 2 × 10 ml',
    status: 'sku-ambiguous',
    statusLabel: 'SKU ambiguous',
    evidenceIds: ['EV-PAR-02'],
  },
];

export function getEvidenceByIds(ids: string[]) {
  const set = new Set(ids);
  return OVERVIEW_EVIDENCE.filter((item) => set.has(item.id));
}
