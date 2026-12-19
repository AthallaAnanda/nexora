export interface CategoryTrendRow {
  id: string;
  topic: string;
  category: string;
  prevRatio: string;
  currRatio: string;
  countDeltaLabel: string;
  shareDeltaLabel: string;
  concentrationStatus: 'concentrated' | 'distributed' | 'unmeasurable';
  concentrationNote: string;
  evidenceIds: string[];
}

export interface AudienceNeedRow {
  id: string;
  needLabel: string;
  uniqueCount: number;
  sharePct: number;
  sampleQuote: string;
}

export interface CustomerVoiceRow {
  id: string;
  theme: string;
  productName: string;
  category: 'Reasons to buy' | 'Reasons to avoid' | 'Variant requests' | 'Quality complaints';
  positivePct: number;
  neutralPct: number;
  negativePct: number;
  mentions: number;
  evidenceIds: string[];
}

export const CATEGORY_TREND_ROWS: CategoryTrendRow[] = [
  {
    id: 'trd-mini',
    topic: 'Ukuran mini / travel size',
    category: 'Fragrance',
    prevRatio: '12 / 200 (6.0%)',
    currRatio: '36 / 300 (12.0%)',
    countDeltaLabel: '+200% count',
    shareDeltaLabel: '+6.0 pp share',
    concentrationStatus: 'concentrated',
    concentrationNote: 'Video V menyumbang 24/100 mention (tanpa V = 6.0%)',
    evidenceIds: ['EV-PAR-01', 'EV-PAR-02'],
  },
  {
    id: 'trd-longwear',
    topic: 'Tahan lama / seharian',
    category: 'Fragrance',
    prevRatio: '10 / 100 (10.0%)',
    currRatio: '30 / 500 (6.0%)',
    countDeltaLabel: '+200% count',
    shareDeltaLabel: '−4.0 pp share',
    concentrationStatus: 'distributed',
    concentrationNote: 'Tersebar di 18 utas independen (TREND-01)',
    evidenceIds: ['EV-PAR-03'],
  },
  {
    id: 'trd-pump',
    topic: 'Tutup pipet & kebocoran',
    category: 'Skincare',
    prevRatio: '1 / 20 (5.0%)',
    currRatio: '4 / 20 (20.0%)',
    countDeltaLabel: '+300% count',
    shareDeltaLabel: '+15.0 pp share',
    concentrationStatus: 'unmeasurable',
    concentrationNote: 'ID utas induk tidak tersedia pada sebagian ekspor',
    evidenceIds: ['EV-SER-01', 'EV-SER-02'],
  },
];

export const AUDIENCE_NEED_ROWS: AudienceNeedRow[] = [
  {
    id: 'need-trial',
    needLabel: 'Try before committing to full size',
    uniqueCount: 24,
    sharePct: 48,
    sampleQuote: 'Pengen coba dulu ukuran 10 ml sebelum beli botol besar.',
  },
  {
    id: 'need-travel',
    needLabel: 'Portable for commuting & traveling',
    uniqueCount: 19,
    sharePct: 38,
    sampleQuote: 'Mini buat coba dan dibawa traveling biar masuk pouch.',
  },
  {
    id: 'need-value',
    needLabel: 'Value-for-money / refill option',
    uniqueCount: 14,
    sharePct: 28,
    sampleQuote: 'Beli karena murah dan lebih hemat kalau ada refill.',
  },
  {
    id: 'need-leakproof',
    needLabel: 'Leak-proof packaging reliability',
    uniqueCount: 11,
    sharePct: 22,
    sampleQuote: 'Harus aman nggak bocor waktu ditaruh di tas kerja.',
  },
];

export const REPEAT_COHORTS = [
  { segment: 'Single-purchase buyers', uniqueCustomers: 184, repeatRate: '0%', orders: 184 },
  { segment: '2+ order repeat buyers', uniqueCustomers: 42, repeatRate: '18.6%', orders: 97 },
  { segment: 'Travel-size first buyers', uniqueCustomers: 29, repeatRate: '27.6%', orders: 41 },
];

export const CUSTOMER_VOICE_ROWS: CustomerVoiceRow[] = [
  {
    id: 'cv-1',
    theme: 'Ukuran mini 10 ml praktis',
    productName: 'Parfum Mini 10 ml',
    category: 'Variant requests',
    positivePct: 80,
    neutralPct: 7,
    negativePct: 13,
    mentions: 60,
    evidenceIds: ['EV-PAR-01', 'EV-PAR-02'],
  },
  {
    id: 'cv-2',
    theme: 'Tutup pipet botol bocor',
    productName: 'Serum A 30 ml',
    category: 'Quality complaints',
    positivePct: 10,
    neutralPct: 15,
    negativePct: 75,
    mentions: 20,
    evidenceIds: ['EV-SER-01', 'EV-SER-02'],
  },
  {
    id: 'cv-3',
    theme: 'Tekstur ringan cepat meresap',
    productName: 'Serum A 30 ml',
    category: 'Reasons to buy',
    positivePct: 82,
    neutralPct: 12,
    negativePct: 6,
    mentions: 17,
    evidenceIds: ['EV-SER-03'],
  },
  {
    id: 'cv-4',
    theme: 'Judul toko kurang jelas ukuran ml',
    productName: 'Parfum Mini 10 ml',
    category: 'Reasons to avoid',
    positivePct: 8,
    neutralPct: 42,
    negativePct: 50,
    mentions: 12,
    evidenceIds: ['EV-PAR-02'],
  },
];

export const COMPETITOR_ROWS = [
  {
    aspect: 'Ukuran (travel friendliness)',
    ownSat: 80,
    peerSat: 82,
    ownSample: 60,
    peerSample: 100,
    diffPp: -2,
  },
  {
    aspect: 'Tutup / Sprayer quality',
    ownSat: 60,
    peerSat: 65,
    ownSample: 40,
    peerSample: 100,
    diffPp: -5,
  },
  {
    aspect: 'Harga (value perception)',
    ownSat: 50,
    peerSat: 75,
    ownSample: 20,
    peerSample: 100,
    diffPp: -25,
  },
];
