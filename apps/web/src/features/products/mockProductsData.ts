export type ProductMappingState = 'mapped' | 'needs-title-check' | 'sku-ambiguous' | 'unmapped';

export interface MasterProduct {
  productId: string;
  name: string;
  category: string;
  unitsSold: number;
  reviewCount: number;
  avgRating: number | null;
  mentionCount: number;
  negativeMentions: number;
  storesMapped: number;
  status: ProductMappingState;
  statusLabel: string;
  statusNote: string;
  evidenceIds: string[];
}

export interface StoreSummary {
  storeId: string;
  name: string;
  platform: 'Shopee' | 'TikTok Shop';
  unitsSold: number;
  avgRating: number;
  reviewCount: number;
  positivePct: number;
  neutralPct: number;
  negativePct: number;
  topKeyword: string;
  topComplaint: string;
  status: 'Active' | 'Paused';
  productIds: string[];
}

export interface ProductListingRow {
  id: string;
  productId: string;
  storeId: string;
  storeName: string;
  platform: 'Shopee' | 'TikTok Shop';
  listingCode: string;
  listingTitle: string;
  sku: string;
  variantLabel: string;
  volumeMl: number | null;
  priceIdr: number;
  pricePerMlBlockedReason?: string;
  mappingStatus: 'matched' | 'ambiguous' | 'unmapped';
  titleCheckNote?: string;
  unitsSold: number;
}

export interface BenchmarkAspectRow {
  aspect: string;
  positive: number;
  neutral: number;
  negative: number;
  mentioned: number;
  ownSatisfactionPct: number;
  competitorSatisfactionPct: number;
  diffPp: number;
  sampleNote: string;
}

export interface FeedbackBucket {
  id: 'reasons-to-buy' | 'reasons-to-avoid' | 'variant-requests' | 'quality-complaints';
  label: string;
  count: number;
  tone: 'positive' | 'danger' | 'neutral' | 'warning';
  examples: string[];
}

export const IMPORT_SUMMARY = {
  acceptedRows: 212,
  rejectedRows: 3,
  needsMappingSkus: 1,
  lastImportAt: '19 Dec 2026 · 18:42 WIB',
  targetProductId: 'parfum-bundle-2x10ml',
};

export const INITIAL_MASTER_PRODUCTS: MasterProduct[] = [
  {
    productId: 'serum-a-30ml',
    name: 'Serum A 30 ml',
    category: 'Skincare',
    unitsSold: 70,
    reviewCount: 11,
    avgRating: 3.7,
    mentionCount: 20,
    negativeMentions: 4,
    storesMapped: 2,
    status: 'mapped',
    statusLabel: 'Mapped',
    statusNote: 'Tema tutup bocor naik dari 1/20 ke 4/20 mention sosial.',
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
    storesMapped: 2,
    status: 'needs-title-check',
    statusLabel: 'Title check',
    statusNote: 'Judul listing Toko B belum menyebut ukuran 10 ml (COM-11).',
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
    storesMapped: 1,
    status: 'sku-ambiguous',
    statusLabel: 'SKU ambiguous',
    statusNote: 'Pasangan bundel 2 × 10 ml menahan peringkat harga per ml (CAT-11, CI-08).',
    evidenceIds: ['EV-PAR-02'],
  },
  {
    productId: 'sunscreen-matte-50ml',
    name: 'Sunscreen Matte 50 ml',
    category: 'Skincare',
    unitsSold: 0,
    reviewCount: 0,
    avgRating: null,
    mentionCount: 15,
    negativeMentions: 2,
    storesMapped: 0,
    status: 'unmapped',
    statusLabel: 'Unmapped',
    statusNote: 'Belum ada listing toko terhubung untuk SKU ini.',
    evidenceIds: ['EV-PAR-01'],
  },
];

export const STORE_SUMMARIES: StoreSummary[] = [
  {
    storeId: 'shopee-official',
    name: 'Shopee · Aurora Official',
    platform: 'Shopee',
    unitsSold: 112,
    avgRating: 4.1,
    reviewCount: 64,
    positivePct: 68,
    neutralPct: 14,
    negativePct: 18,
    topKeyword: 'ukuran 10 ml',
    topComplaint: 'Tutup botol bocor',
    status: 'Active',
    productIds: ['serum-a-30ml', 'parfum-mini-10ml', 'parfum-bundle-2x10ml'],
  },
  {
    storeId: 'tiktokshop-official',
    name: 'TikTok Shop · Aurora Beauty',
    platform: 'TikTok Shop',
    unitsSold: 100,
    avgRating: 4.0,
    reviewCount: 56,
    positivePct: 62,
    neutralPct: 20,
    negativePct: 18,
    topKeyword: 'travel size',
    topComplaint: 'Judul tanpa ukuran 10 ml',
    status: 'Active',
    productIds: ['serum-a-30ml', 'parfum-mini-10ml'],
  },
];

export const INITIAL_PRODUCT_LISTINGS: ProductListingRow[] = [
  {
    id: 'lst-ser-a',
    productId: 'serum-a-30ml',
    storeId: 'shopee-official',
    storeName: 'Shopee · Aurora Official',
    platform: 'Shopee',
    listingCode: 'L-S1',
    listingTitle: 'Aurora Brightening Serum A 30 ml',
    sku: 'AB-SER-30',
    variantLabel: '30 ml · Single',
    volumeMl: 30,
    priceIdr: 149000,
    mappingStatus: 'matched',
    unitsSold: 42,
  },
  {
    id: 'lst-ser-b',
    productId: 'serum-a-30ml',
    storeId: 'tiktokshop-official',
    storeName: 'TikTok Shop · Aurora Beauty',
    platform: 'TikTok Shop',
    listingCode: 'L-S2',
    listingTitle: 'Aurora Serum A Pipet 30 ml',
    sku: 'AB-SER-30-TT',
    variantLabel: '30 ml · Single',
    volumeMl: 30,
    priceIdr: 145000,
    mappingStatus: 'matched',
    unitsSold: 28,
  },
  {
    id: 'lst-par-a',
    productId: 'parfum-mini-10ml',
    storeId: 'shopee-official',
    storeName: 'Shopee · Aurora Official',
    platform: 'Shopee',
    listingCode: 'L-A',
    listingTitle: 'Aurora Eau de Parfum Mini 10 ml Travel Size',
    sku: 'AB-M10-SINGLE',
    variantLabel: '10 ml · Single',
    volumeMl: 10,
    priceIdr: 69000,
    mappingStatus: 'matched',
    unitsSold: 74,
  },
  {
    id: 'lst-par-b',
    productId: 'parfum-mini-10ml',
    storeId: 'tiktokshop-official',
    storeName: 'TikTok Shop · Aurora Beauty',
    platform: 'TikTok Shop',
    listingCode: 'L-B',
    listingTitle: 'Aurora Eau de Parfum Travel Edition',
    sku: 'AB-M10-TT',
    variantLabel: '10 ml · Single (in description)',
    volumeMl: 10,
    priceIdr: 69000,
    mappingStatus: 'matched',
    titleCheckNote: 'Judul belum memuat "10 ml" (hanya di deskripsi). Uji judul disarankan (COM-11).',
    unitsSold: 50,
  },
  {
    id: 'lst-par-c',
    productId: 'parfum-bundle-2x10ml',
    storeId: 'shopee-official',
    storeName: 'Shopee · Aurora Official',
    platform: 'Shopee',
    listingCode: 'L-C',
    listingTitle: 'Aurora Parfum M10 Duo Pack (2 × 10 ml)',
    sku: 'AB-M10-DUO',
    variantLabel: '2 × 10 ml · Bundle',
    volumeMl: null,
    priceIdr: 129000,
    pricePerMlBlockedReason: 'Size mismatch (bundle 2 × 10 ml vs single 10 ml)',
    mappingStatus: 'ambiguous',
    titleCheckNote: 'Bundel tidak otomatis digabung ke SKU 10 ml satuan (CAT-11).',
    unitsSold: 18,
  },
];

export const PRODUCT_BENCHMARK_ASPECTS: BenchmarkAspectRow[] = [
  {
    aspect: 'Ukuran',
    positive: 48,
    neutral: 4,
    negative: 8,
    mentioned: 60,
    ownSatisfactionPct: 80,
    competitorSatisfactionPct: 82,
    diffPp: -2,
    sampleNote: '60/100 ulasan aspek vs 100 ulasan pembanding setara',
  },
  {
    aspect: 'Tutup',
    positive: 24,
    neutral: 4,
    negative: 12,
    mentioned: 40,
    ownSatisfactionPct: 60,
    competitorSatisfactionPct: 65,
    diffPp: -5,
    sampleNote: '40/100 ulasan aspek · paling sering dikeluhkan',
  },
  {
    aspect: 'Harga',
    positive: 10,
    neutral: 4,
    negative: 6,
    mentioned: 20,
    ownSatisfactionPct: 50,
    competitorSatisfactionPct: 75,
    diffPp: -25,
    sampleNote: '20/100 ulasan aspek · selisih terbesar vs pembanding',
  },
];

export const PRODUCT_FEEDBACK_BUCKETS: FeedbackBucket[] = [
  {
    id: 'reasons-to-buy',
    label: 'Reasons to buy',
    count: 28,
    tone: 'positive',
    examples: [
      'Beli karena murah dan praktis masuk pouch traveling.',
      'Tekstur ringan dan cepat meresap tanpa lengket.',
    ],
  },
  {
    id: 'reasons-to-avoid',
    label: 'Reasons to avoid',
    count: 9,
    tone: 'neutral',
    examples: [
      'Judul listing Toko B kurang jelas ukuran ml-nya.',
      'Ragu beli online karena takut ukuran terlalu kecil.',
    ],
  },
  {
    id: 'variant-requests',
    label: 'Variant requests',
    count: 19,
    tone: 'warning',
    examples: [
      'Ada yang mini 10 ml ga kak buat coba dulu?',
      'Ditunggu varian refill pouch biar lebih hemat.',
    ],
  },
  {
    id: 'quality-complaints',
    label: 'Quality complaints',
    count: 16,
    tone: 'danger',
    examples: [
      'Tutup pipet botol agak bocor saat pengiriman.',
      'Semprotan sprayer kadang macet setelah seminggu pakai.',
    ],
  },
];

export function formatIdr(value: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value);
}
