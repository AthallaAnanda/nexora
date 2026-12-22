export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

export interface SegmentedControlProps<T extends string> {
  value: T;
  options: readonly SegmentedOption<T>[];
  onChange: (value: T) => void;
  ariaLabel: string;
  size?: 'sm' | 'xs';
  className?: string;
}

export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  size = 'sm',
  className = '',
}: SegmentedControlProps<T>) {
  const itemClasses = size === 'xs' ? 'h-6 px-2 text-[12px]' : 'h-7 px-2.5 text-[13px]';

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      onKeyDown={(event) => {
        const controls = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button[role="tab"]'));
        const current = controls.findIndex((control) => control === event.target);
        if (current < 0) return;
        let next: number;
        switch (event.key) {
          case 'ArrowRight': next = (current + 1) % options.length; break;
          case 'ArrowLeft': next = (current + options.length - 1) % options.length; break;
          case 'Home': next = 0; break;
          case 'End': next = options.length - 1; break;
          default: return;
        }
        event.preventDefault();
        onChange(options[next].value);
        controls[next]?.focus();
      }}
      className={[
        'inline-flex items-center gap-0.5 rounded-[var(--radius-card)] bg-bg-sunken p-0.5 border border-separator',
        className,
      ].join(' ')}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(opt.value)}
            className={[
              'inline-flex items-center justify-center rounded-[var(--radius-control)] font-medium whitespace-nowrap transition-colors cursor-pointer',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus',
              itemClasses,
              active
                ? 'bg-bg-page text-text-primary border border-separator shadow-[0_1px_2px_rgba(20,23,29,0.06)]'
                : 'border border-transparent text-text-secondary hover:text-text-primary',
            ].join(' ')}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
