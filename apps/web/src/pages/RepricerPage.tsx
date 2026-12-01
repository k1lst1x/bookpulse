import React, { useState } from 'react';
import { Play, ShieldCheck } from 'lucide-react';
import type { RepricerRule, RepricerStrategy } from '@bookpulse/core';
import type { WorkspaceSnapshot } from '../lib/provider';
import { fmtCompactRank, fmtMoney } from '../lib/format';

interface RepricerPageProps {
  snapshot: WorkspaceSnapshot;
  onSaveGlobalPayout: (cents: number) => Promise<void>;
  onSaveRule: (rule: RepricerRule) => Promise<void>;
  onRunReprice: () => Promise<void>;
  repricerRunning: boolean;
}

export const RepricerPage: React.FC<RepricerPageProps> = ({
  snapshot,
  onSaveGlobalPayout,
  onSaveRule,
  onRunReprice,
  repricerRunning,
}) => {
  const [payoutInput, setPayoutInput] = useState(
    (snapshot.settings.globalPayoutLimitCents / 100).toFixed(2)
  );
  const [editingRule, setEditingRule] = useState<RepricerRule | null>(null);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            Bookz Pro Intelligent Repricer
          </h1>
          <p className="text-sm text-slate-500">
            ASR-tiered repricing · Push Buy Box Up · Ignore Just Launched · Global Payout Limit
          </p>
        </div>
        <button
          onClick={onRunReprice}
          disabled={repricerRunning}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 text-white text-sm font-bold hover:bg-brand-700 disabled:opacity-60"
        >
          <Play className="h-4 w-4" />
          {repricerRunning ? 'Repricing...' : 'Run Reprice Cycle Now'}
        </button>
      </div>

      {/* Global Payout Limit Guard */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-700">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <h2 className="font-bold text-sm text-slate-900">
              Global Payout Limit (Never Make A Loss)
            </h2>
            <p className="text-xs text-slate-500 max-w-xl mt-0.5">
              Automatically computes the exact minimum list price per book weight/channel so your
              net Amazon payout after 15% referral, $1.80 closing fee, and FBA fulfillment fees
              never drops below your threshold.
            </p>
          </div>
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await onSaveGlobalPayout(Math.round((parseFloat(payoutInput) || 0) * 100));
          }}
          className="flex items-center gap-2"
        >
          <span className="text-sm font-bold text-slate-700">$</span>
          <input
            type="number"
            step="0.25"
            min="0"
            value={payoutInput}
            onChange={(e) => setPayoutInput(e.target.value)}
            className="w-24 rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
          />
          <button
            type="submit"
            className="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
          >
            Update Floor
          </button>
        </form>
      </div>

      {/* Rule Sets */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {snapshot.repricerRules.map((rule) => (
          <div
            key={rule.id}
            className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col justify-between space-y-3"
          >
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="font-bold text-sm text-slate-900">{rule.name}</div>
                <input
                  type="checkbox"
                  checked={rule.enabled}
                  onChange={() => onSaveRule({ ...rule, enabled: !rule.enabled })}
                />
              </div>
              <div className="text-xs space-y-1 text-slate-600">
                <div>
                  ASR Bucket:{' '}
                  <strong>
                    {fmtCompactRank(rule.asrMin)} – {fmtCompactRank(rule.asrMax)}
                  </strong>
                </div>
                <div>
                  Strategy: <strong>{rule.strategy.replace(/_/g, ' ')}</strong>
                </div>
                <div>
                  When Amazon on listing: <strong>{rule.whenAmazonOnListing}</strong>
                </div>
                <div>
                  Ignore Just Launched: <strong>{rule.ignoreJustLaunched ? 'Yes' : 'No'}</strong> ·
                  Min Feedback {rule.ignoreFeedbackBelowPct}%
                </div>
              </div>
            </div>
            <button
              onClick={() => setEditingRule(rule)}
              className="w-full py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Configure Rule
            </button>
          </div>
        ))}
      </div>

      {editingRule && (
        <div className="bg-white rounded-2xl border-2 border-brand-500 p-5 space-y-4 text-xs">
          <div className="font-bold text-sm text-slate-900">Edit Rule: {editingRule.name}</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Strategy</label>
              <select
                value={editingRule.strategy}
                onChange={(e) =>
                  setEditingRule({ ...editingRule, strategy: e.target.value as RepricerStrategy })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
              >
                <option value="PUSH_BUY_BOX_UP">Push Buy Box Up</option>
                <option value="MATCH_BUY_BOX">Match Buy Box</option>
                <option value="BEAT_BUY_BOX">Beat Buy Box</option>
                <option value="MATCH_LOWEST_SAME_CHANNEL">Match Lowest Same Channel</option>
                <option value="BEAT_LOWEST_FBA">Beat Lowest FBA</option>
                <option value="BEAT_LOWEST_FBM">Beat Lowest FBM</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">
                When Amazon on Listing
              </label>
              <select
                value={editingRule.whenAmazonOnListing}
                onChange={(e) =>
                  setEditingRule({
                    ...editingRule,
                    whenAmazonOnListing: e.target.value as RepricerRule['whenAmazonOnListing'],
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
              >
                <option value="GO_ABOVE">Go Above Amazon (Protect Margin)</option>
                <option value="MATCH">Match Amazon</option>
                <option value="UNDERCUT">Undercut Amazon</option>
                <option value="IGNORE">Ignore Amazon</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">
                Min Competitor Feedback %
              </label>
              <input
                type="number"
                value={editingRule.ignoreFeedbackBelowPct}
                onChange={(e) =>
                  setEditingRule({
                    ...editingRule,
                    ignoreFeedbackBelowPct: Number(e.target.value) || 0,
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setEditingRule(null)}
              className="px-4 py-2 rounded-xl border border-slate-200 font-semibold"
            >
              Cancel
            </button>
            <button
              onClick={async () => {
                await onSaveRule(editingRule);
                setEditingRule(null);
              }}
              className="px-4 py-2 rounded-xl bg-brand-600 text-white font-semibold"
            >
              Save Rule
            </button>
          </div>
        </div>
      )}

      {/* Repricing Audit History */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
            Repricing Audit Log ({snapshot.repriceAudit.length})
          </h2>
          <span className="text-xs text-slate-400">
            Click &quot;Run Reprice Cycle Now&quot; to simulate live competitor updates
          </span>
        </div>
        {snapshot.repriceAudit.length === 0 ? (
          <div className="text-xs text-slate-500 py-4">
            No repricing changes recorded yet in this session. Click{' '}
            <strong>Run Reprice Cycle Now</strong> to execute repricing rules across all active SKUs.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-400 uppercase">
                  <th className="py-2 pr-3 whitespace-nowrap">SKU</th>
                  <th className="py-2 pr-3">Title</th>
                  <th className="py-2 px-3 text-right whitespace-nowrap">Old</th>
                  <th className="py-2 px-3 text-right whitespace-nowrap">New</th>
                  <th className="py-2 px-3 text-right whitespace-nowrap">Floor</th>
                  <th className="py-2 pl-3">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {snapshot.repriceAudit.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3 font-mono font-semibold whitespace-nowrap">{a.sku}</td>
                    <td className="py-2.5 pr-3 max-w-[220px] truncate">{a.title}</td>
                    <td className="py-2.5 px-3 text-right text-slate-500 whitespace-nowrap tabular-nums">
                      {fmtMoney(a.oldPriceCents)}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-bold whitespace-nowrap tabular-nums ${
                        a.newPriceCents >= a.oldPriceCents ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {fmtMoney(a.newPriceCents)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap tabular-nums">
                      {fmtMoney(a.floorPriceCents)}
                    </td>
                    <td className="py-2.5 pl-3 text-slate-600">
                      {a.payoutProtected && (
                        <span className="mr-1.5 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                          Payout Protected
                        </span>
                      )}
                      {a.reason}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
