import { Printer } from 'lucide-react';
import { dateTime, money, number } from '../lib/format';
import { usePrint } from '../lib/usePrint';
import { useFetch } from '../lib/useFetch';
import Modal from './Modal';
import { Badge, Button, Spinner } from './ui';

const PAYMENT_LABEL = { cash: 'Cash', card: 'Card', 'e-wallet': 'E-wallet' };

export function Receipt({ sale, tendered }) {
  const change = tendered != null ? tendered - sale.total : null;
  return (
    <div className="mx-auto max-w-sm font-mono text-[13px] text-slate-900">
      <div className="text-center">
        <p className="font-sans text-base font-bold">StockWise Store</p>
        <p className="text-slate-500">Official receipt</p>
      </div>
      <div className="mt-4 space-y-0.5 border-y border-dashed border-slate-300 py-2">
        <p className="flex justify-between">
          <span>Receipt</span>
          <span>{sale.receipt_no}</span>
        </p>
        <p className="flex justify-between">
          <span>Date</span>
          <span>{dateTime(sale.created_at)}</span>
        </p>
        <p className="flex justify-between">
          <span>Cashier</span>
          <span>{sale.cashier ?? '—'}</span>
        </p>
      </div>
      <ul className="divide-y divide-dashed divide-slate-200">
        {sale.items.map((i, idx) => (
          <li key={idx} className="py-2">
            <p className="font-sans font-medium">{i.product_name}</p>
            <p className="flex justify-between text-slate-600">
              <span>
                {number(i.quantity)} × {money(i.unit_price)}
              </span>
              <span className="text-slate-900">{money(i.subtotal)}</span>
            </p>
          </li>
        ))}
      </ul>
      <div className="space-y-1 border-t border-dashed border-slate-300 pt-2">
        <p className="flex justify-between text-base font-bold">
          <span>Total</span>
          <span>{money(sale.total)}</span>
        </p>
        <p className="flex justify-between text-slate-600">
          <span>Paid by</span>
          <span>{PAYMENT_LABEL[sale.payment_method]}</span>
        </p>
        {change != null && change >= 0 && (
          <>
            <p className="flex justify-between text-slate-600">
              <span>Cash received</span>
              <span>{money(tendered)}</span>
            </p>
            <p className="flex justify-between font-semibold">
              <span>Change</span>
              <span>{money(change)}</span>
            </p>
          </>
        )}
      </div>
      <p className="mt-4 text-center text-slate-500">
        {number(sale.items_count)} item{sale.items_count === 1 ? '' : 's'} · Thank you!
      </p>
    </div>
  );
}

/** Shows a receipt. Pass `sale` directly, or `saleId` to load it. */
export default function ReceiptModal({ open, onClose, sale: given, saleId, tendered, title = 'Receipt' }) {
  const { data, loading, error } = useFetch(open && !given && saleId ? `/sales/${saleId}` : null);
  const sale = given ?? data?.data;
  const [printPortal, print] = usePrint();

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={title}
        description={sale ? <span className="inline-flex items-center gap-2">{sale.receipt_no} <Badge tone="emerald">Paid</Badge></span> : undefined}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
            <Button variant="dark" icon={Printer} disabled={!sale} onClick={() => print(<Receipt sale={sale} tendered={tendered} />)}>
              Print
            </Button>
          </>
        }
      >
        {sale ? (
          <Receipt sale={sale} tendered={tendered} />
        ) : error ? (
          <p className="text-sm text-red-600">{error.message}</p>
        ) : (
          loading && (
            <div className="flex justify-center py-10">
              <Spinner />
            </div>
          )
        )}
      </Modal>
      {printPortal}
    </>
  );
}
