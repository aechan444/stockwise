import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { money } from '../lib/format';

/** Returns a PNG data URL of a QR code for `value`. */
export function useQrDataUrl(value, size = 320) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(value, { width: size, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#0f172a', light: '#ffffff' } })
      .then((u) => !cancelled && setUrl(u))
      .catch(() => !cancelled && setUrl(''));
    return () => {
      cancelled = true;
    };
  }, [value, size]);
  return url;
}

export function QrImage({ value, size = 160, className }) {
  const url = useQrDataUrl(value, size * 2);
  return url ? (
    <img src={url} width={size} height={size} alt={`QR code for ${value}`} className={className} />
  ) : (
    <div style={{ width: size, height: size }} className="animate-pulse rounded bg-slate-100" aria-hidden />
  );
}

/** A printable shelf label: QR code, product name, SKU and price. */
export function ProductLabel({ product, qrUrl }) {
  return (
    <div
      className="flex items-center gap-3 rounded-lg border border-slate-300 bg-white p-3"
      style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
    >
      {qrUrl ? (
        <img src={qrUrl} width={88} height={88} alt="" className="shrink-0" />
      ) : (
        <QrImage value={product.sku} size={88} className="shrink-0" />
      )}
      <div className="min-w-0">
        <p className="text-sm font-semibold leading-tight text-slate-900">{product.name}</p>
        <p className="mt-1 font-mono text-xs text-slate-600">{product.sku}</p>
        <p className="tabular mt-1.5 text-base font-bold text-slate-900">{money(product.selling_price)}</p>
      </div>
    </div>
  );
}
