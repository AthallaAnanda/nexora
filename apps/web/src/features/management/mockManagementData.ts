export type AssetTab = 'keywords' | 'hashtags' | 'accounts' | 'stores';
export type RuleStatus = 'Active' | 'Paused' | 'Invalid rule' | 'Running';

export interface MonitoredAsset {
  id: string;
  tab: AssetTab;
  label: string;
  target: string;
  platforms: string;
  status: RuleStatus;
  lastRun: string;
  note?: string;
}

export interface IntegrationItem {
  id: string;
  name: string;
  group: 'Social media' | 'Marketplaces';
  status: 'Connected' | 'Permission required' | 'Pilot evaluation';
  description: string;
  storeCount?: number;
}

export interface ReportSchedule {
  id: string;
  name: string;
  product: string;
  trigger: string;
  schedule: string;
  timezone: string;
  recipients: string;
  status: 'Active' | 'Paused';
  sourceDelayed?: boolean;
}

export const INITIAL_ASSETS: MonitoredAsset[] = [
  { id: 'a-k1', tab: 'keywords', label: 'parfum mini', target: 'Parfum Mini 10 ml', platforms: 'TikTok, Instagram', status: 'Active', lastRun: '19 Dec 2026 · 18:30' },
  { id: 'a-k2', tab: 'keywords', label: 'serum tutup bocor', target: 'Serum A 30 ml', platforms: 'TikTok, X', status: 'Running', lastRun: 'Running now' },
  { id: 'a-k3', tab: 'keywords', label: '[parfum mini', target: 'Parfum Mini 10 ml', platforms: 'TikTok', status: 'Invalid rule', lastRun: '—', note: 'Kurung siku tidak ditutup. Perbaiki sebelum dijalankan.' },
  { id: 'a-h1', tab: 'hashtags', label: '#parfummini', target: 'Parfum Mini 10 ml', platforms: 'Instagram, TikTok', status: 'Active', lastRun: '19 Dec 2026 · 18:30' },
  { id: 'a-h2', tab: 'hashtags', label: '#skincarelokal', target: 'Serum A 30 ml', platforms: 'X', status: 'Paused', lastRun: '12 Dec 2026 · 09:00' },
  { id: 'a-s1', tab: 'accounts', label: '@aurora.beauty', target: 'All products', platforms: 'Instagram', status: 'Active', lastRun: '19 Dec 2026 · 18:30' },
  { id: 'a-s2', tab: 'accounts', label: '@aurora.official', target: 'All products', platforms: 'TikTok', status: 'Active', lastRun: '19 Dec 2026 · 18:30' },
  { id: 'a-st1', tab: 'stores', label: 'Shopee · Aurora Official', target: '3 master products', platforms: 'Shopee', status: 'Active', lastRun: '19 Dec 2026 · 18:42' },
  { id: 'a-st2', tab: 'stores', label: 'TikTok Shop · Aurora Beauty', target: '2 master products', platforms: 'TikTok Shop', status: 'Active', lastRun: '19 Dec 2026 · 18:42' },
];

export const INTEGRATIONS: IntegrationItem[] = [
  { id: 'i-ig', name: 'Instagram', group: 'Social media', status: 'Connected', description: 'Komentar dan post akun yang dipantau.' },
  { id: 'i-x', name: 'X', group: 'Social media', status: 'Permission required', description: 'Butuh konfirmasi hak akses pencarian dan biaya sebelum aktif.' },
  { id: 'i-tt', name: 'TikTok', group: 'Social media', status: 'Connected', description: 'Komentar pada konten akun terotorisasi.' },
  { id: 'i-sp', name: 'Shopee', group: 'Marketplaces', status: 'Connected', description: 'Ekspor toko berizin: listing, SKU, ulasan, unit terjual.', storeCount: 1 },
  { id: 'i-tts', name: 'TikTok Shop', group: 'Marketplaces', status: 'Connected', description: 'Data merchant terverifikasi.', storeCount: 1 },
  { id: 'i-tp', name: 'Tokopedia', group: 'Marketplaces', status: 'Pilot evaluation', description: 'Kandidat perluasan. Format ekspor ditentukan setelah pilot.' },
];

export const INITIAL_REPORTS: ReportSchedule[] = [
  { id: 'r-1', name: 'Weekly store comparison', product: 'All products', trigger: 'Every Monday', schedule: '08:00', timezone: 'Asia/Jakarta', recipients: 'budi@aurora.id, rina@aurora.id', status: 'Active' },
  { id: 'r-2', name: 'Serum A leakage alert', product: 'Serum A 30 ml', trigger: 'Leakage share > 15%', schedule: 'Daily check 09:00', timezone: 'Asia/Jakarta', recipients: 'budi@aurora.id', status: 'Active', sourceDelayed: true },
  { id: 'r-3', name: 'Mini size demand digest', product: 'Parfum Mini 10 ml', trigger: 'Share change > 5 pp', schedule: 'Every Friday 16:00', timezone: 'Asia/Jakarta', recipients: 'rina@aurora.id', status: 'Paused' },
];

export const STORE_COMPARISON_CSV_ROWS = [
  ['store', 'platform', 'units_sold', 'avg_rating', 'review_count', 'positive_pct', 'neutral_pct', 'negative_pct'],
  ['Shopee · Aurora Official', 'Shopee', '112', '4.1', '64', '68', '14', '18'],
  ['TikTok Shop · Aurora Beauty', 'TikTok Shop', '100', '4.0', '56', '62', '20', '18'],
];

export const DELIVERY_HISTORY = [
  { id: 'd-1', at: '15 Dec 2026 · 08:00', report: 'Weekly store comparison', result: 'Delivered' },
  { id: 'd-2', at: '08 Dec 2026 · 08:00', report: 'Weekly store comparison', result: 'Delivered' },
  { id: 'd-3', at: '19 Dec 2026 · 09:00', report: 'Serum A leakage alert', result: 'Sync status only' },
];
