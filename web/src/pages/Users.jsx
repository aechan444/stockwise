import { useState } from 'react';
import { ShieldCheck, Trash2, User, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import Modal, { ConfirmDialog } from '../components/Modal';
import { Badge, Button, Card, ErrorState, Field, Input, PageHeader, PageLoader, Segmented, Table, Td, Th } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { dateTime, number } from '../lib/format';
import { useFetch } from '../lib/useFetch';

const ROLES = [
  { value: 'staff', label: 'Staff', icon: User },
  { value: 'admin', label: 'Admin', icon: ShieldCheck },
];

function AddUserModal({ onClose, onSaved }) {
  const [form, setForm] = useState({ name: '', username: '', password: '', role: 'staff' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const res = await api('/users', { method: 'POST', body: form });
      toast.success(`${res.data.name} can now sign in as "${res.data.username}".`);
      onSaved();
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Add user"
      description="Staff can sell, scan and restock. Admins can also manage products and users."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="user-form" loading={saving}>
            Add user
          </Button>
        </>
      }
    >
      <form id="user-form" onSubmit={submit} className="space-y-4">
        {error && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
            {error}
          </p>
        )}
        <Field label="Full name" htmlFor="u-name">
          <Input id="u-name" value={form.name} onChange={set('name')} maxLength={80} required autoFocus />
        </Field>
        <Field label="Username" htmlFor="u-username" hint="Letters, numbers, dots, dashes or underscores.">
          <Input id="u-username" value={form.username} onChange={set('username')} maxLength={40} autoComplete="off" required />
        </Field>
        <Field label="Password" htmlFor="u-password" hint="At least 8 characters.">
          <Input id="u-password" type="password" value={form.password} onChange={set('password')} minLength={8} autoComplete="new-password" required />
        </Field>
        <div className="space-y-1.5">
          <p className="text-sm font-medium text-slate-700">Role</p>
          <Segmented label="Role" options={ROLES} value={form.role} onChange={(role) => setForm((f) => ({ ...f, role }))} />
        </div>
      </form>
    </Modal>
  );
}

export default function UsersPage() {
  const { user: me } = useAuth();
  const { data, error, loading, reload } = useFetch('/users');
  const [adding, setAdding] = useState(false);
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const remove = async () => {
    setDeleting(true);
    try {
      await api(`/users/${toDelete.id}`, { method: 'DELETE' });
      toast.success(`${toDelete.name} was removed.`);
      setToDelete(null);
      reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeleting(false);
    }
  };

  if (loading && !data) return <PageLoader />;
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;

  return (
    <>
      <PageHeader
        title="Users"
        description="People who can sign in to StockWise."
        actions={
          <Button icon={UserPlus} onClick={() => setAdding(true)}>
            Add user
          </Button>
        }
      />
      <Card>
        <Table>
          <thead>
            <tr>
              <Th>Name</Th>
              <Th>Username</Th>
              <Th>Role</Th>
              <Th align="right">Sales recorded</Th>
              <Th>Added</Th>
              <Th>
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {data.data.map((u) => (
              <tr key={u.id}>
                <Td>
                  <div className="flex items-center gap-3">
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-slate-100 text-sm font-semibold text-slate-600" aria-hidden>
                      {u.name.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="font-medium">
                      {u.name} {u.id === me.id && <span className="font-normal text-slate-500">(you)</span>}
                    </span>
                  </div>
                </Td>
                <Td className="font-mono text-sm text-slate-600">{u.username}</Td>
                <Td>{u.role === 'admin' ? <Badge tone="violet">Admin</Badge> : <Badge>Staff</Badge>}</Td>
                <Td align="right">{number(u.sales_count)}</Td>
                <Td className="whitespace-nowrap text-slate-600">{dateTime(u.created_at)}</Td>
                <Td align="right">
                  {u.id !== me.id && (
                    <Button variant="ghost" size="icon" onClick={() => setToDelete(u)} aria-label={`Remove ${u.name}`}>
                      <Trash2 className="size-4" aria-hidden />
                    </Button>
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>

      {adding && (
        <AddUserModal
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            reload();
          }}
        />
      )}
      <ConfirmDialog
        open={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        onConfirm={remove}
        loading={deleting}
        confirmLabel="Remove"
        title={`Remove ${toDelete?.name}?`}
        message="They won't be able to sign in any more. Sales they recorded are kept."
      />
    </>
  );
}
