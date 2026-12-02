import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CameraOff } from 'lucide-react';

/** Browser QR scanner. Calls onScan(text) once per successful read, then stops the camera. */
export default function QrScanner({ onScan, disabled }) {
  const scannerRef = useRef(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');

  const stop = async () => {
    const s = scannerRef.current;
    scannerRef.current = null;
    setRunning(false);
    if (s) { try { await s.stop(); s.clear(); } catch { /* already stopped */ } }
  };

  const start = async () => {
    setError('');
    setRunning(true);
    await new Promise((r) => setTimeout(r, 50)); // let the container render
    try {
      const s = new Html5Qrcode('qr-reader');
      scannerRef.current = s;
      await s.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 240, height: 240 } }, (text) => { stop(); onScan(text); }, () => {});
    } catch (e) {
      setRunning(false);
      scannerRef.current = null;
      const denied = /permission|denied|NotAllowed/i.test(String(e));
      setError(denied ? 'Camera permission was denied. Allow camera access in your browser settings, or type the token below.' : 'Could not start the camera. Use the manual token field below.');
    }
  };

  useEffect(() => () => { stop(); }, []); // eslint-disable-line

  return (
    <div>
      {!running ? (
        <button className="btn-primary w-full py-4 text-base" onClick={start} disabled={disabled}><Camera className="h-5 w-5" />Start QR scanner</button>
      ) : (
        <div>
          <div id="qr-reader" className="overflow-hidden rounded-xl bg-black" />
          <button className="btn-ghost mt-3 w-full" onClick={stop}><CameraOff className="h-4 w-4" />Stop camera</button>
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  );
}
