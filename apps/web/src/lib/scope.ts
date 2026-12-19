import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

export type DataScopeMode = 'market' | 'business' | 'combined';
export type PeriodOption = '7d' | '28d' | '90d';

export interface GlobalScope {
  workspace: string;
  brand: string;
  mode: DataScopeMode;
  period: PeriodOption;
  tz: string;
  product?: string;
  platform?: string;
  store?: string;
}

export const DEFAULT_SCOPE: GlobalScope = {
  workspace: 'ws-demo',
  brand: 'aurora-beauty',
  mode: 'combined',
  period: '28d',
  tz: 'Asia/Jakarta',
};

const VALID_MODES = new Set<DataScopeMode>(['market', 'business', 'combined']);
const VALID_PERIODS = new Set<PeriodOption>(['7d', '28d', '90d']);

const PRESERVED_KEYS = [
  'workspace',
  'brand',
  'mode',
  'period',
  'tz',
  'product',
  'platform',
  'store',
] as const;

export function buildScopedPath(path: string, currentParams: URLSearchParams): string {
  const [pathname, existingQuery] = path.split('?');
  const next = new URLSearchParams(existingQuery ?? '');

  for (const key of PRESERVED_KEYS) {
    const val = currentParams.get(key);
    if (val && !next.has(key)) {
      next.set(key, val);
    }
  }

  const query = next.toString();
  return query ? `${pathname}?${query}` : pathname;
}

export function useGlobalScope() {
  const [searchParams, setSearchParams] = useSearchParams();

  const scope = useMemo<GlobalScope>(() => {
    const rawMode = searchParams.get('mode') as DataScopeMode | null;
    const rawPeriod = searchParams.get('period') as PeriodOption | null;

    return {
      workspace: searchParams.get('workspace') || DEFAULT_SCOPE.workspace,
      brand: searchParams.get('brand') || DEFAULT_SCOPE.brand,
      mode: rawMode && VALID_MODES.has(rawMode) ? rawMode : DEFAULT_SCOPE.mode,
      period: rawPeriod && VALID_PERIODS.has(rawPeriod) ? rawPeriod : DEFAULT_SCOPE.period,
      tz: searchParams.get('tz') || DEFAULT_SCOPE.tz,
      product: searchParams.get('product') || undefined,
      platform: searchParams.get('platform') || undefined,
      store: searchParams.get('store') || undefined,
    };
  }, [searchParams]);

  const updateScope = useCallback(
    (patch: Partial<GlobalScope>) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [key, value] of Object.entries(patch)) {
            if (value === undefined || value === '') {
              next.delete(key);
            } else {
              next.set(key, value);
            }
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  return { scope, searchParams, updateScope };
}

export function formatModeLabel(mode: DataScopeMode): string {
  if (mode === 'market') return 'Market Data';
  if (mode === 'business') return 'My Business Data';
  return 'Combined';
}

export function formatPeriodLabel(period: PeriodOption): string {
  if (period === '7d') return 'Last 7 days';
  if (period === '90d') return 'Last 90 days';
  return 'Last 28 days';
}
