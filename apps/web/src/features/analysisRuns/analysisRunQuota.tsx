import type { components } from '@/api/schema';

type ErrorPayload = { code?: string; error?: string } | undefined;
const numeric = new Intl.NumberFormat('id-ID');

export function explainAnalysisRunError(error: ErrorPayload, fallback: string) {
  switch (error?.code ?? error?.error) {
    case 'ANALYSIS_PERIOD_CHANGED': return 'Hari efektif berubah. Tinjau tanggal terbaru sebelum mengajukan kembali.';
    case 'ANALYSIS_QUOTA_EXCEEDED': return 'Slot analisis bulan ini penuh.';
    case 'ANALYSIS_CONCURRENT_UPDATE': return 'Status run atau kuota baru saja berubah. Periksa kembali lalu coba lagi.';
    case 'ANALYSIS_INPUTS_REVOKED': return 'Bukti snapshot tidak lagi berizin. Buat run baru untuk sumber yang masih bisa digunakan.';
    case 'ANALYSIS_RETRY_UNAVAILABLE': return 'Percobaan ini sudah berubah atau tidak dapat diulang.';
    default: return fallback;
  }
}

export function AnalysisRunQuota({ quota }: { quota: components['schemas']['AnalysisDirectory']['quota'] }) {
  return <p className="text-sm text-text-muted">
    Kuota analisis · {quota.month.slice(0, 7)} · {numeric.format(quota.used)} selesai
    {quota.capacity === null ? ' · Batas belum dikonfigurasi' : ` dari ${numeric.format(quota.capacity)}`}
    {' · '}{numeric.format(quota.reserved)} dicadangkan
  </p>;
}
