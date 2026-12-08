import React, { useCallback, useEffect, useState } from 'react';
import { resolveProductByQuery, type BookProduct } from '@bookpulse/core';
import { BarcodeScannerModal } from './components/BarcodeScannerModal';
import { Layout, type NavTab } from './components/Layout';
import { PrintableLabelModal, type LabelData } from './components/PrintableLabelModal';
import { bookPulseClient, type WorkspaceSnapshot } from './lib/provider';
import { DashboardPage } from './pages/DashboardPage';
import { KeepaExplorerPage } from './pages/KeepaExplorerPage';
import { ListerPage } from './pages/ListerPage';
import { RefundHunterPage } from './pages/RefundHunterPage';
import { RepricerPage } from './pages/RepricerPage';
import { ScoutPage } from './pages/ScoutPage';
import { SettingsPage } from './pages/SettingsPage';
import { SorterPage } from './pages/SorterPage';
import { StockManagerPage } from './pages/StockManagerPage';

const VALID_TABS: NavTab[] = [
  'dashboard',
  'scout',
  'sorter',
  'keepa',
  'lister',
  'repricer',
  'stock',
  'refunds',
  'settings',
];

function readTabFromHash(): NavTab {
  const raw = window.location.hash.replace(/^#\/?/, '').split('?')[0] as NavTab;
  return VALID_TABS.includes(raw) ? raw : 'dashboard';
}

export const App: React.FC = () => {
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>(readTabFromHash);
  const [globalQuery, setGlobalQuery] = useState('');
  const [scoutQuery, setScoutQuery] = useState<string>('9781491950357');
  const [keepaAsin, setKeepaAsin] = useState<string>('1491950358');
  const [stockTagFilter, setStockTagFilter] = useState<string | undefined>(undefined);
  const [listerPrefill, setListerPrefill] = useState<{
    product: BookProduct;
    priceCents: number;
    costCents: number;
  } | null>(null);

  const [scannerOpen, setScannerOpen] = useState(false);
  const [labelModal, setLabelModal] = useState<LabelData | null>(null);
  const [repricerRunning, setRepricerRunning] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const navigate = useCallback((tab: NavTab, filterTag?: string) => {
    setActiveTab(tab);
    setStockTagFilter(filterTag);
    window.location.hash = `#/${tab}`;
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const onHash = () => {
      setActiveTab(readTabFromHash());
      window.scrollTo({ top: 0, behavior: 'auto' });
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    void bookPulseClient.bootstrap().then((snap) => setSnapshot(snap));
  }, []);

  if (!snapshot) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F8FB] dark:bg-[#090D12] text-slate-600 dark:text-slate-400 text-sm">
        Loading BookPulse workspace...
      </div>
    );
  }

  const handleGlobalSearch = () => {
    const q = globalQuery.trim();
    if (!q) return;
    const matched = resolveProductByQuery(snapshot.catalog, q);
    if (matched) {
      setScoutQuery(matched.isbn13);
      setKeepaAsin(matched.asin);
      navigate('scout');
      showToast(`Loaded "${matched.title.slice(0, 36)}..."`);
    } else {
      setScoutQuery(q);
      navigate('scout');
    }
  };

  const handleRunReprice = async (skus?: string[]) => {
    setRepricerRunning(true);
    try {
      const res = await bookPulseClient.runReprice(skus);
      setSnapshot(res.snapshot);
      showToast(`Repricing cycle complete: ${res.repricedCount} SKU price(s) updated`);
    } finally {
      setRepricerRunning(false);
    }
  };

  return (
    <>
      <Layout
        activeTab={activeTab}
        onSelectTab={(t) => navigate(t)}
        snapshot={snapshot}
        globalQuery={globalQuery}
        onGlobalQueryChange={setGlobalQuery}
        onGlobalSearchSubmit={handleGlobalSearch}
        onOpenScanner={() => setScannerOpen(true)}
        onRunReprice={() => void handleRunReprice()}
        repricerRunning={repricerRunning}
        toast={toast}
      >
        {activeTab === 'dashboard' && (
          <DashboardPage
            snapshot={snapshot}
            onNavigate={navigate}
            onAddTask={async (input) => {
              setSnapshot(await bookPulseClient.addTask(input));
              showToast('Task added');
            }}
            onToggleTask={async (id) => {
              setSnapshot(await bookPulseClient.toggleTask(id));
            }}
            onRunReprice={() => void handleRunReprice()}
            repricerRunning={repricerRunning}
          />
        )}

        {activeTab === 'scout' && (
          <ScoutPage
            snapshot={snapshot}
            initialQuery={scoutQuery}
            onScan={async (input) => {
              const res = await bookPulseClient.scan(input);
              if (res && input.recordHistory !== false) {
                setSnapshot(await bookPulseClient.bootstrap());
              }
              return res;
            }}
            onOpenCamera={() => setScannerOpen(true)}
            onSendToLister={(product, priceCents, costCents) => {
              setListerPrefill({ product, priceCents, costCents });
              navigate('lister');
            }}
            onOpenInKeepa={(asin) => {
              setKeepaAsin(asin);
              navigate('keepa');
            }}
            onSaveTrigger={async (trigger) => {
              setSnapshot(await bookPulseClient.saveTrigger(trigger));
              showToast('Trigger rule saved');
            }}
            onDeleteTrigger={async (id) => {
              setSnapshot(await bookPulseClient.deleteTrigger(id));
              showToast('Trigger deleted');
            }}
            onToggleOfflineDb={async (enabled) => {
              setSnapshot(await bookPulseClient.updateSettings({ offlineDbMode: enabled }));
              showToast(enabled ? 'Offline Database Mode enabled' : 'Cloud Live Mode enabled');
            }}
            onSyncOfflineDb={async () => {
              setSnapshot(await bookPulseClient.syncOfflineDb());
              showToast(`Offline database synced (${snapshot.catalog.length} books)`);
            }}
            onRequestUngate={async (asin) => {
              setSnapshot(await bookPulseClient.requestUngate(asin));
              showToast('Ungating approval request submitted');
            }}
          />
        )}

        {activeTab === 'sorter' && <SorterPage snapshot={snapshot} />}

        {activeTab === 'keepa' && (
          <KeepaExplorerPage
            snapshot={snapshot}
            selectedAsin={keepaAsin}
            onSelectAsin={setKeepaAsin}
            onCreateAlert={async (alert) => {
              setSnapshot(await bookPulseClient.createAlert(alert));
              showToast('Price/Rank tracking alert created');
            }}
            onDeleteAlert={async (id) => {
              setSnapshot(await bookPulseClient.deleteAlert(id));
              showToast('Alert removed');
            }}
            onGetStats={(p) => bookPulseClient.getProductStats(p)}
          />
        )}

        {activeTab === 'lister' && (
          <ListerPage
            snapshot={snapshot}
            prefill={listerPrefill}
            onPublishListing={async (input) => {
              setSnapshot(await bookPulseClient.publishListing(input));
              showToast(`Listed ${input.qty} unit(s) to ${input.channel}`);
            }}
            onPrintLabel={setLabelModal}
          />
        )}

        {activeTab === 'repricer' && (
          <RepricerPage
            snapshot={snapshot}
            onSaveGlobalPayout={async (cents) => {
              setSnapshot(
                await bookPulseClient.updateSettings({ globalPayoutLimitCents: cents })
              );
              showToast(`Global Payout Limit updated to $${(cents / 100).toFixed(2)}`);
            }}
            onSaveRule={async (rule) => {
              setSnapshot(await bookPulseClient.saveRepricerRule(rule));
              showToast('Repricer rule updated');
            }}
            onRunReprice={() => handleRunReprice()}
            repricerRunning={repricerRunning}
          />
        )}

        {activeTab === 'stock' && (
          <StockManagerPage
            snapshot={snapshot}
            initialTagFilter={stockTagFilter}
            onUpdateItem={async (sku, patch) => {
              setSnapshot(await bookPulseClient.updateInventoryItem(sku, patch));
              showToast(`Updated ${sku}`);
            }}
            onBulkAction={async (input) => {
              setSnapshot(await bookPulseClient.bulkInventoryAction(input));
              showToast(`Bulk action applied to ${input.skus.length} SKU(s)`);
            }}
            onRepriceSelected={handleRunReprice}
            onOpenKeepa={(asin) => {
              setKeepaAsin(asin);
              navigate('keepa');
            }}
            onPrintLabel={setLabelModal}
          />
        )}

        {activeTab === 'refunds' && (
          <RefundHunterPage
            snapshot={snapshot}
            onSubmitClaim={async (id) => {
              setSnapshot(await bookPulseClient.submitRefundClaim(id));
              showToast(`Submitted reimbursement claim ${id}`);
            }}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsPage
            snapshot={snapshot}
            onSaveSettings={async (patch) => {
              setSnapshot(await bookPulseClient.updateSettings(patch));
              showToast('Settings saved');
            }}
            onTestSpApi={(payload) => bookPulseClient.testSpApi(payload)}
            onTestKeepa={(apiKey) => bookPulseClient.testKeepa(apiKey)}
            onResetDemo={async () => {
              setSnapshot(await bookPulseClient.resetDemo());
              showToast('Demo workspace reset to initial seed');
            }}
          />
        )}
      </Layout>

      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        catalog={snapshot.catalog}
        onDetected={(code) => {
          setScoutQuery(code);
          navigate('scout');
          showToast(`Scanned code: ${code}`);
        }}
      />

      <PrintableLabelModal label={labelModal} onClose={() => setLabelModal(null)} />
    </>
  );
};
