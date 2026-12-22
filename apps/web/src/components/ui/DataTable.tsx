import type { TableHTMLAttributes } from 'react';

export function DataTable({ className = '', ...props }: TableHTMLAttributes<HTMLTableElement>) {
  return <table className={`workspace-table w-full ${className}`} {...props} />;
}
