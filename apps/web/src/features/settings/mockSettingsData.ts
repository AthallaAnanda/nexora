export type MemberRole = 'Owner' | 'Editor' | 'Viewer';

export interface MemberRow {
  id: string;
  name: string;
  email: string;
  role: MemberRole;
  state: 'Active' | 'Invited';
  salesAdminScope: boolean;
}

export type BillingState = 'checkout' | 'pending' | 'open' | 'paid' | 'review';

export interface InvoiceRow {
  id: string;
  date: string;
  invoiceId: string;
  plan: string;
  totalIdr: number;
  status: 'Paid' | 'Pending' | 'Under review';
}

export const INITIAL_MEMBERS: MemberRow[] = [
  { id: 'm-1', name: 'Budi Santoso', email: 'budi@aurora.id', role: 'Owner', state: 'Active', salesAdminScope: false },
  { id: 'm-2', name: 'Rina Wulandari', email: 'rina@aurora.id', role: 'Viewer', state: 'Active', salesAdminScope: true },
  { id: 'm-3', name: 'Dewi Lestari', email: 'dewi@aurora.id', role: 'Editor', state: 'Active', salesAdminScope: false },
  { id: 'm-4', name: 'Andi Pratama', email: 'andi@aurora.id', role: 'Viewer', state: 'Invited', salesAdminScope: false },
];

export const QUOTA_METERS = [
  { label: 'Analysis runs', used: 14, total: 50 },
  { label: 'Monitored sources', used: 6, total: 10 },
  { label: 'Connected stores', used: 2, total: 3 },
];

export const BILLING_STATE_COPY: Record<
  BillingState,
  { label: string; headline: string; detail: string; tone: 'neutral' | 'warning' | 'positive' | 'danger' }
> = {
  checkout: {
    label: 'Checkout',
    headline: 'Siap membayar periode 20 Jan – 19 Feb 2027',
    detail: 'Nominal dan periode ditentukan server. Anda diarahkan ke halaman DOKU Checkout yang masih berlaku untuk invoice ini.',
    tone: 'neutral',
  },
  pending: {
    label: 'Pending',
    headline: 'Verifikasi pembayaran sedang berlangsung',
    detail: 'Status dibaca dari backend, bukan dari redirect browser. Hak akses periode saat ini tetap berlaku selama verifikasi.',
    tone: 'warning',
  },
  open: {
    label: 'Open / Method switch',
    headline: 'Invoice tetap terbuka',
    detail: 'Pergantian metode bayar dapat menghasilkan status gagal sementara. Invoice tidak ditutup sampai ada status final.',
    tone: 'warning',
  },
  paid: {
    label: 'Paid',
    headline: 'Pembayaran terverifikasi',
    detail: 'Periode efektif 20 Jan – 19 Feb 2027, diverifikasi 20 Dec 2026 · 10:42 WIB. Notifikasi ganda hanya menghasilkan satu grant untuk periode yang sama.',
    tone: 'positive',
  },
  review: {
    label: 'Under review',
    headline: 'Konflik atau pembayaran terlambat',
    detail: 'Petugas billing internal memeriksa referensi dan mencatat alasan verifikasi manual (BIL-08). Hak Owner terbatas pada pengelolaan pembayaran workspace.',
    tone: 'danger',
  },
};

export const INVOICES: InvoiceRow[] = [
  { id: 'inv-3', date: '20 Dec 2026', invoiceId: 'INV-2026-12-0003', plan: 'Pilot Pro', totalIdr: 1490000, status: 'Pending' },
  { id: 'inv-2', date: '20 Nov 2026', invoiceId: 'INV-2026-11-0002', plan: 'Pilot Pro', totalIdr: 1490000, status: 'Paid' },
  { id: 'inv-1', date: '20 Oct 2026', invoiceId: 'INV-2026-10-0001', plan: 'Pilot Pro', totalIdr: 1490000, status: 'Paid' },
];
