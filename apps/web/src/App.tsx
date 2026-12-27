import { Navigate, Route, Routes } from 'react-router-dom';
import { WorkspaceEntry } from '@/features/workspace/WorkspaceEntry';
import PricingPage from '@/features/billing/PricingPage';

export function App() {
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
