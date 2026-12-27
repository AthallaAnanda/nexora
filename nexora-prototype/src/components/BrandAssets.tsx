import React from 'react';
import {
  siInstagram,
  siShopee,
  siTiktok,
  siX,
  siYoutube,
} from 'simple-icons';
import type { PlatformId } from '../data/types';

/* --------------------------------------------------------------------------
 * Official Nexora Brand Mark & Lockup (Coral #fd593b + Deep Ink #171a1e)
 * -------------------------------------------------------------------------- */

export const NexoraMark: React.FC<{ size?: number; className?: string }> = ({
  size = 24,
  className = '',
}) => (
  <img
    src="/assets/nexora-mark.png"
    alt="Nexora"
    width={size}
    height={size}
    className={`shrink-0 object-contain ${className}`}
    style={{ width: `${size}px`, height: `${size}px`, display: 'inline-block' }}
  />
);

export const NexoraLogo: React.FC<{ markSize?: number }> = ({ markSize = 24 }) => (
  <span className="inline-flex items-center gap-2 shrink-0 select-none">
    <NexoraMark size={markSize} />
    <span
      className="font-semibold text-fg"
      style={{ fontSize: '18px', lineHeight: '22px', letterSpacing: '-0.03em' }}
    >
      nexora
    </span>
  </span>
);

/* --------------------------------------------------------------------------
 * Official brand logos (Simple Icons + Official Tokopedia PNG)
 * Rendered directly with ZERO extra boxes, borders, or ornaments so every
 * logo is immediately recognizable at a glance.
 * -------------------------------------------------------------------------- */

export const PLATFORM_DISPLAY: Record<PlatformId, { label: string }> = {
  shopee: { label: 'Shopee' },
  tiktok_shop: { label: 'TikTok Shop' },
  tokopedia: { label: 'Tokopedia' },
  tiktok: { label: 'TikTok' },
  instagram: { label: 'Instagram' },
  youtube: { label: 'YouTube' },
  x: { label: 'X' },
};

export function inferPlatformFromText(text: string): PlatformId {
  const lower = text.toLowerCase();
  if (lower.includes('tiktok shop')) return 'tiktok_shop';
  if (lower.includes('tiktok')) return 'tiktok';
  if (lower.includes('shopee')) return 'shopee';
  if (lower.includes('tokopedia')) return 'tokopedia';
  if (lower.includes('instagram') || lower.includes('ig ')) return 'instagram';
  if (lower.includes('youtube') || lower.includes('yt ')) return 'youtube';
  return 'x';
}

export function inferPlatformsFromText(text: string): PlatformId[] {
  const lower = text.toLowerCase();
  const found: PlatformId[] = [];
  if (lower.includes('tiktok shop')) found.push('tiktok_shop');
  else if (lower.includes('tiktok')) found.push('tiktok');
  if (lower.includes('shopee')) found.push('shopee');
  if (lower.includes('tokopedia')) found.push('tokopedia');
  if (lower.includes('instagram') || lower.includes('ig ')) found.push('instagram');
  if (lower.includes('youtube') || lower.includes('yt ')) found.push('youtube');
  if (/\bx\b/.test(lower) || lower.includes('& x')) found.push('x');
  return found.length > 0 ? found : [inferPlatformFromText(text)];
}

export const PlatformLogo: React.FC<{
  platform: PlatformId;
  size?: 'xs' | 'sm' | 'md';
  title?: string;
}> = ({ platform, size = 'md', title }) => {
  const label = title ?? PLATFORM_DISPLAY[platform].label;
  const px = size === 'xs' ? 16 : size === 'sm' ? 20 : 24;

  if (platform === 'tokopedia') {
    return (
      <img
        src="/assets/tokopedia-official.png"
        alt={label}
        title={label}
        width={px}
        height={px}
        className="shrink-0 object-contain"
        style={{ width: `${px}px`, height: `${px}px`, display: 'inline-block' }}
      />
    );
  }

  if (platform === 'instagram') {
    const gradId = `ig-grad-${size}`;
    return (
      <svg
        width={px}
        height={px}
        viewBox="0 0 24 24"
        role="img"
        aria-label={label}
        className="shrink-0"
        style={{ display: 'inline-block' }}
      >
        <title>{label}</title>
        <defs>
          <linearGradient id={gradId} x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FD5949" />
            <stop offset="45%" stopColor="#D6249F" />
            <stop offset="100%" stopColor="#285AEB" />
          </linearGradient>
        </defs>
        <path d={siInstagram.path} fill={`url(#${gradId})`} />
      </svg>
    );
  }

  const iconMap = {
    shopee: { path: siShopee.path, fill: `#${siShopee.hex}` },
    youtube: { path: siYoutube.path, fill: `#${siYoutube.hex}` },
    tiktok: { path: siTiktok.path, fill: 'var(--text-primary)' },
    tiktok_shop: { path: siTiktok.path, fill: 'var(--text-primary)' },
    x: { path: siX.path, fill: 'var(--text-primary)' },
  } as const;

  const entry = iconMap[platform];

  return (
    <svg
      width={px}
      height={px}
      viewBox="0 0 24 24"
      role="img"
      aria-label={label}
      className="shrink-0"
      style={{ display: 'inline-block' }}
    >
      <title>{label}</title>
      <path d={entry.path} fill={entry.fill} />
    </svg>
  );
};

/* --------------------------------------------------------------------------
 * Real Studio Product Photography & Editorial Video Thumbnails
 * -------------------------------------------------------------------------- */

export function getProductImage(nameOrSku: string): string {
  const key = nameOrSku.toLowerCase();
  if (key.includes('cable') || key.includes('cbl')) return '/assets/products/voltsync-cable.jpg';
  if (key.includes('voltsync') || key.includes('65w') || key.includes('vs-hub')) {
    return '/assets/products/voltsync-hub.jpg';
  }
  if (key.includes('aerobrew') || key.includes('carafe') || key.includes('gasket') || key.includes('ab-')) {
    return '/assets/products/aerobrew-carafe.jpg';
  }
  if (key.includes('stridecore') || key.includes('shoe') || key.includes('sock') || key.includes('sc-')) {
    return '/assets/products/stridecore-shoe.jpg';
  }
  if (key.includes('lumadesk') || key.includes('lamp') || key.includes('light') || key.includes('ld-')) {
    return '/assets/products/lumadesk-lamp.jpg';
  }
  return '/assets/products/cloudweave-throw.jpg';
}

export function getVideoThumbnail(textOrSku: string): string {
  const key = textOrSku.toLowerCase();
  if (key.includes('lumadesk') || key.includes('2700k') || key.includes('desk') || key.includes('ld-')) {
    return '/assets/videos/video-desk-lamp.jpg';
  }
  if (key.includes('anker') || key.includes('ugreen') || key.includes('thermal') || key.includes('showdown')) {
    return '/assets/videos/video-thermal-test.jpg';
  }
  return '/assets/videos/video-travel-charger.jpg';
}

export const ProductThumb: React.FC<{
  nameOrSku: string;
  alt: string;
  size?: number;
}> = ({ nameOrSku, alt, size = 38 }) => (
  <img
    src={getProductImage(nameOrSku)}
    alt={alt}
    width={size}
    height={size}
    loading="lazy"
    className="shrink-0 object-cover bg-subtle"
    style={{
      width: `${size}px`,
      height: `${size}px`,
      borderRadius: size >= 44 ? '12px' : '9px',
      outline: '1px solid oklch(0 0 0 / 0.1)',
      outlineOffset: '-1px',
    }}
  />
);

export const PlatformPicker: React.FC<{
  platforms: PlatformId[];
  selected: PlatformId[];
  onSelect: (platform: PlatformId) => void;
  columns?: 3 | 4;
}> = ({ platforms, selected, onSelect, columns }) => (
  <div
    className={columns ? 'grid gap-2' : 'flex flex-wrap gap-2'}
    style={columns ? { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` } : undefined}
  >
    {platforms.map((platform) => {
      const active = selected.includes(platform);
      return (
        <button
          key={platform}
          type="button"
          aria-pressed={active}
          onClick={() => onSelect(platform)}
          className="inline-flex items-center justify-center gap-2 rounded-[10px] px-3 text-caption font-medium transition-colors cursor-pointer"
          style={{
            height: '36px',
            backgroundColor: active ? 'var(--nx-accent-soft)' : 'var(--bg-surface)',
            color: active ? 'var(--nx-accent-text)' : 'var(--text-secondary)',
            border: active ? '1px solid var(--nx-accent-border)' : '1px solid var(--border-control)',
          }}
        >
          <span
            className="inline-grid place-items-center shrink-0"
            style={{ width: '16px', height: '16px' }}
          >
            <PlatformLogo platform={platform} size="xs" />
          </span>
          <span className="truncate">{PLATFORM_DISPLAY[platform].label}</span>
        </button>
      );
    })}
  </div>
);
