export type AssignmentStatus = 'Unassigned' | 'Assigned' | 'Unresponded' | 'Transferred' | 'Resolved';
export type ConversationIntent = 'Buying Intent' | 'Order / Service Issue' | 'Resolved' | 'Giveaway';

export interface InternalNote {
  id: string;
  author: string;
  timestamp: string;
  text: string;
}

export interface DiscoveryThread {
  id: string;
  platform: 'TikTok' | 'Instagram' | 'Shopee';
  storeId: 'toko-a' | 'toko-b';
  storeName: string;
  authorHandle: string;
  questionAt: string;
  questionTimeHm: string;
  originalQuote: string;
  intent: ConversationIntent;
  intentReason: string;
  candidateSku: string;
  skuFitNote: string;
  assignmentStatus: AssignmentStatus;
  assignee: string | null;
  responseTimeMinutes: number | null;
  responseOrigin: 'Verified from source' | 'Manual unverified' | null;
  responseLoggedAt: string | null;
  responseReference: string | null;
  overdue24h: boolean;
  notes: InternalNote[];
  evidenceIds: string[];
}

export const INITIAL_DISCOVERY_THREADS: DiscoveryThread[] = [
  {
    id: 'disc-q1',
    platform: 'TikTok',
    storeId: 'toko-a',
    storeName: 'Toko A · Aurora Official',
    authorHandle: '@wangiharian',
    questionAt: 'Today, 09:00 WIB',
    questionTimeHm: '09:00',
    originalQuote: 'Ada yg mini ga kak? Pengen coba dulu ukuran 10 ml buat dibawa traveling.',
    intent: 'Buying Intent',
    intentReason: 'Explicit variant & travel-size inquiry',
    candidateSku: 'Parfum Mini 10 ml (AB-M10-SINGLE)',
    skuFitNote: 'Available on Toko A · Rp69.000',
    assignmentStatus: 'Assigned',
    assignee: 'Rina (Sales Admin)',
    responseTimeMinutes: 12,
    responseOrigin: 'Verified from source',
    responseLoggedAt: '09:40 WIB (dijawab 09:12)',
    responseReference: 'TT-REP-8821',
    overdue24h: false,
    notes: [
      {
        id: 'n-1',
        author: 'Rina',
        timestamp: '09:08 WIB',
        text: '@Budi konfirmasi link 10 ml satuan (bukan bundel 2×10 ml).',
      },
    ],
    evidenceIds: ['EV-PAR-01'],
  },
  {
    id: 'disc-q2',
    platform: 'Instagram',
    storeId: 'toko-b',
    storeName: 'Toko B · Aurora Beauty',
    authorHandle: '@nadia.skn',
    questionAt: 'Yesterday, 10:05 WIB',
    questionTimeHm: '10:05',
    originalQuote: 'Spill link sunscreen mini minggu ini dong kak, bukan yg giveaway ya.',
    intent: 'Buying Intent',
    intentReason: 'Explicit link request, excludes giveaway',
    candidateSku: 'Sunscreen Matte 50 ml (no mini variant)',
    skuFitNote: 'No matching mini SKU in catalog',
    assignmentStatus: 'Unresponded',
    assignee: null,
    responseTimeMinutes: null,
    responseOrigin: null,
    responseLoggedAt: null,
    responseReference: null,
    overdue24h: true,
    notes: [],
    evidenceIds: ['EV-PAR-02'],
  },
  {
    id: 'disc-q3',
    platform: 'Shopee',
    storeId: 'toko-a',
    storeName: 'Toko A · Aurora Official',
    authorHandle: 'Masked buyer',
    questionAt: 'Today, 08:30 WIB',
    questionTimeHm: '08:30',
    originalQuote: 'Kak udah CO kemarin tapi blm dikirim, resi juga belum keluar.',
    intent: 'Order / Service Issue',
    intentReason: 'Post-checkout fulfillment complaint (DISC-03)',
    candidateSku: 'Serum A 30 ml (AB-SER-30)',
    skuFitNote: 'Escalate to order support queue',
    assignmentStatus: 'Transferred',
    assignee: 'CS Queue',
    responseTimeMinutes: null,
    responseOrigin: 'Manual unverified',
    responseLoggedAt: null,
    responseReference: null,
    overdue24h: false,
    notes: [
      {
        id: 'n-2',
        author: 'System',
        timestamp: '08:34 WIB',
        text: 'Dialihkan ke antrean layanan pesanan (bukan peluang penjualan).',
      },
    ],
    evidenceIds: ['EV-SER-01'],
  },
  {
    id: 'disc-q4',
    platform: 'TikTok',
    storeId: 'toko-b',
    storeName: 'Toko B · Aurora Beauty',
    authorHandle: '@maya.p',
    questionAt: 'Today, 07:50 WIB',
    questionTimeHm: '07:50',
    originalQuote: 'Udah dapet kak makasih infonya!',
    intent: 'Resolved',
    intentReason: 'Customer confirmed need resolved (SEARCH-01)',
    candidateSku: 'Parfum Mini 10 ml (AB-M10-TT)',
    skuFitNote: 'No active action needed',
    assignmentStatus: 'Resolved',
    assignee: 'Rina (Sales Admin)',
    responseTimeMinutes: null,
    responseOrigin: null,
    responseLoggedAt: null,
    responseReference: null,
    overdue24h: false,
    notes: [],
    evidenceIds: ['EV-PAR-01'],
  },
  {
    id: 'disc-q5',
    platform: 'Instagram',
    storeId: 'toko-a',
    storeName: 'Toko A · Aurora Official',
    authorHandle: '@promo.hunter',
    questionAt: 'Yesterday, 21:10 WIB',
    questionTimeHm: '21:10',
    originalQuote: 'Ikut giveaway parfum mini dong kak!! Semoga menang.',
    intent: 'Giveaway',
    intentReason: 'Incentivized/giveaway comment excluded from priority queue',
    candidateSku: 'Parfum Mini 10 ml',
    skuFitNote: 'Excluded by default filter',
    assignmentStatus: 'Unassigned',
    assignee: null,
    responseTimeMinutes: null,
    responseOrigin: null,
    responseLoggedAt: null,
    responseReference: null,
    overdue24h: false,
    notes: [],
    evidenceIds: ['EV-PAR-02'],
  },
];
