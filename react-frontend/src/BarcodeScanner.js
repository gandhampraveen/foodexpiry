import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Html5Qrcode } from 'html5-qrcode';

export default function BarcodeScanner({ apiUrl, token, onResult }) {
  const qrRef = useRef(null);
  const html5Ref = useRef(null);
  const [scanning, setScanning] = useState(false);
  const [message, setMessage] = useState(null);

  // Hook exposed to window for scan testing is placed at the bottom after function definitions.

  const stopScanner = useCallback(() => {
    if (html5Ref.current) {
      try {
        const state = typeof html5Ref.current.getState === 'function' ? html5Ref.current.getState() : null;
        if (state && state !== 1) { // 1 is Html5QrcodeScannerState.NOT_STARTED
          html5Ref.current.stop().catch((e) => console.warn('Error stopping scanner:', e));
        }
      } catch (e) {
        console.warn('Error during scanner stop check:', e);
      }
      html5Ref.current = null;
    }
    setScanning(false);
  }, []);

  const beep = useCallback(() => {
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
  }, []);

  const notify = useCallback((title, body) => {
    if (window.Notification && Notification.permission === 'granted') {
      new Notification(title, { body });
    } else if (window.Notification && Notification.permission !== 'denied') {
      Notification.requestPermission().then(p => {
        if (p === 'granted') new Notification(title, { body });
      });
    } else {
      alert(title + '\n' + body);
    }
  }, []);

  const onScanSuccess = useCallback(async (decodedText) => {
    // Delay stopping the scanner to avoid interrupting pending play() promises
    setTimeout(() => {
      stopScanner();
    }, 300);
    console.log('Barcode Scanned:', decodedText);
    setMessage('Scanned barcode: ' + decodedText);
    const theToken = token || localStorage.getItem('token');
    
    try {
      const resp = await fetch(`${apiUrl}/api/food-items/scan`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${theToken}`
        },
        body: JSON.stringify({ barcode: decodedText })
      });

      if (!resp.ok) {
        const err = await resp.json().catch(() => ({ error: 'Scan request failed' }));
        setMessage(err.error || 'Server error');
        alert('❌ Error: ' + (err.error || 'Could not process scanned barcode'));
        return;
      }

      const result = await resp.json();
      
      if (result.added && result.item) {
        const item = result.item;
        const msg = `${item.name} expires on ${item.expiry_date} (${item.daysUntil} day(s) remaining)`;
        setMessage('Added: ' + msg);

        // Check if food is expired or expiring within 2 days
        if (item.daysUntil <= 2) {
          beep();
          alert(`⚠️ EXPIRY WARNING ⚠️\n"${item.name}" is expiring in ${item.daysUntil} day(s)!\nExpiry Date: ${item.expiry_date}`);
        } else {
          alert(`✅ Added Successfully:\n"${item.name}"\nExpires in ${item.daysUntil} days (Date: ${item.expiry_date})`);
        }

        if (typeof onResult === 'function') {
          onResult({ added: true, item });
        }
      } else {
        // Unknown barcode
        setMessage(`Unknown barcode: ${decodedText}`);
        alert(`❓ Unknown Barcode Detected: ${decodedText}\nPlease enter the food name and expiry date manually.`);
        if (typeof onResult === 'function') {
          onResult({ added: false, barcode: decodedText });
        }
      }
    } catch (e) {
      console.error('Scan handling error:', e);
      setMessage('Failed to process scan');
      alert('❌ Scan error: ' + e.message);
    }
  }, [apiUrl, token, onResult, stopScanner, beep]);

  const startScanner = useCallback(() => {
    if (scanning) return;
    setMessage(null);

    // Stop any existing scanner instance first
    stopScanner();

    const elemId = 'qr-reader';
    const config = { fps: 10, qrbox: { width: 250, height: 120 } };

    // Instantiate and immediately call start synchronously to avoid async race conditions
    html5Ref.current = new Html5Qrcode(elemId);
    
    html5Ref.current.start(
      { facingMode: 'environment' },
      config,
      (decoded) => onScanSuccess(decoded),
      (err) => {
        /* ignore scan failures */
      }
    ).then(() => setScanning(true)).catch((err) => {
      console.warn('Scanner start failed:', err);
      let errorMsg = 'Camera start failed. Make sure camera is not used by another app.';
      if (err) {
        if (err.name === 'NotAllowedError' || err.message?.includes('Permission') || (err.includes && err.includes('Permission'))) {
          errorMsg = 'Camera permission denied. Please allow camera access and reload the page.';
        } else if (err.name === 'NotFoundError' || err.message?.includes('Requested device not found')) {
          errorMsg = 'No camera device found. Please use a device with a camera.';
        } else {
          errorMsg = 'Camera start failed: ' + err;
        }
      }
      setMessage(errorMsg);
      stopScanner();
    });
  }, [scanning, stopScanner, onScanSuccess]);

  const handleFileScan = useCallback(async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setMessage('Scanning image file...');
    let localHtml5 = html5Ref.current;
    if (!localHtml5) {
      localHtml5 = new Html5Qrcode('qr-reader');
    }
    
    try {
      const decodedText = await localHtml5.scanFile(file, true);
      onScanSuccess(decodedText);
    } catch (err) {
      console.warn('File scan failed:', err);
      setMessage('Could not find a valid barcode in this image. Please try another image.');
      alert('❌ Could not find a valid barcode in this image.');
    }
  }, [onScanSuccess]);

  useEffect(() => {
    window.mockScan = onScanSuccess;
    return () => {
      stopScanner();
      delete window.mockScan;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onScanSuccess]);

  return (
    <div style={{textAlign:'center', marginTop:12}}>
      <div style={{display:'flex', justifyContent:'center', gap:'12px', flexWrap:'wrap'}}>
        {!scanning ? (
          <button onClick={startScanner} style={{padding:'8px 12px', borderRadius:6, background:'#007bff', color:'#fff', border:'none', cursor:'pointer', fontWeight:'600'}}>📷 Open Camera Scanner</button>
        ) : (
          <button onClick={stopScanner} style={{padding:'8px 12px', borderRadius:6, background:'#dc3545', color:'#fff', border:'none', cursor:'pointer', fontWeight:'600'}}>⏹️ Stop Camera Scanner</button>
        )}
        
        <div style={{padding:'8px 12px', borderRadius:6, background:'#6c757d', color:'#fff', position:'relative', overflow:'hidden', cursor:'pointer', display:'inline-block', fontWeight:'600'}}>
          <span>📁 Scan Barcode Image File</span>
          <input 
            type="file" 
            accept="image/*" 
            onChange={handleFileScan} 
            style={{position:'absolute', left:0, top:0, opacity:0, cursor:'pointer', width:'100%', height:'100%'}} 
          />
        </div>
      </div>
      <div id="qr-reader" ref={qrRef} style={{width: '100%', maxWidth: 480, margin:'12px auto'}} />
      {message && <div style={{marginTop:8, color:'#222', fontWeight:'500'}}>{message}</div>}
    </div>
  );
}
