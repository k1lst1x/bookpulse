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
  RefreshCw,
  ScanBarcode,
  Search,
  Settings,
  ShieldAlert,
  TrendingUp,
  WifiOff,
  X,
} from 'lucide-react';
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

  const selectAndClose = (id: NavTab) => {
    onSelectTab(id);
    setMobileMenuOpen(false);
  };

  const isLive = snapshot.settings.dataMode === 'live' && snapshot.engineKind === 'backend-api';

  const SidebarBody = () => (
    <div className="flex h-full flex-col justify-between bg-white border-r border-slate-200">
      <div>
        <div className="flex items-center gap-2.5 px-5 py-4 border-b border-slate-100">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white font-bold text-sm shadow-sm">
            bp
          </div>
          <div>
            <div className="font-bold text-slate-900 leading-tight">BookPulse</div>
            <div className="text-[11px] text-slate-500">Scout · Keepa · Reprice</div>
          </div>
        </div>

        <nav className="p-3 space-y-5 overflow-y-auto">
          {NAV_SECTIONS.map((section) => (
            <div key={section.label}>
              <div className="px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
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
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                        active
                          ? 'bg-brand-50 text-brand-600'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className={`h-4 w-4 ${active ? 'text-brand-600' : 'text-slate-400'}`} />
                        {item.label}
                      </span>
                      {countBadge && (
                        <span className="rounded-full bg-amber-100 text-amber-800 px-2 py-0.5 text-[11px] font-semibold">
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

      <div className="p-3 border-t border-slate-100 space-y-2">
        <div className="rounded-xl bg-slate-50 p-3 text-xs space-y-1.5 border border-slate-200/70">
          <div className="flex items-center justify-between font-medium text-slate-700">
            <span className="flex items-center gap-1.5">
              {isLive ? (
                <Activity className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Database className="h-3.5 w-3.5 text-brand-600" />
              )}
              {snapshot.engineKind === 'backend-api' ? 'Backend API' : 'GitHub Pages Demo'}
            </span>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                isLive ? 'bg-emerald-100 text-emerald-700' : 'bg-indigo-100 text-indigo-700'
              }`}
            >
              {isLive ? snapshot.settings.spApi.environment.toUpperCase() : 'DEMO'}
            </span>
          </div>
          {snapshot.settings.offlineDbMode && (
            <div className="flex items-center gap-1 text-[11px] text-amber-700 font-medium">
              <WifiOff className="h-3 w-3" />
              Offline DB Mode ({snapshot.catalog.length} books cached)
            </div>
          )}
          <div className="text-[11px] text-slate-500">
            Payout Floor: ${(snapshot.settings.globalPayoutLimitCents / 100).toFixed(2)} ·{' '}
            {snapshot.inventory.length} SKUs
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen no-print">
        <SidebarBody />
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] h-full bg-white shadow-xl z-10">
            <button
              aria-label="Close navigation"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute top-3.5 right-3 p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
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
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-3 sm:px-6 py-2.5 no-print">
          <div className="flex items-center gap-2 sm:gap-3 justify-between">
            <div className="flex items-center gap-2 flex-1 min-w-0 max-w-xl">
              <button
                aria-label="Open menu"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
              >
                <Menu className="h-5 w-5" />
              </button>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onGlobalSearchSubmit();
                }}
                className="flex-1 flex items-center bg-slate-100 rounded-xl px-3 py-1.5 border border-transparent focus-within:border-brand-500 focus-within:bg-white transition-colors"
              >
                <Search className="h-4 w-4 text-slate-400 shrink-0 mr-2" />
                <input
                  type="text"
                  value={globalQuery}
                  onChange={(e) => onGlobalQueryChange(e.target.value)}
                  placeholder="Lookup ISBN, ASIN, UPC or book title..."
                  className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={onOpenScanner}
                  title="Camera / Barcode Scanner"
                  className="ml-1.5 p-1 rounded-md text-slate-500 hover:text-brand-600 hover:bg-brand-50"
                >
                  <Camera className="h-4 w-4" />
                </button>
              </form>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={onOpenScanner}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <ScanBarcode className="h-3.5 w-3.5 text-brand-600" />
                Scan Book
              </button>
              <button
                onClick={onRunReprice}
                disabled={repricerRunning}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-semibold hover:bg-brand-700 disabled:opacity-60 shadow-xs"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${repricerRunning ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Run Repricer</span>
                <span className="sm:hidden">Reprice</span>
              </button>
            </div>
          </div>
        </header>

        {toast && (
          <div className="fixed bottom-20 lg:bottom-5 right-4 z-50 flex items-center gap-2 rounded-xl bg-slate-900 text-white px-4 py-2.5 text-sm shadow-lg no-print">
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            <span>{toast}</span>
          </div>
        )}

        <main className="flex-1 p-3 sm:p-6 max-w-[1600px] w-full mx-auto">{children}</main>
      </div>

      {/* Mobile Bottom Navigation Bar (Bookzy / Mobile-ready) */}
      <nav className="fixed bottom-0 inset-x-0 z-40 lg:hidden bg-white border-t border-slate-200 grid grid-cols-5 py-1.5 no-print">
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
                active ? 'text-brand-600' : 'text-slate-500'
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
