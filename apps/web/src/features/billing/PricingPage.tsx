import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { apiClient } from '@/api/client';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { PageTitle } from '@/components/layout/PageHeader';
import { billingNumber, billingUnits } from './billingLabels';

export default function PricingPage() {
  const plans = useQuery({
    queryKey: ['pricing'],
    queryFn: async ({ signal }) => {
      const { data } = await apiClient.GET('/api/pricing', { signal });
      if (!data) throw new Error('Rincian paket belum dapat dimuat.');
      return data;
    },
    retry: false,
  });
  return <main className="mx-auto max-w-6xl space-y-4 px-4 py-6 md:px-6">
    <header className="flex flex-wrap items-start justify-between gap-3 border-b border-separator pb-4">
      <div>
        <PageTitle>Paket Nexora</PageTitle>
        <p className="mt-1 text-sm text-text-secondary">Kapasitas usulan untuk pilot. Harga dan kapasitas yang berlaku tercantum pada penawaran workspace.</p>
      </div>
      <Link className="nexora-link py-2 text-sm" to="/">Buka Nexora</Link>
    </header>
    {plans.isPending && <p role="status">Memuat paket…</p>}
    {plans.isError && <p role="alert">{plans.error.message}</p>}
    {plans.isSuccess && <div className="grid gap-3 md:grid-cols-3">
      {plans.data.map((plan) => <Card key={plan.id}>
        <CardHeader title={plan.name} />
        <CardBody className="space-y-3">
          <p className="text-sm text-text-secondary md:min-h-12">{plan.description}</p>
          <dl className="divide-y divide-separator text-sm">
            {Object.entries(billingUnits).map(([unit, name]) => <div key={unit} className="flex justify-between gap-3 py-2">
              <dt>{name}</dt>
              <dd className="font-medium tabular-nums">{billingNumber.format(plan.proposed_limits[unit])}</dd>
            </div>)}
          </dl>
        </CardBody>
      </Card>)}
    </div>}
    <Card>
      <CardHeader title="Contoh perhitungan kuota" />
      <CardBody className="text-sm text-text-secondary">
        Brand Luma memakai dua akun sosial, dua koneksi toko, dan satu slot produk untuk Serum A meski dijual dalam dua ukuran lewat empat SKU.
        Istilah <strong>Serum A</strong> dan <strong>#SerumA</strong> memakai dua slot pantauan meski dipakai di beberapa kanal.
        Hanya run analisis yang selesai memakai kuota bulanan.
      </CardBody>
    </Card>
  </main>;
}
