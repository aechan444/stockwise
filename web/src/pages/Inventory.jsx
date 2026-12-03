import { useDeferredValue, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { FolderPlus, PackageSearch, Plus, QrCode, Search, SlidersHorizontal, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import Modal, { ConfirmDialog } from '../components/Modal';
import ProductFormModal from '../components/ProductFormModal';
import StockModal from '../components/StockModal';
import { Button, Card, EmptyState, ErrorState, Input, PageHeader, PageLoader, Segmented, Select, StatusBadge, Table, Td, Th, cx } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { money, number } from '../lib/format';
import { useFetch } from '../lib/useFetch';

function CategoriesModal({ open, onClose, onChanged }) {
  const { data, reload } = useFetch(open ? '/categories' : null);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState(null);

  const add = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api('/categories', { method: 'POST', body: { name } });
      toast.success(`Category "${name}" added.`);
      setName('');
      reload();
      onChanged();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    try {
      await api(`/categories/${toDelete.id}`, { method: 'DELETE' });
      toast.success(`Category "${toDelete.name}" deleted.`);
      setToDelete(null);
      reload();
      onChanged();
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <>
      <Modal open={open && !toDelete} onClose={onClose} title="Categories" description="Group products to filter inventory and compare sales.">
        <form onSubmit={add} className="flex gap-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="New category name" aria-label="New category name" maxLength={60} required />
          <Button type="submit" icon={FolderPlus} loading={saving}>
            Add
          </Button>
        </form>
        <ul className="mt-4 divide-y divide-slate-100 rounded-lg border border-slate-200">
          {data?.data.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
              <div>
                <p className="text-sm font-medium">{c.name}</p>
                <p className="text-xs text-slate-500">
                  {c.product_count} product{c.product_count === 1 ? '' : 's'}
                </p>
              </div>
              <Button variant="ghost" size="icon" onClick={() => setToDelete(c)} aria-label={`Delete ${c.name}`}>
                <Trash2 className="size-4" aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      </Modal>
      <ConfirmDialog
        open={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        onConfirm={remove}
        title={`Delete "${toDelete?.name}"?`}
        message={`Its ${toDelete?.product_count ?? 0} product(s) will become uncategorized. Past sales keep their category.`}
      />
    </>
  );
}

const STATUS_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'ok', label: 'In stock' },
  { value: 'low', label: 'Low' },
  { value: 'out', label: 'Out' },
];

export default function Inventory() {
  const { isAdmin } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? 'all';
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const deferredSearch = useDeferredValue(search);
  const { data, error, loading, reload } = useFetch('/products');
  const { data: categories, reload: reloadCategories } = useFetch('/categories');
  const [adding, setAdding] = useState(false);
  const [adjusting, setAdjusting] = useState(null);
  const [managingCategories, setManagingCategories] = useState(false);

  const products = data?.data ?? [];
  const counts = useMemo(() => {
    const c = { all: products.length, ok: 0, low: 0, out: 0 };
    products.forEach((p) => c[p.status]++);
    return c;
  }, [products]);

  const visible = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return products.filter(
      (p) =>
        (status === 'all' || p.status === status) &&
        (category === '' || String(p.category_id) === category) &&
        (q === '' || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)),
    );
  }, [products, status, category, deferredSearch]);

  const totalUnits = products.reduce((s, p) => s + p.quantity, 0);
  const setStatus = (value) => setParams(value === 'all' ? {} : { status: value }, { replace: true });

  if (loading && !data) return <PageLoader />;
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;

  return (
    <>
      <PageHeader
        title="Inventory"
        description={`${number(products.length)} products · ${number(totalUnits)} units on hand`}
        actions={
          <>
            <Button variant="secondary" icon={QrCode} onClick={() => navigate('/labels')}>
              QR labels
            </Button>
            {isAdmin && (
              <>
                <Button variant="secondary" icon={SlidersHorizontal} onClick={() => setManagingCategories(true)}>
                  Categories
                </Button>
                <Button icon={Plus} onClick={() => setAdding(true)}>
                  Add product
                </Button>
              </>
            )}
          </>
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
            <Input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or SKU" aria-label="Search products" className="pl-9" />
          </div>
          <Select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category" className="lg:w-48">
            <option value="">All categories</option>
            {categories?.data.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <Segmented
            label="Stock status"
            value={status}
            onChange={setStatus}
            options={STATUS_OPTIONS.map((o) => ({ ...o, label: `${o.label} ${counts[o.value]}` }))}
            className="overflow-x-auto"
          />
        </div>

        {visible.length === 0 ? (
          <EmptyState
            icon={PackageSearch}
            title={products.length === 0 ? 'No products yet' : 'No products match'}
            description={products.length === 0 ? 'Add your first product to start tracking stock.' : 'Try a different search, category or status.'}
            action={
              products.length === 0 && isAdmin ? (
                <Button icon={Plus} onClick={() => setAdding(true)}>
                  Add product
                </Button>
              ) : null
            }
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Product</Th>
                <Th>Category</Th>
                <Th align="right">In stock</Th>
                <Th>Status</Th>
                <Th align="right">Cost</Th>
                <Th align="right">Price</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {visible.map((p) => (
                <tr key={p.id} className="transition-colors duration-150 hover:bg-slate-50">
                  <Td>
                    <Link to={`/products/${p.id}`} className="font-medium text-slate-900 hover:text-emerald-700 hover:underline">
                      {p.name}
                    </Link>
                    <p className="font-mono text-xs text-slate-500">{p.sku}</p>
                  </Td>
                  <Td className="text-slate-600">{p.category ?? <span className="text-slate-400">Uncategorized</span>}</Td>
                  <Td align="right">
                    <span className={cx('font-semibold', p.status === 'out' ? 'text-red-600' : p.status === 'low' ? 'text-amber-700' : 'text-slate-900')}>
                      {number(p.quantity)}
                    </span>{' '}
                    <span className="text-slate-500">{p.unit}</span>
                    <p className="text-xs text-slate-400">reorder at {p.reorder_level}</p>
                  </Td>
                  <Td>
                    <StatusBadge status={p.status} />
                  </Td>
                  <Td align="right" className="text-slate-600">
                    {money(p.cost_price)}
                  </Td>
                  <Td align="right" className="font-medium">
                    {money(p.selling_price)}
                  </Td>
                  <Td align="right">
                    <Button variant="secondary" size="sm" onClick={() => setAdjusting(p)}>
                      Adjust stock
                    </Button>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      {adding && (
        <ProductFormModal
          open
          onClose={() => setAdding(false)}
          onSaved={(p) => {
            setAdding(false);
            reload();
            navigate(`/products/${p.id}`);
          }}
        />
      )}
      {adjusting && (
        <StockModal
          key={adjusting.id}
          open
          product={adjusting}
          onClose={() => setAdjusting(null)}
          onSaved={reload}
        />
      )}
      {managingCategories && (
        <CategoriesModal
          open
          onClose={() => setManagingCategories(false)}
          onChanged={() => {
            reloadCategories();
            reload();
          }}
        />
      )}
    </>
  );
}
