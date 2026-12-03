import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ArrowLeft, Download, History, PackagePlus, Pencil, Printer, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '../components/Modal';
import ProductFormModal from '../components/ProductFormModal';
import { ProductLabel, useQrDataUrl } from '../components/QrCode';
import ReceiptModal from '../components/ReceiptModal';
import StockModal from '../components/StockModal';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorState, PageLoader, StatusBadge, Table, Td, Th, cx } from '../components/ui';
import { useAlerts } from '../context/AlertsContext';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { dateTime, money, number, percent } from '../lib/format';
import { useFetch } from '../lib/useFetch';
import { usePrint } from '../lib/usePrint';

const MOVEMENT = {
  initial: { label: 'Opening', tone: 'slate' },
  in: { label: 'Restock', tone: 'emerald' },
  out: { label: 'Removed', tone: 'amber' },
  adjust: { label: 'Count', tone: 'blue' },
  sale: { label: 'Sale', tone: 'violet' },
};

function Detail({ label, children }) {
  return (
    <div className="flex justify-between gap-4 py-2.5 text-sm">
      <dt className="text-slate-500">{label}</dt>
      <dd className="tabular text-right font-medium text-slate-900">{children}</dd>
    </div>
  );
}

export default function ProductDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const { refresh: refreshAlerts } = useAlerts();
  const { data, error, loading, reload } = useFetch(`/products/${id}`);
  const product = data?.data;
  const qrUrl = useQrDataUrl(product?.sku ?? ' ', 640);
  const [printPortal, print] = usePrint();
  const [adjusting, setAdjusting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [receiptId, setReceiptId] = useState(null);

  if (loading && !product) return <PageLoader />;
  if (error && !product) return <ErrorState error={error} onRetry={reload} />;

  const margin = product.selling_price > 0 ? ((product.selling_price - product.cost_price) / product.selling_price) * 100 : 0;
  const stockPct = Math.min(100, (product.quantity / Math.max(product.reorder_level * 3, 1)) * 100);

  const remove = async () => {
    setDeleteBusy(true);
    try {
      await api(`/products/${product.id}`, { method: 'DELETE' });
      toast.success(`${product.name} deleted.`);
      refreshAlerts();
      navigate('/inventory', { replace: true });
    } catch (err) {
      toast.error(err.message);
      setDeleteBusy(false);
    }
  };

  return (
    <>
      <Link to="/inventory" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-900">
        <ArrowLeft className="size-4" aria-hidden />
        Inventory
      </Link>

      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight">{product.name}</h1>
            <StatusBadge status={product.status} />
          </div>
          <p className="mt-1 text-sm text-slate-500">
            <span className="font-mono">{product.sku}</span> · {product.category ?? 'Uncategorized'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isAdmin && (
            <>
              <Button variant="secondary" icon={Trash2} onClick={() => setDeleting(true)} aria-label="Delete product">
                <span className="sr-only sm:not-sr-only">Delete</span>
              </Button>
              <Button variant="secondary" icon={Pencil} onClick={() => setEditing(true)}>
                Edit
              </Button>
            </>
          )}
          <Button icon={PackagePlus} onClick={() => setAdjusting(true)}>
            Adjust stock
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="grid gap-4 sm:grid-cols-3">
            <Card className="p-5">
              <p className="text-sm font-medium text-slate-500">In stock</p>
              <p className="tabular mt-2 text-2xl font-semibold">
                {number(product.quantity)} <span className="text-base font-normal text-slate-500">{product.unit}</span>
              </p>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden>
                <div
                  className={cx('h-full rounded-full', product.status === 'ok' ? 'bg-emerald-500' : product.status === 'low' ? 'bg-amber-500' : 'bg-red-500')}
                  style={{ width: `${Math.max(stockPct, product.quantity > 0 ? 4 : 0)}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-slate-500">Reorder at {product.reorder_level}</p>
            </Card>
            <Card className="p-5">
              <p className="text-sm font-medium text-slate-500">Sold · last 30 days</p>
              <p className="tabular mt-2 text-2xl font-semibold">{number(product.sold_30d)}</p>
              <p className="mt-2 text-xs text-slate-500">{money(product.revenue_30d)} revenue</p>
            </Card>
            <Card className="p-5">
              <p className="text-sm font-medium text-slate-500">Selling price</p>
              <p className="tabular mt-2 text-2xl font-semibold">{money(product.selling_price)}</p>
              <p className={cx('mt-2 text-xs', margin < 0 ? 'text-red-600' : 'text-slate-500')}>
                {percent(margin)} margin · cost {money(product.cost_price)}
              </p>
            </Card>
          </div>

          <Card>
            <CardHeader title="Stock history" description="The latest 50 changes, newest first." />
            {product.movements.length === 0 ? (
              <EmptyState icon={History} title="No stock changes yet" />
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>Date</Th>
                    <Th>Type</Th>
                    <Th align="right">Change</Th>
                    <Th align="right">Balance</Th>
                    <Th>Details</Th>
                    <Th>By</Th>
                  </tr>
                </thead>
                <tbody>
                  {product.movements.map((m) => (
                    <tr key={m.id}>
                      <Td className="whitespace-nowrap text-slate-600">{dateTime(m.created_at)}</Td>
                      <Td>
                        <Badge tone={MOVEMENT[m.type].tone}>{MOVEMENT[m.type].label}</Badge>
                      </Td>
                      <Td align="right" className={cx('font-semibold', m.change > 0 ? 'text-emerald-700' : 'text-slate-900')}>
                        {m.change > 0 ? '+' : '−'}
                        {number(Math.abs(m.change))}
                      </Td>
                      <Td align="right">{number(m.balance)}</Td>
                      <Td className="max-w-[16rem] truncate text-slate-600">
                        {m.sale_id ? (
                          <button type="button" onClick={() => setReceiptId(m.sale_id)} className="cursor-pointer font-mono text-emerald-700 hover:underline">
                            {m.receipt_no}
                          </button>
                        ) : (
                          m.note ?? <span className="text-slate-400">—</span>
                        )}
                      </Td>
                      <Td className="whitespace-nowrap text-slate-600">{m.user ?? '—'}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="QR label" description="Scan it to look up, sell or restock." />
            <div className="flex flex-col items-center p-5">
              {qrUrl ? (
                <img src={qrUrl} alt={`QR code for ${product.sku}`} width={200} height={200} className="rounded-lg border border-slate-200 p-2" />
              ) : (
                <div className="size-[200px] animate-pulse rounded-lg bg-slate-100" aria-hidden />
              )}
              <p className="mt-3 font-mono text-sm font-medium">{product.sku}</p>
              <div className="mt-4 grid w-full grid-cols-2 gap-2">
                <Button variant="secondary" icon={Download} disabled={!qrUrl} onClick={() => Object.assign(document.createElement('a'), { href: qrUrl, download: `${product.sku}-qr.png` }).click()}>
                  PNG
                </Button>
                <Button variant="dark" icon={Printer} disabled={!qrUrl} onClick={() => print(<div className="w-[90mm]"><ProductLabel product={product} qrUrl={qrUrl} /></div>)}>
                  Print
                </Button>
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Details" />
            <dl className="divide-y divide-slate-100 px-5 py-1">
              <Detail label="Category">{product.category ?? 'Uncategorized'}</Detail>
              <Detail label="Unit">{product.unit}</Detail>
              <Detail label="Cost price">{money(product.cost_price)}</Detail>
              <Detail label="Selling price">{money(product.selling_price)}</Detail>
              <Detail label="Profit per unit">{money(product.selling_price - product.cost_price)}</Detail>
              <Detail label="Stock value (cost)">{money(product.quantity * product.cost_price)}</Detail>
              <Detail label="Added">{dateTime(product.created_at)}</Detail>
              <Detail label="Last updated">{dateTime(product.updated_at)}</Detail>
            </dl>
          </Card>
        </div>
      </div>

      {adjusting && <StockModal open product={product} onClose={() => setAdjusting(false)} onSaved={reload} />}
      {editing && (
        <ProductFormModal
          open
          product={product}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            reload();
          }}
        />
      )}
      <ConfirmDialog
        open={deleting}
        onClose={() => setDeleting(false)}
        onConfirm={remove}
        loading={deleteBusy}
        title={`Delete ${product.name}?`}
        message="Its stock history is deleted too. Past sales and receipts keep the product's name and price."
      />
      {receiptId && <ReceiptModal open saleId={receiptId} onClose={() => setReceiptId(null)} />}
      {printPortal}
    </>
  );
}
