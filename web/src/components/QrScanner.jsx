import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats as F } from 'html5-qrcode';
import { Camera, CameraOff, Keyboard, ScanLine } from 'lucide-react';
import { Button, Input, Select, cx } from './ui';

const FORMATS = [F.QR_CODE, F.CODE_128, F.CODE_39, F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E];
const CAMERA_KEY = 'stockwise_camera';

function cameraError(err) {
  const text = String(err?.name ?? '') + ' ' + String(err?.message ?? err ?? '');
  if (!window.isSecureContext) return 'The camera only works on https:// or localhost. Type the product code below instead.';
  if (/NotAllowed|Permission/i.test(text)) return "Camera access was blocked. Allow the camera in your browser's site settings, or type the code below.";
  if (/NotFound|Requested device not found|no camera/i.test(text)) return 'No camera was found on this device. Type the product code below instead.';
  if (/NotReadable|Could not start video/i.test(text)) return 'The camera is being used by another app. Close it and try again.';
  return "Couldn't start the camera. Type the product code below instead.";
}

/**
 * Camera QR/barcode scanner with a typed-code fallback.
 * Calls onScan(code) once per code (the same code is ignored for 2.5 seconds). Set `paused` while handling a result.
 */
export default function QrScanner({ onScan, paused = false, autoStart = true, compact = false }) {
  const regionId = 'scanner-' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const scannerRef = useRef(null);
  const onScanRef = useRef(onScan);
  const lastRef = useRef({ code: '', at: 0 });
  const [status, setStatus] = useState('idle'); // idle | starting | running | error
  const [error, setError] = useState('');
  const [cameras, setCameras] = useState([]);
  const [cameraId, setCameraId] = useState(() => localStorage.getItem(CAMERA_KEY) ?? '');
  const [manual, setManual] = useState('');

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  const stop = useCallback(async () => {
    const scanner = scannerRef.current;
    try {
      if (scanner?.isScanning) await scanner.stop();
    } catch {
      // already stopped
    }
    setStatus('idle');
  }, []);

  const start = useCallback(
    async (deviceId = cameraId) => {
      setStatus('starting');
      setError('');
      try {
        if (!scannerRef.current) {
          scannerRef.current = new Html5Qrcode(regionId, { formatsToSupport: FORMATS, verbose: false });
        }
        const scanner = scannerRef.current;
        if (scanner.isScanning) await scanner.stop();
        await scanner.start(
          deviceId ? { deviceId: { exact: deviceId } } : { facingMode: 'environment' },
          {
            fps: 10,
            qrbox: (w, h) => {
              const size = Math.max(140, Math.floor(Math.min(w, h) * 0.65));
              return { width: size, height: size };
            },
          },
          (text) => {
            const code = text.trim();
            const now = Date.now();
            if (code === lastRef.current.code && now - lastRef.current.at < 2500) return;
            lastRef.current = { code, at: now };
            navigator.vibrate?.(60);
            onScanRef.current(code);
          },
          () => {},
        );
        setStatus('running');
        Html5Qrcode.getCameras()
          .then(setCameras)
          .catch(() => {});
      } catch (err) {
        setStatus('error');
        setError(cameraError(err));
      }
    },
    [cameraId, regionId],
  );

  // Start on mount (if asked) and always release the camera on unmount
  useEffect(() => {
    if (autoStart) start();
    return () => {
      const scanner = scannerRef.current;
      if (scanner?.isScanning) scanner.stop().catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pause decoding while the parent shows a result
  useEffect(() => {
    const scanner = scannerRef.current;
    if (!scanner || status !== 'running') return;
    try {
      if (paused) scanner.pause(true);
      else scanner.resume();
    } catch {
      // pause/resume throw if already in that state
    }
  }, [paused, status]);

  const switchCamera = (id) => {
    setCameraId(id);
    localStorage.setItem(CAMERA_KEY, id);
    start(id);
  };

  const submitManual = (e) => {
    e.preventDefault();
    const code = manual.trim();
    if (!code) return;
    setManual('');
    onScanRef.current(code);
  };

  return (
    <div className="space-y-4">
      <div
        className={cx(
          'relative overflow-hidden rounded-xl bg-slate-900',
          compact ? 'aspect-[4/3]' : 'aspect-[4/3] sm:aspect-video',
        )}
      >
        <div id={regionId} className="scanner-view absolute inset-0" />

        {status !== 'running' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-slate-300">
            {status === 'starting' ? (
              <>
                <Camera className="size-8 animate-pulse" aria-hidden />
                <p className="text-sm">Starting camera…</p>
              </>
            ) : status === 'error' ? (
              <>
                <CameraOff className="size-8 text-slate-400" aria-hidden />
                <p className="max-w-sm text-sm" role="alert">
                  {error}
                </p>
                <Button variant="secondary" size="sm" onClick={() => start()}>
                  Try again
                </Button>
              </>
            ) : (
              <>
                <ScanLine className="size-8 text-slate-400" aria-hidden />
                <p className="text-sm">Camera is off</p>
                <Button size="sm" icon={Camera} onClick={() => start()}>
                  Start camera
                </Button>
              </>
            )}
          </div>
        )}

        {status === 'running' && paused && (
          <div className="absolute inset-0 grid place-items-center bg-slate-900/60 text-sm font-medium text-white">Scanning paused</div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {status === 'running' && (
          <Button variant="secondary" size="sm" icon={CameraOff} onClick={stop}>
            Stop camera
          </Button>
        )}
        {cameras.length > 1 && (
          <Select aria-label="Camera" className="h-9 w-auto max-w-[16rem]" value={cameraId} onChange={(e) => switchCamera(e.target.value)}>
            <option value="">Back camera (default)</option>
            {cameras.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label || 'Camera'}
              </option>
            ))}
          </Select>
        )}
      </div>

      <form onSubmit={submitManual} className="flex gap-2">
        <div className="relative flex-1">
          <Keyboard className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <Input
            value={manual}
            onChange={(e) => setManual(e.target.value)}
            placeholder="Or type a product code, e.g. CAN-001"
            aria-label="Product code"
            className="pl-9 font-mono uppercase placeholder:font-sans placeholder:normal-case"
            autoComplete="off"
          />
        </div>
        <Button type="submit" variant="dark">
          Look up
        </Button>
      </form>
    </div>
  );
}
