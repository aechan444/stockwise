import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ArrowLeft, Printer, QrCode, Search } from 'lucide-react';
import { ProductLabel } from '../components/QrCode';
import { Button, Card, CardHeader, EmptyState, ErrorState, Input, PageHeader, PageLoader, Select, StatusBadge } from '../components/ui';
import { useFetch } from '../lib/useFetch';

/** Pick products and print a sheet of QR shelf labels. */
export default function Labels() {
  const [params] = useSearchParams();
  const { data, error, loading, reload } = useFetch('/products');
  const products = useMemo(() => data?.data ?? [], [data]);
  const [selected, setSelected] = useState(() => new Set((params.get('ids') ?? '').split(',').filter(Boolean).map(Number)));
  const [search, setSearch] = useState('');
  const [copies, setCopies] = useState(1);

  const visible = products.filter((p) => {
    const q = search.trim().toLowerCase();
    return q === '' || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q);
  });
  const chosen = products.filter((p) => selected.has(p.id));
  const sheet = chosen.flatMap((p) => Array.from({ length: copies }, (_, i) => ({ product: p, key: `${p.id}-${i}` })));

  const toggle = (id) =>
    setSelected((s) => {
      const next = new Set(s);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  if (loading && !data) return <PageLoader />;
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;

  return (
    <>
      <div className="no-print">
        <Link to="/inventory" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-900">
          <ArrowLeft className="size-4" aria-hidden />
          Inventory
        </Link>
        <PageHeader
          title="QR labels"
          description="Choose products, then print a sheet of shelf labels. Each code is the product's SKU."
          actions={
            <Button variant="dark" icon={Printer} disabled={sheet.length === 0} onClick={() => window.print()}>
              Print {sheet.length > 0 ? `${sheet.length} label${sheet.length === 1 ? '' : 's'}` : ''}
            </Button>
          }
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[22rem_minmax(0,1fr)] print:block">
        <Card className="no-print self-start">
          <CardHeader
            title="Products"
            description={`${selected.size} selected`}
            action={
              <div className="flex gap-1">
                <Button variant="ghost" size="sm" onClick={() => setSelected(new Set(visible.map((p) => p.id)))}>
                  All
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
                  None
                </Button>
              </div>
            }
          />
          <div className="space-y-3 border-b border-slate-200 p-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
              <Input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search" aria-label="Search products" className="pl-9" />
            </div>
            <label className="flex items-center justify-between gap-3 text-sm text-slate-700">
              Copies of each label
              <Select value={copies} onChange={(e) => setCopies(Number(e.target.value))} className="w-20">
                {[1, 2, 3, 4, 5, 6, 8, 10].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </Select>
            </label>
          </div>
          <ul className="max-h-[28rem] divide-y divide-slate-100 overflow-y-auto">
            {visible.map((p) => (
              <li key={p.id}>
                <label className="flex cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-slate-50">
                  <input type="checkbox" checked={selected.has(p.id)} onChange={() => toggle(p.id)} className="size-4 cursor-pointer accent-emerald-600" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{p.name}</span>
                    <span className="block font-mono text-xs text-slate-500">{p.sku}</span>
                  </span>
                  {p.status !== 'ok' && <StatusBadge status={p.status} />}
                </label>
              </li>
            ))}
          </ul>
        </Card>

        <div>
          {sheet.length === 0 ? (
            <Card className="no-print">
              <EmptyState icon={QrCode} title="No labels yet" description="Tick products on the left to preview their labels here." />
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 print:grid-cols-3 print:gap-2">
              {sheet.map(({ product, key }) => (
                <ProductLabel key={key} product={product} />
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
