import type { Page } from '@playwright/test';
import type { components } from '../../../src/api/schema';

export const sharedWorkspaceId = '00000000-0000-4000-8000-000000000001';

export async function mockSharedWorkspace(page: Page, dataset: 'actual' | 'simulated') {
  const workspace: components['schemas']['Workspace'] = {
    id: sharedWorkspaceId, name: dataset === 'actual' ? 'Actual workspace' : 'Demo workspace',
    timezone: 'Asia/Jakarta', dataset_mode: dataset, role: 'owner',
  };
  const run: components['schemas']['AnalysisRun'] = {
    id: 'reference-run', status: 'completed', scope: 'combined', dataset_mode: dataset,
    from_date: '2026-01-01', through_date: '2026-01-28', timezone: workspace.timezone,
    model_version: 'fixture', created_at: '2026-01-28T10:00:00Z', completed_at: '2026-01-28T10:01:00Z',
    relative_period: '28d', failure_code: null, execution: 1, access_revoked: false, stale: false,
    result: {
      totals: { units: 0, sales_rows: 0, unmapped_rows: 0, reviews: 0, rated_reviews: 0, average_rating: null,
        mentions: dataset === 'actual' ? 15 : 3, previous_mentions: 0, cap_leak_mentions: 0, previous_cap_leak_mentions: 0, comparison_available: false },
      stores: [], products: [], daily: [], coverage: [{ platform: 'x', records: dataset === 'actual' ? 15 : 3 }],
    },
  };
  const root = `/api/workspaces/${workspace.id}`;
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/auth/session') return route.fulfill({ json: { id: 'test-user', email: 'me@example.test' } });
    if (path === '/api/workspaces') return route.fulfill({ json: [workspace] });
    if (path === root) return route.fulfill({ json: workspace });
    if (path === `${root}/analysis-runs`) return route.fulfill({ json: { runs: [run], active: { combined: run.id } } });
    if (path === `${root}/analysis-runs/${run.id}`) return route.fulfill({ json: run });
    if (path === `${root}/analysis-runs/${run.id}/evidence`) {
      return route.fulfill({ json: { run, total: 0, next: null, rating_distribution: {}, records: [] } });
    }
    if (path.endsWith('/commerce')) return route.fulfill({ json: { state: 'unavailable' } });
    return route.fulfill({ json: [] });
  });
  return { workspace, run };
}
