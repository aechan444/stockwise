import { useState } from 'react';
import { Banknote, Boxes, ChartNoAxesColumn, Download, Package, Receipt as ReceiptIcon, TrendingUp } from 'lucide-react';
import { toast } from 'sonner';
import { PAYMENT_METHODS, RankedBars, RevenueProfitLines, SERIES, SegmentedBar, ViewToggle } from '../components/charts';
import { Button, Card, CardHeader, EmptyState, ErrorState, Input, PageHeader, PageLoader, Segmented, Stat, Table, Td, Th, cx } from '../components/ui';
import { download } from '../lib/api';
import { dayLong, dayMedium, dayShort, daysAgo, isoDate, money, number, percent } from '../lib/format';
import { useFetch } from '../lib/useFetch';

const RANGES = [
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
  { value: 'month', label: 'This month' },
  { value: 'custom', label: 'Custom' },
];

function rangeDates(range, custom) {
  const today = isoDate();
  if (range === 'month') return [`${today.slice(0, 8)}01`, today];
  if (range === 'custom') return [custom.from, custom.to];
  return [daysAgo(Number(range) - 1), today];
}

const share = (part, whole) => (whole > 0 ? (part / whole) * 100 : 0);

export default function Reports() {
  const [range, setRange] = useState('30');
  const [custom, setCustom] = useState({ from: daysAgo(29), to: isoDate() });
  const [trendView, setTrendView] = useState('chart');
  const [exporting, setExporting] = useState(false);

  const [from, to] = rangeDates(range, custom);
  const valid = Boolean(from && to && from <= to);
  const qs = new URLSearchParams({ from, to });
  const { data, error, loading, reload } = useFetch(valid ? `/reports/summary?${qs}` : null);

  const exportCsv = async () => {
    setExporting(true);
    try {
      await download(`/reports/export?${qs}`, `stockwise-sales-${from}-to-${to}.csv`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setExporting(false);
    }
  };

  const filters = (
    <Card className="mb-6 flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
      <Segmented label="Report period" options={RANGES} value={range} onChange={setRange} className="max-w-full overflow-x-auto" />
      {range === 'custom' && (
        <div className="flex flex-wrap items-center gap-2">
          <Input type="date" value={custom.from} max={custom.to || isoDate()} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} aria-label="Start date" className="w-auto" />
          <span className="text-sm text-slate-500">to</span>
          <Input type="date" value={custom.to} min={custom.from} max={isoDate()} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} aria-label="End date" className="w-auto" />
        </div>
      )}
      <p className="text-sm text-slate-500 lg:ml-auto" aria-live="polite">
        {!valid
          ? 'Pick a start date on or before the end date.'
          : from === to
            ? dayLong(from)
            : `${from.slice(0, 4) === to.slice(0, 4) ? dayShort(from) : dayMedium(from)} – ${dayMedium(to)}`}
      </p>
    </Card>
  );

  const header = (
    <PageHeader
      title="Reports"
      description="Sales, profit and stock value for the period you choose."
      actions={
        <Button variant="secondary" icon={Download} onClick={exportCsv} loading={exporting} disabled={!valid}>
          Export CSV
        </Button>
      }
    />
  );

  if (!data) {
    return (
      <>
        {header}
        {filters}
        {error ? <ErrorState error={error} onRetry={reload} /> : valid ? <PageLoader /> : null}
      </>
    );
  }

  const r = data.data;
  const t = r.totals;
  const margin = share(t.profit, t.revenue);
  const topMax = Math.max(...r.top_products.map((p) => p.revenue), 1);
  const paymentTotal = r.by_payment.reduce((s, p) => s + p.revenue, 0);
  // Fixed order (cash, e-wallet, card) so the bar's segments never swap places when ranks change.
  const payments = Object.entries(PAYMENT_METHODS).map(([key, m]) => {
    const row = r.by_payment.find((p) => p.method === key);
    return { key, label: m.label, color: m.color, value: row?.revenue ?? 0, transactions: row?.transactions ?? 0 };
  });
  const inv = r.inventory;
  const noSales = t.transactions === 0;

  return (
    <>
      {header}
      {filters}
      {error && (
        <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
          {error.message}
        </p>
      )}

      <div className={cx('space-y-6 transition-opacity duration-150', loading && 'opacity-60')} aria-busy={loading}>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat label="Revenue" value={money(t.revenue)} icon={Banknote} sub={`${money(t.average_sale)} average sale`} />
          <Stat label="Gross profit" value={money(t.profit)} icon={TrendingUp} sub={noSales ? 'No sales in this period' : `${percent(margin, 1)} margin`} />
          <Stat label="Sales" value={number(t.transactions)} icon={ReceiptIcon} sub={`Over ${number(r.daily.length)} ${r.daily.length === 1 ? 'day' : 'days'}`} />
          <Stat label="Units sold" value={number(t.units)} icon={Package} sub={noSales ? '—' : `${(t.units / t.transactions).toFixed(1)} per sale`} />
        </div>

        <Card>
          <CardHeader
            title="Revenue and gross profit by day"
            description="Gross profit is revenue minus the cost of the items sold."
            action={<ViewToggle value={trendView} onChange={setTrendView} />}
          />
          {noSales ? (
            <EmptyState icon={ChartNoAxesColumn} title="No sales in this period" description="Pick a wider date range to see a trend." />
          ) : trendView === 'chart' ? (
            <div className="p-5">
              <RevenueProfitLines data={r.daily} />
            </div>
          ) : (
            <Table className="max-h-96 overflow-y-auto">
              <thead className="sticky top-0">
                <tr>
                  <Th>Day</Th>
                  <Th align="right">Sales</Th>
                  <Th align="right">Revenue</Th>
                  <Th align="right">Gross profit</Th>
                  <Th align="right">Margin</Th>
                </tr>
              </thead>
              <tbody>
                {r.daily.map((d) => (
                  <tr key={d.date}>
                    <Td>{dayLong(d.date)}</Td>
                    <Td align="right">{number(d.transactions)}</Td>
                    <Td align="right">{money(d.revenue)}</Td>
                    <Td align="right">{money(d.profit)}</Td>
                    <Td align="right" className="text-slate-500">
                      {d.revenue > 0 ? percent(share(d.profit, d.revenue), 1) : '—'}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
          <Card className="xl:col-span-3">
            <CardHeader title="Top products" description="Ranked by revenue" />
            {r.top_products.length === 0 ? (
              <EmptyState icon={Package} title="Nothing sold in this period" />
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th className="w-8">#</Th>
                    <Th>Product</Th>
                    <Th align="right">Units</Th>
                    <Th align="right">Revenue</Th>
                    <Th align="right">Profit</Th>
                  </tr>
                </thead>
                <tbody>
                  {r.top_products.map((p, i) => (
                    <tr key={p.sku}>
                      <Td className="tabular text-slate-500">{i + 1}</Td>
                      <Td className="min-w-[12rem]">
                        <p className="font-medium text-slate-900">{p.name}</p>
                        <div className="mt-1.5 h-1.5 max-w-[14rem]" aria-hidden>
                          <div className="h-full rounded-r-[4px]" style={{ width: `${(p.revenue / topMax) * 100}%`, background: SERIES[0] }} />
                        </div>
                      </Td>
                      <Td align="right">{number(p.units)}</Td>
                      <Td align="right" className="font-semibold">
                        {money(p.revenue)}
                      </Td>
                      <Td align="right" className="text-slate-600">
                        {money(p.profit)}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>

          <div className="space-y-6 xl:col-span-2">
            <Card>
              <CardHeader title="Sales by category" description="Revenue, largest first" />
              <div className="p-5">
                {r.by_category.length === 0 ? (
                  <EmptyState icon={Boxes} title="Nothing sold in this period" className="py-6" />
                ) : (
                  <RankedBars
                    rows={r.by_category.map((c) => ({
                      key: c.category,
                      label: c.category,
                      value: c.revenue,
                      sub: `${percent(share(c.revenue, t.revenue))} · ${number(c.units)} units`,
                    }))}
                  />
                )}
              </div>
            </Card>
            <Card>
              <CardHeader title="Payment methods" description="Share of revenue" />
              <div className="p-5">
                {noSales ? (
                  <p className="text-sm text-slate-500">No sales in this period.</p>
                ) : (
                  <>
                    <SegmentedBar
                      parts={payments}
                      label={payments.map((p) => `${p.label} ${percent(share(p.value, paymentTotal))}`).join(', ')}
                    />
                    <ul className="mt-4 divide-y divide-slate-100">
                      {payments.map((p) => (
                        <li key={p.key} className="flex items-center gap-3 py-2.5 text-sm">
                          <span className="size-2.5 shrink-0 rounded-sm" style={{ background: p.color }} aria-hidden />
                          <span className="flex-1 font-medium text-slate-900">{p.label}</span>
                          <span className="tabular w-20 text-right text-slate-500">{number(p.transactions)} sales</span>
                          <span className="tabular w-28 text-right font-semibold text-slate-900">{money(p.value)}</span>
                          <span className="tabular w-12 text-right text-slate-500">{percent(share(p.value, paymentTotal))}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            </Card>
          </div>
        </div>

        <Card>
          <CardHeader title="Inventory value" description="Stock on hand right now, not limited to the period" />
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-b-xl bg-slate-200 lg:grid-cols-4">
            {[
              ['At cost', money(inv.cost_value)],
              ['At selling price', money(inv.retail_value)],
              ['Potential profit', money(inv.retail_value - inv.cost_value)],
              ['Units on hand', `${number(inv.units)} across ${number(inv.products)} products`],
            ].map(([label, value]) => (
              <div key={label} className="bg-white px-5 py-4">
                <dt className="text-sm text-slate-500">{label}</dt>
                <dd className="mt-1 font-semibold text-slate-900">{value}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>
    </>
  );
}
