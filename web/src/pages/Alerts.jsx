import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { CircleCheck, Download, PackageX, QrCode, TriangleAlert, Wallet } from 'lucide-react';
import StockModal from '../components/StockModal';
import { Button, Card, EmptyState, PageHeader, PageLoader, Stat, StatusBadge, Table, Td, Th, cx } from '../components/ui';
import { useAlerts } from '../context/AlertsContext';
import { downloadCsv } from '../lib/csv';
import { isoDate, money, number, timeAgo } from '../lib/format';

export default function Alerts() {
  const { alerts, counts, loaded, refresh } = useAlerts();
  const navigate = useNavigate();
  const [restocking, setRestocking] = useState(null);

  if (!loaded) return <PageLoader />;

  const reorderCost = alerts.reduce((sum, a) => sum + a.estimated_cost, 0);

  const exportList = () =>
    downloadCsv(
      `stockwise-reorder-list-${isoDate()}.csv`,
      ['SKU', 'Product', 'Category', 'In stock', 'Reorder level', 'Status', 'Suggested order', 'Estimated cost'],
      alerts.map((a) => [a.sku, a.name, a.category ?? '', a.quantity, a.reorder_level, a.status === 'out' ? 'Out of stock' : 'Low stock', a.suggested_order, a.estimated_cost.toFixed(2)]),
    );

  return (
    <>
      <PageHeader
        title="Stock alerts"
        description="Products at or below their reorder level, most urgent first."
        actions={
          alerts.length > 0 && (
            <>
              <Button variant="secondary" icon={QrCode} onClick={() => navigate(`/labels?ids=${alerts.map((a) => a.id).join(',')}`)}>
                Labels
              </Button>
              <Button variant="secondary" icon={Download} onClick={exportList}>
                Reorder list (CSV)
              </Button>
            </>
          )
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label="Out of stock" value={number(counts.out)} icon={PackageX} tone={counts.out > 0 ? 'red' : 'slate'} sub="Can't be sold right now" />
        <Stat label="Running low" value={number(counts.low)} icon={TriangleAlert} tone={counts.low > 0 ? 'amber' : 'slate'} sub="At or below reorder level" />
        <Stat label="Estimated reorder cost" value={money(reorderCost)} icon={Wallet} sub="For all suggested quantities" />
      </div>

      <Card>
        {alerts.length === 0 ? (
          <EmptyState icon={CircleCheck} title="Everything is stocked" description="No product is at or below its reorder level." />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Product</Th>
                <Th>Stock level</Th>
                <Th>Status</Th>
                <Th align="right">Suggested order</Th>
                <Th align="right">Est. cost</Th>
                <Th>Last sold</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {alerts.map((a) => {
                const pct = Math.min(100, (a.quantity / Math.max(a.reorder_level, 1)) * 100);
                return (
                  <tr key={a.id}>
                    <Td>
                      <Link to={`/products/${a.id}`} className="font-medium hover:text-emerald-700 hover:underline">
                        {a.name}
                      </Link>
                      <p className="text-xs text-slate-500">
                        <span className="font-mono">{a.sku}</span> · {a.category ?? 'Uncategorized'}
                      </p>
                    </Td>
                    <Td className="min-w-[10rem]">
                      <p className="tabular text-sm">
                        <span className={cx('font-semibold', a.status === 'out' ? 'text-red-600' : 'text-amber-700')}>{number(a.quantity)}</span>
                        <span className="text-slate-500"> / {number(a.reorder_level)} {a.unit}</span>
                      </p>
                      <div className="mt-1.5 h-1.5 w-full max-w-[9rem] overflow-hidden rounded-full bg-slate-100" aria-hidden>
                        <div className={cx('h-full rounded-full', a.status === 'out' ? 'bg-red-500' : 'bg-amber-500')} style={{ width: `${pct}%` }} />
                      </div>
                    </Td>
                    <Td>
                      <StatusBadge status={a.status} />
                    </Td>
                    <Td align="right" className="font-medium">
                      {number(a.suggested_order)} <span className="font-normal text-slate-500">{a.unit}</span>
                    </Td>
                    <Td align="right">{money(a.estimated_cost)}</Td>
                    <Td className="whitespace-nowrap text-slate-600">{timeAgo(a.last_sold_at)}</Td>
                    <Td align="right">
                      <Button size="sm" onClick={() => setRestocking(a)}>
                        Restock
                      </Button>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>

      {restocking && (
        <StockModal
          key={restocking.id}
          open
          product={restocking}
          defaultType="in"
          defaultQuantity={restocking.suggested_order}
          onClose={() => setRestocking(null)}
          onSaved={refresh}
        />
      )}
    </>
  );
}
