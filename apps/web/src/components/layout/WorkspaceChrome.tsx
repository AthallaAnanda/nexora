import type { HTMLAttributes } from 'react';

export function WorkspaceRail({ className = '', ...props }: HTMLAttributes<HTMLElement>) {
  return <aside className={`workspace-rail flex min-h-0 shrink-0 flex-col bg-bg-surface ${className}`} {...props} />;
}

export function WorkspaceBar({ className = '', ...props }: HTMLAttributes<HTMLElement>) {
  return <header className={`min-h-[var(--workspace-bar-height)] items-center gap-2.5 text-sm ${className}`} {...props} />;
}

export function WorkspaceCanvas({ className = '', ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`min-w-0 bg-bg-page md:mr-2 md:mb-2 md:rounded-[var(--radius-panel)] md:border-[0.5px] md:border-separator ${className}`} {...props} />;
}
