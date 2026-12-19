export type AnalysisTemplateId = 'product-complaints' | 'competitor-comparison' | 'variant-opportunities';

export interface AnalysisTemplate {
  id: AnalysisTemplateId;
  title: string;
  description: string;
  needsProduct: boolean;
  needsStore: boolean;
  defaultCategory: string;
}

export interface SavedAnalysisResult {
  id: string;
  templateTitle: string;
  runId: string;
  createdAt: string;
  scopeSummary: string;
  sampleLabel: string;
  observation: string;
  hypothesis: string;
  suggestedTest: string;
  sqlMetricHeadline: string;
  evidenceIds: string[];
}

export type DecisionStage = 'Proposal' | 'Approved' | 'Executed' | 'Evaluated';

export interface DecisionRecord {
  id: string;
  title: string;
  owner: string;
  stage: DecisionStage;
  baselinePeriod: string;
  effectiveDate: string;
  reviewDate: string;
  indicator: string;
  baselineValue: string;
  currentValue: string;
  evaluationOutdated: boolean;
  runId: string;
  evidenceIds: string[];
}

export const ANALYSIS_TEMPLATES: AnalysisTemplate[] = [
  {
    id: 'product-complaints',
    title: 'Product Complaints',
    description: 'Urutkan keluhan berulang per aspek, toko, dan kanal tanpa mencampur pembagi unit terjual.',
    needsProduct: true,
    needsStore: true,
    defaultCategory: 'Skincare',
  },
  {
    id: 'competitor-comparison',
    title: 'Competitor Comparison',
    description: 'Bandingkan kepuasan aspek produk sendiri terhadap produk pembanding pada periode dan kanal setara.',
    needsProduct: true,
    needsStore: false,
    defaultCategory: 'Fragrance',
  },
  {
    id: 'variant-opportunities',
    title: 'Variant Opportunities',
    description: 'Identifikasi permintaan ukuran atau bundel baru dan periksa apakah SKU sudah tersedia di katalog.',
    needsProduct: false,
    needsStore: true,
    defaultCategory: 'Fragrance',
  },
];

export const INITIAL_SAVED_RESULTS: SavedAnalysisResult[] = [
  {
    id: 'res-01',
    templateTitle: 'Product Complaints',
    runId: 'run_20261219_01',
    createdAt: '19 Dec 2026 · 19:05 WIB',
    scopeSummary: 'Serum A 30 ml · All stores · Last 28 days',
    sampleLabel: '20 social mentions · 11 reviews',
    sqlMetricHeadline: 'Tutup bocor: 1/20 (5%) → 4/20 (20%) · Rating 3.7 · 70 unit',
    observation: 'Keluhan tutup bocor naik empat kali lipat pada mention sosial sementara ulasan toko tetap 11 rekaman.',
    hypothesis: 'Kemungkinan ada variasi pengemasan pada pengiriman satu batch toko tertentu.',
    suggestedTest: 'Periksa foto ulasan terbaru dan segel botol sebelum memutuskan redesign kemasan.',
    evidenceIds: ['EV-SER-01', 'EV-SER-02', 'EV-SER-03'],
  },
  {
    id: 'res-02',
    templateTitle: 'Competitor Comparison',
    runId: 'run_20261219_01',
    createdAt: '18 Dec 2026 · 14:20 WIB',
    scopeSummary: 'Parfum Mini 10 ml vs Peer Category · Last 28 days',
    sampleLabel: '100 own aspect reviews vs 100 peer reviews',
    sqlMetricHeadline: 'Ukuran: 80% (−2 pp) · Tutup: 60% (−5 pp) · Harga: 50% (−25 pp)',
    observation: 'Harga memiliki selisih kepuasan terburuk dibanding pembanding kategori.',
    hypothesis: 'Judul Toko B yang tidak mencantumkan ukuran 10 ml memicu persepsi nilai harga lebih rendah.',
    suggestedTest: 'Uji perubahan judul listing Toko B selama 14 hari dengan indikator pertanyaan ukuran.',
    evidenceIds: ['EV-PAR-01', 'EV-PAR-02', 'EV-PAR-03'],
  },
];

export const INITIAL_DECISIONS: DecisionRecord[] = [
  {
    id: 'dec-01',
    title: 'Add "10 ml" explicitly to Toko B listing title',
    owner: 'Rina (Sales Admin)',
    stage: 'Evaluated',
    baselinePeriod: '1–14 Dec 2026',
    effectiveDate: '2026-12-15',
    reviewDate: '2026-12-29',
    indicator: 'Size questions / relevant listing questions',
    baselineValue: '8 / 40 (20%)',
    currentValue: '6 / 60 (10%)',
    evaluationOutdated: false,
    runId: 'run_20261219_01',
    evidenceIds: ['EV-PAR-02'],
  },
  {
    id: 'dec-02',
    title: 'Inspect Serum A cap seal batch on Shopee Official',
    owner: 'Budi (Product Owner)',
    stage: 'Approved',
    baselinePeriod: '1–19 Dec 2026',
    effectiveDate: '2026-12-21',
    reviewDate: '2027-01-04',
    indicator: 'Leakage mentions / Serum A mentions',
    baselineValue: '4 / 20 (20%)',
    currentValue: 'Pending execution',
    evaluationOutdated: false,
    runId: 'run_20261219_01',
    evidenceIds: ['EV-SER-01', 'EV-SER-02'],
  },
];
