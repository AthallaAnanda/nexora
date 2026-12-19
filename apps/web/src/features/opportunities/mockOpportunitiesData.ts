export type CatalogMatchStatus =
  | 'sku-matched'
  | 'complete-no-match'
  | 'ambiguous-pair'
  | 'partial-import'
  | 'not-connected';

export type OpportunityActionState = 'New' | 'Reviewing' | 'Testing' | 'Monitoring' | 'Dismissed';

export interface OpportunityItem {
  id: string;
  title: string;
  segment: string;
  demandSharePct: number;
  demandDenominator: string;
  satisfactionPct: number | null;
  satisfactionDenominator: string;
  catalogStatus: CatalogMatchStatus;
  catalogLabel: string;
  bucket: 'ready' | 'monitor';
  crossSourceCount: number;
  supportingCount: number;
  contradictingCount: number;
  recommendedAction: string;
  rationale: string;
  effortLevel: 'Low' | 'Medium' | 'High';
  concentratedThread?: boolean;
  insufficientData?: boolean;
  evidenceIds: string[];
}

export const CATALOG_STATUS_META: Record<
  CatalogMatchStatus,
  { label: string; tone: 'positive' | 'warning' | 'danger' | 'neutral' }
> = {
  'sku-matched': { label: 'SKU matched', tone: 'positive' },
  'complete-no-match': { label: 'Complete · no match', tone: 'neutral' },
  'ambiguous-pair': { label: 'Ambiguous pair', tone: 'warning' },
  'partial-import': { label: 'Partial import', tone: 'warning' },
  'not-connected': { label: 'Not connected', tone: 'danger' },
};

export const INITIAL_OPPORTUNITIES: OpportunityItem[] = [
  {
    id: 'opp-mini-10ml',
    title: 'Permintaan Ukuran Mini 10 ml',
    segment: 'Travel & trial buyers',
    demandSharePct: 12.0,
    demandDenominator: '36 / 300 percakapan',
    satisfactionPct: 80,
    satisfactionDenominator: '48 / 60 ulasan aspek',
    catalogStatus: 'sku-matched',
    catalogLabel: 'SKU matched',
    bucket: 'ready',
    crossSourceCount: 3,
    supportingCount: 36,
    contradictingCount: 6,
    recommendedAction: 'Test listing title on Toko B (add 10 ml)',
    rationale: 'SKU 10 ml sudah tersedia di Toko A & B. Judul Toko B belum menyebut 10 ml.',
    effortLevel: 'Low',
    concentratedThread: true,
    evidenceIds: ['EV-PAR-01', 'EV-PAR-02'],
  },
  {
    id: 'opp-cap-leak',
    title: 'Keluhan Tutup Botol Serum A',
    segment: 'Repeat skincare buyers',
    demandSharePct: 20.0,
    demandDenominator: '4 / 20 mention sosial',
    satisfactionPct: 60,
    satisfactionDenominator: '24 / 40 ulasan aspek',
    catalogStatus: 'sku-matched',
    catalogLabel: 'SKU matched',
    bucket: 'ready',
    crossSourceCount: 2,
    supportingCount: 4,
    contradictingCount: 11,
    recommendedAction: 'Inspect batch & packaging QC',
    rationale: 'Muncul konsisten pada review Shopee dan komentar TikTok. Pembagi unit (70) dipisahkan.',
    effortLevel: 'Medium',
    evidenceIds: ['EV-SER-01', 'EV-SER-02', 'EV-SER-03'],
  },
  {
    id: 'opp-refill-50ml',
    title: 'Varian Refill Pouch 50 ml',
    segment: 'Price-sensitive repeat buyers',
    demandSharePct: 6.3,
    demandDenominator: '19 / 300 percakapan',
    satisfactionPct: 71,
    satisfactionDenominator: '17 / 24 ulasan aspek',
    catalogStatus: 'complete-no-match',
    catalogLabel: 'Complete · no match',
    bucket: 'ready',
    crossSourceCount: 2,
    supportingCount: 19,
    contradictingCount: 5,
    recommendedAction: 'Run variant interest test',
    rationale: 'Katalog lengkap tanpa pasangan SKU refill; uji minat ditawarkan hanya pada status ini (OPP-01).',
    effortLevel: 'High',
    evidenceIds: ['EV-PAR-01'],
  },
  {
    id: 'opp-bundle-m10',
    title: 'Bundel Parfum M10 (2 × 10 ml)',
    segment: 'Gifting & bundle seekers',
    demandSharePct: 4.7,
    demandDenominator: '14 / 300 percakapan',
    satisfactionPct: 64,
    satisfactionDenominator: '9 / 14 ulasan aspek',
    catalogStatus: 'ambiguous-pair',
    catalogLabel: 'Ambiguous pair',
    bucket: 'monitor',
    crossSourceCount: 1,
    supportingCount: 9,
    contradictingCount: 5,
    recommendedAction: 'Confirm SKU mapping before pricing test',
    rationale: 'Pasangan bundel 2 × 10 ml masih ambigu di listing L-C. Tidak masuk rekomendasi uji harga.',
    effortLevel: 'Low',
    evidenceIds: ['EV-PAR-02'],
  },
  {
    id: 'opp-bodymist-travel',
    title: 'Body Mist Travel Friendly',
    segment: 'Category exploration',
    demandSharePct: 5.0,
    demandDenominator: '15 / 300 percakapan',
    satisfactionPct: null,
    satisfactionDenominator: '0 aspect reviews (Insufficient Data)',
    catalogStatus: 'not-connected',
    catalogLabel: 'Not connected',
    bucket: 'monitor',
    crossSourceCount: 1,
    supportingCount: 15,
    contradictingCount: 0,
    recommendedAction: 'Connect store catalog & monitor evidence',
    rationale: 'Sumbu permintaan tetap terlihat, namun kepuasan masuk Insufficient Data (OPP-02).',
    effortLevel: 'Medium',
    insufficientData: true,
    evidenceIds: ['EV-PAR-01'],
  },
];
