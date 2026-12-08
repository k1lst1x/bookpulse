import React from 'react';
import { Printer, X } from 'lucide-react';
import { fmtMoney } from '../lib/format';

export interface LabelData {
  sku: string;
  asin: string;
  title: string;
  condition: string;
  channel: string;
  priceCents: number;
  shelfLocation: string;
}

export const PrintableLabelModal: React.FC<{
  label: LabelData | null;
  onClose: () => void;
}> = ({ label, onClose }) => {
  if (!label) return null;

  const bars = Array.from({ length: 42 }, (_, i) => {
    const code = label.sku.charCodeAt(i % label.sku.length) + i * 7;
    return { w: (code % 3) + 1, gap: (code % 2) + 1 };
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Printable SKU Label"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 dark:bg-black/75 backdrop-blur-xs p-4"
    >
      <div className="bg-white dark:bg-[#161923] rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 dark:border-[#2A3044] overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 dark:border-[#232838] no-print">
          <div className="font-semibold text-slate-900 dark:text-slate-100">
            Thermal {label.channel === 'FBA' ? 'FBA Item Label' : 'FBM Location Ticket'}
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-[#1C202E]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6">
          <div className="border-2 border-dashed border-slate-300 dark:border-slate-500 rounded-xl p-4 bg-white space-y-2 text-center">
            <div className="flex justify-between text-[11px] font-mono text-slate-500">
              <span>{label.channel}</span>
              <span>LOC: {label.shelfLocation}</span>
            </div>
            <svg viewBox="0 0 220 48" className="w-full h-14 mx-auto">
              {bars.reduce<{ x: number; els: React.ReactNode[] }>(
                (acc, b, idx) => {
                  acc.els.push(
                    <rect key={idx} x={acc.x} y={4} width={b.w} height={40} fill="#0f172a" />
                  );
                  acc.x += b.w + b.gap + 1.4;
                  return acc;
                },
                { x: 10, els: [] }
              ).els}
            </svg>
            <div className="font-mono text-sm font-bold tracking-wider text-slate-900">{label.sku}</div>
            <div className="text-xs text-slate-700 line-clamp-2 font-medium">{label.title}</div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-200 text-xs">
              <span className="font-semibold text-slate-800">{label.condition.replace(/_/g, ' ')}</span>
              <span className="font-mono font-bold text-slate-900">
                ASIN: {label.asin} · {fmtMoney(label.priceCents)}
              </span>
            </div>
          </div>

          <div className="mt-4 flex justify-end gap-2 no-print">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl bp-btn-ghost text-sm font-medium"
            >
              Close
            </button>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-600 dark:bg-indigo-500 text-white text-sm font-semibold hover:bg-brand-700 dark:hover:bg-indigo-400"
            >
              <Printer className="h-4 w-4" />
              Print Thermal Label
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
