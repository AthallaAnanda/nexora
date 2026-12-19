import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { AudienceInsightsPage } from '@/features/analysis/AudienceInsightsPage';
import { CompetitorsPage } from '@/features/analysis/CompetitorsPage';
import { CustomerVoicePage } from '@/features/analysis/CustomerVoicePage';
import { MarketTrendsPage } from '@/features/analysis/MarketTrendsPage';
import { CustomerDiscoveryPage } from '@/features/discovery/CustomerDiscoveryPage';
import { AiInsightsPage } from '@/features/insights/AiInsightsPage';
import { IntegrationsPage } from '@/features/management/IntegrationsPage';
import { MonitoredAssetsPage } from '@/features/management/MonitoredAssetsPage';
import { OpportunitiesPage } from '@/features/opportunities/OpportunitiesPage';
import { OverviewPage } from '@/features/overview/OverviewPage';
import { ProductDetailPage } from '@/features/products/ProductDetailPage';
import { ProductsPage } from '@/features/products/ProductsPage';
import { ReportsPage } from '@/features/reports/ReportsPage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { ReviewStreamPage } from '@/features/streams/ReviewStreamPage';
import { SocialStreamPage } from '@/features/streams/SocialStreamPage';

export function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<Navigate to="/overview" replace />} />
        <Route path="/overview" element={<OverviewPage />} />
        <Route path="/opportunities" element={<OpportunitiesPage />} />
        <Route path="/insights" element={<AiInsightsPage />} />
        <Route path="/trends" element={<MarketTrendsPage />} />
        <Route path="/audiences" element={<AudienceInsightsPage />} />
        <Route path="/products" element={<ProductsPage />} />
        <Route path="/products/:productId" element={<ProductDetailPage />} />
        <Route path="/voice" element={<CustomerVoicePage />} />
        <Route path="/competitors" element={<CompetitorsPage />} />
        <Route path="/discovery" element={<CustomerDiscoveryPage />} />
        <Route path="/streams/social" element={<SocialStreamPage />} />
        <Route path="/streams/reviews" element={<ReviewStreamPage />} />
        <Route path="/monitoring" element={<MonitoredAssetsPage />} />
        <Route path="/monitoring/stores" element={<MonitoredAssetsPage />} />
        <Route path="/integrations" element={<IntegrationsPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/overview" replace />} />
      </Route>
    </Routes>
  );
}
