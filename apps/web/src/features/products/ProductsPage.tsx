import { DataTable } from '@/components/ui/DataTable';
import { PageHeader, PageTitle } from '@/components/layout/PageHeader';
import { useMemo, useState } from 'react';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type SortingState,
} from '@tanstack/react-table';
import {
  AlertTriangle,
  ArrowUpDown,
  CheckCircle2,
  Plus,
  Search,
  Store,
  X,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { useShellOverlays } from '@/components/layout/AppShell';
import { getEvidenceByIds } from '@/features/overview/mockData';
import {
  IMPORT_SUMMARY,
  INITIAL_MASTER_PRODUCTS,
  STORE_SUMMARIES,
  type MasterProduct,
  type ProductMappingState,
  type StoreSummary,
} from '@/features/products/mockProductsData';
import { buildScopedPath } from '@/lib/scope';

const productCol = createColumnHelper<MasterProduct>();
const storeCol = createColumnHelper<StoreSummary>();

export function ProductsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { openEvidence, runId } = useShellOverlays();
  const viewMode = searchParams.get('view') === 'stores' ? 'stores' : 'products';

  const [products, setProducts] = useState<MasterProduct[]>(INITIAL_MASTER_PRODUCTS);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ProductMappingState>('all');
  const [productSorting, setProductSorting] = useState<SortingState>([
    { id: 'negativeMentions', desc: true },
  ]);
  const [selectedStoreId, setSelectedStoreId] = useState<string>(
    searchParams.get('store') || STORE_SUMMARIES[0].storeId,
  );
  const [showAddForm, setShowAddForm] = useState(false);
  const [newProductName, setNewProductName] = useState('');
  const [newProductCategory, setNewProductCategory] = useState('Skincare');

  const setView = (nextView: 'products' | 'stores') => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (nextView === 'stores') {
          next.set('view', 'stores');
        } else {
          next.delete('view');
        }
        return next;
      },
      { replace: true },
    );
  };

  const filteredProducts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return products.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (!q) return true;
      return `${p.name} ${p.category} ${p.statusNote}`.toLowerCase().includes(q);
    });
  }, [products, searchTerm, statusFilter]);

  const handleAddProduct = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = newProductName.trim();
    if (!trimmed) return;
    const slug = trimmed
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    setProducts((prev) => [
      {
        productId: slug || `product-${prev.length + 1}`,
        name: trimmed,
        category: newProductCategory,
        unitsSold: 0,
        reviewCount: 0,
        avgRating: null,
        mentionCount: 0,
        negativeMentions: 0,
        storesMapped: 0,
        status: 'unmapped',
        statusLabel: 'Unmapped',
        statusNote: 'Master product baru ditambahkan (belum ada mapping SKU).',
        evidenceIds: [],
      },
      ...prev,
    ]);
    setNewProductName('');
    setShowAddForm(false);
  };

  const productColumns = useMemo(
    () => [
      productCol.accessor('name', {
        header: 'Master product',
        cell: (info) => {
          const row = info.row.original;
          return (
            <div className="min-w-0 py-1">
              <Link
                to={buildScopedPath(`/products/${row.productId}`, searchParams)}
                className="nexora-link block truncate text-[13px] font-medium"
              >
                {row.name}
              </Link>
              <span className="block truncate text-[11px] text-text-muted">{row.category}</span>
            </div>
          );
        },
      }),
      productCol.accessor('storesMapped', {
        header: 'Stores',
        cell: (info) => <span className="tabular-nums text-text-secondary">{info.getValue()}</span>,
      }),
      productCol.accessor('unitsSold', {
        header: 'Units Sold',
        cell: (info) => <span className="tabular-nums text-text-primary">{info.getValue()}</span>,
      }),
      productCol.accessor('avgRating', {
        header: 'Rating',
        cell: (info) => {
          const val = info.getValue();
          if (val === null) {
            return <span className="text-[12px] text-text-disabled">Insufficient Data</span>;
          }
          return (
            <span className="tabular-nums text-text-primary">
              {val.toFixed(1)}{' '}
              <span className="text-[11px] text-text-muted">({info.row.original.reviewCount})</span>
            </span>
          );
        },
      }),
      productCol.accessor('mentionCount', {
        header: 'Mentions',
        cell: (info) => <span className="tabular-nums text-text-primary">{info.getValue()}</span>,
      }),
      productCol.accessor('negativeMentions', {
        header: 'Negative',
        cell: (info) => (
          <span className="tabular-nums font-medium text-danger-text">{info.getValue()}</span>
        ),
      }),
      productCol.accessor('status', {
        header: 'Mapping',
        cell: (info) => {
          const row = info.row.original;
          if (row.status === 'mapped') {
            return (
              <Badge tone="positive" icon={<CheckCircle2 className="size-3" strokeWidth={1.5} />}>
                {row.statusLabel}
              </Badge>
            );
          }
          if (row.status === 'unmapped') {
            return <Badge tone="neutral">{row.statusLabel}</Badge>;
          }
          return (
            <Badge tone="warning" icon={<AlertTriangle className="size-3" strokeWidth={1.5} />}>
              {row.statusLabel}
            </Badge>
          );
        },
      }),
      productCol.display({
        id: 'actions',
        header: '',
        cell: (info) => {
          const row = info.row.original;
          return (
            <div className="flex items-center justify-end gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                onClick={(event) =>
                  openEvidence(
                    {
                      cardId: `products-row-${row.productId}`,
                      title: row.name,
                      originPage: 'Products · By product',
                      runId,
                      denominatorLabel: `${row.unitsSold} units · ${row.reviewCount} reviews · ${row.mentionCount} mentions`,
                      records: getEvidenceByIds(row.evidenceIds),
                    },
                    event.currentTarget,
                  )
                }
              >
                View Evidence
              </Button>
            </div>
          );
        },
      }),
    ],
    [openEvidence, runId, searchParams],
  );

  const productTable = useReactTable({
    data: filteredProducts,
    columns: productColumns,
    state: { sorting: productSorting },
    onSortingChange: setProductSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const storeColumns = useMemo(
    () => [
      storeCol.accessor('name', {
        header: 'Store',
        cell: (info) => {
          const row = info.row.original;
          return (
            <div className="min-w-0 py-1">
              <span className="block truncate font-medium text-text-primary">{row.name}</span>
              <span className="block text-[11px] text-text-muted">{row.platform}</span>
            </div>
          );
        },
      }),
      storeCol.accessor('unitsSold', {
        header: 'Units Sold',
        cell: (info) => <span className="tabular-nums text-text-primary">{info.getValue()}</span>,
      }),
      storeCol.accessor('avgRating', {
        header: 'Avg Rating',
        cell: (info) => (
          <span className="tabular-nums text-text-primary">
            {info.getValue().toFixed(1)}{' '}
            <span className="text-[11px] text-text-muted">({info.row.original.reviewCount})</span>
          </span>
        ),
      }),
      storeCol.display({
        id: 'sentimentSplit',
        header: 'Review sentiment',
        cell: (info) => {
          const row = info.row.original;
          return (
            <div className="w-[160px] space-y-1">
              <div className="flex h-2 w-full overflow-hidden rounded-full bg-bg-sunken">
                <div
                  className="bg-positive-solid"
                  style={{ width: `${row.positivePct}%` }}
                  aria-label={`Positive ${row.positivePct}%`}
                />
                <div
                  className="bg-border-input"
                  style={{ width: `${row.neutralPct}%` }}
                  aria-label={`Neutral ${row.neutralPct}%`}
                />
                <div
                  className="bg-danger-solid"
                  style={{ width: `${row.negativePct}%` }}
                  aria-label={`Negative ${row.negativePct}%`}
                />
              </div>
              <p className="tabular-nums text-[11px] text-text-muted">
                {row.positivePct}% pos · {row.neutralPct}% neu · {row.negativePct}% neg
              </p>
            </div>
          );
        },
      }),
      storeCol.accessor('topKeyword', {
        header: 'Top keyword',
        cell: (info) => <span className="text-[12px] text-text-secondary">{info.getValue()}</span>,
      }),
      storeCol.accessor('topComplaint', {
        header: 'Top complaint',
        cell: (info) => <span className="text-[12px] text-danger-text">{info.getValue()}</span>,
      }),
      storeCol.accessor('status', {
        header: 'Status',
        cell: (info) => <Badge tone="positive">{info.getValue()}</Badge>,
      }),
    ],
    [],
  );

  const storeTable = useReactTable({
    data: STORE_SUMMARIES,
    columns: storeColumns,
    getCoreRowModel: getCoreRowModel(),
  });

  const activeStore = STORE_SUMMARIES.find((s) => s.storeId === selectedStoreId) ?? STORE_SUMMARIES[0];
  const productsInStore = products.filter((p) => activeStore.productIds.includes(p.productId));
  const numericCols = new Set(['storesMapped', 'unitsSold', 'avgRating', 'mentionCount', 'negativeMentions']);

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <PageHeader>
        <div>
          <PageTitle>
            Products
          </PageTitle>
          <p className="mt-1 text-[13px] text-text-secondary text-pretty">
            Satu-satunya tempat mengelola master product, mapping listing lintas toko, dan status analisis ulang.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link to={buildScopedPath('/monitoring/stores', searchParams)}>
            <Button variant="secondary" size="sm">
              <Store className="size-3.5 shrink-0" strokeWidth={1.5} />
              <span>Manage stores</span>
            </Button>
          </Link>
          <Button variant="primary" size="sm" onClick={() => setShowAddForm((v) => !v)}>
            <Plus className="size-3.5 shrink-0" strokeWidth={1.5} />
            <span>Add product</span>
          </Button>
        </div>
      </PageHeader>

      {/* Post-import summary banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-card)] border border-warning-border bg-warning-subtle px-3.5 py-2.5 text-[12px]">
        <div className="flex flex-wrap items-center gap-2 text-warning-text">
          <AlertTriangle className="size-4 shrink-0" strokeWidth={1.5} />
          <span className="font-semibold">Latest import summary</span>
          <span className="tabular-nums text-text-primary">
            Accepted: {IMPORT_SUMMARY.acceptedRows} rows · Rejected: {IMPORT_SUMMARY.rejectedRows} rows · Needs mapping: {IMPORT_SUMMARY.needsMappingSkus} SKU
          </span>
          <span className="text-text-muted">({IMPORT_SUMMARY.lastImportAt})</span>
        </div>
        <Link
          to={buildScopedPath(`/products/${IMPORT_SUMMARY.targetProductId}?tab=listings`, searchParams)}
          className="nexora-link font-medium"
        >
          Review ambiguous SKU
        </Link>
      </div>

      {/* Inline Add Product form */}
      {showAddForm ? (
        <Card>
          <CardHeader
            title="Add master product"
            subtitle="Tambahkan produk induk sebelum menghubungkan listing dari tiap toko (simulasi lokal)."
            actions={
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                aria-label="Close add product form"
                className="inline-flex size-7 items-center justify-center rounded-[var(--radius-control)] text-text-secondary hover:bg-bg-sunken cursor-pointer"
              >
                <X className="size-4" strokeWidth={1.5} />
              </button>
            }
          />
          <CardBody>
            <form onSubmit={handleAddProduct} className="flex flex-wrap items-end gap-3">
              <div className="min-w-[220px] flex-1">
                <label
                  htmlFor="new-product-name"
                  className="mb-1 block text-[12px] font-medium text-text-secondary"
                >
                  Product name
                </label>
                <input
                  id="new-product-name"
                  type="text"
                  required
                  value={newProductName}
                  onChange={(e) => setNewProductName(e.target.value)}
                  placeholder="e.g. Lip Tint Velvet 4 g"
                  className="h-9 w-full rounded-[var(--radius-control)] border border-border-input bg-bg-page px-3 text-base sm:text-[13px] text-text-primary placeholder:text-text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus"
                />
              </div>
              <div className="w-[180px]">
                <label
                  htmlFor="new-product-category"
                  className="mb-1 block text-[12px] font-medium text-text-secondary"
                >
                  Category
                </label>
                <select
                  id="new-product-category"
                  value={newProductCategory}
                  onChange={(e) => setNewProductCategory(e.target.value)}
                  className="h-9 w-full rounded-[var(--radius-control)] border border-border-input bg-bg-page px-2.5 text-base sm:text-[13px] text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus"
                >
                  <option value="Skincare">Skincare</option>
                  <option value="Fragrance">Fragrance</option>
                  <option value="Personal Care">Personal Care</option>
                </select>
              </div>
              <Button variant="primary" size="md" type="submit">
                Save product
              </Button>
            </form>
          </CardBody>
        </Card>
      ) : null}

      {/* Underline tabs: By product | By store */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-separator">
        <div role="tablist" aria-label="Products view mode" className="flex items-center gap-5">
          {[
            { id: 'products' as const, label: 'By product' },
            { id: 'stores' as const, label: 'By store' },
          ].map((tab) => {
            const active = tab.id === viewMode;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setView(tab.id)}
                className={[
                  'border-b-2 pb-2.5 text-[13px] transition-colors cursor-pointer whitespace-nowrap',
                  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus',
                  active
                    ? 'border-accent-solid font-semibold text-accent-text'
                    : 'border-transparent font-medium text-text-secondary hover:text-text-primary',
                ].join(' ')}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        <Badge tone="simulated" className="mb-2">
          Simulated
        </Badge>
      </div>

      {viewMode === 'products' ? (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-separator px-4 py-3">
            <div className="relative w-full sm:w-[280px]">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-text-muted"
                strokeWidth={1.5}
              />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search master product..."
                aria-label="Search master product"
                className="h-8 w-full rounded-[var(--radius-control)] border border-border-input bg-bg-page pl-8 pr-2.5 text-base sm:text-[13px] text-text-primary placeholder:text-text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus"
              />
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="product-status-filter" className="sr-only">
                Filter by mapping status
              </label>
              <select
                id="product-status-filter"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | ProductMappingState)}
                className="h-8 rounded-[var(--radius-control)] border border-border-input bg-bg-page px-2.5 text-base sm:text-[13px] text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus"
              >
                <option value="all">All mapping states</option>
                <option value="mapped">Mapped</option>
                <option value="needs-title-check">Title check</option>
                <option value="sku-ambiguous">SKU ambiguous</option>
                <option value="unmapped">Unmapped</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <DataTable className="w-full min-w-[820px] border-collapse text-[13px]">
              <thead className="sticky top-0 bg-bg-surface text-text-secondary">
                {productTable.getHeaderGroups().map((headerGroup) => (
                  <tr key={headerGroup.id} className="h-9 border-b border-separator">
                    {headerGroup.headers.map((header) => {
                      const isNum = numericCols.has(header.id);
                      const canSort = header.column.getCanSort();
                      return (
                        <th
                          key={header.id}
                          className={[
                            'px-4 font-medium whitespace-nowrap',
                            isNum ? 'text-end' : 'text-start',
                          ].join(' ')}
                        >
                          {header.isPlaceholder ? null : canSort ? (
                            <button
                              type="button"
                              onClick={header.column.getToggleSortingHandler()}
                              className={[
                                'inline-flex items-center gap-1 hover:text-text-primary cursor-pointer',
                                isNum ? 'flex-row-reverse' : '',
                              ].join(' ')}
                            >
                              {flexRender(header.column.columnDef.header, header.getContext())}
                              <ArrowUpDown className="size-3 text-text-muted" strokeWidth={1.5} />
                            </button>
                          ) : (
                            flexRender(header.column.columnDef.header, header.getContext())
                          )}
                        </th>
                      );
                    })}
                  </tr>
                ))}
              </thead>
              <tbody>
                {productTable.getRowModel().rows.map((row) => (
                  <tr
                    key={row.id}
                    className="h-[52px] border-b border-separator last:border-b-0 hover:bg-bg-surface transition-colors"
                  >
                    {row.getVisibleCells().map((cell) => {
                      const isNum = numericCols.has(cell.column.id);
                      return (
                        <td
                          key={cell.id}
                          className={[
                            'px-4 align-middle',
                            isNum ? 'text-end' : 'text-start',
                          ].join(' ')}
                        >
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </DataTable>
          </div>
        </Card>
      ) : (
        <div className="space-y-4">
          <Card>
            <CardHeader
              title="Store comparison"
              subtitle="Pilih salah satu toko untuk melihat daftar produk di toko tersebut. Parameter toko ikut terbawa ke Product Detail."
            />
            <div className="overflow-x-auto">
              <DataTable className="w-full min-w-[820px] border-collapse text-[13px]">
                <thead className="bg-bg-surface text-text-secondary">
                  {storeTable.getHeaderGroups().map((hg) => (
                    <tr key={hg.id} className="h-9 border-b border-separator">
                      {hg.headers.map((header) => {
                        const isNum = header.id === 'unitsSold' || header.id === 'avgRating';
                        return (
                          <th
                            key={header.id}
                            className={['px-4 font-medium whitespace-nowrap', isNum ? 'text-end' : 'text-start'].join(' ')}
                          >
                            {flexRender(header.column.columnDef.header, header.getContext())}
                          </th>
                        );
                      })}
                    </tr>
                  ))}
                </thead>
                <tbody>
                  {storeTable.getRowModel().rows.map((row) => {
                    const selected = row.original.storeId === activeStore.storeId;
                    return (
                      <tr
                        key={row.id}
                        onClick={() => setSelectedStoreId(row.original.storeId)}
                        className={[
                          'h-[56px] border-b border-separator last:border-b-0 cursor-pointer transition-colors',
                          selected ? 'bg-accent-subtle' : 'hover:bg-bg-surface',
                        ].join(' ')}
                      >
                        {row.getVisibleCells().map((cell) => {
                          const isNum = cell.column.id === 'unitsSold' || cell.column.id === 'avgRating';
                          return (
                            <td
                              key={cell.id}
                              className={['px-4 align-middle', isNum ? 'text-end' : 'text-start'].join(' ')}
                            >
                              {flexRender(cell.column.columnDef.cell, cell.getContext())}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </DataTable>
            </div>
          </Card>

          <Card>
            <CardHeader
              title={`Products in ${activeStore.name}`}
              subtitle={`${productsInStore.length} master product mapped · ${activeStore.unitsSold} units sold`}
            />
            <CardBody className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {productsInStore.map((product) => {
                const detailParams = new URLSearchParams(searchParams);
                detailParams.set('store', activeStore.storeId);
                return (
                  <Link
                    key={product.productId}
                    to={buildScopedPath(`/products/${product.productId}`, detailParams)}
                    className="rounded-[var(--radius-card)] border border-separator bg-bg-surface p-3.5 hover:border-border-default transition-colors"
                  >
                    <p className="text-[13px] font-semibold text-text-primary">{product.name}</p>
                    <p className="mt-1 tabular-nums text-[12px] text-text-secondary">
                      {product.unitsSold} units ·{' '}
                      {product.avgRating !== null ? `${product.avgRating.toFixed(1)} rating` : 'Insufficient Data'}
                    </p>
                    <p className="mt-1.5 text-[11px] text-text-muted">{product.statusNote}</p>
                  </Link>
                );
              })}
            </CardBody>
          </Card>
        </div>
      )}
    </div>
  );
}
