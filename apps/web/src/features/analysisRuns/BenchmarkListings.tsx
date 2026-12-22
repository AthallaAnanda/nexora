import { useRef, useState, type FormEvent } from 'react';
import { apiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';

type Observation = components['schemas']['BenchmarkListingObservation'];
type Listing = components['schemas']['AnalysisBenchmarkListing'];
type Product = components['schemas']['AnalysisBenchmarkProduct'];
const marketplaces = { shopee: 'Shopee', tiktok_shop: 'TikTok Shop', tokopedia: 'Tokopedia' };
const units = { ml: 'ml', g: 'g', unit: 'unit' };
const field = 'min-h-11 min-w-0 rounded-md border border-border-input bg-bg-page px-2 text-sm';
const idr = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 2, minimumFractionDigits: 0 });
const amount = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 3 });

function priceEligibility(own: Listing | undefined, peer: Listing | undefined, categoryMatch: boolean) {
  if (!own || !peer) return 'Pilih satu observasi dari setiap produk.';
  if (!categoryMatch) return 'Kategori produk berbeda.';
  if (own.marketplace !== peer.marketplace || own.observed_date !== peer.observed_date) return 'Marketplace atau tanggal pengamatan berbeda.';
  const a = own.packaging;
  const b = peer.packaging;
  if (!a || !b) return 'Detail kemasan belum lengkap.';
  if (a.unit !== b.unit || Number(a.amount_per_unit) !== Number(b.amount_per_unit) || a.units_per_pack !== b.units_per_pack ||
    a.concentration.toLowerCase() !== b.concentration.toLowerCase() || a.tester !== b.tester) return 'Ukuran, isi kemasan, konsentrasi, atau status tester berbeda.';
  if (!(own.normal_price !== undefined && peer.normal_price !== undefined) &&
    !(own.promo_price !== undefined && peer.promo_price !== undefined)) return 'Kedua listing perlu memiliki harga dengan jenis yang sama.';
  return '';
}

export function BenchmarkListings({ workspaceId, canManage, own, peer, ownListings, peerListings, categoryMatch, timezone }: {
  workspaceId: string; canManage: boolean; own: Product; peer: Product | null;
  ownListings: Listing[]; peerListings: Listing[]; categoryMatch: boolean; timezone: string;
}) {
  const [ownId, selectOwn] = useState('');
  const [peerId, selectPeer] = useState('');
  const [record, setRecord] = useState(false);
  const first = ownListings.find((item) => item.id === ownId) ?? ownListings[0];
  const second = peerListings.find((item) => item.id === peerId) ?? peerListings[0];
  const reason = priceEligibility(first, second, categoryMatch);
  const compareNormal = !reason && first?.normal_price !== undefined && second?.normal_price !== undefined;
  const comparePromo = !reason && first?.promo_price !== undefined && second?.promo_price !== undefined;
  return <Card>
    <CardHeader title="Benchmark listing" subtitle="Observasi manual marketplace pada periode run" />
    <CardBody className="space-y-3">
      <div className="grid gap-3 xl:grid-cols-2">
        <ListingSide title={own.name} {...{ timezone, compareNormal, comparePromo }} listings={ownListings} selected={first} select={selectOwn} />
        {peer && <ListingSide title={peer.name} {...{ timezone, compareNormal, comparePromo }} listings={peerListings} selected={second} select={selectPeer} />}
      </div>
      {peer && <p role="status" className="text-sm">{reason ? `Harga per satuan ditahan. ${reason}` : 'Pasangan listing setara untuk harga per satuan.'}</p>}
      {canManage && (record
        ? <ListingObservationForm {...{ workspaceId, own, peer }} close={() => setRecord(false)} />
        : <Button size="sm" onClick={() => setRecord(true)}>Catat observasi listing</Button>)}
    </CardBody>
  </Card>;
}

function ListingSide({ title, timezone, compareNormal, comparePromo, listings, selected, select }: {
  title: string; timezone: string; compareNormal: boolean; comparePromo: boolean;
  listings: Listing[]; selected?: Listing; select: (id: string) => void;
}) {
  if (!selected) return <p className="text-sm text-text-muted">{title} · Belum ada observasi listing dalam run.</p>;
  const { marketplace, variant, packaging, normal_price, promo_price, rating, source_reference, source_url } = selected;
  const total = packaging && Number(packaging.amount_per_unit) * packaging.units_per_pack;
  return <div className="min-w-0 space-y-2">
    <label className="grid gap-1 text-sm">
      <span>Listing {title}</span>
      <select className={field} value={selected.id} onChange={(event) => select(event.target.value)}>
        {listings.map((item) => <option key={item.id} value={item.id}>
          {marketplaces[item.marketplace]} · {item.variant} · {item.observed_date} · {item.source_reference}
        </option>)}
      </select>
    </label>
    <dl className="grid grid-cols-2 gap-2 text-sm">
      <div><dt>Marketplace</dt><dd>{marketplaces[marketplace]}</dd></div>
      <div><dt>Varian</dt><dd>{variant}</dd></div>
      <div><dt>Ukuran</dt><dd>{packaging
        ? `${packaging.units_per_pack} × ${amount.format(Number(packaging.amount_per_unit))} ${units[packaging.unit]} · ${packaging.concentration}${packaging.tester ? ' · Tester' : ''}`
        : 'Belum diketahui'}</dd></div>
      <div><dt>Rating</dt><dd>{rating === undefined ? 'Belum tersedia' : `${amount.format(rating)} / 5`}</dd></div>
      <div><dt>Harga normal</dt><dd>{normal_price === undefined ? 'Belum tersedia' : idr.format(Number(normal_price))}</dd></div>
      <div><dt>Harga promo</dt><dd>{promo_price === undefined ? 'Belum tersedia' : idr.format(Number(promo_price))}</dd></div>
      {compareNormal && total && packaging && <div><dt>Normal per {units[packaging.unit]}</dt><dd>{idr.format(Number(normal_price) / total)}</dd></div>}
      {comparePromo && total && packaging && <div><dt>Promo per {units[packaging.unit]}</dt><dd>{idr.format(Number(promo_price) / total)}</dd></div>}
      <div><dt>Diamati</dt><dd>{new Date(selected.observed_at).toLocaleString('id-ID', { timeZone: timezone, dateStyle: 'medium', timeStyle: 'short' })}</dd></div>
      <div className="break-all"><dt>Sumber</dt><dd>{source_url
        ? <a href={source_url} target="_blank" rel="noreferrer" className="underline">{source_reference}</a>
        : source_reference}</dd></div>
    </dl>
  </div>;
}

function ListingObservationForm({ workspaceId, own, peer, close }: {
  workspaceId: string; own: Product; peer: Product | null; close: () => void;
}) {
  const [hasPackaging, setHasPackaging] = useState(false);
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const request = useRef<{ key: string; id: string } | undefined>(undefined);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const values = new FormData(event.currentTarget);
    const value = (key: string) => String(values.get(key) ?? '').trim();
    const observed = new Date(value('observed_at'));
    if (!(observed.getTime() <= Date.now()) || (!value('source_url') && !value('source_reference')) ||
      (!value('normal_price') && !value('promo_price') && !value('rating'))) {
      setError('Isi waktu pengamatan yang sudah lewat, rujukan sumber, serta minimal satu harga atau rating.');
      return;
    }
    const kind = value('kind') === 'peer' && peer ? 'peer' : 'own';
    const packaging: Observation['packaging'] = hasPackaging ? {
      amount_per_unit: value('amount_per_unit').replace(',', '.'), unit: value('unit') as keyof typeof units,
      units_per_pack: Number(value('units_per_pack')), concentration: value('concentration'), tester: values.has('tester'),
    } : null;
    const body = {
      kind, product_id: kind === 'peer' && peer ? peer.product_id : own.product_id,
      marketplace: value('marketplace') as keyof typeof marketplaces, variant: value('variant'),
      observed_at: observed.toISOString(), packaging, source_reference: value('source_reference') || undefined,
      source_url: value('source_url') || undefined, normal_price: value('normal_price').replace(',', '.') || undefined,
      promo_price: value('promo_price').replace(',', '.') || undefined, rating: value('rating') ? Number(value('rating')) : undefined,
    } as const;
    const key = JSON.stringify(body);
    if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() };
    setPending(true);
    setError('');
    try {
      const { response } = await apiClient.POST('/api/workspaces/{workspaceId}/benchmark-listings', {
        params: { path: { workspaceId } }, body: { id: request.current.id, ...body },
      });
      if (!response.ok) {
        setError(response.status === 404 ? 'Produk ini sudah tidak aktif di katalog.' :
          'Observasi gagal disimpan. Periksa rujukan, detail kemasan, dan harga promo.');
        return;
      }
      setSaved(true);
    } catch {
      setError('Koneksi gagal. Coba simpan observasi lagi.');
    } finally {
      setPending(false);
    }
  }

  if (saved) return <div className="space-y-2">
    <p role="status" className="text-sm">Observasi tersimpan. Buat run Market atau Combined dengan periode yang mencakup waktu pengamatan.</p>
    <Button size="sm" onClick={close}>Tutup formulir</Button>
  </div>;
  return <form className="space-y-3 border-t border-separator pt-3" onSubmit={submit}>
    <fieldset disabled={pending} className="grid gap-3 sm:grid-cols-2">
      <label className="grid gap-1 text-sm"><span>Produk</span><select name="kind" className={field}>
        <option value="own">{own.name}</option>{peer && <option value="peer">{peer.name}</option>}
      </select></label>
      <label className="grid gap-1 text-sm"><span>Marketplace</span><select name="marketplace" className={field}>
        {Object.entries(marketplaces).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <label className="grid gap-1 text-sm">Varian pada listing<input name="variant" required maxLength={100} className={field} /></label>
      <label className="grid gap-1 text-sm">Waktu pengamatan (waktu lokal perangkat)<input type="datetime-local" name="observed_at" required className={field} /></label>
      <label className="grid gap-1 text-sm">ID listing atau bukti<input name="source_reference" maxLength={1000} className={field} /></label>
      <label className="grid gap-1 text-sm">Tautan sumber HTTPS<input type="url" name="source_url" maxLength={1000} className={field} /></label>
      <label className="grid gap-1 text-sm">Harga normal (IDR)<input name="normal_price" inputMode="decimal" className={field} /></label>
      <label className="grid gap-1 text-sm">Harga promo (IDR)<input name="promo_price" inputMode="decimal" className={field} /></label>
      <label className="grid gap-1 text-sm">Rating (0–5)<input type="number" name="rating" min={0} max={5} step="any" className={field} /></label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={hasPackaging}
        onChange={(event) => setHasPackaging(event.target.checked)} />Detail kemasan diketahui</label>
      {hasPackaging && <>
        <label className="grid gap-1 text-sm">Jumlah per unit<input required name="amount_per_unit" inputMode="decimal" className={field} /></label>
        <label className="grid gap-1 text-sm"><span>Satuan</span><select name="unit" className={field}>
          {Object.entries(units).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
        <label className="grid gap-1 text-sm">Unit per kemasan<input required type="number" name="units_per_pack" min={1} max={10000} defaultValue={1} className={field} /></label>
        <label className="grid gap-1 text-sm">Konsentrasi<input required name="concentration" maxLength={100} placeholder="Isi Tidak berlaku bila relevan" className={field} /></label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="tester" />Tester</label>
      </>}
    </fieldset>
    <div className="flex flex-wrap gap-2">
      <Button type="submit" variant="primary" size="sm" disabled={pending}>Simpan observasi</Button>
      <Button size="sm" disabled={pending} onClick={close}>Batal</Button>
    </div>
    {error && <p role="alert" className="text-sm">{error}</p>}
  </form>;
}
