import React, { useEffect, useRef, useState } from 'react';
import { Camera, ScanBarcode, X } from 'lucide-react';
import type { BookProduct } from '@bookpulse/core';

interface BarcodeScannerModalProps {
  open: boolean;
  onClose: () => void;
  catalog: BookProduct[];
  onDetected: (code: string) => void;
}

export const BarcodeScannerModal: React.FC<BarcodeScannerModalProps> = ({
  open,
  onClose,
  catalog,
  onDetected,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);

  useEffect(() => {
    if (!open) {
      setCameraActive(false);
      setCameraError(null);
      return;
    }

    let stream: MediaStream | null = null;
    let rafId = 0;
    let cancelled = false;

    const startCamera = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Camera API unavailable in this browser context. Use quick presets or manual entry below.');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          setCameraActive(true);
        }

        const BarcodeDet = (window as unknown as {
          BarcodeDetector?: new (opts: { formats: string[] }) => {
            detect: (el: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
          };
        }).BarcodeDetector;

        if (BarcodeDet && videoRef.current) {
          const detector = new BarcodeDet({ formats: ['ean_13', 'ean_8', 'upc_a', 'code_128'] });
          const scanLoop = async () => {
            if (cancelled || !videoRef.current) return;
            try {
              const hits = await detector.detect(videoRef.current);
              if (hits.length > 0 && hits[0].rawValue) {
                onDetected(hits[0].rawValue);
                onClose();
                return;
              }
            } catch {
              // Frame decode skip
            }
            rafId = requestAnimationFrame(scanLoop);
          };
          rafId = requestAnimationFrame(scanLoop);
        }
      } catch {
        setCameraError('Camera permission denied or no camera attached. Pick a book barcode below to simulate scan.');
      }
    };

    startCamera();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, [open, onClose, onDetected]);

  if (!open) return null;

  const samplePresets = [
    { label: 'Strong Buy (DDIA)', book: catalog[0] },
    { label: 'High Value Med (Harrison)', book: catalog.find((b) => b.asin === '1260454215') ?? catalog[1] },
    { label: 'Restricted (Robbins)', book: catalog.find((b) => b.asin === '0323555128') ?? catalog[2] },
    { label: 'Reject Dead Rank', book: catalog.find((b) => b.asin === '0874775175') ?? catalog[3] },
  ].filter((x) => Boolean(x.book));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Barcode / ISBN / ASIN Scanner"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 dark:bg-black/75 backdrop-blur-xs p-4"
    >
      <div className="bg-white dark:bg-[#161923] rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 dark:border-[#2A3044] overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 dark:border-[#232838]">
          <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
            <Camera className="h-5 w-5 text-brand-600 dark:text-indigo-400" />
            Barcode / ISBN / ASIN Scanner
          </div>
          <button
            aria-label="Close scanner"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-[#1C202E]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="relative rounded-xl bg-slate-950 aspect-video overflow-hidden flex items-center justify-center">
            <video ref={videoRef} className="w-full h-full object-cover" muted playsInline />
            {!cameraActive && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-4 text-slate-300">
                <ScanBarcode className="h-10 w-10 mb-2 text-brand-400" />
                <p className="text-xs max-w-xs">{cameraError || 'Initializing camera barcode detector...'}</p>
              </div>
            )}
            <div className="absolute inset-x-10 top-1/2 -translate-y-1/2 h-0.5 bg-emerald-400/80 shadow-[0_0_8px_#34d399]" />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!manualCode.trim()) return;
              onDetected(manualCode.trim());
              setManualCode('');
              onClose();
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Enter or paste ISBN-13, ISBN-10, ASIN..."
              className="flex-1 bp-input px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-brand-600 dark:bg-indigo-500 text-white text-sm font-semibold hover:bg-brand-700 dark:hover:bg-indigo-400"
            >
              Scan
            </button>
          </form>

          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-2">
              Quick Demo Barcode Presets
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {samplePresets.map(({ label, book }) => (
                <button
                  key={book.asin}
                  onClick={() => {
                    onDetected(book.isbn13);
                    onClose();
                  }}
                  className="text-left rounded-xl border border-slate-200 dark:border-[#262C3F] dark:bg-[#11141D] p-2.5 hover:border-brand-500 dark:hover:border-indigo-400 hover:bg-brand-50/40 dark:hover:bg-indigo-500/10 transition-colors"
                >
                  <div className="text-xs font-semibold text-brand-700 dark:text-indigo-300">{label}</div>
                  <div className="text-xs text-slate-700 dark:text-slate-200 truncate">{book.title}</div>
                  <div className="text-[11px] font-mono text-slate-400 dark:text-slate-500">{book.isbn13}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
