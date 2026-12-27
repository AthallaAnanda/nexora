import type { ButtonHTMLAttributes } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-accent-solid text-text-on-accent border border-transparent hover:bg-accent-solid-hover active:bg-accent-solid-active shadow-[0_1px_2px_rgba(0,0,0,0.12)]',
  secondary:
    'bg-bg-page text-text-primary border border-border-default hover:bg-bg-sunken',
  ghost:
    'bg-transparent text-text-secondary border border-transparent hover:bg-bg-sunken hover:text-text-primary',
  danger:
    'bg-danger-solid text-text-on-accent border border-transparent hover:opacity-90',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-11 px-2.5 text-xs gap-1.5 md:min-h-[var(--workspace-control-height)]',
  md: 'min-h-11 px-3 text-sm gap-2 md:min-h-[30px]',
};

export function Button({
  variant = 'secondary',
  size = 'sm',
  type = 'button',
  className = '',
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={[
        'inline-flex items-center justify-center rounded-[var(--radius-control)] font-medium whitespace-nowrap transition-colors',
        'cursor-pointer disabled:cursor-not-allowed disabled:opacity-50',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      ].join(' ')}
      {...props}
    >
      {children}
    </button>
  );
}
