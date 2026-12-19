import type { LucideIcon } from 'lucide-react';
import {
  Activity,
  BarChart3,
  FileBarChart2,
  Inbox,
  LayoutDashboard,
  Lightbulb,
  MessageSquareText,
  Package,
  Plug,
  Radar,
  Scale,
  Settings,
  Sparkles,
  Star,
  TrendingUp,
  Users,
} from 'lucide-react';

export interface NavItem {
  id: string;
  label: string;
  path: string;
  group: string;
  icon: LucideIcon;
  task: string;
  badgeCount?: number;
}

export interface NavGroup {
  id: string;
  label: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'summary',
    label: 'Summary',
    items: [
      {
        id: 'overview',
        label: 'Overview',
        path: '/overview',
        group: 'Summary',
        icon: LayoutDashboard,
        task: 'Periksa perubahan sentimen, volume mention, unit terjual, rating, dan masalah yang perlu ditinjau.',
      },
      {
        id: 'opportunities',
        label: 'Opportunity Discovery',
        path: '/opportunities',
        group: 'Summary',
        icon: Lightbulb,
        task: 'Evaluasi Opportunity Matrix, cek status pasangan SKU, dan pilih tindakan atau pantau.',
        badgeCount: 4,
      },
      {
        id: 'insights',
        label: 'AI Insights',
        path: '/insights',
        group: 'Summary',
        icon: Sparkles,
        task: 'Buka Analysis Library, hasil tersimpan, dan pelacak Decisions berbasis bukti.',
      },
    ],
  },
  {
    id: 'analysis',
    label: 'Analysis',
    items: [
      {
        id: 'trends',
        label: 'Market Trends',
        path: '/trends',
        group: 'Analysis',
        icon: TrendingUp,
        task: 'Telusuri perubahan topik di luar nama brand dalam kategori terpantau beserta konsentrasi utas.',
      },
      {
        id: 'audiences',
        label: 'Audience Insights',
        path: '/audiences',
        group: 'Analysis',
        icon: Users,
        task: 'Bandingkan kebutuhan percakapan dan buka tab Customer Segments untuk transaksi berizin.',
      },
      {
        id: 'products',
        label: 'Products',
        path: '/products',
        group: 'Analysis',
        icon: Package,
        task: 'Kelola master product, listing, dan perbandingan performa melalui By product dan By store.',
      },
      {
        id: 'voice',
        label: 'Customer Voice',
        path: '/voice',
        group: 'Analysis',
        icon: MessageSquareText,
        task: 'Bandingkan tema dan sentimen antarproduk lalu buka review atau mention terkait.',
      },
      {
        id: 'competitors',
        label: 'Competitors',
        path: '/competitors',
        group: 'Analysis',
        icon: Scale,
        task: 'Bandingkan persepsi publik terhadap produk sejenis pada periode dan platform yang sama.',
      },
    ],
  },
  {
    id: 'monitoring',
    label: 'Monitoring',
    items: [
      {
        id: 'discovery',
        label: 'Customer Discovery',
        path: '/discovery',
        group: 'Monitoring',
        icon: Inbox,
        task: 'Cari pertanyaan berniat beli dan kelola antrean respons dengan Assignment Status.',
        badgeCount: 7,
      },
      {
        id: 'social-stream',
        label: 'Social Stream',
        path: '/streams/social',
        group: 'Monitoring',
        icon: Activity,
        task: 'Telusuri post, komentar, akun, dan metrik engagement sampai ke rekaman sumber.',
      },
      {
        id: 'review-stream',
        label: 'Review Stream',
        path: '/streams/reviews',
        group: 'Monitoring',
        icon: Star,
        task: 'Periksa review marketplace berdasarkan produk, toko, rating, varian, dan periode.',
      },
    ],
  },
  {
    id: 'management',
    label: 'Management',
    items: [
      {
        id: 'monitoring',
        label: 'Monitored Assets',
        path: '/monitoring',
        group: 'Management',
        icon: Radar,
        task: 'Atur Keyword, Hashtag, Social account, dan Stores beserta cakupan pemantauan.',
      },
      {
        id: 'integrations',
        label: 'Integrations',
        path: '/integrations',
        group: 'Management',
        icon: Plug,
        task: 'Periksa ketersediaan sumber dan izin koneksi lintas kanal dan toko.',
      },
    ],
  },
  {
    id: 'reporting',
    label: 'Reporting',
    items: [
      {
        id: 'reports',
        label: 'Reports',
        path: '/reports',
        group: 'Reporting',
        icon: FileBarChart2,
        task: 'Tinjau dan unduh perbandingan toko dalam CSV serta kelola jadwal pemantauan.',
      },
    ],
  },
  {
    id: 'workspace',
    label: 'Workspace',
    items: [
      {
        id: 'settings',
        label: 'Settings',
        path: '/settings',
        group: 'Workspace',
        icon: Settings,
        task: 'Atur Workspace, Brands, Members (RBAC & Sales Admin), Notifications, dan Billing (DOKU).',
      },
    ],
  },
];

export const ALL_NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((group) => group.items);

export const PRODUCT_DETAIL_TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'stores', label: 'Stores' },
  { id: 'listings', label: 'Listings' },
  { id: 'feedback', label: 'Feedback' },
  { id: 'benchmark', label: 'Benchmark' },
  { id: 'ai-insights', label: 'AI Insights' },
] as const;

export type ProductDetailTabId = (typeof PRODUCT_DETAIL_TABS)[number]['id'];

export const SHELL_ICON_FALLBACK = BarChart3;
