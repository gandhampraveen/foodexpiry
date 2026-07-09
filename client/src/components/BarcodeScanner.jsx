import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { FiCamera, FiSlash, FiUpload, FiRefreshCw } from 'react-icons/fi';

export default function BarcodeScanner({ onScanComplete }) {
  const [scanning, setScanning] = useState(false);
  const [cameras, setCameras] = useState([]);
  const [selectedCameraId, setSelectedCameraId] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [fileScanLoading, setFileScanLoading] = useState(false);

  const qrRef = useRef(null);
  const html5QrCodeRef = useRef(null);
  const scanLockRef = useRef(false); // Ref lock to prevent double execution on rapid scans

  // Clean up scanner on unmount
  useEffect(() => {
    return () => {
      stopScanner();
    };
  }, []);

  // Web Audio API Beep (similar to PhonePe success tone)
  const playSuccessSound = () => {
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      const ctx = new AudioContext();
      
      // PhonePe scan tone consists of two short fast high-pitch beeps
      const playBeep = (freq, duration, delay) => {
        setTimeout(() => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, ctx.currentTime);
          gain.gain.setValueAtTime(0.06, ctx.currentTime);
          
          osc.connect(gain);
          gain.connect(ctx.destination);
          
          osc.start();
          gain.gain.exponentialRampToValueAtTime(0.00001, ctx.currentTime + duration);
          setTimeout(() => {
            try {
              osc.stop();
              osc.disconnect();
              gain.disconnect();
            } catch (e) {}
          }, duration * 1000 + 100);
        }, delay);
      };

      // Play double-beep success chime
      playBeep(880, 0.12, 0);
      playBeep(1174, 0.16, 120);
    } catch (e) {
      console.warn('Audio Context beep failed:', e.message);
    }
  };

  const stopScanner = async () => {
    if (html5QrCodeRef.current) {
      try {
        if (html5QrCodeRef.current.isScanning) {
          await html5QrCodeRef.current.stop();
        }
      } catch (err) {
        console.warn('Error stopping scanner:', err);
      }
      html5QrCodeRef.current = null;
    }
    setScanning(false);
    scanLockRef.current = false;
  };

  const handleScanSuccess = async (decodedText) => {
    if (scanLockRef.current) return;
    scanLockRef.current = true; // Lock scanning to avoid duplicate calls

    playSuccessSound();
    await stopScanner();

    if (onScanComplete) {
      onScanComplete(decodedText);
    }
  };

  const startScanner = async (cameraId) => {
    setErrorMsg('');
    try {
      // If scanner is already initialized, stop it first
      await stopScanner();

      const elementId = 'scanner-video-container';
      const html5QrCode = new Html5Qrcode(elementId, {
        formatsToSupport: [
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8,
          Html5QrcodeSupportedFormats.UPC_A,
          Html5QrcodeSupportedFormats.UPC_E,
          Html5QrcodeSupportedFormats.CODE_128,
          Html5QrcodeSupportedFormats.CODE_39,
          Html5QrcodeSupportedFormats.ITF,
          Html5QrcodeSupportedFormats.QR_CODE
        ],
        verbose: false
      });
      
      html5QrCodeRef.current = html5QrCode;
      setScanning(true);

      const config = {
        fps: 25,
        qrbox: (width, height) => {
          // Responsive box wider than tall tailored for barcodes
          const w = Math.min(width * 0.85, 340);
          const h = Math.min(height * 0.35, 130);
          return { width: w, height: h };
        },
        aspectRatio: 1.777778, // 16:9 widescreen
        disableFlip: true,
        useBarCodeDetectorIfSupported: true,
        experimentalFeatures: {
          useBarCodeDetectorIfSupported: true
        }
      };

      const targetDevice = cameraId ? { deviceId: { exact: cameraId } } : { facingMode: 'environment' };

      await html5QrCode.start(
        targetDevice,
        config,
        (decodedText) => handleScanSuccess(decodedText),
        (errorMessage) => {
          // Silent failure during continuous scan loop
        }
      );
    } catch (err) {
      console.error('Camera start failed:', err);
      let msg = 'Failed to open camera. Please check permissions.';
      if (err?.name === 'NotAllowedError' || err?.message?.includes('Permission')) {
        msg = 'Camera permission denied. Please grant access and try again.';
      } else if (err?.name === 'NotFoundError') {
        msg = 'No camera device found.';
      }
      setErrorMsg(msg);
      setScanning(false);
    }
  };

  const toggleScan = async () => {
    if (scanning) {
      await stopScanner();
    } else {
      setErrorMsg('');
      try {
        const devices = await Html5Qrcode.getCameras();
        if (devices && devices.length > 0) {
          setCameras(devices);
          const backCam = devices.find(d => d.label.toLowerCase().includes('back') || d.label.toLowerCase().includes('environment'));
          const defaultCamId = backCam ? backCam.id : devices[0].id;
          setSelectedCameraId(defaultCamId);
          await startScanner(defaultCamId);
        } else {
          // If browser doesn't enumerate cameras, try facingMode directly
          await startScanner('');
        }
      } catch (err) {
        console.warn('Could not list cameras, attempting direct environment launch:', err);
        // Fallback to start scanner using direct environment facingMode
        await startScanner('');
      }
    }
  };

  const handleCameraChange = async (e) => {
    const newId = e.target.value;
    setSelectedCameraId(newId);
    if (scanning) {
      await startScanner(newId);
    }
  };

  // Scan from uploaded file
  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setErrorMsg('');
    setFileScanLoading(true);

    let localScanner = html5QrCodeRef.current;
    const tempElementId = 'scanner-video-container';
    
    if (!localScanner) {
      localScanner = new Html5Qrcode(tempElementId);
    }

    try {
      const decodedText = await localScanner.scanFile(file, true);
      setFileScanLoading(false);
      handleScanSuccess(decodedText);
    } catch (err) {
      console.warn('File barcode scan error:', err);
      setFileScanLoading(false);
      setErrorMsg('No valid barcode found in image. Please try a clearer picture.');
    }
  };

  return (
    <div className="bg-slate-50 dark:bg-slate-800/40 rounded-2xl p-6 border border-slate-200/50 dark:border-slate-700/50 shadow-inner">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-4">
        <div>
          <h4 className="font-bold text-slate-800 dark:text-slate-100 flex items-center">
            <span className="mr-2">📷</span> Barcode Camera Scanner
          </h4>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Point camera at the barcode or upload a picture containing a barcode
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {cameras.length > 1 && scanning && (
            <select
              value={selectedCameraId}
              onChange={handleCameraChange}
              className="text-xs bg-white dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded-lg px-2 py-1.5 text-slate-700 dark:text-slate-200 focus:outline-none"
            >
              {cameras.map((device) => (
                <option key={device.id} value={device.id}>
                  {device.label || `Camera ${cameras.indexOf(device) + 1}`}
                </option>
              ))}
            </select>
          )}

          <button
            onClick={toggleScan}
            className={`flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-xl transition-all shadow-sm ${
              scanning
                ? 'bg-rose-500 hover:bg-rose-600 text-white'
                : 'bg-indigo-600 hover:bg-indigo-700 text-white'
            }`}
          >
            {scanning ? (
              <>
                <FiSlash className="h-4 w-4" /> Stop Scanner
              </>
            ) : (
              <>
                <FiCamera className="h-4 w-4" /> Open Camera
              </>
            )}
          </button>

          <label className="flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 cursor-pointer transition-all shadow-sm">
            <FiUpload className="h-4 w-4" />
            <span>Upload Image</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFileUpload}
              disabled={fileScanLoading}
            />
          </label>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 mb-4 bg-rose-100 dark:bg-rose-900/30 text-rose-700 dark:text-rose-400 rounded-xl text-xs font-semibold">
          {errorMsg}
        </div>
      )}

      {fileScanLoading && (
        <div className="flex items-center justify-center p-6 text-indigo-600 dark:text-indigo-400 gap-2">
          <FiRefreshCw className="animate-spin h-5 w-5" />
          <span className="text-sm font-semibold">Decoding image file...</span>
        </div>
      )}

      {/* Video stream container */}
      <div 
        id="scanner-video-container" 
        ref={qrRef}
        className={`w-full max-w-lg mx-auto rounded-xl overflow-hidden shadow-md bg-black relative border-2 transition-all ${
          scanning 
            ? 'border-indigo-500 h-[280px] sm:h-[340px] opacity-100' 
            : 'border-transparent h-0 opacity-0 pointer-events-none'
        }`}
      >
        {/* Red laser line scan animation overlay */}
        {scanning && (
          <div className="absolute left-0 right-0 h-1 bg-red-600/80 shadow-md shadow-red-500/80 animate-scan z-10 pointer-events-none" />
        )}
      </div>
    </div>
  );
}
