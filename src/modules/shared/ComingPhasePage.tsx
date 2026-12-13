import { Link } from 'react-router-dom';
import { ArrowRight, Layers } from 'lucide-react';
import { Badge, Breadcrumb, Button, Card, PageHeader } from '@/components/ui';

export function ComingPhasePage({
  title,
  subtitle,
  phase,
  apiPath,
  features,
  relatedLink,
}: {
  title: string;
  subtitle: string;
  phase: string;
  apiPath: string;
  features: string[];
  relatedLink?: { label: string; to: string };
}) {
  return (
    <div className="space-y-5">
      <Breadcrumb items={[{ label: 'Início', to: '/' }, { label: title }]} />
      <PageHeader title={title} subtitle={subtitle} actions={<Badge tone="brand">{phase}</Badge>} />

      <Card className="space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-800 dark:bg-brand-950 dark:text-brand-300">
            <Layers className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
              Estrutura de dados e API já preparadas ({apiPath})
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              O esquema relacional PostgreSQL com RLS e o endpoint REST validado com Zod já foram criados na Fase 1. A interface completa deste módulo entra na {phase}.
            </p>
          </div>
        </div>

        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-sm text-slate-600 dark:text-slate-300">
          {features.map((f) => (
            <li key={f} className="rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/50">
              {f}
            </li>
          ))}
        </ul>

        {relatedLink && (
          <div className="pt-1">
            <Link to={relatedLink.to}>
              <Button variant="secondary" icon={<ArrowRight className="h-4 w-4" />}>
                {relatedLink.label}
              </Button>
            </Link>
          </div>
        )}
      </Card>
    </div>
  );
}
