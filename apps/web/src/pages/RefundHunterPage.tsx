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
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
          Bookz Pro Refund Hunter (FBA Reimbursements)
        </h1>
        <p className="text-sm text-slate-500">
          Contingency-based FBA recovery · Manual, 100% Amazon TOS-compliant case workflow
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="text-xs font-bold uppercase text-slate-400">Ready to Submit</div>
          <div className="text-2xl font-extrabold text-brand-700 mt-1">
            {fmtMoney(eligibleTotal)}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">No upfront or monthly fee</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="text-xs font-bold uppercase text-slate-400">Submitted / Under Review</div>
          <div className="text-2xl font-extrabold text-amber-600 mt-1">
            {fmtMoney(inProgressTotal)}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">Dedicated manager case queue</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="text-xs font-bold uppercase text-slate-400">Recovered Cash</div>
          <div className="text-2xl font-extrabold text-emerald-700 mt-1">
            {fmtMoney(recoveredTotal)}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">20% contingency fee only on success</div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 uppercase">
              <th className="p-3">Claim ID</th>
              <th className="p-3">Book / SKU</th>
              <th className="p-3">Discrepancy Type</th>
              <th className="p-3">Detected</th>
              <th className="p-3 text-right">Est. Recovery</th>
              <th className="p-3">Status</th>
              <th className="p-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {claims.map((c) => (
              <tr key={c.id} className="hover:bg-slate-50">
                <td className="p-3 font-mono font-bold text-slate-800 whitespace-nowrap">{c.id}</td>
                <td className="p-3">
                  <div className="font-semibold text-slate-900">{c.title}</div>
                  <div className="font-mono text-[11px] text-slate-400 whitespace-nowrap">
                    {c.sku} · {c.asin}
                  </div>
                </td>
                <td className="p-3 font-medium text-slate-700 whitespace-nowrap">
                  {c.claimType.replace(/_/g, ' ')}
                </td>
                <td className="p-3 text-slate-500 whitespace-nowrap">{fmtShortDate(c.detectedAt)}</td>
                <td className="p-3 text-right font-bold text-slate-900 whitespace-nowrap tabular-nums">
                  {fmtMoney(c.estimatedRecoveryCents)}
                </td>
                <td className="p-3 whitespace-nowrap">
                  <span
                    className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                      c.status === 'RECOVERED'
                        ? 'bg-emerald-100 text-emerald-700'
                        : c.status === 'ELIGIBLE'
                          ? 'bg-indigo-100 text-indigo-700'
                          : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {c.status}
                  </span>
                  {c.caseId && (
                    <div className="text-[10px] font-mono text-slate-400 mt-0.5 whitespace-nowrap">
                      {c.caseId}
                    </div>
                  )}
                </td>
                <td className="p-3 text-right whitespace-nowrap">
                  {c.status === 'ELIGIBLE' ? (
                    <button
                      onClick={() => onSubmitClaim(c.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-brand-600 text-white font-semibold hover:bg-brand-700 whitespace-nowrap"
                    >
                      <ShieldAlert className="h-3.5 w-3.5" />
                      Submit Case
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold whitespace-nowrap">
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
