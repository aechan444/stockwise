import { useState } from 'react';
import { toast } from 'sonner';
import { api } from '../lib/api';
import { money, percent } from '../lib/format';
import { useFetch } from '../lib/useFetch';
import { useAlerts } from '../context/AlertsContext';
import Modal from './Modal';
import { Button, Field, Input, Select } from './ui';

/**
 * Create (no `product`) or edit a product. `initial` pre-fills a new product (e.g. a scanned SKU).
 * Calls onSaved(product) on success.
 */
export default function ProductFormModal({ open, onClose, product, initial, onSaved }) {
  const editing = Boolean(product);
  const { data: categories } = useFetch(open ? '/categories' : null);
  const { refresh: refreshAlerts } = useAlerts();
  const [form, setForm] = useState(() => {
    const base = product ?? initial ?? {};
    return {
      name: base.name ?? '',
      sku: base.sku ?? '',
      category_id: base.category_id ?? '',
      unit: base.unit ?? 'pcs',
      cost_price: base.cost_price ?? '',
      selling_price: base.selling_price ?? '',
      reorder_level: base.reorder_level ?? 10,
      quantity: 0,
    };
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const cost = Number(form.cost_price) || 0;
  const price = Number(form.selling_price) || 0;
  const margin = price > 0 ? ((price - cost) / price) * 100 : 0;

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const body = { ...form, category_id: form.category_id === '' ? null : Number(form.category_id) };
      if (editing) delete body.quantity;
      const res = await api(editing ? `/products/${product.id}` : '/products', { method: editing ? 'PUT' : 'POST', body });
      toast.success(editing ? 'Product updated.' : `${res.data.name} added to inventory.`);
      refreshAlerts();
      onSaved(res.data);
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
      title={editing ? 'Edit product' : 'Add product'}
      description={editing ? 'Stock is changed with "Adjust stock", so every change is logged.' : 'Its SKU becomes the code in its QR label.'}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="product-form" loading={saving}>
            {editing ? 'Save changes' : 'Add product'}
          </Button>
        </>
      }
    >
      <form id="product-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        {error && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 sm:col-span-2" role="alert">
            {error}
          </p>
        )}
        <Field label="Product name" htmlFor="pf-name" className="sm:col-span-2">
          <Input id="pf-name" value={form.name} onChange={set('name')} required maxLength={120} autoFocus />
        </Field>
        <Field label="SKU / code" htmlFor="pf-sku" hint={editing ? 'Changing it means reprinting the QR label.' : 'Leave blank to generate one.'}>
          <Input id="pf-sku" value={form.sku} onChange={set('sku')} maxLength={40} className="font-mono uppercase" placeholder="e.g. BEV-006" />
        </Field>
        <Field label="Category" htmlFor="pf-category">
          <Select id="pf-category" value={form.category_id ?? ''} onChange={set('category_id')}>
            <option value="">Uncategorized</option>
            {categories?.data.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Cost price (₱)" htmlFor="pf-cost">
          <Input id="pf-cost" type="number" inputMode="decimal" min="0" step="0.01" value={form.cost_price} onChange={set('cost_price')} required />
        </Field>
        <Field
          label="Selling price (₱)"
          htmlFor="pf-price"
          hint={price > 0 ? `Margin ${percent(margin)} · ${money(price - cost)} per unit` : undefined}
          error={price > 0 && price < cost ? 'Selling price is below cost.' : undefined}
        >
          <Input id="pf-price" type="number" inputMode="decimal" min="0" step="0.01" value={form.selling_price} onChange={set('selling_price')} required />
        </Field>
        <Field label="Unit" htmlFor="pf-unit" hint="pcs, pack, bottle, kg…">
          <Input id="pf-unit" value={form.unit} onChange={set('unit')} maxLength={20} />
        </Field>
        <Field label="Reorder level" htmlFor="pf-reorder" hint="Alert when stock falls to this number.">
          <Input id="pf-reorder" type="number" inputMode="numeric" min="0" step="1" value={form.reorder_level} onChange={set('reorder_level')} required />
        </Field>
        {!editing && (
          <Field label="Opening stock" htmlFor="pf-qty" hint="How many you have on hand right now.">
            <Input id="pf-qty" type="number" inputMode="numeric" min="0" step="1" value={form.quantity} onChange={set('quantity')} />
          </Field>
        )}
      </form>
    </Modal>
  );
}
