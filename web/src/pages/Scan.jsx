import { useCallback, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ArrowRight, CircleAlert, PackagePlus, PackageSearch, Plus, ScanLine, ShoppingCart } from 'lucide-react';
import { toast } from 'sonner';
import ProductFormModal from '../components/ProductFormModal';
import QrScanner from '../components/QrScanner';
import StockModal from '../components/StockModal';
import { Button, Card, CardHeader, PageHeader, Segmented, Spinner, StatusBadge } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { api } from '../lib/api';
import { money, number } from '../lib/format';

const MODES = [
  { value: 'lookup', label: 'Look up', icon: PackageSearch },
  { value: 'sell', label: 'Add to sale', icon: ShoppingCart },
];

export default function Scan() {
  const { isAdmin } = useAuth();
  const cart = useCart();
  const navigate = useNavigate();
  const [mode, setMode] = useState('lookup');
  const [paused, setPaused] = useState(false);
  const [result, setResult] = useState(null); // { status: loading | found | missing | error, code, product?, message? }
  const [history, setHistory] = useState([]);
  const [adjusting, setAdjusting] = useState(false);
  const [creating, setCreating] = useState(false);

  const handleScan = useCallback(
    async (code) => {
      if (mode === 'lookup') setPaused(true);
      setResult({ status: 'loading', code });
      try {
        const { data: product } = await api(`/products/sku/${encodeURIComponent(code)}`);
        setResult({ status: 'found', code, product });
        setHistory((h) => [{ code, name: product.name, found: true, at: Date.now() }, ...h].slice(0, 8));
        if (mode === 'sell' && cart.add(product)) {
          toast.success(`Added ${product.name}`, { duration: 1500 });
        }
      } catch (err) {
        setPaused(true);
        setResult({ status: err.status === 404 ? 'missing' : 'error', code, message: err.message });
        setHistory((h) => [{ code, name: null, found: false, at: Date.now() }, ...h].slice(0, 8));
      }
    },
    [mode, cart],
  );

  const scanNext = () => {
    setResult(null);
    setPaused(false);
  };

  const product = result?.product;

  return (
    <>
      <PageHeader
        title="Scan"
        description="Point your camera at a product's QR code or barcode."
        actions={<Segmented label="What happens when you scan" options={MODES} value={mode} onChange={(m) => { setMode(m); scanNext(); }} />}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <Card className="p-4 sm:p-5">
          <QrScanner onScan={handleScan} paused={paused} />
        </Card>

        <div className="space-y-6">
          <Card aria-live="polite">
            {!result ? (
              <div className="flex flex-col items-center px-6 py-10 text-center">
                <span className="grid size-12 place-items-center rounded-full bg-emerald-50 text-emerald-600">
                  <ScanLine className="size-6" aria-hidden />
                </span>
                <p className="mt-4 font-medium">Ready to scan</p>
                <p className="mt-1 max-w-xs text-sm text-slate-500">
                  {mode === 'sell'
                    ? 'Each product you scan is added to the current sale.'
                    : "Scan a product to see its stock and price, sell it or restock it."}
                </p>
              </div>
            ) : result.status === 'loading' ? (
              <div className="flex items-center justify-center gap-3 px-6 py-10 text-sm text-slate-500">
                <Spinner />
                Looking up <span className="font-mono">{result.code}</span>…
              </div>
            ) : result.status === 'found' ? (
              <div className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-lg font-semibold leading-snug">{product.name}</p>
                    <p className="mt-0.5 text-sm text-slate-500">
                      <span className="font-mono">{product.sku}</span> · {product.category ?? 'Uncategorized'}
                    </p>
                  </div>
                  <StatusBadge status={product.status} />
                </div>
                <dl className="mt-5 grid grid-cols-2 gap-3">
                  <div className="rounded-lg bg-slate-50 p-3">
                    <dt className="text-xs text-slate-500">In stock</dt>
                    <dd className="tabular mt-1 text-xl font-semibold">
                      {number(product.quantity)} <span className="text-sm font-normal text-slate-500">{product.unit}</span>
                    </dd>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-3">
                    <dt className="text-xs text-slate-500">Price</dt>
                    <dd className="tabular mt-1 text-xl font-semibold">{money(product.selling_price)}</dd>
                  </div>
                </dl>

                {mode === 'lookup' ? (
                  <div className="mt-5 grid gap-2">
                    <Button
                      icon={ShoppingCart}
                      disabled={product.quantity === 0}
                      onClick={() => {
                        if (cart.add(product)) {
                          toast.success(`Added ${product.name} to the sale`, { action: { label: 'Checkout', onClick: () => navigate('/pos') } });
                          scanNext();
                        }
                      }}
                    >
                      {product.quantity === 0 ? 'Out of stock' : 'Add to sale'}
                    </Button>
                    <div className="grid grid-cols-2 gap-2">
                      <Button variant="secondary" icon={PackagePlus} onClick={() => setAdjusting(true)}>
                        Restock
                      </Button>
                      <Button variant="secondary" onClick={() => navigate(`/products/${product.id}`)}>
                        Details
                      </Button>
                    </div>
                    <Button variant="ghost" onClick={scanNext}>
                      Scan next
                    </Button>
                  </div>
                ) : (
                  <p className="mt-5 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">Added to the sale. Keep scanning.</p>
                )}
              </div>
            ) : (
              <div className="p-5">
                <div className="flex gap-3">
                  <CircleAlert className="mt-0.5 size-5 shrink-0 text-red-600" aria-hidden />
                  <div>
                    <p className="font-medium">{result.status === 'missing' ? 'Product not found' : "Couldn't look that up"}</p>
                    <p className="mt-0.5 text-sm text-slate-600">{result.message}</p>
                  </div>
                </div>
                <div className="mt-5 grid gap-2">
                  {result.status === 'missing' && isAdmin && (
                    <Button icon={Plus} onClick={() => setCreating(true)}>
                      Add a product with this code
                    </Button>
                  )}
                  <Button variant="secondary" onClick={scanNext}>
                    Scan again
                  </Button>
                </div>
              </div>
            )}
          </Card>

          {cart.items.length > 0 && (
            <Card className="flex items-center justify-between gap-4 p-4">
              <div>
                <p className="text-sm font-medium">Current sale</p>
                <p className="tabular text-sm text-slate-500">
                  {number(cart.units)} item{cart.units === 1 ? '' : 's'} · {money(cart.total)}
                </p>
              </div>
              <Button size="sm" onClick={() => navigate('/pos')}>
                Checkout
                <ArrowRight className="size-4" aria-hidden />
              </Button>
            </Card>
          )}

          {history.length > 0 && (
            <Card>
              <CardHeader title="Recent scans" />
              <ul className="divide-y divide-slate-100">
                {history.map((h) => (
                  <li key={h.at} className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm">
                    <span className="min-w-0 truncate">{h.found ? h.name : <span className="text-red-600">Not found</span>}</span>
                    <span className="font-mono text-xs text-slate-500">{h.code}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>

      {adjusting && product && (
        <StockModal
          open
          product={product}
          onClose={() => setAdjusting(false)}
          onSaved={(p) => setResult((r) => ({ ...r, product: p }))}
        />
      )}
      {creating && (
        <ProductFormModal
          open
          initial={{ sku: result?.code }}
          onClose={() => setCreating(false)}
          onSaved={(p) => {
            setCreating(false);
            setResult({ status: 'found', code: p.sku, product: p });
          }}
        />
      )}
      <p className="mt-6 text-center text-xs text-slate-500">
        Need labels? <Link to="/labels" className="font-medium text-emerald-700 hover:underline">Print QR labels</Link> for your products.
      </p>
    </>
  );
}
