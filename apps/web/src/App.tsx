import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { OverviewPage } from '@/features/overview/OverviewPage';
import { ProductDetailPage } from '@/features/products/ProductDetailPage';
import { RoutePlaceholderPage } from '@/features/shared/RoutePlaceholderPage';
import { ALL_NAV_ITEMS } from '@/lib/navigation';

const monitoringItem = ALL_NAV_ITEMS.find((item) => item.id === 'monitoring')!;

export function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<Navigate to="/overview" replace />} />
        <Route path="/overview" element={<OverviewPage />} />

        {ALL_NAV_ITEMS.filter((item) => item.id !== 'overview').map((item) => (
          <Route
            key={item.path}
            path={item.path}
            element={<RoutePlaceholderPage item={item} />}
          />
        ))}

        <Route
          path="/monitoring/stores"
          element={
            <RoutePlaceholderPage
              item={monitoringItem}
              extraNote="Deep-link tab Stores (/monitoring/stores) untuk manajemen koneksi toko aktif."
            />
          }
        />
        <Route path="/products/:productId" element={<ProductDetailPage />} />
        <Route path="*" element={<Navigate to="/overview" replace />} />
      </Route>
    </Routes>
  );
}
