import type { components } from '@/api/schema';

export const billingUnits = {
  brands: 'Brand sendiri',
  products: 'Produk induk',
  stores: 'Koneksi toko',
  monitoring_terms: 'Keyword dan hashtag',
  social_accounts: 'Akun sosial',
  competitors: 'Kompetitor',
  competitor_products: 'Produk kompetitor',
  members: 'Anggota aktif',
  analysis_runs: 'Analisis per bulan',
} satisfies Record<components['schemas']['BillingUnit'], string>;

export const billingNumber = new Intl.NumberFormat('id-ID');
export const rupiah = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
