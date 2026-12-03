import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ArrowDownRight, ArrowRight, ArrowUpRight, Banknote, CircleCheck, Package, Plus, Receipt as ReceiptIcon, ScanLine, TrendingUp, TriangleAlert } from 'lucide-react';
import { DailyRevenueColumns, PaymentBadge, RankedBars, ViewToggle } from '../components/charts';
import ReceiptModal from '../components/ReceiptModal';
import { Button, Card, CardHeader, EmptyState, ErrorState, PageHeader, PageLoader, Stat, StatusBadge, Table, Td, Th, cx } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { dayLong, isoDate, money, number, timeAgo } from '../lib/format';
import { useFetch } from '../lib/useFetch';


function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

/** "Up 12% vs yesterday": an arrow and a word, not color alone. */
function Change({ now, before }) {
  if (before <= 0) return now > 0 ? <span>No sales yesterday</span> : <span>No sales yet today</span>;
  const pct = ((now - before) / before) * 100;
  if (Math.abs(pct) < 0.5) return <span>Same as yesterday</span>;
  const up = pct > 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cx('inline-flex items-center gap-0.5 font-medium', up ? 'text-emerald-700' : 'text-red-700')}>
      <Icon className="size-4" aria-hidden />
      {up ? 'Up' : 'Down'} {Math.abs(pct).toFixed(0)}%<span className="font-normal text-slate-500">&nbsp;vs yesterday</span>
    </span>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data, error, loading, reload } = useFetch('/dashboard');
  const [view, setView] = useState('chart');
  const [openSale, setOpenSale] = useState(null);

  if (loading && !data) return <PageLoader />;
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;

  const d = data.data;
  const week = d.last_7_days;
  const weekRevenue = week.reduce((s, x) => s + x.revenue, 0);
  const weekSales = week.reduce((s, x) => s + x.transactions, 0);
  const margin = d.today.revenue > 0 ? (d.today.profit / d.today.revenue) * 100 : 0;
  const attention = d.inventory.low_count + d.inventory.out_count;

  return (
    <>
      <PageHeader
        title={`${greeting()}, ${user.name}`}
        description={`Here's how the store is doing today, ${dayLong(isoDate())}.`}
        actions={
          <>
            <Button variant="secondary" icon={ScanLine} onClick={() => navigate('/scan')}>
              Scan
            </Button>
            <Button icon={Plus} onClick={() => navigate('/pos')}>
              New sale
            </Button>
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Revenue today" value={money(d.today.revenue)} icon={Banknote} sub={<Change now={d.today.revenue} before={d.today.yesterday_revenue} />} />
        <Stat
          label="Gross profit today"
          value={money(d.today.profit)}
          icon={TrendingUp}
          sub={d.today.revenue > 0 ? `${margin.toFixed(1)}% margin` : 'Shows once you make a sale'}
        />
        <Stat label="Sales today" value={number(d.today.transactions)} icon={ReceiptIcon} sub={`${number(weekSales)} in the last 7 days`} />
        <Link
          to="/alerts"
          className="rounded-xl transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 hover:[&>div]:border-slate-300"
        >
          <Stat
            label="Needs restocking"
            value={number(attention)}
            icon={TriangleAlert}
            tone={d.inventory.out_count > 0 ? 'red' : attention > 0 ? 'amber' : 'slate'}
            sub={
              attention > 0 ? (
                <span>
                  {d.inventory.out_count} out of stock · {d.inventory.low_count} low
                </span>
              ) : (
                'Everything is stocked'
              )
            }
          />
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader
            title="Revenue, last 7 days"
            description={`${money(weekRevenue)} from ${number(weekSales)} sales`}
            action={<ViewToggle value={view} onChange={setView} />}
          />
          <div className={cx('p-5', loading && 'opacity-60')}>
            {view === 'chart' ? (
              <DailyRevenueColumns data={week} />
            ) : (
              <Table className="-mx-5 -my-5">
                <thead>
                  <tr>
                    <Th>Day</Th>
                    <Th align="right">Sales</Th>
                    <Th align="right">Revenue</Th>
                    <Th align="right">Gross profit</Th>
                  </tr>
                </thead>
                <tbody>
                  {week.map((x) => (
                    <tr key={x.date}>
                      <Td>{dayLong(x.date)}</Td>
                      <Td align="right">{number(x.transactions)}</Td>
                      <Td align="right">{money(x.revenue)}</Td>
                      <Td align="right">{money(x.profit)}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Best sellers" description="Units sold, last 7 days" />
          <div className="p-5">
            {d.top_products.length === 0 ? (
              <EmptyState icon={Package} title="No sales this week" className="py-6" />
            ) : (
              <RankedBars
                format={(v) => `${number(v)} sold`}
                rows={d.top_products.map((p) => ({ key: p.sku, label: p.name, value: p.units, sub: money(p.revenue) }))}
              />
            )}
          </div>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader
            title="Recent sales"
            action={
              <Link to="/sales" className="inline-flex items-center gap-1 text-sm font-medium text-emerald-700 hover:underline">
                All sales <ArrowRight className="size-4" aria-hidden />
              </Link>
            }
          />
          {d.recent_sales.length === 0 ? (
            <EmptyState icon={ReceiptIcon} title="No sales yet" description="Completed sales show up here." />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Receipt</Th>
                  <Th>When</Th>
                  <Th>Payment</Th>
                  <Th align="right">Items</Th>
                  <Th align="right">Total</Th>
                </tr>
              </thead>
              <tbody>
                {d.recent_sales.map((s) => (
                  <tr key={s.id} onClick={() => setOpenSale(s.id)} className="cursor-pointer transition-colors duration-150 hover:bg-slate-50">
                    <Td>
                      <button type="button" onClick={() => setOpenSale(s.id)} className="cursor-pointer font-mono text-sm font-medium text-emerald-700 hover:underline">
                        {s.receipt_no}
                      </button>
                    </Td>
                    <Td className="whitespace-nowrap text-slate-600">
                      {timeAgo(s.created_at)}
                      {s.cashier && <span className="hidden text-slate-400 sm:inline"> · {s.cashier}</span>}
                    </Td>
                    <Td>
                      <PaymentBadge method={s.payment_method} />
                    </Td>
                    <Td align="right">{number(s.items_count)}</Td>
                    <Td align="right" className="font-semibold">
                      {money(s.total)}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>

        <Card>
          <CardHeader
            title="Low stock"
            action={
              attention > 0 && (
                <Link to="/alerts" className="inline-flex items-center gap-1 text-sm font-medium text-emerald-700 hover:underline">
                  View all <ArrowRight className="size-4" aria-hidden />
                </Link>
              )
            }
          />
          {d.low_stock.length === 0 ? (
            <EmptyState icon={CircleCheck} title="Everything is stocked" description="No product is at or below its reorder level." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {d.low_stock.map((p) => (
                <li key={p.id}>
                  <Link to={`/products/${p.id}`} className="flex items-center gap-3 px-5 py-3 transition-colors duration-150 hover:bg-slate-50">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900">{p.name}</p>
                      <p className="tabular text-xs text-slate-500">
                        {number(p.quantity)} left · reorder at {number(p.reorder_level)} {p.unit}
                      </p>
                    </div>
                    <StatusBadge status={p.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {openSale && <ReceiptModal open saleId={openSale} onClose={() => setOpenSale(null)} />}
    </>
  );
}
