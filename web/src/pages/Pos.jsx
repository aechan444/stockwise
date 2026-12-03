import { useDeferredValue, useMemo, useState } from 'react';
import { Banknote, CreditCard, Minus, PackageSearch, Plus, ScanLine, Search, ShoppingCart, Smartphone, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import Modal from '../components/Modal';
import QrScanner from '../components/QrScanner';
import ReceiptModal from '../components/ReceiptModal';
import { Button, Card, EmptyState, Input, PageHeader, PageLoader, Segmented, cx } from '../components/ui';
import { useAlerts } from '../context/AlertsContext';
import { useCart } from '../context/CartContext';
import { api } from '../lib/api';
import { money, number } from '../lib/format';
import { useFetch } from '../lib/useFetch';

const PAYMENTS = [
  { value: 'cash', label: 'Cash', icon: Banknote },
  { value: 'e-wallet', label: 'E-wallet', icon: Smartphone },
  { value: 'card', label: 'Card', icon: CreditCard },
];

export default function Pos() {
  const cart = useCart();
  const { refresh: refreshAlerts } = useAlerts();
  const { data, loading, reload } = useFetch('/products');
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [payment, setPayment] = useState('cash');
  const [tendered, setTendered] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const [scanning, setScanning] = useState(false);

  const products = useMemo(() => data?.data ?? [], [data]);
  const visible = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return products.filter((p) => q === '' || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q));
  }, [products, deferredSearch]);
  const inCart = useMemo(() => Object.fromEntries(cart.items.map((i) => [i.product_id, i.quantity])), [cart.items]);

  const cash = parseFloat(tendered);
  const hasCash = payment === 'cash' && tendered !== '' && Number.isFinite(cash);
  const change = hasCash ? cash - cart.total : null;
  const quickCash = [...new Set([Math.ceil(cart.total), ...[100, 200, 500, 1000].map((n) => Math.ceil(cart.total / n) * n)])]
    .filter((n) => n >= cart.total && n > 0)
    .slice(0, 4);

  const addScanned = async (code) => {
    try {
      const { data: product } = await api(`/products/sku/${encodeURIComponent(code)}`);
      if (cart.add(product)) toast.success(`Added ${product.name}`, { duration: 1500 });
    } catch (err) {
      toast.error(err.message);
    }
  };

  const checkout = async () => {
    setSubmitting(true);
    try {
      const res = await api('/sales', {
        method: 'POST',
        body: { items: cart.items.map((i) => ({ product_id: i.product_id, quantity: i.quantity })), payment_method: payment },
      });
      setReceipt({ sale: res.data, tendered: hasCash ? cash : null });
      cart.clear();
      setTendered('');
      res.alerts.forEach((a) =>
        a.status === 'out' ? toast.error(`${a.name} is now out of stock.`) : toast.warning(`${a.name} is running low: ${a.quantity} left.`),
      );
      refreshAlerts();
      reload();
    } catch (err) {
      toast.error(err.message);
      reload();
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && !data) return <PageLoader />;

  return (
    <>
      <PageHeader
        title="New sale"
        description="Tap products or scan their QR codes, then complete the sale."
        actions={
          <Button variant="dark" icon={ScanLine} onClick={() => setScanning(true)}>
            Scan items
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <Card>
          <div className="border-b border-slate-200 p-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
              <Input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search products by name or SKU" aria-label="Search products" className="pl-9" />
            </div>
          </div>
          {visible.length === 0 ? (
            <EmptyState icon={PackageSearch} title="No products match" description="Try another name or SKU." />
          ) : (
            <ul className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3 xl:grid-cols-4">
              {visible.map((p) => {
                const qty = inCart[p.id] ?? 0;
                const left = p.quantity - qty;
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      disabled={p.quantity === 0}
                      onClick={() => cart.add(p)}
                      className={cx(
                        'relative flex h-full w-full cursor-pointer flex-col rounded-xl border p-3 text-left transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50',
                        qty > 0 ? 'border-emerald-500 bg-emerald-50/50' : 'border-slate-200 bg-white hover:border-slate-400',
                      )}
                    >
                      {qty > 0 && (
                        <span className="tabular absolute -right-2 -top-2 grid min-w-6 place-items-center rounded-full bg-emerald-600 px-1.5 py-0.5 text-xs font-semibold text-white">
                          {qty}
                        </span>
                      )}
                      <span className="line-clamp-2 text-sm font-medium leading-snug">{p.name}</span>
                      <span className="mt-0.5 font-mono text-[11px] text-slate-500">{p.sku}</span>
                      <span className="mt-auto flex items-end justify-between gap-2 pt-3">
                        <span className="tabular font-semibold">{money(p.selling_price)}</span>
                        <span className={cx('tabular text-xs', p.status === 'out' ? 'text-red-600' : p.status === 'low' ? 'text-amber-700' : 'text-slate-500')}>
                          {p.quantity === 0 ? 'Out' : `${number(left)} left`}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card className="flex flex-col self-start lg:sticky lg:top-6">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h2 className="font-semibold">
              Current sale {cart.units > 0 && <span className="tabular font-normal text-slate-500">· {number(cart.units)} items</span>}
            </h2>
            {cart.items.length > 0 && (
              <Button variant="ghost" size="sm" icon={Trash2} onClick={cart.clear}>
                Clear
              </Button>
            )}
          </div>

          {cart.items.length === 0 ? (
            <EmptyState icon={ShoppingCart} title="No items yet" description="Tap a product or scan a QR code to add it." />
          ) : (
            <ul className="max-h-[22rem] divide-y divide-slate-100 overflow-y-auto">
              {cart.items.map((i) => (
                <li key={i.product_id} className="px-5 py-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{i.name}</p>
                      <p className="tabular text-xs text-slate-500">{money(i.price)} each</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => cart.remove(i.product_id)}
                      className="-mr-1 grid size-7 shrink-0 cursor-pointer place-items-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      aria-label={`Remove ${i.name}`}
                    >
                      <X className="size-4" aria-hidden />
                    </button>
                  </div>
                  <div className="mt-2 flex items-center justify-between">
                    <div className="flex items-center rounded-lg border border-slate-300">
                      <button
                        type="button"
                        onClick={() => cart.setQuantity(i.product_id, i.quantity - 1)}
                        disabled={i.quantity <= 1}
                        className="grid size-8 cursor-pointer place-items-center text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                        aria-label={`One less ${i.name}`}
                      >
                        <Minus className="size-3.5" aria-hidden />
                      </button>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={i.stock}
                        value={i.quantity}
                        onChange={(e) => cart.setQuantity(i.product_id, parseInt(e.target.value, 10) || 1)}
                        className="tabular h-8 w-12 border-x border-slate-300 text-center text-sm [appearance:textfield] focus:outline-none [&::-webkit-inner-spin-button]:appearance-none"
                        aria-label={`Quantity of ${i.name}`}
                      />
                      <button
                        type="button"
                        onClick={() => cart.setQuantity(i.product_id, i.quantity + 1)}
                        disabled={i.quantity >= i.stock}
                        className="grid size-8 cursor-pointer place-items-center text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                        aria-label={`One more ${i.name}`}
                      >
                        <Plus className="size-3.5" aria-hidden />
                      </button>
                    </div>
                    <p className="tabular text-sm font-semibold">{money(i.price * i.quantity)}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="space-y-4 border-t border-slate-200 p-5">
            <div className="flex items-baseline justify-between">
              <span className="text-sm text-slate-500">Total</span>
              <span className="tabular text-2xl font-semibold tracking-tight">{money(cart.total)}</span>
            </div>
            <Segmented label="Payment method" options={PAYMENTS} value={payment} onChange={setPayment} className="w-full [&>button]:flex-1" />
            {payment === 'cash' && cart.total > 0 && (
              <div className="space-y-2">
                <label htmlFor="tendered" className="block text-sm font-medium text-slate-700">
                  Cash received
                </label>
                <Input id="tendered" type="number" inputMode="decimal" min="0" step="0.01" value={tendered} onChange={(e) => setTendered(e.target.value)} placeholder="0.00" />
                <div className="flex flex-wrap gap-1.5">
                  {quickCash.map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setTendered(String(n))}
                      className="tabular cursor-pointer rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-600 hover:border-slate-400"
                    >
                      {money(n)}
                    </button>
                  ))}
                </div>
                {change !== null && (
                  <p className={cx('flex justify-between text-sm', change < 0 ? 'text-red-600' : 'text-slate-700')}>
                    <span>{change < 0 ? 'Still due' : 'Change'}</span>
                    <span className="tabular font-semibold">{money(Math.abs(change))}</span>
                  </p>
                )}
              </div>
            )}
            <Button size="lg" className="w-full" disabled={cart.items.length === 0 || (change !== null && change < 0)} loading={submitting} onClick={checkout}>
              Complete sale
            </Button>
          </div>
        </Card>
      </div>

      {scanning && (
        <Modal open onClose={() => setScanning(false)} title="Scan to add items" description="Each scan adds one unit to the sale." size="md">
          <QrScanner onScan={addScanned} compact />
          <p className="tabular mt-4 text-sm text-slate-600">
            In this sale: {number(cart.units)} item{cart.units === 1 ? '' : 's'} · {money(cart.total)}
          </p>
        </Modal>
      )}
      {receipt && <ReceiptModal open title="Sale complete" sale={receipt.sale} tendered={receipt.tendered} onClose={() => setReceipt(null)} />}
    </>
  );
}
