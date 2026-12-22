import { Badge } from '@/components/ui/Badge';

const aspects = new Map([
  ['texture-praise', { label: 'Pujian tekstur', category: 'Pengalaman positif', sentiment: 'Positif' }],
  ['packaging-leak', { label: 'Kemasan bocor', category: 'Keluhan kualitas', sentiment: 'Negatif' }],
  ['price-motivation', { label: 'Harga atau promosi', category: 'Motivasi membeli', sentiment: 'Positif' }],
  ['avoid-purchase', { label: 'Enggan membeli', category: 'Alasan menghindari', sentiment: 'Negatif' }],
  ['variant-request', { label: 'Varian yang diinginkan', category: 'Permintaan varian', sentiment: null }],
  ['return-intent', { label: 'Niat retur', category: 'Niat retur', sentiment: null }],
]);

export function voiceAspect(id: string) {
  return aspects.get(id) ?? { label: id, category: '—', sentiment: null };
}

export function VoiceAspectBadges({ aspects }: { aspects?: string[] | null }) {
  if (!aspects?.length) return null;

  return <ul aria-label="Aspek percakapan" className="my-1 flex flex-wrap gap-1">
    {aspects.map((id) => {
      const { label, sentiment } = voiceAspect(id);
      return <li key={id}>
        <Badge tone={sentiment === 'Positif' ? 'positive' : sentiment === 'Negatif' ? 'danger' : 'neutral'}>
          {label}{sentiment && ` · ${sentiment}`}
        </Badge>
      </li>;
    })}
  </ul>;
}
