import type { ReactNode } from 'react';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';

export function WorkspaceResourcePanels({ title, children, editor }: {
  title: string;
  children: ReactNode;
  editor?: ReactNode;
}) {
  return (
    <section className={editor
      ? 'grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(250px,320px)] lg:gap-5'
      : 'min-w-0'
    }>
      {editor && <div className="min-w-0 space-y-4 lg:col-start-2 lg:row-start-1">{editor}</div>}
      <div className={editor ? 'min-w-0 space-y-4 lg:col-start-1 lg:row-start-1' : 'min-w-0 space-y-4'}>
        <Card>
          <CardHeader title={title} />
          <CardBody className="space-y-3">{children}</CardBody>
        </Card>
      </div>
    </section>
  );
}
