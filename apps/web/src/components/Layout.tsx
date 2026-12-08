import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  Boxes,
  Camera,
  CheckCircle2,
  ClipboardList,
  Database,
  DollarSign,
  GitBranch,
  LayoutDashboard,
  Menu,
  Moon,
  RefreshCw,
  ScanBarcode,
  Search,
  Settings,
  ShieldAlert,
  Store,
  Sun,
  TrendingUp,
  WifiOff,
  X,
} from 'lucide-react';
import { useTheme } from '../lib/theme';
import type { WorkspaceSnapshot } from '../lib/provider';

export type NavTab =
  | 'dashboard'
  | 'scout'
  | 'sorter'
  | 'keepa'
  | 'lister'
  | 'repricer'
  | 'stock'
  | 'refunds'
  | 'settings';

interface LayoutProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  snapshot: WorkspaceSnapshot;
  globalQuery: string;
  onGlobalQueryChange: (q: string) => void;
  onGlobalSearchSubmit: () => void;
  onOpenScanner: () => void;
  onRunReprice: () => void;
  repricerRunning: boolean;
  toast: string | null;
  children: React.ReactNode;
}

const NAV_SECTIONS: Array<{
  label: string;
  items: Array<{ id: NavTab; label: string; badge?: string; icon: React.ComponentType<{ className?: string }> }>;
}> = [
  {
    label: 'Overview',
    items: [{ id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard }],
  },
  {
    label: 'Scouting (Bookzy)',
    items: [
      { id: 'scout', label: 'Mobile Scout', icon: ScanBarcode },
      { id: 'sorter', label: 'Book Sorter', icon: GitBranch },
    ],
  },
  {
    label: 'Analytics (Keepa)',
    items: [{ id: 'keepa', label: 'Keepa Explorer', icon: TrendingUp }],
  },
  {
    label: 'Operations (Bookz Pro)',
    items: [
      { id: 'lister', label: 'Rapid Lister', icon: ClipboardList },
      { id: 'repricer', label: 'Repricer', icon: DollarSign },
      { id: 'stock', label: 'Stock & FBM', icon: Boxes },
      { id: 'refunds', label: 'Refund Hunter', icon: ShieldAlert },
    ],
  },
  {
    label: 'System',
    items: [{ id: 'settings', label: 'API & Settings', icon: Settings }],
  },
];

export const Layout: React.FC<LayoutProps> = ({
  activeTab,
  onSelectTab,
  snapshot,
  globalQuery,
  onGlobalQueryChange,
  onGlobalSearchSubmit,
  onOpenScanner,
  onRunReprice,
  repricerRunning,
  toast,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { theme, setTheme } = useTheme();

  const selectAndClose = (id: NavTab) => {
    onSelectTab(id);
    setMobileMenuOpen(false);
  };

  const isLive = snapshot.settings.dataMode === 'live' && snapshot.engineKind === 'backend-api';
  const storeName = snapshot.settings.storeName?.trim() || 'BookPulse Store';

  const SidebarBody = () => (
    <div className="flex h-full flex-col justify-between bg-white dark:bg-[#0E131B] border-r border-slate-200 dark:border-[#1E2736] transition-colors">
      <div>
        <div className="flex items-center gap-2.5 px-5 py-4 border-b border-slate-100 dark:border-[#1E2736]">
          <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-emerald-500 text-white font-bold text-sm shadow-sm shadow-sky-500/20">
            <span>bp</span>
            <span
              className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-white dark:ring-[#0E131B]"
              aria-hidden="true"
            />
          </div>
          <div>
            <div className="font-bold text-slate-900 dark:text-slate-100 leading-tight flex items-center gap-1.5">
              <span>BookPulse</span>
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Scout · Keepa · Reprice
            </div>
          </div>
        </div>

        <nav className="p-3 space-y-5 overflow-y-auto">
          {NAV_SECTIONS.map((section) => (
            <div key={section.label}>
              <div className="px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {section.label}
              </div>
              <div className="space-y-0.5">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  let countBadge: string | null = null;
                  if (item.id === 'stock' && snapshot.dashboard.health.belowPayoutCount > 0) {
                    countBadge = String(snapshot.dashboard.health.belowPayoutCount);
                  }
                  if (item.id === 'refunds') {
                    const eligible = snapshot.refundClaims.filter((c) => c.status === 'ELIGIBLE').length;
                    if (eligible > 0) countBadge = String(eligible);
                  }
                  return (
                    <button
                      key={item.id}
                      onClick={() => selectAndClose(item.id)}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium transition-colors border-l-2 ${
                        active
                          ? 'border-sky-500 bg-sky-50/90 text-sky-700 dark:border-sky-400 dark:bg-sky-500/15 dark:text-sky-300'
                          : 'border-transparent text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-[#161D29] dark:hover:text-slate-100'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon
                          className={`h-4 w-4 ${
                            active
                              ? 'text-sky-600 dark:text-sky-400'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        />
                        {item.label}
                      </span>
                      {countBadge && (
                        <span className="rounded-full bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300 dark:border dark:border-amber-500/30 px-2 py-0.5 text-[11px] font-semibold">
                          {countBadge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      <div className="p-3 border-t border-slate-100 dark:border-[#1E2736] space-y-2">
        <div className="rounded-xl bg-slate-50 dark:bg-[#131924] p-3 text-xs space-y-1.5 border border-slate-200/70 dark:border-[#1E2736]">
          <div className="flex items-center justify-between font-medium text-slate-700 dark:text-slate-200">
            <span className="flex items-center gap-1.5">
              {isLive ? (
                <Activity className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Database className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
              )}
              {snapshot.engineKind === 'backend-api' ? 'Backend API' : 'GitHub Pages Demo'}
            </span>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                isLive
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                  : 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300'
              }`}
            >
              {isLive ? snapshot.settings.spApi.environment.toUpperCase() : 'DEMO'}
            </span>
          </div>
          {snapshot.settings.offlineDbMode && (
            <div className="flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-300 font-medium">
              <WifiOff className="h-3 w-3" />
              Offline DB Mode ({snapshot.catalog.length} books cached)
            </div>
          )}
          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            Payout Floor: ${(snapshot.settings.globalPayoutLimitCents / 100).toFixed(2)} ·{' '}
            {snapshot.inventory.length} SKUs
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F6F8FB] dark:bg-[#090D12] text-slate-900 dark:text-slate-100 transition-colors">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen no-print">
        <SidebarBody />
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-900/50 dark:bg-black/70 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] h-full bg-white dark:bg-[#0E131B] shadow-xl z-10">
            <button
              aria-label="Close navigation"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute top-3.5 right-3 p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-[#161D29]"
            >
              <X className="h-5 w-5" />
            </button>
            <SidebarBody />
          </div>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex-1 min-w-0 flex flex-col pb-20 lg:pb-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#0E131B]/90 backdrop-blur border-b border-slate-200 dark:border-[#1E2736] px-3 sm:px-6 py-2.5 no-print transition-colors">
          <div className="flex items-center gap-2 sm:gap-3 justify-between">
            <div className="flex items-center gap-2 flex-1 min-w-0 max-w-xl">
              <button
                aria-label="Open menu"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-[#243043] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#161D29]"
              >
                <Menu className="h-5 w-5" />
              </button>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onGlobalSearchSubmit();
                }}
                className="flex-1 min-w-0 flex items-center bg-slate-100 dark:bg-[#141B26] rounded-xl px-2.5 sm:px-3 py-1.5 border border-transparent dark:border-[#222C3D] focus-within:border-sky-500 focus-within:bg-white dark:focus-within:border-sky-400 dark:focus-within:bg-[#161F2C] transition-colors"
              >
                <Search className="h-4 w-4 text-slate-400 dark:text-slate-500 shrink-0 mr-1.5 sm:mr-2" />
                <input
                  type="text"
                  value={globalQuery}
                  onChange={(e) => onGlobalQueryChange(e.target.value)}
                  placeholder="ISBN / Title"
                  className="w-full min-w-0 bg-transparent text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={onOpenScanner}
                  title="Camera / Barcode Scanner"
                  className="ml-1 sm:ml-1.5 shrink-0 p-1 rounded-md text-slate-500 dark:text-slate-400 hover:text-sky-600 dark:hover:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-500/15"
                >
                  <Camera className="h-4 w-4" />
                </button>
              </form>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* Theme Switcher Pill (Light / Dark) */}
              <div
                role="group"
                aria-label="Color theme switcher"
                className="inline-flex items-center rounded-full bg-slate-100 dark:bg-[#161D29] border border-slate-200/80 dark:border-[#243043] p-0.5"
              >
                <button
                  type="button"
                  onClick={() => setTheme('light')}
                  aria-label="Light theme"
                  aria-pressed={theme === 'light'}
                  title="Light theme"
                  className={`p-1.5 rounded-full transition-all ${
                    theme === 'light'
                      ? 'bg-white text-amber-500 shadow-xs'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Sun className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setTheme('dark')}
                  aria-label="Dark theme"
                  aria-pressed={theme === 'dark'}
                  title="Dark theme"
                  className={`p-1.5 rounded-full transition-all ${
                    theme === 'dark'
                      ? 'bg-sky-500 text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  <Moon className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                onClick={onOpenScanner}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#243043] bg-white dark:bg-[#161D29] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1C2535]"
              >
                <ScanBarcode className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                Scan Book
              </button>
              <button
                onClick={onRunReprice}
                disabled={repricerRunning}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-sky-600 to-teal-600 dark:from-sky-500 dark:to-emerald-500 text-white text-xs font-semibold hover:opacity-95 disabled:opacity-60 shadow-xs"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${repricerRunning ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Run Repricer</span>
                <span className="sm:hidden">Reprice</span>
              </button>
              <button
                type="button"
                onClick={() => onSelectTab('settings')}
                title="Store & API Settings"
                className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#243043] bg-slate-50 dark:bg-[#161D29] text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1C2535]"
              >
                <Store className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
                <span className="max-w-[120px] truncate">{storeName}</span>
              </button>
            </div>
          </div>
        </header>

        {toast && (
          <div className="fixed bottom-20 lg:bottom-5 right-4 z-50 flex items-center gap-2 rounded-xl bg-slate-900 dark:bg-[#161D29] dark:border dark:border-[#2B394F] text-white px-4 py-2.5 text-sm shadow-lg no-print">
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            <span>{toast}</span>
          </div>
        )}

        <main className="flex-1 p-3 sm:p-6 max-w-[1600px] w-full mx-auto">{children}</main>
      </div>

      {/* Mobile Bottom Navigation Bar (Mobile-ready) */}
      <nav className="fixed bottom-0 inset-x-0 z-40 lg:hidden bg-white/95 dark:bg-[#0E131B]/95 backdrop-blur border-t border-slate-200 dark:border-[#1E2736] grid grid-cols-5 py-1.5 no-print">
        {(
          [
            { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
            { id: 'scout', label: 'Scout', icon: ScanBarcode },
            { id: 'keepa', label: 'Keepa', icon: TrendingUp },
            { id: 'lister', label: 'Lister', icon: ClipboardList },
            { id: 'stock', label: 'Stock', icon: Boxes },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => onSelectTab(tab.id)}
              className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium ${
                active
                  ? 'text-sky-600 dark:text-sky-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
