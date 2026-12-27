import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  Clock,
  Download,
  Globe,
  MessageSquare,
  Package,
  Plus,
  RotateCcw,
  ShoppingBag,
  Star,
  Store,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  usePagination,
  useTableSortFilter,
  WalboxBadge,
  WalboxKpiGrid,
  WalboxPagination,
  WalboxSelect,
  WalboxStatusPill,
  WalboxTabBar,
  WalboxTh,
} from '../components/WalboxPrimitives';
import {
  inferPlatformFromText,
  PlatformLogo,
  PlatformPicker,
  ProductThumb,
} from '../components/BrandAssets';
import type {
  BrandRecord,
  CatalogItem,
  CommerceSkuMonitor,
  CompetitorRecord,
  DecisionPrefill,
  MappingStatus,
  NavFocus,
  PlatformId,
  RouteId,
  StoreComparisonRow,
  StoreRecord,
} from '../data/types';

export interface ProductsStoresPageProps {
  catalog: CatalogItem[];
  commerceSkus: CommerceSkuMonitor[];
  storeComparison: StoreComparisonRow[];
  stores: StoreRecord[];
  brands: BrandRecord[];
  competitors: CompetitorRecord[];
  focus?: NavFocus | null;
  onNavigate?: (route: RouteId, focus?: NavFocus) => void;
  onOpenProduct?: (id: string) => void;
  onLogDecision?: (prefill: DecisionPrefill) => void;
  onUpdateMapping: (id: string, status: MappingStatus, note: string) => void;
  onAddCatalogItem: (item: CatalogItem) => void;
  onDeleteCatalogItem: (id: string) => void;
  onAddStore: (store: StoreRecord) => void;
  onToggleStoreActive: (id: string) => void;
  onDeleteStore: (id: string) => void;
  onAddBrand: (brand: BrandRecord) => void;
  onAddCompetitor: (comp: CompetitorRecord) => void;
  onDeleteCompetitorProduct: (competitorId: string, productId: string) => void;
}

type MainTab = 'products' | 'stores' | 'competitors';
type ProductQuickFilter = 'all' | 'needs-mapping' | 'rating-dip';
type DrawerTab = 'performance' | 'mapping';

interface UnifiedProductRow {
  item: CatalogItem;
  variants: CatalogItem[];
  listingsCount: number;
  overallMappingStatus: MappingStatus;
  perf: CommerceSkuMonitor | null;
}

interface UnifiedStoreRow {
  id: string;
  name: string;
  platform: 'shopee' | 'tiktok_shop' | 'tokopedia';
  handle: string;
  listingsCount: number;
  active: boolean;
  managedId: string | null;
  orders: number;
  demandSharePct: number;
  returnRatePct: number;
  repeatRatePct: number | null;
  medianReplyMin: number;
}

const PLATFORM_LABELS: Record<PlatformId, string> = {
  shopee: 'Shopee',
  tiktok_shop: 'TikTok Shop',
  tokopedia: 'Tokopedia',
  tiktok: 'TikTok',
  instagram: 'Instagram',
  youtube: 'YouTube',
  x: 'X',
};

function mappingDotColor(status: MappingStatus): string {
  switch (status) {
    case 'Confirmed':
      return 'var(--status-success)';
    case 'Ambiguous':
      return 'var(--status-warning)';
    case 'Unmapped':
      return 'var(--status-danger)';
    case 'Bundle Excluded':
      return 'var(--project-violet)';
  }
}

function cleanSeparators(value: string): string {
  return value.replace(/\s*·\s*/g, ', ');
}

export const ProductsStoresPage: React.FC<ProductsStoresPageProps> = ({
  catalog,
  commerceSkus,
  storeComparison,
  stores,
  brands,
  competitors,
  focus,
  onOpenProduct,
  onLogDecision,
  onUpdateMapping,
  onAddCatalogItem,
  onDeleteCatalogItem,
  onAddStore,
  onToggleStoreActive,
  onDeleteStore,
  onAddBrand,
  onAddCompetitor,
  onDeleteCompetitorProduct,
}) => {
  const [section, setSection] = useState<MainTab>('products');
  const [quickFilter, setQuickFilter] = useState<ProductQuickFilter>('all');
  const [drawerItemId, setDrawerItemId] = useState<string | null>(null);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('performance');
  const [mappingNote, setMappingNote] = useState('');

  // Modals
  const [addProductOpen, setAddProductOpen] = useState(false);
  const [addStoreOpen, setAddStoreOpen] = useState(false);
  const [brandsOpen, setBrandsOpen] = useState(false);
  const [addCompOpen, setAddCompOpen] = useState(false);

  // Add product form
  const [prodName, setProdName] = useState('');
  const [prodVariant, setProdVariant] = useState('');
  const [prodCategory, setProdCategory] = useState('Consumer Electronics');
  const [prodStore, setProdStore] = useState(stores[0]?.name ?? 'Shopee Official Store');
  const [prodSku, setProdSku] = useState('');

  // Add store form
  const [storeName, setStoreName] = useState('');
  const [storePlatform, setStorePlatform] = useState<'shopee' | 'tiktok_shop' | 'tokopedia'>('shopee');
  const [storeHandle, setStoreHandle] = useState('');

  // Add brand form
  const [brandName, setBrandName] = useState('');
  const [brandCategory, setBrandCategory] = useState('Home Appliances');

  // Add competitor form
  const [compName, setCompName] = useState('');
  const [compCategory, setCompCategory] = useState('Consumer Electronics');
  const [compProdName, setCompProdName] = useState('');
  const [compProdPlatform, setCompProdPlatform] = useState<'shopee' | 'tiktok_shop' | 'tokopedia'>('shopee');
  const [compProdPrice, setCompProdPrice] = useState('499000');

  // Unified Products: group by Parent Product (1 Product -> many Master SKUs -> many Store Listings)
  const unifiedProducts: UnifiedProductRow[] = useMemo(() => {
    const groups = new Map<string, CatalogItem[]>();
    for (const item of catalog) {
      const key = item.parentProduct.toLowerCase();
      const existing = groups.get(key);
      if (existing) {
        existing.push(item);
      } else {
        groups.set(key, [item]);
      }
    }

    const rows: UnifiedProductRow[] = [];
    for (const variants of groups.values()) {
      const primary = variants[0];
      const listingsCount = variants.reduce(
        (sum, v) => sum + (v.storeListings?.length ?? 1),
        0
      );
      const overallMappingStatus: MappingStatus = variants.some(
        (v) => v.mappingStatus === 'Unmapped'
      )
        ? 'Unmapped'
        : variants.some((v) => v.mappingStatus === 'Ambiguous')
        ? 'Ambiguous'
        : variants.every((v) => v.mappingStatus === 'Bundle Excluded')
        ? 'Bundle Excluded'
        : 'Confirmed';

      const perf =
        variants
          .map((v) =>
            commerceSkus.find((s) => s.sku.toLowerCase() === v.sku.toLowerCase())
          )
          .find(Boolean) ??
        commerceSkus.find(
          (s) =>
            primary.parentProduct
              .toLowerCase()
              .includes(s.productName.toLowerCase().split(' ')[0]) &&
            s.sku !== 'UNMAPPED' &&
            primary.sku !== 'UNMAPPED'
        ) ??
        null;

      rows.push({
        item: primary,
        variants,
        listingsCount,
        overallMappingStatus,
        perf,
      });
    }
    return rows;
  }, [catalog, commerceSkus]);

  // Deep-link focus handling
  useEffect(() => {
    if (!focus) return;
    if (focus.tab === 'stores' || focus.tab === 'stores-brands') {
      setSection('stores');
    } else if (focus.tab === 'competitors') {
      setSection('competitors');
    } else if (focus.tab === 'products' || focus.tab === 'performance') {
      setSection('products');
    }

    if (focus.sku) {
      const match = catalog.find((c) => c.sku.toLowerCase() === focus.sku!.toLowerCase());
      if (match) {
        setSection('products');
        setDrawerItemId(match.id);
        setDrawerTab(focus.tab === 'products' ? 'mapping' : 'performance');
      }
    }
  }, [focus, catalog]);

  useEffect(() => {
    if (!drawerItemId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerItemId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerItemId]);

  /* ---------------- TAB 1: PRODUCTS ---------------- */
  const productCounts = useMemo(() => {
    const needsMapping = unifiedProducts.filter(
      (r) => r.overallMappingStatus === 'Ambiguous' || r.overallMappingStatus === 'Unmapped'
    ).length;
    const ratingDip = unifiedProducts.filter(
      (r) => r.perf?.status === 'Rating dip' || (r.perf?.flaggedIssues ?? 0) > 0
    ).length;
    return { all: unifiedProducts.length, needsMapping, ratingDip };
  }, [unifiedProducts]);

  const filteredProducts = useMemo(() => {
    if (quickFilter === 'needs-mapping') {
      return unifiedProducts.filter(
        (r) => r.overallMappingStatus === 'Ambiguous' || r.overallMappingStatus === 'Unmapped'
      );
    }
    if (quickFilter === 'rating-dip') {
      return unifiedProducts.filter(
        (r) => r.perf?.status === 'Rating dip' || (r.perf?.flaggedIssues ?? 0) > 0
      );
    }
    return unifiedProducts;
  }, [unifiedProducts, quickFilter]);

  const productsSummary = useMemo(() => {
    const withPerf = filteredProducts.filter((r) => r.perf !== null);
    const totalUnits = withPerf.reduce((sum, r) => sum + (r.perf?.unitsSold ?? 0), 0);
    const avgRating =
      withPerf.length > 0
        ? withPerf.reduce((sum, r) => sum + (r.perf?.avgRating ?? 0), 0) / withPerf.length
        : 0;
    const totalComments = withPerf.reduce((sum, r) => sum + (r.perf?.newComments24h ?? 0), 0);
    const totalFlagged = withPerf.reduce((sum, r) => sum + (r.perf?.flaggedIssues ?? 0), 0);
    const mappedCount = filteredProducts.filter(
      (r) => r.overallMappingStatus === 'Confirmed'
    ).length;
    const needsReview = filteredProducts.filter(
      (r) => r.overallMappingStatus === 'Ambiguous' || r.overallMappingStatus === 'Unmapped'
    ).length;
    return { totalUnits, avgRating, totalComments, totalFlagged, mappedCount, needsReview };
  }, [filteredProducts]);

  const productsTable = useTableSortFilter(
    filteredProducts,
    useMemo(
      () => ({
        product: {
          sortBy: (r: UnifiedProductRow) => r.item.parentProduct,
          filterBy: (r: UnifiedProductRow) => `${r.item.parentProduct} ${r.item.variant} ${r.item.category}`,
          filterMode: 'text' as const,
        },
        sku: {
          sortBy: (r: UnifiedProductRow) => r.item.sku,
          filterBy: (r: UnifiedProductRow) => r.item.sku,
          filterMode: 'text' as const,
        },
        units: { sortBy: (r: UnifiedProductRow) => r.perf?.unitsSold ?? -1 },
        rating: { sortBy: (r: UnifiedProductRow) => r.perf?.avgRating ?? -1 },
        comments: { sortBy: (r: UnifiedProductRow) => r.perf?.newComments24h ?? -1 },
        mapping: {
          sortBy: (r: UnifiedProductRow) => r.item.mappingStatus,
          filterBy: (r: UnifiedProductRow) => r.item.mappingStatus,
          filterMode: 'select' as const,
        },
      }),
      []
    )
  );
  const productsPage = usePagination(productsTable.rows, 7);

  /* ---------------- TAB 2: STORES ---------------- */
  const unifiedStores: UnifiedStoreRow[] = useMemo(() => {
    const byName = new Map<string, UnifiedStoreRow>();
    storeComparison.forEach((sc) => {
      const managed = stores.find((s) => s.id === sc.storeId || s.name === sc.storeName);
      byName.set(sc.storeName, {
        id: sc.storeId,
        name: sc.storeName,
        platform: sc.platform,
        handle: managed?.storeHandle ?? sc.storeName.toLowerCase().replace(/\s+/g, '.'),
        listingsCount: managed?.listingsCount ?? Math.max(8, Math.round(sc.orders / 45)),
        active: managed ? managed.active : true,
        managedId: managed?.id ?? null,
        orders: sc.orders,
        demandSharePct: sc.demandSharePct,
        returnRatePct: sc.returnRatePct,
        repeatRatePct: sc.repeatRatePct,
        medianReplyMin: sc.medianReplyMin,
      });
    });
    stores.forEach((s) => {
      if (!byName.has(s.name)) {
        byName.set(s.name, {
          id: s.id,
          name: s.name,
          platform: s.platform,
          handle: s.storeHandle,
          listingsCount: s.listingsCount,
          active: s.active,
          managedId: s.id,
          orders: 0,
          demandSharePct: 0,
          returnRatePct: 0,
          repeatRatePct: null,
          medianReplyMin: 15,
        });
      }
    });
    return Array.from(byName.values());
  }, [stores, storeComparison]);

  const storesSummary = useMemo(() => {
    const activeCount = unifiedStores.filter((s) => s.active).length;
    const totalOrders = unifiedStores.reduce((sum, s) => sum + s.orders, 0);
    const avgReturn =
      unifiedStores.length > 0
        ? unifiedStores.reduce((sum, s) => sum + s.returnRatePct, 0) / unifiedStores.length
        : 0;
    const avgReply =
      unifiedStores.length > 0
        ? Math.round(
            unifiedStores.reduce((sum, s) => sum + s.medianReplyMin, 0) / unifiedStores.length
          )
        : 0;
    return { activeCount, total: unifiedStores.length, totalOrders, avgReturn, avgReply };
  }, [unifiedStores]);

  const storesTable = useTableSortFilter(
    unifiedStores,
    useMemo(
      () => ({
        store: {
          sortBy: (s: UnifiedStoreRow) => s.name,
          filterBy: (s: UnifiedStoreRow) => `${s.name} ${s.handle}`,
          filterMode: 'text' as const,
        },
        orders: { sortBy: (s: UnifiedStoreRow) => s.orders },
        demand: { sortBy: (s: UnifiedStoreRow) => s.demandSharePct },
        returns: { sortBy: (s: UnifiedStoreRow) => s.returnRatePct },
        repeat: { sortBy: (s: UnifiedStoreRow) => s.repeatRatePct ?? -1 },
        reply: { sortBy: (s: UnifiedStoreRow) => s.medianReplyMin },
        status: {
          sortBy: (s: UnifiedStoreRow) => (s.active ? 'Active' : 'Paused'),
          filterBy: (s: UnifiedStoreRow) => (s.active ? 'Active' : 'Paused'),
          filterMode: 'select' as const,
        },
      }),
      []
    )
  );
  const storesPage = usePagination(storesTable.rows, 7);

  /* ---------------- TAB 3: COMPETITORS ---------------- */
  const competitorRows = useMemo(
    () => competitors.flatMap((comp) => comp.products.map((cp) => ({ comp, cp }))),
    [competitors]
  );

  const competitorsSummary = useMemo(() => {
    const platformSet = new Set(competitorRows.map((r) => r.cp.platform));
    const linkedCount = competitorRows.filter((r) => Boolean(r.cp.comparedToProduct)).length;
    return {
      brandCount: competitors.length,
      productCount: competitorRows.length,
      platformCount: platformSet.size,
      linkedCount,
    };
  }, [competitors, competitorRows]);

  const competitorsTable = useTableSortFilter(
    competitorRows,
    useMemo(
      () => ({
        product: {
          sortBy: (r: { comp: CompetitorRecord; cp: CompetitorRecord['products'][number] }) => r.cp.name,
          filterBy: (r: { comp: CompetitorRecord; cp: CompetitorRecord['products'][number] }) =>
            `${r.cp.name} ${r.comp.category}`,
          filterMode: 'text' as const,
        },
        brand: {
          sortBy: (r: { comp: CompetitorRecord; cp: CompetitorRecord['products'][number] }) => r.comp.name,
          filterBy: (r: { comp: CompetitorRecord; cp: CompetitorRecord['products'][number] }) => r.comp.name,
          filterMode: 'select' as const,
        },
        platform: {
          sortBy: (r: { comp: CompetitorRecord; cp: CompetitorRecord['products'][number] }) =>
            PLATFORM_LABELS[r.cp.platform],
          filterBy: (r: { comp: CompetitorRecord; cp: CompetitorRecord['products'][number] }) =>
            PLATFORM_LABELS[r.cp.platform],
          filterMode: 'select' as const,
        },
        price: {
          sortBy: (r: { comp: CompetitorRecord; cp: CompetitorRecord['products'][number] }) => r.cp.priceIdr,
        },
        compared: {
          sortBy: (r: { comp: CompetitorRecord; cp: CompetitorRecord['products'][number] }) =>
            r.cp.comparedToProduct ?? 'Unlinked',
          filterBy: (r: { comp: CompetitorRecord; cp: CompetitorRecord['products'][number] }) =>
            r.cp.comparedToProduct ?? 'Unlinked',
          filterMode: 'select' as const,
        },
      }),
      []
    )
  );
  const competitorsPage = usePagination(competitorsTable.rows, 7);

  const activeRow = useMemo(
    () => (drawerItemId ? unifiedProducts.find((r) => r.item.id === drawerItemId) ?? null : null),
    [unifiedProducts, drawerItemId]
  );

  /* ---------------- HANDLERS ---------------- */
  const handleExportCsv = () => {
    const headers = ['Product', 'Variant', 'SKU', 'Store', 'Units (7d)', 'Rating', 'Mapping Status'];
    const rows = filteredProducts.map(({ item, perf }) => [
      item.parentProduct,
      item.variant,
      item.sku,
      item.store,
      perf ? String(perf.unitsSold) : '0',
      perf ? perf.avgRating.toFixed(1) : '—',
      item.mappingStatus,
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nexora-products.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCreateProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodName.trim()) return;
    const skuVal = prodSku.trim() || 'UNMAPPED';
    onAddCatalogItem({
      id: `cat-${Date.now()}`,
      parentProduct: prodName.trim(),
      variant: prodVariant.trim() || 'Standard',
      category: prodCategory,
      store: prodStore,
      listingId: `LST-${Math.floor(1000 + Math.random() * 9000)}`,
      sku: skuVal,
      attributes: prodVariant.trim() || 'Standard specification',
      mappingStatus: skuVal === 'UNMAPPED' ? 'Unmapped' : 'Confirmed',
      listingActive: true,
    });
    setProdName('');
    setProdVariant('');
    setProdSku('');
    setAddProductOpen(false);
  };

  const handleCreateStore = (e: React.FormEvent) => {
    e.preventDefault();
    if (!storeName.trim()) return;
    onAddStore({
      id: `st-${Date.now()}`,
      name: storeName.trim(),
      platform: storePlatform,
      storeHandle: storeHandle.trim() || storeName.trim().toLowerCase().replace(/\s+/g, '.'),
      listingsCount: 0,
      active: true,
      createdAt: 'Today',
    });
    setStoreName('');
    setStoreHandle('');
    setAddStoreOpen(false);
  };

  const handleCreateBrand = (e: React.FormEvent) => {
    e.preventDefault();
    if (!brandName.trim()) return;
    onAddBrand({
      id: `br-${Date.now()}`,
      name: brandName.trim(),
      category: brandCategory,
      productsCount: 0,
    });
    setBrandName('');
  };

  const handleCreateCompetitor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!compName.trim() || !compProdName.trim()) return;
    onAddCompetitor({
      id: `comp-${Date.now()}`,
      name: compName.trim(),
      category: compCategory,
      products: [
        {
          id: `cp-${Date.now()}`,
          name: compProdName.trim(),
          platform: compProdPlatform,
          priceIdr: Number(compProdPrice.replace(/\D/g, '')) || 499000,
          comparedToProduct: catalog[0]?.parentProduct,
        },
      ],
    });
    setCompName('');
    setCompProdName('');
    setAddCompOpen(false);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Unified Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-display font-semibold m-0 text-fg">Products & Stores</h1>
          <p className="m-0 mt-1 text-small text-fg-2">
            Track SKU sales and ratings, compare store channels, and watch competitor pricing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {section === 'products' && (
            <>
              <button type="button" className="btn" onClick={handleExportCsv}>
                <Download size={15} />
                <span>Export CSV</span>
              </button>
              <button type="button" className="primary" onClick={() => setAddProductOpen(true)}>
                <Plus size={15} />
                <span>Add product</span>
              </button>
            </>
          )}
          {section === 'stores' && (
            <>
              <button type="button" className="btn" onClick={() => setBrandsOpen(true)}>
                <Tag size={15} />
                <span>Manage brands ({brands.length})</span>
              </button>
              <button type="button" className="primary" onClick={() => setAddStoreOpen(true)}>
                <Plus size={15} />
                <span>Add store</span>
              </button>
            </>
          )}
          {section === 'competitors' && (
            <button type="button" className="primary" onClick={() => setAddCompOpen(true)}>
              <Plus size={15} />
              <span>Add competitor</span>
            </button>
          )}
        </div>
      </div>

      {/* Clean 3-Tab Bar: Products | Stores | Competitors */}
      <div
        className="flex flex-wrap items-center justify-between gap-3"
        style={{ borderBottom: '1px solid var(--border-default)' }}
      >
        <div style={{ marginBottom: '-1px' }}>
          <WalboxTabBar<MainTab>
            ariaLabel="Products and stores views"
            value={section}
            onChange={setSection}
            items={[
              { id: 'products', label: 'Products', count: unifiedProducts.length },
              { id: 'stores', label: 'Stores', count: unifiedStores.length },
              { id: 'competitors', label: 'Competitors', count: competitorRows.length },
            ]}
          />
        </div>

        {section === 'products' && (
          <div className="pb-2 flex flex-wrap items-center gap-2">
            <WalboxTabBar<ProductQuickFilter>
              pills
              ariaLabel="Product health filter"
              value={quickFilter}
              onChange={setQuickFilter}
              items={[
                { id: 'all', label: 'All', count: productCounts.all },
                { id: 'needs-mapping', label: 'Needs mapping', count: productCounts.needsMapping },
                { id: 'rating-dip', label: 'Flagged', count: productCounts.ratingDip },
              ]}
            />
          </div>
        )}
      </div>

      {/* ==================== TAB 1: UNIFIED PRODUCTS (PERFORMANCE + MAPPING) ==================== */}
      {section === 'products' && (
        <div className="flex flex-col gap-4 flex-1">
          <WalboxKpiGrid
            items={[
              {
                label: 'Units sold (7d)',
                value: productsSummary.totalUnits.toLocaleString(),
                sublabel: 'verified orders',
                icon: ShoppingBag,
              },
              {
                label: 'Average rating',
                value: productsSummary.avgRating.toFixed(1),
                sublabel: '/ 5.0 stars',
                icon: Star,
              },
              {
                label: 'Buyer comments',
                value: productsSummary.totalComments,
                sublabel: 'last 24h',
                icon: MessageSquare,
                badge:
                  productsSummary.totalFlagged > 0
                    ? { label: `${productsSummary.totalFlagged} flagged`, tone: 'danger' }
                    : { label: 'Clean', tone: 'success' },
              },
              {
                label: 'Catalog mapping',
                value: productsSummary.mappedCount,
                sublabel: `of ${filteredProducts.length} mapped`,
                icon: CheckCircle2,
                badge:
                  productsSummary.needsReview > 0
                    ? { label: `${productsSummary.needsReview} review`, tone: 'danger' }
                    : { label: 'All mapped', tone: 'success' },
              },
            ]}
          />

          <section className="card nx-table-card overflow-hidden" style={{ padding: 0 }}>
            {productsTable.rows.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-12 px-5 text-center flex-1">
                <span className="nx-section-icon">
                  <Package size={16} />
                </span>
                <div className="text-body font-medium text-fg">No matching products</div>
                <p className="m-0 text-small text-fg-2">
                  Adjust the filter or add a new product to this workspace catalog.
                </p>
              </div>
            ) : (
              <div className="nx-table-wrap">
                <table className="nx-table nx-cat-table">
                  <thead>
                    <tr>
                      <WalboxTh
                        label="Product"
                        sortable
                        sortDir={productsTable.sortKey === 'product' ? productsTable.sortDir : null}
                        onSort={() => productsTable.toggleSort('product')}
                        filterMode="text"
                        filterValue={productsTable.filters.product ?? ''}
                        onFilterChange={(v) => productsTable.setFilter('product', v)}
                      />
                      <WalboxTh
                        label="SKUs & Listings"
                        sortable
                        sortDir={productsTable.sortKey === 'sku' ? productsTable.sortDir : null}
                        onSort={() => productsTable.toggleSort('sku')}
                        filterMode="text"
                        filterValue={productsTable.filters.sku ?? ''}
                        onFilterChange={(v) => productsTable.setFilter('sku', v)}
                      />
                      <WalboxTh
                        label="Units (7d)"
                        sortable
                        sortDir={productsTable.sortKey === 'units' ? productsTable.sortDir : null}
                        onSort={() => productsTable.toggleSort('units')}
                      />
                      <WalboxTh
                        label="Rating"
                        sortable
                        sortDir={productsTable.sortKey === 'rating' ? productsTable.sortDir : null}
                        onSort={() => productsTable.toggleSort('rating')}
                      />
                      <WalboxTh
                        label="Comments (24h)"
                        sortable
                        sortDir={productsTable.sortKey === 'comments' ? productsTable.sortDir : null}
                        onSort={() => productsTable.toggleSort('comments')}
                      />
                      <WalboxTh
                        label="Mapping"
                        sortable
                        sortDir={productsTable.sortKey === 'mapping' ? productsTable.sortDir : null}
                        onSort={() => productsTable.toggleSort('mapping')}
                        filterMode="select"
                        filterValue={productsTable.filters.mapping ?? ''}
                        filterOptions={productsTable.getOptions('mapping')}
                        onFilterChange={(v) => productsTable.setFilter('mapping', v)}
                      />
                      <th aria-label="Open product details" style={{ width: '40px' }} />
                    </tr>
                  </thead>
                  <tbody>
                    {productsPage.pageItems.map(
                      ({ item, variants, listingsCount, overallMappingStatus, perf }) => {
                        const isUnmapped = overallMappingStatus === 'Unmapped';
                        const isOpen = drawerItemId === item.id;
                        return (
                          <tr
                            key={item.id}
                            className="nx-cat-row"
                            data-selected={isOpen ? 'true' : undefined}
                            onClick={() => {
                              if (onOpenProduct) {
                                onOpenProduct(item.id);
                                return;
                              }
                              setDrawerItemId(item.id);
                              setDrawerTab(perf ? 'performance' : 'mapping');
                              setMappingNote('');
                            }}
                          >
                            <td>
                              <div className="flex items-center gap-3 min-w-0">
                                <ProductThumb
                                  nameOrSku={`${item.parentProduct} ${item.sku}`}
                                  alt={item.parentProduct}
                                  size={36}
                                />
                                <div className="min-w-0">
                                  <div className="text-small font-medium text-fg truncate">
                                    {item.parentProduct}
                                  </div>
                                  <div className="text-caption text-fg-3 mt-0.5 truncate">
                                    {item.category}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="whitespace-nowrap tnum">
                              {isUnmapped ? (
                                <span className="text-caption font-medium text-fg-danger">
                                  Unmapped SKU
                                </span>
                              ) : (
                                <>
                                  <div className="text-small font-medium text-fg">
                                    {variants.length} {variants.length === 1 ? 'SKU' : 'SKUs'}
                                  </div>
                                  <div className="text-caption text-fg-3 mt-0.5">
                                    {listingsCount}{' '}
                                    {listingsCount === 1 ? 'store listing' : 'store listings'}
                                  </div>
                                </>
                              )}
                            </td>
                          <td className="whitespace-nowrap tnum">
                            {perf ? (
                              <>
                                <div className="text-small font-medium text-fg">
                                  {perf.unitsSold.toLocaleString()}
                                </div>
                                <div className="text-caption text-fg-success mt-0.5">
                                  +{perf.unitsDeltaPct}%
                                </div>
                              </>
                            ) : (
                              <span className="text-caption text-fg-3">—</span>
                            )}
                          </td>
                          <td className="whitespace-nowrap tnum">
                            {perf ? (
                              <>
                                <div className="inline-flex items-center gap-1 text-small font-medium text-fg">
                                  <Star size={12} style={{ color: 'var(--status-warning)' }} />
                                  <span>{perf.avgRating.toFixed(1)}</span>
                                  <span
                                    className={`text-caption ${
                                      perf.ratingDelta < 0 ? 'text-fg-danger' : 'text-fg-success'
                                    }`}
                                  >
                                    {perf.ratingDelta > 0
                                      ? `+${perf.ratingDelta.toFixed(1)}`
                                      : perf.ratingDelta.toFixed(1)}
                                  </span>
                                </div>
                                <div className="text-caption text-fg-3 mt-0.5">
                                  {perf.totalReviews} reviews
                                </div>
                              </>
                            ) : (
                              <span className="text-caption text-fg-3">—</span>
                            )}
                          </td>
                          <td className="whitespace-nowrap tnum">
                            {perf ? (
                              <>
                                <div className="text-small text-fg">{perf.newComments24h} new</div>
                                {perf.flaggedIssues > 0 ? (
                                  <div className="text-caption text-fg-danger mt-0.5">
                                    {perf.flaggedIssues} flagged
                                  </div>
                                ) : (
                                  <div className="text-caption text-fg-3 mt-0.5">Clean</div>
                                )}
                              </>
                            ) : (
                              <span className="text-caption text-fg-3">—</span>
                            )}
                          </td>
                          <td className="whitespace-nowrap">
                            <WalboxStatusPill
                              label={overallMappingStatus}
                              dotColor={mappingDotColor(overallMappingStatus)}
                            />
                          </td>
                          <td className="whitespace-nowrap">
                            <ChevronRight size={15} className="nx-cat-chevron" />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <WalboxPagination
              page={productsPage.page}
              totalPages={productsPage.totalPages}
              totalItems={productsPage.totalItems}
              pageSize={productsPage.pageSize}
              onPageChange={productsPage.setPage}
              onPageSizeChange={productsPage.setPageSize}
              itemLabel="products"
            />
          </section>
        </div>
      )}

      {/* ==================== TAB 2: UNIFIED STORES (PERFORMANCE + MANAGEMENT) ==================== */}
      {section === 'stores' && (
        <div className="flex flex-col gap-4 flex-1">
          <WalboxKpiGrid
            items={[
              {
                label: 'Active stores',
                value: storesSummary.activeCount,
                sublabel: `of ${storesSummary.total} channels`,
                icon: Store,
              },
              {
                label: 'Total orders (7d)',
                value: storesSummary.totalOrders.toLocaleString(),
                sublabel: 'across stores',
                icon: ShoppingBag,
              },
              {
                label: 'Average return rate',
                value: `${storesSummary.avgReturn.toFixed(1)}%`,
                sublabel: 'verified returns',
                icon: RotateCcw,
              },
              {
                label: 'Median reply time',
                value: `${storesSummary.avgReply}m`,
                sublabel: 'first response',
                icon: Clock,
                badge: { label: 'Under 20m', tone: 'success' },
              },
            ]}
          />

          <section className="card nx-table-card overflow-hidden" style={{ padding: 0 }}>
            <div className="nx-table-wrap">
              <table className="nx-table nx-cat-table">
                <thead>
                  <tr>
                    <WalboxTh
                      label="Store"
                      sortable
                      sortDir={storesTable.sortKey === 'store' ? storesTable.sortDir : null}
                      onSort={() => storesTable.toggleSort('store')}
                      filterMode="text"
                      filterValue={storesTable.filters.store ?? ''}
                      onFilterChange={(v) => storesTable.setFilter('store', v)}
                    />
                    <WalboxTh
                      label="Orders"
                      sortable
                      sortDir={storesTable.sortKey === 'orders' ? storesTable.sortDir : null}
                      onSort={() => storesTable.toggleSort('orders')}
                    />
                    <WalboxTh
                      label="Demand share"
                      sortable
                      sortDir={storesTable.sortKey === 'demand' ? storesTable.sortDir : null}
                      onSort={() => storesTable.toggleSort('demand')}
                    />
                    <WalboxTh
                      label="Return rate"
                      sortable
                      sortDir={storesTable.sortKey === 'returns' ? storesTable.sortDir : null}
                      onSort={() => storesTable.toggleSort('returns')}
                    />
                    <WalboxTh
                      label="Repeat purchase"
                      sortable
                      sortDir={storesTable.sortKey === 'repeat' ? storesTable.sortDir : null}
                      onSort={() => storesTable.toggleSort('repeat')}
                    />
                    <WalboxTh
                      label="Median reply"
                      sortable
                      sortDir={storesTable.sortKey === 'reply' ? storesTable.sortDir : null}
                      onSort={() => storesTable.toggleSort('reply')}
                    />
                    <WalboxTh
                      label="Status"
                      sortable
                      sortDir={storesTable.sortKey === 'status' ? storesTable.sortDir : null}
                      onSort={() => storesTable.toggleSort('status')}
                      filterMode="select"
                      filterValue={storesTable.filters.status ?? ''}
                      filterOptions={storesTable.getOptions('status')}
                      onFilterChange={(v) => storesTable.setFilter('status', v)}
                    />
                    <th aria-label="Remove store" style={{ width: '48px' }} />
                  </tr>
                </thead>
                <tbody>
                  {storesPage.pageItems.map((st) => (
                    <tr key={st.id}>
                      <td>
                        <div className="flex items-center gap-3 min-w-0">
                          <PlatformLogo platform={st.platform} size="md" />
                          <div className="min-w-0">
                            <div className="text-small font-medium text-fg truncate">{st.name}</div>
                            <div className="text-caption text-fg-3 mt-0.5 truncate">
                              {st.handle}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap tnum text-small font-medium text-fg">
                        {st.orders.toLocaleString()}
                      </td>
                      <td className="whitespace-nowrap tnum text-small text-fg-2">
                        {st.demandSharePct.toFixed(1)}%
                      </td>
                      <td className="whitespace-nowrap tnum text-small text-fg-2">
                        {st.returnRatePct.toFixed(1)}%
                      </td>
                      <td className="whitespace-nowrap tnum text-small font-medium text-fg-success">
                        {st.repeatRatePct !== null ? `${st.repeatRatePct.toFixed(1)}%` : 'Unavailable'}
                      </td>
                      <td className="whitespace-nowrap tnum text-small text-fg-2">
                        {st.medianReplyMin}m
                      </td>
                      <td className="whitespace-nowrap">
                        {st.managedId ? (
                          <button
                            type="button"
                            className="border-0 bg-transparent p-0 cursor-pointer"
                            onClick={() => onToggleStoreActive(st.managedId!)}
                            title="Toggle store active status"
                          >
                            <WalboxStatusPill
                              label={st.active ? 'Active' : 'Paused'}
                              dotColor={st.active ? 'var(--status-success)' : 'var(--text-tertiary)'}
                            />
                          </button>
                        ) : (
                          <WalboxStatusPill
                            label={st.active ? 'Active' : 'Paused'}
                            dotColor={st.active ? 'var(--status-success)' : 'var(--text-tertiary)'}
                          />
                        )}
                      </td>
                      <td className="whitespace-nowrap">
                        {st.managedId && (
                          <button
                            type="button"
                            className="btn nx-icon-btn"
                            aria-label={`Remove ${st.name}`}
                            onClick={() => onDeleteStore(st.managedId!)}
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <WalboxPagination
              page={storesPage.page}
              totalPages={storesPage.totalPages}
              totalItems={storesPage.totalItems}
              pageSize={storesPage.pageSize}
              onPageChange={storesPage.setPage}
              onPageSizeChange={storesPage.setPageSize}
              itemLabel="stores"
            />
          </section>
        </div>
      )}

      {/* ==================== TAB 3: COMPETITORS ==================== */}
      {section === 'competitors' && (
        <div className="flex flex-col gap-4 flex-1">
          <WalboxKpiGrid
            items={[
              {
                label: 'Tracked brands',
                value: competitorsSummary.brandCount,
                sublabel: 'competitors',
                icon: Tag,
              },
              {
                label: 'Benchmarked SKUs',
                value: competitorsSummary.productCount,
                sublabel: 'price tracked',
                icon: Package,
              },
              {
                label: 'Platforms tracked',
                value: competitorsSummary.platformCount,
                sublabel: 'marketplaces',
                icon: Globe,
              },
              {
                label: 'Linked to catalog',
                value: competitorsSummary.linkedCount,
                sublabel: 'direct matches',
                icon: CheckCircle2,
              },
            ]}
          />

          <section className="card nx-table-card overflow-hidden" style={{ padding: 0 }}>
            <div className="nx-table-wrap">
              <table className="nx-table nx-cat-table">
                <thead>
                  <tr>
                    <WalboxTh
                      label="Competitor product"
                      sortable
                      sortDir={competitorsTable.sortKey === 'product' ? competitorsTable.sortDir : null}
                      onSort={() => competitorsTable.toggleSort('product')}
                      filterMode="text"
                      filterValue={competitorsTable.filters.product ?? ''}
                      onFilterChange={(v) => competitorsTable.setFilter('product', v)}
                    />
                    <WalboxTh
                      label="Brand"
                      sortable
                      sortDir={competitorsTable.sortKey === 'brand' ? competitorsTable.sortDir : null}
                      onSort={() => competitorsTable.toggleSort('brand')}
                      filterMode="select"
                      filterValue={competitorsTable.filters.brand ?? ''}
                      filterOptions={competitorsTable.getOptions('brand')}
                      onFilterChange={(v) => competitorsTable.setFilter('brand', v)}
                    />
                    <WalboxTh
                      label="Platform"
                      sortable
                      sortDir={competitorsTable.sortKey === 'platform' ? competitorsTable.sortDir : null}
                      onSort={() => competitorsTable.toggleSort('platform')}
                      filterMode="select"
                      filterValue={competitorsTable.filters.platform ?? ''}
                      filterOptions={competitorsTable.getOptions('platform')}
                      onFilterChange={(v) => competitorsTable.setFilter('platform', v)}
                    />
                    <WalboxTh
                      label="Price (IDR)"
                      sortable
                      sortDir={competitorsTable.sortKey === 'price' ? competitorsTable.sortDir : null}
                      onSort={() => competitorsTable.toggleSort('price')}
                    />
                    <WalboxTh
                      label="Compared to"
                      sortable
                      sortDir={competitorsTable.sortKey === 'compared' ? competitorsTable.sortDir : null}
                      onSort={() => competitorsTable.toggleSort('compared')}
                      filterMode="select"
                      filterValue={competitorsTable.filters.compared ?? ''}
                      filterOptions={competitorsTable.getOptions('compared')}
                      onFilterChange={(v) => competitorsTable.setFilter('compared', v)}
                    />
                    <th aria-label="Remove benchmark" style={{ width: '56px' }} />
                  </tr>
                </thead>
                <tbody>
                  {competitorsPage.pageItems.map(({ comp, cp }) => (
                    <tr key={cp.id}>
                      <td>
                        <div className="flex items-center gap-3 min-w-0">
                          <ProductThumb
                            nameOrSku={cp.comparedToProduct ?? cp.name}
                            alt={cp.name}
                            size={36}
                          />
                          <div className="min-w-0">
                            <div className="text-small font-medium text-fg truncate">{cp.name}</div>
                            <div className="text-caption text-fg-3 mt-0.5">{comp.category}</div>
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap text-small text-fg-2">{comp.name}</td>
                      <td className="whitespace-nowrap">
                        <div className="inline-flex items-center gap-2 text-small text-fg-2">
                          <PlatformLogo platform={cp.platform} size="xs" />
                          <span>{PLATFORM_LABELS[cp.platform]}</span>
                        </div>
                      </td>
                      <td className="whitespace-nowrap text-small font-medium text-fg tnum">
                        Rp {cp.priceIdr.toLocaleString('id-ID')}
                      </td>
                      <td className="whitespace-nowrap text-small text-fg-2">
                        {cp.comparedToProduct ?? 'Unlinked'}
                      </td>
                      <td className="whitespace-nowrap">
                        <button
                          type="button"
                          className="btn nx-icon-btn"
                          aria-label={`Remove ${cp.name}`}
                          onClick={() => onDeleteCompetitorProduct(comp.id, cp.id)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <WalboxPagination
              page={competitorsPage.page}
              totalPages={competitorsPage.totalPages}
              totalItems={competitorsPage.totalItems}
              pageSize={competitorsPage.pageSize}
              onPageChange={competitorsPage.setPage}
              onPageSizeChange={competitorsPage.setPageSize}
              itemLabel="competitor products"
            />
          </section>
        </div>
      )}

      {/* ==================== UNIFIED PRODUCT SLIDE-OVER DRAWER ==================== */}
      {activeRow && (
        <div
          className="nx-drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`${activeRow.item.parentProduct} details`}
          onClick={() => setDrawerItemId(null)}
        >
          <aside className="nx-drawer" onClick={(e) => e.stopPropagation()}>
            <div
              className="flex items-center justify-between gap-3 px-6 py-4"
              style={{ borderBottom: '1px solid var(--border-default)' }}
            >
              <WalboxStatusPill
                label={activeRow.item.mappingStatus}
                dotColor={mappingDotColor(activeRow.item.mappingStatus)}
              />
              <button
                type="button"
                className="btn nx-icon-btn"
                aria-label="Close product details"
                onClick={() => setDrawerItemId(null)}
              >
                <X size={15} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5 flex flex-col gap-5">
              {/* Product Identity Header */}
              <div className="flex items-center gap-3">
                <ProductThumb
                  nameOrSku={`${activeRow.item.parentProduct} ${activeRow.item.sku}`}
                  alt={activeRow.item.parentProduct}
                  size={48}
                />
                <div className="min-w-0">
                  <h2 className="text-heading font-semibold text-fg m-0 truncate">
                    {activeRow.item.parentProduct}
                  </h2>
                  <p className="text-small text-fg-2 m-0 mt-0.5 tnum">
                    {activeRow.item.sku}, {cleanSeparators(activeRow.item.variant)}
                  </p>
                </div>
              </div>

              {/* Drawer Internal Sub-Tabs: Performance | Catalog & Mapping */}
              <div className="self-start inline-flex">
                <WalboxTabBar<DrawerTab>
                  pills
                  ariaLabel="Product detail sections"
                  value={drawerTab}
                  onChange={setDrawerTab}
                  items={[
                    { id: 'performance', label: 'Performance' },
                    { id: 'mapping', label: 'Catalog & Mapping' },
                  ]}
                />
              </div>

              {drawerTab === 'performance' && (
                activeRow.perf ? (
                  <div className="flex flex-col gap-5">
                    {/* Compact 3-Metric Walbox Summary Strip */}
                    <div
                      className="grid grid-cols-3 gap-3 rounded-[14px] bg-subtle tnum"
                      style={{ padding: '14px 16px', border: '1px solid var(--border-subtle)' }}
                    >
                      <div className="min-w-0">
                        <div className="text-micro text-fg-3">Units (7d)</div>
                        <div className="text-heading font-semibold text-fg mt-0.5">
                          {activeRow.perf.unitsSold.toLocaleString()}
                        </div>
                        <div className="text-micro text-fg-success mt-0.5">
                          +{activeRow.perf.unitsDeltaPct}% vs prior
                        </div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-micro text-fg-3">Avg rating</div>
                        <div className="text-heading font-semibold text-fg mt-0.5">
                          {activeRow.perf.avgRating.toFixed(1)}★
                        </div>
                        <div className="text-micro text-fg-3 mt-0.5 truncate">
                          {activeRow.perf.totalReviews} reviews
                        </div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-micro text-fg-3">Return rate</div>
                        <div
                          className={`text-heading font-semibold mt-0.5 ${
                            activeRow.perf.returnRatePct >= 3 ? 'text-fg-danger' : 'text-fg'
                          }`}
                        >
                          {activeRow.perf.returnRatePct.toFixed(1)}%
                        </div>
                        <div className="text-micro text-fg-3 mt-0.5">
                          {activeRow.perf.returnRatePct >= 3 ? 'Above target' : 'Healthy'}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2 tnum">
                      <span className="text-caption font-medium text-fg-2">Store breakdown</span>
                      {activeRow.perf.storeBreakdown.map((st, idx) => (
                        <div
                          key={st.storeName}
                          className="flex items-center justify-between py-1.5 text-small"
                          style={idx > 0 ? { borderTop: '1px solid var(--border-subtle)' } : undefined}
                        >
                          <span className="inline-flex items-center gap-2 text-fg-2 min-w-0">
                            <PlatformLogo platform={st.platform} size="xs" />
                            <span className="truncate">{st.storeName}</span>
                          </span>
                          <span className="text-fg font-medium shrink-0">
                            {st.unitsSold} units{' '}
                            <span className="text-fg-3 font-normal">·</span>{' '}
                            {st.avgRating.toFixed(1)}★
                          </span>
                        </div>
                      ))}
                    </div>

                    <div
                      className="flex flex-col gap-2 pt-4 tnum"
                      style={{ borderTop: '1px solid var(--border-subtle)' }}
                    >
                      <span className="text-caption font-medium text-fg-2">Rating distribution</span>
                      {activeRow.perf.ratingBreakdown.map((rb) => (
                        <div key={rb.stars} className="flex items-center gap-3 text-caption">
                          <span className="text-fg-2 shrink-0" style={{ width: '24px' }}>
                            {rb.stars}★
                          </span>
                          <div className="flex-1 rounded-full bg-track overflow-hidden" style={{ height: '5px' }}>
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${rb.pct}%`, backgroundColor: 'var(--text-primary)' }}
                            />
                          </div>
                          <span className="text-fg-3 shrink-0" style={{ width: '32px', textAlign: 'end' }}>
                            {rb.pct}%
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Star Rating Drivers (Revuze-inspired root-cause attribution) */}
                    {(() => {
                      const ratingDrivers = activeRow.perf.ratingDrivers ?? [
                        { aspect: 'Build quality & finish', impactStars: 0.24, mentions: 28, sentimentPct: 91 },
                        { aspect: 'Packaging & delivery speed', impactStars: 0.14, mentions: 19, sentimentPct: 86 },
                        { aspect: 'Spec clarity on listing page', impactStars: -0.08, mentions: 9, sentimentPct: 48 },
                      ];
                      const topNegative = [...ratingDrivers]
                        .filter((d) => d.impactStars < 0)
                        .sort((a, b) => a.impactStars - b.impactStars)[0];
                      const maxImpact = Math.max(...ratingDrivers.map((d) => Math.abs(d.impactStars)), 0.1);

                      return (
                        <div
                          className="flex flex-col gap-3 pt-4 tnum"
                          style={{ borderTop: '1px solid var(--border-subtle)' }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-caption font-medium text-fg-2">Star rating drivers</span>
                            {topNegative && onLogDecision && (
                              <button
                                type="button"
                                className="btn nx-btn-sm"
                                style={{ height: '24px', padding: '0 9px', fontSize: '11.5px' }}
                                onClick={() =>
                                  onLogDecision({
                                    title: `Address ${topNegative.aspect.toLowerCase()} on ${activeRow.item.parentProduct}`,
                                    action: `Resolve "${topNegative.aspect}" (${topNegative.impactStars.toFixed(2)}★ impact across ${topNegative.mentions} verified mentions) for SKU ${activeRow.item.sku}.`,
                                  })
                                }
                              >
                                Log fix
                              </button>
                            )}
                          </div>
                          <div className="flex flex-col gap-3">
                            {ratingDrivers.map((drv) => {
                              const isPositive = drv.impactStars >= 0;
                              const barPct = Math.min(100, Math.round((Math.abs(drv.impactStars) / maxImpact) * 100));
                              return (
                                <div key={drv.aspect} className="flex flex-col" style={{ gap: '6px' }}>
                                  <div className="flex items-baseline justify-between gap-2 text-caption">
                                    <span className="text-fg font-medium truncate">{drv.aspect}</span>
                                    <span className="shrink-0 inline-flex items-baseline gap-2.5">
                                      <span className="text-fg-3">{drv.mentions} mentions</span>
                                      <span
                                        className={`font-semibold ${
                                          isPositive ? 'text-fg-success' : 'text-fg-danger'
                                        }`}
                                        style={{ width: '48px', textAlign: 'end', display: 'inline-block' }}
                                      >
                                        {isPositive ? '+' : ''}
                                        {drv.impactStars.toFixed(2)}★
                                      </span>
                                    </span>
                                  </div>
                                  <div className="w-full rounded-full bg-track overflow-hidden" style={{ height: '4px' }}>
                                    <div
                                      className="h-full rounded-full"
                                      style={{
                                        width: `${barPct}%`,
                                        backgroundColor: isPositive
                                          ? 'var(--status-success)'
                                          : 'var(--status-danger)',
                                      }}
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Return Drivers Breakdown */}
                    {(() => {
                      const perf = activeRow.perf;
                      if (!perf) return null;
                      const estReturns = Math.max(
                        2,
                        Math.round((perf.unitsSold * perf.returnRatePct) / 100)
                      );
                      const returnDrivers = perf.returnDrivers ?? [
                        { reason: 'Mismatch with listing expectation', sharePct: 54, returnsCount: Math.max(1, Math.round(estReturns * 0.54)) },
                        { reason: 'Transit packaging damage', sharePct: 28, returnsCount: Math.max(1, Math.round(estReturns * 0.28)) },
                        { reason: 'Buyer changed mind', sharePct: 18, returnsCount: Math.max(1, estReturns - Math.round(estReturns * 0.82)) },
                      ];
                      return (
                        <div
                          className="flex flex-col gap-3 pt-4 tnum"
                          style={{ borderTop: '1px solid var(--border-subtle)' }}
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-caption font-medium text-fg-2">Return drivers</span>
                            <span className="text-caption text-fg-3">
                              {returnDrivers.reduce((acc, r) => acc + r.returnsCount, 0)} returns logged
                            </span>
                          </div>
                          <div className="flex flex-col gap-2.5">
                            {returnDrivers.map((rd) => (
                              <div key={rd.reason} className="flex flex-col" style={{ gap: '6px' }}>
                                <div className="flex items-baseline justify-between gap-2 text-caption">
                                  <span className="text-fg-2 truncate">{rd.reason}</span>
                                  <span className="shrink-0 inline-flex items-baseline gap-2">
                                    <span className="text-fg-3">{rd.returnsCount} units</span>
                                    <span
                                      className="text-fg font-medium"
                                      style={{ width: '34px', textAlign: 'end', display: 'inline-block' }}
                                    >
                                      {rd.sharePct}%
                                    </span>
                                  </span>
                                </div>
                                <div className="w-full rounded-full bg-track overflow-hidden" style={{ height: '4px' }}>
                                  <div
                                    className="h-full rounded-full"
                                    style={{
                                      width: `${rd.sharePct}%`,
                                      backgroundColor:
                                        perf.returnRatePct >= 3
                                          ? 'var(--status-danger)'
                                          : 'var(--text-secondary)',
                                    }}
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })()}

                    {activeRow.perf.activeCampaigns.length > 0 && (
                      <div
                        className="flex flex-col gap-2 pt-4"
                        style={{ borderTop: '1px solid var(--border-default)' }}
                      >
                        <span className="text-caption font-medium text-fg">Active social campaigns</span>
                        <div className="flex flex-wrap gap-2">
                          {activeRow.perf.activeCampaigns.map((camp) => (
                            <WalboxBadge key={camp} tone="neutral">
                              {camp}
                            </WalboxBadge>
                          ))}
                        </div>
                      </div>
                    )}

                    <div
                      className="flex flex-col gap-2 pt-4"
                      style={{ borderTop: '1px solid var(--border-default)' }}
                    >
                      <span className="text-caption font-medium text-fg">Latest buyer reviews</span>
                      {activeRow.perf.recentReviews.map((rev, idx) => (
                        <div
                          key={rev.id}
                          className="py-2 flex flex-col gap-1 text-caption"
                          style={idx > 0 ? { borderTop: '1px solid var(--border-subtle)' } : undefined}
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="font-medium text-fg">
                              {rev.author} ({rev.storeName})
                            </span>
                            <span className="tnum text-fg-2">
                              {rev.rating}.0★, {rev.time}
                            </span>
                          </div>
                          <p className="m-0 text-fg-2">{rev.text}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div
                    className="py-6 text-center text-small text-fg-2"
                    style={{ borderTop: '1px solid var(--border-default)' }}
                  >
                    Live sales metrics will stream once this listing is mapped to an active SKU.
                  </div>
                )
              )}

              {drawerTab === 'mapping' && (
                <div
                  className="flex flex-col gap-4 pt-4"
                  style={{ borderTop: '1px solid var(--border-default)' }}
                >
                  <div className="flex flex-col">
                    <div className="nx-prop-row" style={{ alignItems: 'baseline' }}>
                      <span className="nx-prop-label">Category</span>
                      <span className="text-fg">{activeRow.item.category}</span>
                    </div>
                    <div className="nx-prop-row" style={{ alignItems: 'baseline' }}>
                      <span className="nx-prop-label">Store</span>
                      <span className="inline-flex items-center gap-2 text-fg">
                        <PlatformLogo
                          platform={inferPlatformFromText(activeRow.item.store)}
                          size="xs"
                        />
                        <span>{activeRow.item.store}</span>
                      </span>
                    </div>
                    <div className="nx-prop-row" style={{ alignItems: 'baseline' }}>
                      <span className="nx-prop-label">Listing ID</span>
                      <span className="tnum text-fg-2">{activeRow.item.listingId}</span>
                    </div>
                    <div className="nx-prop-row" style={{ alignItems: 'baseline' }}>
                      <span className="nx-prop-label">Attributes</span>
                      <span className="text-fg-2">{cleanSeparators(activeRow.item.attributes)}</span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 pt-3" style={{ borderTop: '1px solid var(--border-subtle)' }}>
                    <label className="text-caption font-medium text-fg" htmlFor="nx-map-note">
                      Audit note (optional)
                    </label>
                    <input
                      id="nx-map-note"
                      type="text"
                      className="field"
                      value={mappingNote}
                      onChange={(e) => setMappingNote(e.target.value)}
                      placeholder="Reason for mapping confirmation or exclusion"
                    />
                    <div className="flex flex-wrap gap-2 mt-1">
                      {(['Confirmed', 'Ambiguous', 'Bundle Excluded'] as MappingStatus[]).map(
                        (st) => (
                          <button
                            key={st}
                            type="button"
                            className={
                              activeRow.item.mappingStatus === st
                                ? 'primary nx-btn-sm'
                                : 'btn nx-btn-sm'
                            }
                            onClick={() => {
                              onUpdateMapping(
                                activeRow.item.id,
                                st,
                                mappingNote.trim() || `Updated status to ${st}`
                              );
                              setMappingNote('');
                            }}
                          >
                            {st}
                          </button>
                        )
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div
              className="flex flex-wrap items-center justify-between gap-2 px-6 py-4"
              style={{ borderTop: '1px solid var(--border-default)' }}
            >
              <button
                type="button"
                className="btn nx-btn-sm text-fg-danger"
                onClick={() => {
                  onDeleteCatalogItem(activeRow.item.id);
                  setDrawerItemId(null);
                }}
              >
                <Trash2 size={14} />
                <span>Delete</span>
              </button>

              {activeRow.perf && onLogDecision && (
                <button
                  type="button"
                  className="primary nx-btn-sm"
                  onClick={() => {
                    const p = activeRow.perf!;
                    setDrawerItemId(null);
                    onLogDecision({
                      title: `${p.productName} (${p.sku}) ${
                        p.status === 'Rating dip' ? 'rating recovery' : 'growth action'
                      }`,
                      action:
                        p.status === 'Rating dip'
                          ? `Inspect ${p.flaggedIssues} flagged issues across ${p.storeBreakdown
                              .map((s) => s.storeName)
                              .join(' and ')}`
                          : `Expand inventory and campaign coverage for ${p.sku} (+${p.unitsDeltaPct}% 7d units)`,
                      indicator:
                        p.status === 'Rating dip' ? 'Average SKU rating (★)' : '7-day units sold',
                      sources: p.storeBreakdown.map((s) => s.storeName),
                    });
                  }}
                >
                  Log decision
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* ==================== MODAL: ADD PRODUCT ==================== */}
      {addProductOpen && (
        <div
          className="nx-overlay-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Add product"
          onClick={() => setAddProductOpen(false)}
        >
          <div className="nx-modal" onClick={(e) => e.stopPropagation()}>
            <div
              className="flex items-center justify-between gap-3 pb-4"
              style={{ borderBottom: '1px solid var(--border-default)' }}
            >
              <div>
                <h2 className="text-heading font-semibold text-fg m-0">Add product</h2>
                <p className="text-caption text-fg-2 m-0 mt-0.5">
                  Register a parent product and SKU for live performance and mapping tracking.
                </p>
              </div>
              <button
                type="button"
                className="btn nx-icon-btn"
                onClick={() => setAddProductOpen(false)}
              >
                <X size={15} />
              </button>
            </div>
            <form onSubmit={handleCreateProduct} className="mt-4 flex flex-col gap-4">
              <label className="flex flex-col gap-1">
                <span className="text-caption font-medium text-fg">Product name</span>
                <input
                  type="text"
                  required
                  className="field"
                  value={prodName}
                  onChange={(e) => setProdName(e.target.value)}
                  placeholder="e.g. VoltSync 100W Desktop Hub"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="text-caption font-medium text-fg">Variant</span>
                  <input
                    type="text"
                    className="field"
                    value={prodVariant}
                    onChange={(e) => setProdVariant(e.target.value)}
                    placeholder="e.g. Matte Black, 4-Port"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-caption font-medium text-fg">SKU code</span>
                  <input
                    type="text"
                    className="field"
                    value={prodSku}
                    onChange={(e) => setProdSku(e.target.value)}
                    placeholder="e.g. VS-DSK-100W-BLK"
                  />
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <span className="text-caption font-medium text-fg">Category</span>
                  <WalboxSelect
                    variant="field"
                    ariaLabel="Product category"
                    value={prodCategory}
                    onChange={setProdCategory}
                    options={[
                      { value: 'Consumer Electronics', label: 'Consumer Electronics' },
                      { value: 'Home Appliances', label: 'Home Appliances' },
                      { value: 'Apparel & Footwear', label: 'Apparel & Footwear' },
                      { value: 'Lighting & Living', label: 'Lighting & Living' },
                      { value: 'Home Textiles', label: 'Home Textiles' },
                    ]}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-caption font-medium text-fg">Primary store</span>
                  <WalboxSelect
                    variant="field"
                    ariaLabel="Primary store"
                    value={prodStore}
                    onChange={setProdStore}
                    options={stores.map((s) => ({ value: s.name, label: s.name }))}
                  />
                </div>
              </div>
              <div
                className="flex justify-end gap-2 pt-4"
                style={{ borderTop: '1px solid var(--border-subtle)' }}
              >
                <button type="button" className="btn" onClick={() => setAddProductOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="primary">
                  Save product
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: ADD STORE ==================== */}
      {addStoreOpen && (
        <div
          className="nx-overlay-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Add store"
          onClick={() => setAddStoreOpen(false)}
        >
          <div className="nx-modal" onClick={(e) => e.stopPropagation()}>
            <div
              className="flex items-center justify-between gap-3 pb-4"
              style={{ borderBottom: '1px solid var(--border-subtle)' }}
            >
              <div>
                <h2 className="text-heading font-semibold text-fg m-0">Add store</h2>
                <p className="text-caption text-fg-2 m-0 mt-0.5">
                  Connect an official storefront to compare orders, returns, and SKU ratings.
                </p>
              </div>
              <button
                type="button"
                className="btn nx-icon-btn"
                onClick={() => setAddStoreOpen(false)}
              >
                <X size={15} />
              </button>
            </div>
            <form onSubmit={handleCreateStore} className="mt-4 flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <span className="text-caption font-medium text-fg">Marketplace</span>
                <PlatformPicker
                  platforms={['shopee', 'tiktok_shop', 'tokopedia']}
                  selected={[storePlatform]}
                  columns={3}
                  onSelect={(p) => setStorePlatform(p as 'shopee' | 'tiktok_shop' | 'tokopedia')}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="text-caption font-medium text-fg">Store name</span>
                  <input
                    type="text"
                    required
                    className="field"
                    value={storeName}
                    onChange={(e) => setStoreName(e.target.value)}
                    placeholder="e.g. Shopee Official Bandung"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-caption font-medium text-fg">Store handle</span>
                  <input
                    type="text"
                    className="field"
                    value={storeHandle}
                    onChange={(e) => setStoreHandle(e.target.value)}
                    placeholder="e.g. meridian.bdg"
                  />
                </label>
              </div>
              <div
                className="flex justify-end gap-2 pt-4"
                style={{ borderTop: '1px solid var(--border-subtle)' }}
              >
                <button type="button" className="btn" onClick={() => setAddStoreOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="primary">
                  Add store
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: MANAGE BRANDS ==================== */}
      {brandsOpen && (
        <div
          className="nx-overlay-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Manage workspace brands"
          onClick={() => setBrandsOpen(false)}
        >
          <div className="nx-modal" onClick={(e) => e.stopPropagation()}>
            <div
              className="flex items-center justify-between gap-3 pb-4"
              style={{ borderBottom: '1px solid var(--border-default)' }}
            >
              <div>
                <h2 className="text-heading font-semibold text-fg m-0">Workspace brands</h2>
                <p className="text-caption text-fg-2 m-0 mt-0.5">
                  Organize parent products by brand across connected stores.
                </p>
              </div>
              <button
                type="button"
                className="btn nx-icon-btn"
                onClick={() => setBrandsOpen(false)}
              >
                <X size={15} />
              </button>
            </div>
            <div className="mt-4 flex flex-col gap-4">
              <div className="flex flex-wrap gap-2">
                {brands.map((br) => (
                  <div
                    key={br.id}
                    className="inline-flex items-center gap-2 rounded-full border border-line-control bg-subtle px-3 py-1.5 text-small"
                  >
                    <span className="font-medium text-fg">{br.name}</span>
                    <span className="text-caption text-fg-3">{br.category}</span>
                    <WalboxBadge tone="neutral" className="tnum">
                      {br.productsCount}
                    </WalboxBadge>
                  </div>
                ))}
              </div>
              <form
                onSubmit={handleCreateBrand}
                className="flex flex-wrap items-center gap-2 pt-3"
                style={{ borderTop: '1px solid var(--border-subtle)' }}
              >
                <input
                  type="text"
                  className="field flex-1"
                  value={brandName}
                  onChange={(e) => setBrandName(e.target.value)}
                  placeholder="New brand name"
                />
                <WalboxSelect
                  ariaLabel="Brand category"
                  value={brandCategory}
                  onChange={setBrandCategory}
                  options={[
                    { value: 'Home Appliances', label: 'Home Appliances' },
                    { value: 'Consumer Electronics', label: 'Electronics' },
                    { value: 'Apparel & Footwear', label: 'Apparel' },
                    { value: 'Lighting & Living', label: 'Lighting' },
                    { value: 'Home Textiles', label: 'Textiles' },
                  ]}
                />
                <button type="submit" className="primary nx-btn-sm" disabled={!brandName.trim()}>
                  <Plus size={14} />
                  <span>Add</span>
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: ADD COMPETITOR ==================== */}
      {addCompOpen && (
        <div
          className="nx-overlay-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Add competitor benchmark"
          onClick={() => setAddCompOpen(false)}
        >
          <div className="nx-modal" onClick={(e) => e.stopPropagation()}>
            <div
              className="flex items-center justify-between gap-3 pb-4"
              style={{ borderBottom: '1px solid var(--border-default)' }}
            >
              <div>
                <h2 className="text-heading font-semibold text-fg m-0">Add competitor product</h2>
                <p className="text-caption text-fg-2 m-0 mt-0.5">
                  Benchmark competitor pricing and ratings against your catalog.
                </p>
              </div>
              <button
                type="button"
                className="btn nx-icon-btn"
                onClick={() => setAddCompOpen(false)}
              >
                <X size={15} />
              </button>
            </div>
            <form onSubmit={handleCreateCompetitor} className="mt-4 flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <span className="text-caption font-medium text-fg">Marketplace</span>
                <PlatformPicker
                  platforms={['shopee', 'tiktok_shop', 'tokopedia']}
                  selected={[compProdPlatform]}
                  columns={3}
                  onSelect={(p) => setCompProdPlatform(p as 'shopee' | 'tiktok_shop' | 'tokopedia')}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="text-caption font-medium text-fg">Competitor brand</span>
                  <input
                    type="text"
                    required
                    className="field"
                    value={compName}
                    onChange={(e) => setCompName(e.target.value)}
                    placeholder="e.g. Baseus Indonesia"
                  />
                </label>
                <div className="flex flex-col gap-1">
                  <span className="text-caption font-medium text-fg">Category</span>
                  <WalboxSelect
                    variant="field"
                    ariaLabel="Competitor category"
                    value={compCategory}
                    onChange={setCompCategory}
                    options={[
                      { value: 'Consumer Electronics', label: 'Consumer Electronics' },
                      { value: 'Home Appliances', label: 'Home Appliances' },
                      { value: 'Apparel & Footwear', label: 'Apparel & Footwear' },
                      { value: 'Lighting & Living', label: 'Lighting & Living' },
                      { value: 'Home Textiles', label: 'Home Textiles' },
                    ]}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="text-caption font-medium text-fg">Competitor product name</span>
                  <input
                    type="text"
                    required
                    className="field"
                    value={compProdName}
                    onChange={(e) => setCompProdName(e.target.value)}
                    placeholder="e.g. GaN5 Pro 65W Travel Charger"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-caption font-medium text-fg">Price (IDR)</span>
                  <input
                    type="text"
                    className="field"
                    value={compProdPrice}
                    onChange={(e) => setCompProdPrice(e.target.value)}
                    placeholder="499000"
                  />
                </label>
              </div>
              <div
                className="flex justify-end gap-2 pt-4"
                style={{ borderTop: '1px solid var(--border-subtle)' }}
              >
                <button type="button" className="btn" onClick={() => setAddCompOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="primary">
                  Save benchmark
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
