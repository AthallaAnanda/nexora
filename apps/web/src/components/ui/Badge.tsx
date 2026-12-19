import type { ReactNode } from 'react';
import { FlaskConical } from 'lucide-react';

export type BadgeTone = 'neutral' | 'positive' | 'warning' | 'danger' | 'simulated';

export interface BadgeProps {
  tone?: BadgeTone;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'bg-bg-sunken text-text-secondary border-separator',
  positive: 'bg-positive-subtle text-positive-text border-positive-border',
  warning: 'bg-warning-subtle text-warning-text border-warning-border',
  danger: 'bg-danger-subtle text-danger-text border-danger-border',
  simulated: 'bg-warning-subtle text-warning-text border-warning-border',
};

export function Badge({ tone = 'neutral', icon, children, className = '' }: BadgeProps) {
  const renderedIcon =
    icon ?? (tone === 'simulated' ? <FlaskConical className="size-3 shrink-0" strokeWidth={1.5} /> : null);

  return (
    <span
      className={[
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[12px] font-medium leading-[1.3] whitespace-nowrap',
        TONE_CLASSES[tone],
        className,
      ].join(' ')}
    >
      {renderedIcon}
      <span>{children}</span>
    </span>
  );
}
