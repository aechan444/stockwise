import { useDeferredValue, useState } from 'react';
import { useNavigate } from 'react-router';
import { Plus, Receipt as ReceiptIcon, Search } from 'lucide-react';
import { PaymentBadge } from '../components/charts';
import ReceiptModal from '../components/ReceiptModal';
import { Button, Card, EmptyState, ErrorState, Input, PageHeader, PageLoader, Pagination, Segmented, Table, Td, Th } from '../components/ui';
import { dateTime, daysAgo, isoDate, money, number } from '../lib/format';
import { useFetch } from '../lib/useFetch';

const RANGES = [
  { value: 'today', label: 'Today' },
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
  { value: 'all', label: 'All' },
  { value: 'custom', label: 'Custom' },
];

export default function Sales() {
  const navigate = useNavigate();
  const [range, setRange] = useState('7');
  const [from, setFrom] = useState(daysAgo(6));
  const [to, setTo] = useState(isoDate());
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search.trim());
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState(null);

  const qs = new URLSearchParams({ page: String(page) });
  if (range === 'today') {
    qs.set('from', isoDate());
    qs.set('to', isoDate());
  } else if (range === '7' || range === '30') {
    qs.set('from', daysAgo(Number(range) - 1));
    qs.set('to', isoDate());
  } else if (range === 'custom' && from && to) {
    qs.set('from', from);
    qs.set('to', to);
  }
  if (deferredSearch) qs.set('search', deferredSearch);

  const { data, error, loading, reload } = useFetch(`/sales?${qs}`);
  const changeRange = (r) => {
    setRange(r);
    setPage(1);
  };

  return (
    <>
      <PageHeader
        title="Sales"
        description="Every completed sale. Select one to see its receipt."
        actions={
          <Button icon={Plus} onClick={() => navigate('/pos')}>
            New sale
          </Button>
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 xl:flex-row xl:items-center">
          <Segmented label="Date range" options={RANGES} value={range} onChange={changeRange} className="overflow-x-auto" />
          {range === 'custom' && (
            <div className="flex items-center gap-2">
              <Input type="date" value={from} max={to} onChange={(e) => { setFrom(e.target.value); setPage(1); }} aria-label="From date" className="w-auto" />
              <span className="text-sm text-slate-500">to</span>
              <Input type="date" value={to} min={from} max={isoDate()} onChange={(e) => { setTo(e.target.value); setPage(1); }} aria-label="To date" className="w-auto" />
            </div>
          )}
          <div className="relative xl:ml-auto xl:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
            <Input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Receipt no., e.g. SW-000123"
              aria-label="Search receipts"
              className="pl-9"
            />
          </div>
        </div>

        {data && (
          <div className="tabular flex flex-wrap gap-x-6 gap-y-1 border-b border-slate-200 bg-slate-50 px-5 py-3 text-sm">
            <p>
              <span className="text-slate-500">Sales</span> <span className="font-semibold">{number(data.meta.total)}</span>
            </p>
            <p>
              <span className="text-slate-500">Revenue</span> <span className="font-semibold">{money(data.meta.revenue)}</span>
            </p>
            {data.meta.total > 0 && (
              <p>
                <span className="text-slate-500">Average</span> <span className="font-semibold">{money(data.meta.revenue / data.meta.total)}</span>
              </p>
            )}
          </div>
        )}

        {loading && !data ? (
          <PageLoader />
        ) : error && !data ? (
          <div className="p-4">
            <ErrorState error={error} onRetry={reload} />
          </div>
        ) : data.data.length === 0 ? (
          <EmptyState icon={ReceiptIcon} title="No sales found" description="Try a wider date range or a different receipt number." />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Receipt</Th>
                  <Th>Date</Th>
                  <Th align="right">Items</Th>
                  <Th>Payment</Th>
                  <Th>Cashier</Th>
                  <Th align="right">Total</Th>
                </tr>
              </thead>
              <tbody className={loading ? 'opacity-60' : undefined}>
                {data.data.map((s) => (
                  <tr key={s.id} onClick={() => setOpenId(s.id)} className="cursor-pointer transition-colors duration-150 hover:bg-slate-50">
                    <Td>
                      <button type="button" onClick={() => setOpenId(s.id)} className="cursor-pointer font-mono text-sm font-medium text-emerald-700 hover:underline">
                        {s.receipt_no}
                      </button>
                    </Td>
                    <Td className="whitespace-nowrap text-slate-600">{dateTime(s.created_at)}</Td>
                    <Td align="right">{number(s.items_count)}</Td>
                    <Td>
                      <PaymentBadge method={s.payment_method} />
                    </Td>
                    <Td className="text-slate-600">{s.cashier ?? '—'}</Td>
                    <Td align="right" className="font-semibold">
                      {money(s.total)}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Pagination page={data.meta.page} pages={data.meta.pages} onChange={setPage} />
          </>
        )}
      </Card>

      {openId && <ReceiptModal open saleId={openId} onClose={() => setOpenId(null)} />}
    </>
  );
}
