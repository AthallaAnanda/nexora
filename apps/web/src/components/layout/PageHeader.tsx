import type { HTMLAttributes } from 'react';

export function PageHeader({ className = '', ...props }: HTMLAttributes<HTMLElement>) {
  return <header className={`flex min-w-0 flex-wrap items-start justify-between gap-x-6 gap-y-3 border-b border-separator pb-4 ${className}`} {...props} />;
}

export function PageTitle({ className = '', ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return <h1 className={`text-balance text-2xl leading-tight font-semibold tracking-[-0.03em] text-text-primary ${className}`} {...props} />;
}
