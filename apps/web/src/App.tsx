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

import { WorkspaceEntry } from '@/features/workspace/WorkspaceEntry';
import PricingPage from '@/features/billing/PricingPage';

export function App() {
  if (import.meta.env.VITE_NEXORA_AUTH === 'true') {
    return (
      <Routes>
        <Route path="/" element={<WorkspaceEntry />} />
        <Route path="/overview" element={<WorkspaceEntry view="analysis" />} />
        <Route path="/products/:productId" element={<WorkspaceEntry view="analysis" />} />
        <Route path="/products/:productId/benchmark" element={<WorkspaceEntry view="benchmark" />} />
        <Route path="/monitoring/stores" element={<WorkspaceEntry view="stores" />} />
        <Route path="/monitoring" element={<WorkspaceEntry view="monitoring" />} />
        <Route path="/products" element={<WorkspaceEntry view="products" />} />
        <Route path="/competitors" element={<WorkspaceEntry view="competitors" />} />
        <Route path="/voice" element={<WorkspaceEntry view="voice" />} />
        <Route path="/trends" element={<WorkspaceEntry view="trends" />} />
        <Route path="/audiences" element={<WorkspaceEntry view="audiences" />} />
        <Route path="/opportunities" element={<WorkspaceEntry view="opportunities" />} />
        <Route path="/insights" element={<WorkspaceEntry view="insights" />} />
        <Route path="/discovery" element={<WorkspaceEntry view="discovery" />} />
        <Route path="/sales-inbox" element={<WorkspaceEntry view="sales-inbox" />} />
        <Route path="/streams/social" element={<WorkspaceEntry view="social" />} />
        <Route path="/streams/reviews" element={<WorkspaceEntry view="reviews" />} />
        <Route path="/integrations" element={<WorkspaceEntry view="integrations" />} />
        <Route path="/reports" element={<WorkspaceEntry view="reports" />} />
        <Route path="/settings" element={<WorkspaceEntry view="billing" />} />
        <Route path="/pricing" element={<PricingPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route path="/pricing" element={<PricingPage />} />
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
