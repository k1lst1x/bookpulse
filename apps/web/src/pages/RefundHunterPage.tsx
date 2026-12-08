import React from 'react';
import { CheckCircle2, ShieldAlert } from 'lucide-react';
import type { WorkspaceSnapshot } from '../lib/provider';
import { fmtMoney, fmtShortDate } from '../lib/format';

export const RefundHunterPage: React.FC<{
  snapshot: WorkspaceSnapshot;
  onSubmitClaim: (id: string) => Promise<void>;
}> = ({ snapshot, onSubmitClaim }) => {
  const claims = snapshot.refundClaims;
  const eligibleTotal = claims
    .filter((c) => c.status === 'ELIGIBLE')
    .reduce((s, c) => s + c.estimatedRecoveryCents, 0);
  const inProgressTotal = claims
    .filter((c) => c.status === 'SUBMITTED' || c.status === 'UNDER_REVIEW')
    .reduce((s, c) => s + c.estimatedRecoveryCents, 0);
  const recoveredTotal = claims
    .filter((c) => c.status === 'RECOVERED')
    .reduce((s, c) => s + c.estimatedRecoveryCents, 0);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
          Bookz Pro Refund Hunter (FBA Reimbursements)
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Contingency-based FBA recovery · Manual, 100% Amazon TOS-compliant case workflow
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bp-card p-5">
          <div className="text-xs font-bold uppercase text-slate-400 dark:text-slate-500">Ready to Submit</div>
          <div className="text-2xl font-extrabold text-brand-700 dark:text-indigo-300 mt-1 tabular-nums">
            {fmtMoney(eligibleTotal)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">No upfront or monthly fee</div>
        </div>
        <div className="bp-card p-5">
          <div className="text-xs font-bold uppercase text-slate-400 dark:text-slate-500">Submitted / Under Review</div>
          <div className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
            {fmtMoney(inProgressTotal)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Dedicated manager case queue</div>
        </div>
        <div className="bp-card p-5">
          <div className="text-xs font-bold uppercase text-slate-400 dark:text-slate-500">Recovered Cash</div>
          <div className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">
            {fmtMoney(recoveredTotal)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">20% contingency fee only on success</div>
        </div>
      </div>

      <div className="bp-card overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-[#232838] bg-slate-50 dark:bg-[#1C202E] text-slate-500 dark:text-slate-400 uppercase">
              <th className="p-3">Claim ID</th>
              <th className="p-3">Book / SKU</th>
              <th className="p-3">Discrepancy Type</th>
              <th className="p-3">Detected</th>
              <th className="p-3 text-right">Est. Recovery</th>
              <th className="p-3">Status</th>
              <th className="p-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-[#202536]">
            {claims.map((c) => (
              <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-[#1C202E]">
                <td className="p-3 font-mono font-bold text-slate-800 dark:text-slate-200 whitespace-nowrap">{c.id}</td>
                <td className="p-3">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">{c.title}</div>
                  <div className="font-mono text-[11px] text-slate-400 dark:text-slate-500 whitespace-nowrap">
                    {c.sku} · {c.asin}
                  </div>
                </td>
                <td className="p-3 font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                  {c.claimType.replace(/_/g, ' ')}
                </td>
                <td className="p-3 text-slate-500 dark:text-slate-400 whitespace-nowrap">{fmtShortDate(c.detectedAt)}</td>
                <td className="p-3 text-right font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap tabular-nums">
                  {fmtMoney(c.estimatedRecoveryCents)}
                </td>
                <td className="p-3 whitespace-nowrap">
                  <span
                    className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                      c.status === 'RECOVERED'
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                        : c.status === 'ELIGIBLE'
                          ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'
                    }`}
                  >
                    {c.status}
                  </span>
                  {c.caseId && (
                    <div className="text-[10px] font-mono text-slate-400 dark:text-slate-500 mt-0.5 whitespace-nowrap">
                      {c.caseId}
                    </div>
                  )}
                </td>
                <td className="p-3 text-right whitespace-nowrap">
                  {c.status === 'ELIGIBLE' ? (
                    <button
                      onClick={() => onSubmitClaim(c.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-brand-600 dark:bg-indigo-500 text-white font-semibold hover:bg-brand-700 dark:hover:bg-indigo-400 whitespace-nowrap"
                    >
                      <ShieldAlert className="h-3.5 w-3.5" />
                      Submit Case
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold whitespace-nowrap">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Tracked
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
