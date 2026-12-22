const labels: Record<string, string> = {
  positive: 'Positif', negative: 'Negatif', neutral: 'Netral', unclassified: 'Belum terklasifikasi',
  product: 'Produk', price: 'Harga', packaging: 'Kemasan', fulfillment: 'Pemenuhan pesanan',
  service: 'Layanan', purchase: 'Pembelian', returns: 'Retur',
  quality: 'Kualitas', performance: 'Performa', scent: 'Aroma', durability: 'Ketahanan',
  size: 'Ukuran', variant: 'Varian', value: 'Nilai terhadap harga', leak: 'Kebocoran',
  delivery: 'Pengiriman', availability: 'Ketersediaan', support: 'Bantuan',
  trial: 'Coba dulu', travel: 'Bepergian', budget: 'Hemat biaya', gift: 'Hadiah',
  mini: 'Ukuran mini', replacement: 'Penggantian', refund: 'Pengembalian dana',
};

export function modelLabel(label: string) {
  return labels[label] ?? label;
}
