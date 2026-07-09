import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';

export default function BarcodeScanner({ apiUrl, token, onResult }) {
  const qrRef = useRef(null);
  const html5Ref = useRef(null);
  const [scanning, setScanning] = useState(false);
  const [message, setMessage] = useState(null);

  useEffect(() => {
    return () => {
      stopScanner();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startScanner = async () => {
    if (scanning) return;
    setMessage(null);
    const elemId = 'qr-reader';
    const config = { fps: 10, qrbox: { width: 250, height: 120 } };

    html5Ref.current = new Html5Qrcode(elemId);
    try {
      const cameras = await Html5Qrcode.getCameras();
      if (!cameras || cameras.length === 0) {
        setMessage('No camera found. Please use a device with a camera.');
        return;
      }
    } catch (err) {
      console.warn('Camera access not available', err);
      setMessage('Camera permission blocked. Please allow camera access in your browser settings.');
      return;
    }

    html5Ref.current.start(
      { facingMode: 'environment' },
      config,
      (decoded) => onScanSuccess(decoded),
      (err) => {
        /* ignore scan failures */
      }
    ).then(() => setScanning(true)).catch((err) => {
      const message = err && err.name === 'NotAllowedError'
        ? 'Camera permission denied. Allow camera access and refresh the page.'
        : 'Camera start failed: ' + err;
      setMessage(message);
    });
  };

  const stopScanner = () => {
    if (html5Ref.current && html5Ref.current.getState && html5Ref.current.getState() !== Html5Qrcode.SCAN_STATUS_NOT_STARTED) {
      html5Ref.current.stop().catch(()=>{});
    }
    html5Ref.current = null;
    setScanning(false);
  };

  const beep = () => {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = 880;
      o.connect(g);
      g.connect(ctx.destination);
      o.start();
      g.gain.exponentialRampToValueAtTime(0.00001, ctx.currentTime + 0.5);
      setTimeout(()=>{ try{o.stop(); ctx.close();}catch(e){} }, 600);
    } catch(e){ console.warn('Beep failed', e); }
  };

  const notify = (title, body) => {
    if (window.Notification && Notification.permission === 'granted') {
      new Notification(title, { body });
    } else if (window.Notification && Notification.permission !== 'denied') {
      Notification.requestPermission().then(p => {
        if (p === 'granted') new Notification(title, { body });
      });
    } else {
      alert(title + '\n' + body);
    }
  };

  const onScanSuccess = async (decodedText) => {
    stopScanner();
    alert('Scanned: ' + decodedText);
    console.log('Barcode:', decodedText);
    setMessage('Scanned: ' + decodedText);
    const theToken = token || localStorage.getItem('token');
    try {
      const resp = await fetch(`${apiUrl}/api/food-items/barcode/${encodeURIComponent(decodedText)}`, {
        headers: { 'Authorization': `Bearer ${theToken}` }
      });

      if (!resp.ok) {
        const err = await resp.json().catch(() => ({ error: 'Not found' }));
        setMessage(err.error || 'Item not found');
        notify('Barcode scan', 'Item not found: ' + decodedText);
        return;
      }

      const item = await resp.json();
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const expiry = new Date(item.expiry_date);
      expiry.setHours(0, 0, 0, 0);
      const daysUntil = Math.ceil((expiry - today) / (1000 * 60 * 60 * 24));
      const msg = `${item.name} expires on ${item.expiry_date} (${daysUntil} day(s))`;
      setMessage(msg);
      const notifyTitle = daysUntil <= 2 ? 'Expiry Alert' : 'Scan Result';
      const body = daysUntil <= 2
        ? `${item.name} expires in ${daysUntil} day(s)`
        : msg;

      if (daysUntil <= 2) {
        beep();
      }
      notify(notifyTitle, body);
      if (typeof onResult === 'function') {
        onResult({ ...item, daysUntil });
      }
    } catch (e) {
      setMessage('Fetch failed');
      notify('Scan Error', e.message || 'Request failed');
    }
  };

  return (
    <div style={{textAlign:'center', marginTop:12}}>
      <div>
        {!scanning ? (
          <button onClick={startScanner} style={{padding:'8px 12px', borderRadius:6, background:'#007bff', color:'#fff', border:'none'}}>Open Scanner</button>
        ) : (
          <button onClick={stopScanner} style={{padding:'8px 12px', borderRadius:6, background:'#dc3545', color:'#fff', border:'none'}}>Stop Scanner</button>
        )}
      </div>
      <div id="qr-reader" ref={qrRef} style={{width: '100%', maxWidth: 480, margin:'12px auto'}} />
      {message && <div style={{marginTop:8, color:'#222'}}>{message}</div>}
    </div>
  );
}
