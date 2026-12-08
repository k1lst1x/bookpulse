import React, { useEffect, useState } from 'react';
import { CheckCircle2, KeyRound, RotateCcw, Server } from 'lucide-react';
import type { AppSettings } from '@bookpulse/core';
import type { WorkspaceSnapshot } from '../lib/provider';

interface SettingsPageProps {
  snapshot: WorkspaceSnapshot;
  onSaveSettings: (
    patch: Partial<AppSettings> & {
      secrets?: { spApiClientSecret?: string; spApiRefreshToken?: string; keepaApiKey?: string };
    }
  ) => Promise<void>;
  onTestSpApi: (payload: Record<string, unknown>) => Promise<{ status?: string; endpoint?: string }>;
  onTestKeepa: (apiKey?: string) => Promise<{ tokensLeft?: number; refillRate?: number }>;
  onResetDemo: () => Promise<void>;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  snapshot,
  onSaveSettings,
  onTestSpApi,
  onTestKeepa,
  onResetDemo,
}) => {
  const { settings } = snapshot;
  const [storeName, setStoreName] = useState(settings.storeName ?? 'BookPulse Store');
  const [dataMode, setDataMode] = useState(settings.dataMode);
  const [spEnv, setSpEnv] = useState(settings.spApi.environment);
  const [spRegion, setSpRegion] = useState(settings.spApi.region);
  const [marketplaceId, setMarketplaceId] = useState(settings.spApi.marketplaceId);
  const [sellerId, setSellerId] = useState(settings.spApi.sellerId);
  const [clientId, setClientId] = useState(settings.spApi.clientId);
  const [clientSecret, setClientSecret] = useState('');
  const [refreshToken, setRefreshToken] = useState('');
  const [keepaKey, setKeepaKey] = useState('');
  const [keepaDomain, setKeepaDomain] = useState(settings.keepa.domainId);
  const [inboundPerLb, setInboundPerLb] = useState((settings.inboundPerLbCents / 100).toFixed(2));
  const [defaultCost, setDefaultCost] = useState((settings.defaultBuyCostCents / 100).toFixed(2));
  const [peakSeason, setPeakSeason] = useState(settings.peakStorageSeason);

  const [spTestMsg, setSpTestMsg] = useState<string | null>(null);
  const [keepaTestMsg, setKeepaTestMsg] = useState<string | null>(null);

  useEffect(() => {
    setStoreName(settings.storeName ?? 'BookPulse Store');
    setDataMode(settings.dataMode);
    setSpEnv(settings.spApi.environment);
    setSpRegion(settings.spApi.region);
    setMarketplaceId(settings.spApi.marketplaceId);
    setSellerId(settings.spApi.sellerId);
    setClientId(settings.spApi.clientId);
    setKeepaDomain(settings.keepa.domainId);
    setInboundPerLb((settings.inboundPerLbCents / 100).toFixed(2));
    setDefaultCost((settings.defaultBuyCostCents / 100).toFixed(2));
    setPeakSeason(settings.peakStorageSeason);
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveSettings({
      storeName: storeName.trim() || 'BookPulse Store',
      dataMode,
      inboundPerLbCents: Math.round((parseFloat(inboundPerLb) || 0) * 100),
      defaultBuyCostCents: Math.round((parseFloat(defaultCost) || 0) * 100),
      peakStorageSeason: peakSeason,
      spApi: {
        ...settings.spApi,
        environment: spEnv,
        region: spRegion,
        marketplaceId,
        sellerId,
        clientId,
      },
      keepa: {
        ...settings.keepa,
        domainId: keepaDomain,
      },
      secrets: {
        ...(clientSecret ? { spApiClientSecret: clientSecret } : {}),
        ...(refreshToken ? { spApiRefreshToken: refreshToken } : {}),
        ...(keepaKey ? { keepaApiKey: keepaKey } : {}),
      },
    });
    setClientSecret('');
    setRefreshToken('');
    setKeepaKey('');
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
            API Integrations, Credentials &amp; Business Settings
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Plug-and-play Amazon SP-API (LWA OAuth2) + Keepa API + Fee Calculation Defaults
          </p>
        </div>
        <button
          onClick={onResetDemo}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bp-btn-ghost text-xs font-semibold"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset Demo Workspace
        </button>
      </div>

      {/* Mode Banner */}
      <div className="bp-card p-5 flex items-start gap-3">
        <Server className="h-5 w-5 text-brand-600 dark:text-indigo-400 shrink-0 mt-0.5" />
        <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
          <div className="font-bold text-sm text-slate-900 dark:text-slate-100">
            Active Engine:{' '}
            {snapshot.engineKind === 'backend-api'
              ? 'Local/Server Node.js + SQLite Backend'
              : 'GitHub Pages Browser Demo Engine'}
          </div>
          <p>
            On GitHub Pages, everything runs locally in your browser with simulated 365-day market
            streams and persistent local storage. When you obtain your production/sandbox Amazon
            SP-API and Keepa keys, run <code className="font-mono bg-slate-100 dark:bg-[#1C202E] px-1 rounded">npm run dev</code>{' '}
            locally (or deploy <code className="font-mono bg-slate-100 dark:bg-[#1C202E] px-1 rounded">apps/api</code>), paste
            your credentials below, and test live calls immediately.
          </p>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-5">
        {/* SP-API LWA Section */}
        <div className="bp-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-[#232838] pb-3">
            <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-slate-100">
              <KeyRound className="h-4 w-4 text-brand-600 dark:text-indigo-400" />
              Amazon SP-API (LWA OAuth 2.0 — No AWS IAM Required)
            </div>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Secret saved: {settings.spApi.hasClientSecret ? 'Yes' : 'No'} · Refresh Token:{' '}
              {settings.spApi.hasRefreshToken ? 'Yes' : 'No'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">Data Mode</label>
              <select
                value={dataMode}
                onChange={(e) => setDataMode(e.target.value as AppSettings['dataMode'])}
                className="w-full bp-select px-3 py-2 font-semibold"
              >
                <option value="demo">Demo Mode (Local Catalog)</option>
                <option value="hybrid">Hybrid (Live + Fallback)</option>
                <option value="live">Live SP-API + Keepa</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">SP-API Environment</label>
              <select
                value={spEnv}
                onChange={(e) => setSpEnv(e.target.value as 'sandbox' | 'production')}
                className="w-full bp-select px-3 py-2 font-semibold"
              >
                <option value="sandbox">Sandbox</option>
                <option value="production">Production</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">Region</label>
              <select
                value={spRegion}
                onChange={(e) => setSpRegion(e.target.value as 'NA' | 'EU' | 'FE')}
                className="w-full bp-select px-3 py-2 font-semibold"
              >
                <option value="NA">North America (NA)</option>
                <option value="EU">Europe (EU)</option>
                <option value="FE">Far East (FE)</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">Marketplace ID</label>
              <input
                type="text"
                value={marketplaceId}
                onChange={(e) => setMarketplaceId(e.target.value)}
                className="w-full bp-input px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">Seller / Merchant ID</label>
              <input
                type="text"
                value={sellerId}
                onChange={(e) => setSellerId(e.target.value)}
                className="w-full bp-input px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">LWA Client ID</label>
              <input
                type="text"
                placeholder="amzn1.application-oa2-client...."
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className="w-full bp-input px-3 py-2 font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">
                LWA Client Secret (write-only)
              </label>
              <input
                type="password"
                placeholder={settings.spApi.hasClientSecret ? '•••••••• (saved on backend)' : 'amzn1.oa2-cs.v1....'}
                value={clientSecret}
                onChange={(e) => setClientSecret(e.target.value)}
                className="w-full bp-input px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">
                LWA Refresh Token (write-only)
              </label>
              <input
                type="password"
                placeholder={settings.spApi.hasRefreshToken ? '•••••••• (saved on backend)' : 'Atzr|...'}
                value={refreshToken}
                onChange={(e) => setRefreshToken(e.target.value)}
                className="w-full bp-input px-3 py-2 font-mono"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <button
              type="button"
              onClick={async () => {
                setSpTestMsg(null);
                try {
                  const res = await onTestSpApi({
                    clientId,
                    ...(clientSecret ? { clientSecret } : {}),
                    ...(refreshToken ? { refreshToken } : {}),
                    environment: spEnv,
                    region: spRegion,
                    marketplaceId,
                    sellerId,
                  });
                  setSpTestMsg(res.status ?? 'Connected!');
                } catch (err) {
                  setSpTestMsg(err instanceof Error ? err.message : 'Test failed');
                }
              }}
              className="px-3.5 py-2 rounded-xl bp-btn-ghost text-xs font-semibold"
            >
              Test SP-API LWA Auth
            </button>
            {spTestMsg && <div className="text-xs font-medium text-brand-700 dark:text-indigo-300">{spTestMsg}</div>}
          </div>
        </div>

        {/* Keepa API Section */}
        <div className="bp-card p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#232838] pb-3">
            <div className="font-bold text-sm text-slate-900 dark:text-slate-100">Keepa API Token Bucket</div>
            <div className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Tokens Left: <strong className="text-slate-900 dark:text-slate-200">{settings.keepa.tokensLeft}</strong> ({settings.keepa.refillRatePerMin}
              /min)
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">Keepa API Key</label>
              <input
                type="password"
                placeholder={settings.keepa.hasApiKey ? '•••••••• (saved on backend)' : 'Enter Keepa API key'}
                value={keepaKey}
                onChange={(e) => setKeepaKey(e.target.value)}
                className="w-full bp-input px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">Amazon Domain</label>
              <select
                value={keepaDomain}
                onChange={(e) => setKeepaDomain(Number(e.target.value))}
                className="w-full bp-select px-3 py-2 font-semibold"
              >
                <option value={1}>1 — amazon.com (US)</option>
                <option value={2}>2 — amazon.co.uk (UK)</option>
                <option value={3}>3 — amazon.de (DE)</option>
                <option value={6}>6 — amazon.ca (CA)</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={async () => {
                setKeepaTestMsg(null);
                try {
                  const res = await onTestKeepa(keepaKey || undefined);
                  setKeepaTestMsg(
                    `Keepa OK · Tokens Left: ${res.tokensLeft} (${res.refillRate}/min)`
                  );
                } catch (err) {
                  setKeepaTestMsg(err instanceof Error ? err.message : 'Test failed');
                }
              }}
              className="px-3.5 py-2 rounded-xl bp-btn-ghost text-xs font-semibold"
            >
              Test Keepa API Key
            </button>
            {keepaTestMsg && <div className="text-xs font-medium text-brand-700 dark:text-indigo-300">{keepaTestMsg}</div>}
          </div>
        </div>

        {/* Business & Fee Defaults */}
        <div className="bp-card p-5 space-y-3 text-xs">
          <div className="font-bold text-sm text-slate-900 dark:text-slate-100">Store &amp; FBA Fee Defaults</div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-center">
            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">Store Display Name</label>
              <input
                type="text"
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                className="w-full bp-input px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">Default Buy Cost ($)</label>
              <input
                type="number"
                step="0.25"
                value={defaultCost}
                onChange={(e) => setDefaultCost(e.target.value)}
                className="w-full bp-input px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">Inbound Freight ($/lb)</label>
              <input
                type="number"
                step="0.05"
                value={inboundPerLb}
                onChange={(e) => setInboundPerLb(e.target.value)}
                className="w-full bp-input px-3 py-2"
              />
            </div>
            <label className="inline-flex items-center gap-2 pt-4 font-semibold text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={peakSeason}
                onChange={(e) => setPeakSeason(e.target.checked)}
              />
              Peak Storage (Oct–Dec)
            </label>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-600 dark:bg-indigo-500 text-white text-sm font-bold hover:bg-brand-700 dark:hover:bg-indigo-400"
          >
            <CheckCircle2 className="h-4 w-4" />
            Save All Settings
          </button>
        </div>
      </form>
    </div>
  );
};
