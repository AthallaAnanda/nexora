import type { HTMLAttributes, ReactNode } from 'react';

export function Card({ className = '', children, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={[
        'rounded-[var(--radius-card)] border-[0.5px] border-separator bg-bg-page',
        className,
      ].join(' ')}
      {...props}
    >
      {children}
    </div>
  );
}

export interface CardHeaderProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  className?: string;
}

export function CardHeader({ title, subtitle, actions, className = '' }: CardHeaderProps) {
  return (
    <div
      className={[
        'flex flex-wrap items-start justify-between gap-3 border-b border-separator bg-bg-page px-4 py-3.5 rounded-t-[var(--radius-card)]',
        className,
      ].join(' ')}
    >
      <div className="min-w-0">
        <h2 className="text-[14px] font-semibold leading-[1.35] tracking-[-0.005em] text-text-primary text-balance">
          {title}
        </h2>
        {subtitle ? (
          <p className="mt-0.5 text-[12px] leading-[1.4] text-text-muted">{subtitle}</p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function CardBody({ className = '', children, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={['p-4', className].join(' ')} {...props}>
      {children}
    </div>
  );
}
