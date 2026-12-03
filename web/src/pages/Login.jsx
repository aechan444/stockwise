import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { Bell, ChartColumn, Eye, EyeOff, Package, ScanLine, ShieldCheck, User } from 'lucide-react';
import { Logo } from '../components/Layout';
import { Button, Field, Input } from '../components/ui';
import { useAuth } from '../context/AuthContext';

const FEATURES = [
  { icon: Package, title: 'Live inventory', text: 'Every product, stock level and change in one place.' },
  { icon: Bell, title: 'Low-stock alerts', text: 'Know what to reorder before the shelf is empty.' },
  { icon: ScanLine, title: 'QR scanning', text: 'Look up, sell and restock with your phone camera.' },
  { icon: ChartColumn, title: 'Sales reports', text: 'Revenue, profit and best sellers for any date range.' },
];

const DEMO = [
  { label: 'Admin', icon: ShieldCheck, username: 'admin', password: 'admin123' },
  { label: 'Staff', icon: User, username: 'staff', password: 'staff123' },
];

export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (user) return <Navigate to={location.state?.from ?? '/'} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(username.trim(), password);
      navigate(location.state?.from ?? '/', { replace: true });
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <section className="relative hidden overflow-hidden bg-slate-900 p-12 text-white lg:flex lg:flex-col">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage: 'linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)',
            backgroundSize: '44px 44px',
          }}
          aria-hidden
        />
        <Logo light className="relative" />
        <div className="relative my-auto max-w-md">
          <h1 className="text-4xl font-semibold leading-tight tracking-tight">Know what's on your shelves before it runs out.</h1>
          <p className="mt-4 text-lg text-slate-400">StockWise tracks inventory, flags low stock and turns every sale into a report.</p>
          <ul className="mt-10 space-y-6">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-emerald-500/15 text-emerald-400">
                  <Icon className="size-5" aria-hidden />
                </span>
                <div>
                  <p className="font-medium">{title}</p>
                  <p className="text-sm text-slate-400">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm text-slate-500">StockWise · Smart Inventory System</p>
      </section>

      <section className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <Logo className="mb-10 lg:hidden" />
          <h2 className="text-2xl font-semibold tracking-tight">Sign in</h2>
          <p className="mt-1 text-sm text-slate-500">Welcome back. Enter your account details.</p>

          <form onSubmit={submit} className="mt-8 space-y-5">
            {error && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
                {error}
              </p>
            )}
            <Field label="Username" htmlFor="username">
              <Input id="username" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoFocus required />
            </Field>
            <Field label="Password" htmlFor="password">
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  className="pr-11"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute inset-y-0 right-0 grid w-10 cursor-pointer place-items-center text-slate-400 hover:text-slate-600"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
                </button>
              </div>
            </Field>
            <Button type="submit" size="lg" className="w-full" loading={loading}>
              Sign in
            </Button>
          </form>

          <div className="mt-8 rounded-xl border border-dashed border-slate-300 p-4">
            <p className="text-sm font-medium text-slate-700">Demo accounts</p>
            <p className="mt-0.5 text-xs text-slate-500">Fill in the form with a demo login.</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {DEMO.map((d) => (
                <Button
                  key={d.label}
                  variant="secondary"
                  size="sm"
                  icon={d.icon}
                  onClick={() => {
                    setUsername(d.username);
                    setPassword(d.password);
                    setError('');
                  }}
                >
                  {d.label}
                </Button>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
