export type SocialPlatform = 'TikTok' | 'Instagram' | 'X';
export type StreamSentiment = 'positive' | 'neutral' | 'negative';

export interface SocialStreamRow {
  id: string;
  kind: 'post' | 'reply';
  platform: SocialPlatform;
  account: string | null;
  content: string;
  postedAt: string;
  likes: number | null;
  replies: number | null;
  shares: number | null;
  views: number | null;
  sentiment: StreamSentiment;
  affiliate: 'organic' | 'affiliate' | 'unknown';
  monitoredObject: string;
  evidenceIds: string[];
}

export interface ReviewStreamRow {
  id: string;
  productName: string;
  storeName: string;
  rating: number;
  variant: string | null;
  reviewer: string;
  text: string | null;
  postedAt: string;
  evidenceIds: string[];
}

export const SOCIAL_STREAM_ROWS: SocialStreamRow[] = [
  {
    id: 'soc-1',
    kind: 'post',
    platform: 'TikTok',
    account: '@wangiharian',
    content: 'Review parfum mini 10 ml, cocok banget buat dibawa traveling!',
    postedAt: '18 Dec 2026 · 20:15',
    likes: 4210,
    replies: 188,
    shares: 96,
    views: 52000,
    sentiment: 'positive',
    affiliate: 'affiliate',
    monitoredObject: 'Parfum Mini 10 ml',
    evidenceIds: ['EV-PAR-01'],
  },
  {
    id: 'soc-2',
    kind: 'reply',
    platform: 'TikTok',
    account: '@raka.m',
    content: 'Wanginya enak tapi semprotan tutup kadang macet setelah seminggu pakai.',
    postedAt: '14 Dec 2026 · 16:08',
    likes: null,
    replies: null,
    shares: null,
    views: null,
    sentiment: 'negative',
    affiliate: 'unknown',
    monitoredObject: 'Parfum Mini 10 ml',
    evidenceIds: ['EV-PAR-03'],
  },
  {
    id: 'soc-3',
    kind: 'reply',
    platform: 'Instagram',
    account: '@dina.r',
    content: 'Spill link ukuran kecil dong, di judul toko B belum ditulis 10 ml.',
    postedAt: '17 Dec 2026 · 11:20',
    likes: 0,
    replies: 0,
    shares: null,
    views: null,
    sentiment: 'neutral',
    affiliate: 'organic',
    monitoredObject: 'Parfum Mini 10 ml',
    evidenceIds: ['EV-PAR-02'],
  },
  {
    id: 'soc-4',
    kind: 'post',
    platform: 'TikTok',
    account: null,
    content: 'Tutup pipet serum bocor di dalam pouch, kecewa banget.',
    postedAt: '16 Dec 2026 · 19:40',
    likes: 312,
    replies: 41,
    shares: 12,
    views: 8400,
    sentiment: 'negative',
    affiliate: 'unknown',
    monitoredObject: 'Serum A 30 ml',
    evidenceIds: ['EV-SER-02'],
  },
  {
    id: 'soc-5',
    kind: 'post',
    platform: 'X',
    account: '@skincarelokal',
    content: 'Serum A teksturnya ringan dan cepat meresap, aman buat kulit sensitif.',
    postedAt: '15 Dec 2026 · 09:05',
    likes: 87,
    replies: 6,
    shares: 9,
    views: 2100,
    sentiment: 'positive',
    affiliate: 'organic',
    monitoredObject: 'Serum A 30 ml',
    evidenceIds: ['EV-SER-03'],
  },
  {
    id: 'soc-6',
    kind: 'post',
    platform: 'Instagram',
    account: '@jelajah.rani',
    content: 'Ukuran 10 ml praktis dibawa buat liburan akhir pekan.',
    postedAt: '11 Dec 2026 · 15:30',
    likes: 18,
    replies: 2,
    shares: null,
    views: null,
    sentiment: 'positive',
    affiliate: 'organic',
    monitoredObject: 'Parfum Mini 10 ml',
    evidenceIds: ['EV-PAR-04'],
  },
];

export const REVIEW_STREAM_ROWS: ReviewStreamRow[] = [
  {
    id: 'rev-1',
    productName: 'Serum A 30 ml',
    storeName: 'Shopee · Aurora Official',
    rating: 2,
    variant: '30 ml',
    reviewer: 'Masked buyer',
    text: 'Kualitas serumnya cocok di kulit, tapi pas sampai tutup botol agak bocor di dalam pouch.',
    postedAt: '17 Dec 2026',
    evidenceIds: ['EV-SER-01'],
  },
  {
    id: 'rev-2',
    productName: 'Serum A 30 ml',
    storeName: 'TikTok Shop · Aurora Beauty',
    rating: 5,
    variant: '30 ml',
    reviewer: 'Masked buyer',
    text: 'Tekstur ringan dan cepat meresap, pengiriman aman pakai bubble wrap tebal.',
    postedAt: '15 Dec 2026',
    evidenceIds: ['EV-SER-03'],
  },
  {
    id: 'rev-3',
    productName: 'Parfum Mini 10 ml',
    storeName: 'Shopee · Aurora Official',
    rating: 4,
    variant: null,
    reviewer: 'Masked buyer',
    text: 'Wangi tahan lama, ukuran pas masuk tas kecil.',
    postedAt: '14 Dec 2026',
    evidenceIds: ['EV-PAR-01'],
  },
  {
    id: 'rev-4',
    productName: 'Parfum Mini 10 ml',
    storeName: 'TikTok Shop · Aurora Beauty',
    rating: 3,
    variant: '10 ml',
    reviewer: 'Masked buyer',
    text: null,
    postedAt: '13 Dec 2026',
    evidenceIds: ['EV-PAR-03'],
  },
  {
    id: 'rev-5',
    productName: 'Parfum M10 Duo Bundle (2 × 10 ml)',
    storeName: 'Shopee · Aurora Official',
    rating: 5,
    variant: '2 × 10 ml',
    reviewer: 'Masked buyer',
    text: 'Dapat dua botol, cocok buat hadiah.',
    postedAt: '12 Dec 2026',
    evidenceIds: ['EV-PAR-02'],
  },
];
