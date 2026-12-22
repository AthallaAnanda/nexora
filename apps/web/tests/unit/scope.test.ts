import { describe, expect, it } from 'vitest';
import { buildScopedPath } from '../../src/lib/scope';

describe('buildScopedPath', () => {
  it('carries global scope and respects explicit destination filters', () => {
    const params = new URLSearchParams('workspace=demo&brand=luma&store=shopee&view=stores');
    const destination = new URL(buildScopedPath('/overview?store=tiktok', params), 'http://localhost');

    expect(destination.pathname).toBe('/overview');
    expect(Object.fromEntries(destination.searchParams)).toEqual({
      workspace: 'demo',
      brand: 'luma',
      store: 'tiktok',
    });
  });
});
