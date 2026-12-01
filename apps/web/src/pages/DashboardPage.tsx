import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Circle,
  DollarSign,
  Plus,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import type { DashboardTask } from '@bookpulse/core';
import type { NavTab } from '../components/Layout';
import type { WorkspaceSnapshot } from '../lib/provider';
import { fmtCompactMoney, fmtMoney } from '../lib/format';

interface DashboardPageProps {
  snapshot: WorkspaceSnapshot;
  onNavigate: (tab: NavTab, filterTag?: string) => void;
  onAddTask: (input: {
    title: string;
    category: DashboardTask['category'];
    priority: DashboardTask['priority'];
  }) => Promise<void>;
  onToggleTask: (id: string) => Promise<void>;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  snapshot,
  onNavigate,
  onAddTask,
  onToggleTask,
}) => {
  const { dashboard, tasks, soldToday } = snapshot;
  const [taskTitle, setTaskTitle] = useState('');
  const [taskCategory, setTaskCategory] = useState<DashboardTask['category']>('REPRICING');
  const [taskPriority, setTaskPriority] = useState<DashboardTask['priority']>('MEDIUM');

  const maxAgeVal = Math.max(1, ...Object.values(dashboard.ageBuckets));
  const maxAsrVal = Math.max(1, ...Object.values(dashboard.asrBuckets));
  const maxTotalBar = Math.max(1, dashboard.financials.totalPriceCents);
  const maxAvgBar = Math.max(1, dashboard.financials.avgPriceCents);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            Amazon Inventory &amp; Sales Dashboard
          </h1>
          <p className="text-sm text-slate-500">
            Bookz Pro command center · Real-time portfolio, Buy Box health, ASR &amp; aging metrics
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => onNavigate('scout')}
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Open Bookzy Scout
          </button>
          <button
            onClick={() => onNavigate('keepa')}
            className="px-3 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-semibold hover:bg-brand-700"
          >
            Keepa Product Finder
          </button>
        </div>
      </div>

      {/* Top Row: Inventory Breakdown + Purple Comparison Bars + Sales Insight */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Inventory Breakdown Card (Matches Bookz Pro Dashboard) */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
              Inventory Overview
            </h2>
            <span className="text-xs font-semibold text-slate-500">
              {dashboard.inventoryUnits.total.toLocaleString()} Total Units
            </span>
          </div>

          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl bg-emerald-50/80 border border-emerald-100 p-3">
              <div className="text-xs font-semibold text-emerald-700">
                ({dashboard.inventoryUnits.activePct}%) Active
              </div>
              <div className="text-xl font-bold text-slate-900 mt-0.5">
                {dashboard.inventoryUnits.active}
              </div>
            </div>
            <div className="rounded-xl bg-amber-50/80 border border-amber-100 p-3">
              <div className="text-xs font-semibold text-amber-700">
                ({dashboard.inventoryUnits.reservedPct}%) Reserved
              </div>
              <div className="text-xl font-bold text-slate-900 mt-0.5">
                {dashboard.inventoryUnits.reserved}
              </div>
            </div>
            <div className="rounded-xl bg-indigo-50/80 border border-indigo-100 p-3">
              <div className="text-xs font-semibold text-indigo-700">
                ({dashboard.inventoryUnits.inboundPct}%) Inbound
              </div>
              <div className="text-xl font-bold text-slate-900 mt-0.5">
                {dashboard.inventoryUnits.inbound}
              </div>
            </div>
          </div>

          {/* Purple Comparison Bars */}
          <div className="space-y-3 pt-1">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-600 font-medium">Ave. Price vs. Ave. Payout</span>
                <span className="font-semibold text-slate-800">
                  {fmtMoney(dashboard.financials.avgPriceCents)} /{' '}
                  <span className="text-purple-700">{fmtMoney(dashboard.financials.avgPayoutCents)}</span>
                </span>
              </div>
              <div className="space-y-1.5">
                <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                  <div className="h-full rounded-full bg-indigo-600 w-full" />
                </div>
                <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-purple-500"
                    style={{
                      width: `${Math.round((dashboard.financials.avgPayoutCents / maxAvgBar) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-600 font-medium">Total Price vs. Total Payout</span>
                <span className="font-semibold text-slate-800">
                  {fmtCompactMoney(dashboard.financials.totalPriceCents)} /{' '}
                  <span className="text-purple-700">
                    {fmtCompactMoney(dashboard.financials.totalPayoutCents)}
                  </span>
                </span>
              </div>
              <div className="space-y-1.5">
                <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                  <div className="h-full rounded-full bg-indigo-600 w-full" />
                </div>
                <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-purple-500"
                    style={{
                      width: `${Math.round((dashboard.financials.totalPayoutCents / maxTotalBar) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Sales Insight & Buy Box & Pricing Health */}
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Sales Insight (Today)
              </span>
              <TrendingUp className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="my-3">
              <div className="text-3xl font-bold text-slate-900">
                {fmtMoney(dashboard.financials.todayRevenueCents)}
              </div>
              <div className="text-xs text-emerald-700 font-semibold mt-1">
                +{fmtMoney(dashboard.financials.todayProfitCents)} Net Profit ·{' '}
                {dashboard.financials.todayUnits} units sold
              </div>
            </div>
            <div className="flex items-center justify-between text-xs text-slate-500 pt-3 border-t border-slate-100">
              <span>Avg Sale Price: {fmtMoney(dashboard.financials.avgSoldPriceCents)}</span>
              <button
                onClick={() => onNavigate('scout')}
                className="text-brand-600 font-semibold inline-flex items-center gap-0.5 hover:underline"
              >
                Sold Today <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Buy Box Performance
              </span>
              <DollarSign className="h-4 w-4 text-pink-600" />
            </div>
            <div className="my-3 flex items-baseline gap-3">
              <div className="text-3xl font-bold text-slate-900">
                {dashboard.health.buyBoxWinPct}%
              </div>
              <div className="text-xs text-slate-500">
                <strong className="text-emerald-700">{dashboard.health.buyBoxWins} Wins</strong> ·{' '}
                <span>{dashboard.health.buyBoxLosses} Non-BB</span>
              </div>
            </div>
            <div className="flex items-center justify-between text-xs pt-3 border-t border-slate-100">
              <span className="text-amber-700 font-medium">
                {dashboard.health.suppressedCount} Suppressed Buy Box
              </span>
              <button
                onClick={() => onNavigate('repricer')}
                className="text-brand-600 font-semibold inline-flex items-center gap-0.5 hover:underline"
              >
                Optimize <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Pricing &amp; Min/Max Health
              </span>
              <AlertTriangle className="h-4 w-4 text-amber-500" />
            </div>
            <div className="my-2 space-y-1.5 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-600">Below Global Payout Limit</span>
                <button
                  onClick={() => onNavigate('stock', 'BELOW_PAYOUT_LIMIT')}
                  className="font-bold text-rose-600 hover:underline"
                >
                  {dashboard.health.belowPayoutCount} SKUs
                </button>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">High Price Warnings</span>
                <span className="font-semibold text-slate-800">{dashboard.health.highPriceErrors}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Manual Price Overrides</span>
                <span className="font-semibold text-slate-800">{dashboard.health.manualLocks}</span>
              </div>
            </div>
            <div className="text-[11px] text-slate-400 pt-2 border-t border-slate-100">
              Global floor: {fmtMoney(snapshot.settings.globalPayoutLimitCents)} net payout
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Refund Hunter Recovery
              </span>
              <ShieldAlert className="h-4 w-4 text-indigo-600" />
            </div>
            <div className="my-3">
              <div className="text-3xl font-bold text-indigo-700">
                {fmtMoney(dashboard.financials.recoverableCents)}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Eligible &amp; active FBA reimbursement claims
              </div>
            </div>
            <div className="flex items-center justify-between text-xs pt-3 border-t border-slate-100">
              <span className="text-slate-500">100% TOS Manual Case Flow</span>
              <button
                onClick={() => onNavigate('refunds')}
                className="text-brand-600 font-semibold inline-flex items-center gap-0.5 hover:underline whitespace-nowrap shrink-0"
              >
                View Claims <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Distribution Charts + To-Do List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* ASR Distribution */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5">
          <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider mb-4">
            ASR Distribution (6mo Velocity)
          </h2>
          <div className="space-y-3">
            {Object.entries(dashboard.asrBuckets).map(([label, count]) => (
              <div key={label} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-medium text-slate-700">{label}</span>
                  <span className="font-semibold text-slate-900">{count} units</span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-brand-600"
                    style={{ width: `${Math.round((count / maxAsrVal) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Inventory Age Distribution */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
              Inventory Age Distribution
            </h2>
            <button
              onClick={() => onNavigate('stock', 'AGING_180_PLUS')}
              className="text-xs font-semibold text-amber-700 hover:underline"
            >
              View 180d+
            </button>
          </div>
          <div className="space-y-3">
            {Object.entries(dashboard.ageBuckets).map(([label, count]) => {
              const isRisk = label === '181-365d' || label === '365d+';
              return (
                <div key={label} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className={`font-medium ${isRisk ? 'text-amber-700' : 'text-slate-700'}`}>
                      {label} {isRisk ? '(LTSF risk)' : ''}
                    </span>
                    <span className="font-semibold text-slate-900">{count} units</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${isRisk ? 'bg-amber-500' : 'bg-emerald-500'}`}
                      style={{ width: `${Math.round((count / maxAgeVal) * 100)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Built-in To-Do List */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
              Operations To-Do List
            </h2>
            <span className="text-xs font-semibold text-slate-500">
              {dashboard.health.openTasks} open
            </span>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!taskTitle.trim()) return;
              await onAddTask({
                title: taskTitle.trim(),
                category: taskCategory,
                priority: taskPriority,
              });
              setTaskTitle('');
            }}
            className="space-y-2 mb-3"
          >
            <div className="flex gap-1.5">
              <input
                type="text"
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="Add task..."
                className="flex-1 min-w-0 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs focus:border-brand-600 focus:outline-none"
              />
              <button
                type="submit"
                className="px-2.5 py-1.5 rounded-lg bg-brand-600 text-white hover:bg-brand-700 shrink-0"
                aria-label="Add task"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <select
                value={taskPriority}
                onChange={(e) => setTaskPriority(e.target.value as DashboardTask['priority'])}
                className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs bg-white"
              >
                <option value="HIGH">Priority: High</option>
                <option value="MEDIUM">Priority: Medium</option>
                <option value="LOW">Priority: Low</option>
              </select>
              <select
                value={taskCategory}
                onChange={(e) => setTaskCategory(e.target.value as DashboardTask['category'])}
                className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs bg-white"
              >
                <option value="REPRICING">Area: Repricing</option>
                <option value="INVENTORY">Area: Inventory</option>
                <option value="SOURCING">Area: Sourcing</option>
                <option value="REFUNDS">Area: Refunds</option>
              </select>
            </div>
          </form>

          <div className="space-y-2 overflow-y-auto max-h-60">
            {tasks.map((task) => (
              <button
                key={task.id}
                onClick={() => onToggleTask(task.id)}
                className="w-full text-left flex items-start gap-2.5 rounded-xl border border-slate-100 p-2.5 hover:bg-slate-50 transition-colors"
              >
                {task.done ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <Circle className="h-4 w-4 text-slate-300 shrink-0 mt-0.5" />
                )}
                <div className="flex-1 min-w-0">
                  <div
                    className={`text-xs font-medium ${
                      task.done ? 'line-through text-slate-400' : 'text-slate-800'
                    }`}
                  >
                    {task.title}
                  </div>
                  <div className="flex gap-2 mt-1 text-[10px] font-semibold">
                    <span className="text-slate-400">{task.category}</span>
                    <span
                      className={
                        task.priority === 'HIGH'
                          ? 'text-rose-600'
                          : task.priority === 'MEDIUM'
                            ? 'text-amber-600'
                            : 'text-slate-400'
                      }
                    >
                      {task.priority}
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Sold Today */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
            Recent Daily Sales Feed
          </h2>
          <button
            onClick={() => onNavigate('scout')}
            className="text-xs font-semibold text-brand-600 hover:underline"
          >
            Open Full Sold Today View →
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-400 uppercase">
                <th className="py-2 pr-3">Order / SKU</th>
                <th className="py-2 pr-3">Title</th>
                <th className="py-2 pr-3">Channel</th>
                <th className="py-2 pr-3 text-right">Sold Price</th>
                <th className="py-2 pr-3 text-right">Buy Cost</th>
                <th className="py-2 text-right">Net Profit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {soldToday.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="py-2.5 pr-3 font-mono text-slate-600">
                    <div>{s.sku}</div>
                    <div className="text-[10px] text-slate-400">{s.orderId}</div>
                  </td>
                  <td className="py-2.5 pr-3 font-medium text-slate-900 max-w-xs truncate">
                    {s.title}
                  </td>
                  <td className="py-2.5 pr-3">
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                      {s.channel} · {s.condition.replace('USED_', '')}
                    </span>
                  </td>
                  <td className="py-2.5 pr-3 text-right font-semibold">{fmtMoney(s.soldPriceCents)}</td>
                  <td className="py-2.5 pr-3 text-right text-slate-500">{fmtMoney(s.buyCostCents)}</td>
                  <td className="py-2.5 text-right font-bold text-emerald-700">
                    +{fmtMoney(s.netProfitCents)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
