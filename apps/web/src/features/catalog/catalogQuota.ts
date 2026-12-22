import type { components } from '@/api/schema';

export const catalogQuotaLabels: Record<components['schemas']['CatalogQuotaUnit'], string> = {
  brands: 'Brands',
  products: 'Products',
  stores: 'Stores',
  monitoring_terms: 'Keywords and hashtags',
  social_accounts: 'Social accounts',
  competitors: 'Competitor profiles',
  competitor_products: 'Competitor products',
};

export function catalogQuotaMessage(error: components['schemas']['CatalogMutationConflict'] | undefined): string | undefined {
  if (error?.code !== 'QUOTA_EXCEEDED' || !error.unit || error.used == null || error.limit == null) return undefined;
  return `${catalogQuotaLabels[error.unit]} quota reached (${error.used}/${error.limit} used).`;
}
