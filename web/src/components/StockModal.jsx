import { useState } from 'react';
import { ArrowDownRight, ArrowUpRight, ClipboardCheck } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../lib/api';
import { number } from '../lib/format';
import { useAlerts } from '../context/AlertsContext';
import Modal from './Modal';
import { Button, Field, Input, Segmented, StatusBadge, cx } from './ui';

const TYPES = [
  { value: 'in', label: 'Add stock', icon: ArrowUpRight },
  { value: 'out', label: 'Remove', icon: ArrowDownRight },
  { value: 'set', label: 'Set count', icon: ClipboardCheck },
];

const NOTE_HINT = {
  in: 'e.g. Supplier delivery, PO #1024',
  out: 'e.g. Damaged, expired, returned to supplier',
  set: 'e.g. Monthly stock count',
};

/** Restock, remove or recount a product. */
export default function StockModal({ open, onClose, product, defaultType = 'in', defaultQuantity = '', onSaved }) {
  const [type, setType] = useState(defaultType);
  const [quantity, setQuantity] = useState(String(defaultQuantity));
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const { refresh: refreshAlerts } = useAlerts();

  const qty = parseInt(quantity, 10);
  const valid = Number.isFinite(qty) && qty >= (type === 'set' ? 0 : 1);
  const after = !valid ? null : type === 'in' ? product.quantity + qty : type === 'out' ? product.quantity - qty : qty;
  const afterStatus = after === null ? null : after === 0 ? 'out' : after <= product.reorder_level ? 'low' : 'ok';

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const res = await api(`/products/${product.id}/stock`, { method: 'POST', body: { type, quantity: qty, note } });
      const verb = type === 'in' ? 'Added' : type === 'out' ? 'Removed' : 'Count set to';
      toast.success(`${verb} ${type === 'set' ? number(qty) : `${number(qty)} ${product.unit}`} · ${product.name}`);
      refreshAlerts();
      onSaved?.(res.data);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Adjust stock"
      description={`${product.name} · ${product.sku}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="stock-form" loading={saving} disabled={!valid || (type === 'out' && after < 0)}>
            Save
          </Button>
        </>
      }
    >
      <form id="stock-form" onSubmit={submit} className="space-y-5">
        <Segmented label="Type of change" options={TYPES} value={type} onChange={setType} className="w-full [&>button]:flex-1" />

        <div className="grid grid-cols-3 gap-3 rounded-xl bg-slate-50 p-4 text-center">
          <div>
            <p className="text-xs text-slate-500">Current</p>
            <p className="tabular mt-1 text-xl font-semibold">{number(product.quantity)}</p>
          </div>
          <div className="flex items-center justify-center text-slate-400" aria-hidden>
            →
          </div>
          <div>
            <p className="text-xs text-slate-500">After</p>
            <p className={cx('tabular mt-1 text-xl font-semibold', after !== null && after < 0 && 'text-red-600')}>
              {after === null ? '—' : number(after)}
            </p>
          </div>
          {afterStatus && after >= 0 && (
            <div className="col-span-3 flex justify-center">
              <StatusBadge status={afterStatus} />
            </div>
          )}
        </div>

        {error && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
            {error}
          </p>
        )}

        <Field
          label={type === 'set' ? 'Counted quantity' : `Quantity (${product.unit})`}
          htmlFor="sm-qty"
          error={type === 'out' && after < 0 ? `Only ${product.quantity} in stock.` : undefined}
          hint={`Reorder level: ${product.reorder_level}`}
        >
          <Input id="sm-qty" type="number" inputMode="numeric" min={type === 'set' ? 0 : 1} step="1" value={quantity} onChange={(e) => setQuantity(e.target.value)} required autoFocus />
        </Field>
        <Field label="Note (optional)" htmlFor="sm-note">
          <Input id="sm-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder={NOTE_HINT[type]} />
        </Field>
      </form>
    </Modal>
  );
}
