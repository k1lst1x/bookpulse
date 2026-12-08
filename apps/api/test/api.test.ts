import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { BookPulseStore } from '../dist/db.js';
import { BookPulseService } from '../dist/service.js';
import { createApiServer } from '../dist/app.js';
import { SpApiClient } from '../dist/adapters/spApiClient.js';
import { KeepaClient } from '../dist/adapters/keepaClient.js';

describe('SP-API and Keepa adapters', () => {
  it('exchanges LWA refresh_token and calls SP-API with x-amz-access-token + 429 retry', async () => {
    let calls = 0;
    let pricingAttempts = 0;
    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      calls++;
      if (url.startsWith('https://api.amazon.com/auth/o2/token')) {
        return new Response(
          JSON.stringify({ access_token: 'Atza|mock-token', token_type: 'bearer', expires_in: 3600 }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/catalog/2022-04-01/items/')) {
        assert.equal((init?.headers as Record<string, string>)['x-amz-access-token'], 'Atza|mock-token');
        return new Response(JSON.stringify({ asin: '1491950358', summaries: [{ itemName: 'DDIA' }] }), {
          status: 200,
        });
      }
      if (url.includes('/batches/products/pricing/')) {
        pricingAttempts++;
        if (pricingAttempts === 1) {
          return new Response(JSON.stringify({ message: 'TooManyRequests' }), { status: 429 });
        }
        return new Response(JSON.stringify({ responses: [{ status: { statusCode: 200 } }] }), {
          status: 200,
        });
      }
      return new Response('{}', { status: 404 });
    };

    const client = new SpApiClient(
      {
        environment: 'sandbox',
        region: 'NA',
        marketplaceId: 'ATVPDKIKX0DER',
        sellerId: 'A19F4M2PQ90WZT',
        clientId: 'amzn1.application-oa2-client.test',
        clientSecret: 'amzn1.oa2-cs.v1.test',
        refreshToken: 'Atzr|test-refresh',
      },
      { fetchFn: mockFetch, baseDelayMs: 5 }
    );

    assert.equal(client.getBaseUrl(), 'https://sandbox.sellingpartnerapi-na.amazon.com');
    const catalogRes = await client.getCatalogItem('1491950358');
    assert.equal(catalogRes.data.asin, '1491950358');

    const pricingRes = await client.getCompetitiveSummary(['1491950358']);
    assert.ok(Array.isArray(pricingRes.data.responses));
    assert.equal(pricingAttempts, 2);
    assert.equal(calls, 4); // 1 LWA + 1 catalog (cached token) + 2 pricing (429 retry)
  });

  it('parses Keepa product csv arrays and tracks token bucket', async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes('/token?')) {
        return new Response(JSON.stringify({ tokensLeft: 1180, refillIn: 45000, refillRate: 20 }), {
          status: 200,
        });
      }
      return new Response(
        JSON.stringify({
          tokensLeft: 1179,
          refillIn: 44000,
          refillRate: 20,
          products: [
            {
              asin: '1491950358',
              title: 'Designing Data-Intensive Applications',
              csv: [[7500000, 4499], [7500000, 4299], [7500000, 3199], [7500000, 1850]],
            },
          ],
        }),
        { status: 200 }
      );
    };

    const keepa = new KeepaClient({ apiKey: 'test-keepa-key', domainId: 1, fetchFn: mockFetch });
    const status = await keepa.checkTokens();
    assert.equal(status.tokensLeft, 1180);
    const products = await keepa.fetchProducts(['1491950358']);
    assert.equal(products.length, 1);
    assert.equal(products[0].usedSeries[0].value, 3199);
    assert.equal(keepa.lastTokenStatus.tokensLeft, 1179);
  });
});

describe('BookPulse REST API + SQLite integration', () => {
  let store: BookPulseStore;
  let server: ReturnType<typeof createApiServer>;
  let baseUrl = '';

  before(async () => {
    store = new BookPulseStore(':memory:');
    const service = new BookPulseService(store);
    server = createApiServer(service);
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    store.close();
  });

  it('serves bootstrap, health, and dashboard stats', async () => {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const bootRes = await fetch(`${baseUrl}/api/bootstrap`);
    assert.equal(bootRes.status, 200);
    const boot = (await bootRes.json()) as {
      catalog: unknown[];
      inventory: unknown[];
      settings: { storeName?: string };
      dashboard: {
        inventoryUnits: { total: number };
        minMaxReport: { activeSkus: number; atMinCount: number };
        buyBoxReport: { winPct: number; lostPct: number; noBuyBoxPct: number };
        distribution: { fbaPct: number; fbmPct: number; newPct: number; usedPct: number };
        ageReport: { bySkus: { '0-6m': number; '6-12m': number; '12m+': number } };
        asrReport: { bySkus: { '0-500k': number; '500k-1m': number; '1m-2m': number; '2m+': number } };
        repricingReport: { repricesToday: number };
        dailySales: Array<{ date: string; revenueCents: number; units: number }>;
      };
    };
    assert.ok(boot.catalog.length >= 25);
    assert.ok(boot.inventory.length >= 20);
    assert.ok(boot.dashboard.inventoryUnits.total > 0);
    assert.ok(boot.dashboard.minMaxReport.activeSkus >= 20);
    assert.ok(boot.dashboard.minMaxReport.atMinCount >= 1);
    assert.equal(boot.dashboard.distribution.fbaPct + boot.dashboard.distribution.fbmPct, 100);
    assert.equal(boot.dashboard.distribution.newPct + boot.dashboard.distribution.usedPct, 100);
    assert.ok(boot.dashboard.dailySales.length >= 7);

    const dashRes = await fetch(`${baseUrl}/api/dashboard`);
    assert.equal(dashRes.status, 200);
    const dash = (await dashRes.json()) as typeof boot.dashboard;
    assert.equal(dash.minMaxReport.activeSkus, boot.dashboard.minMaxReport.activeSkus);
    assert.ok(dash.ageReport.bySkus['12m+'] >= 1);
    assert.equal(
      dash.asrReport.bySkus['0-500k'] +
        dash.asrReport.bySkus['500k-1m'] +
        dash.asrReport.bySkus['1m-2m'] +
        dash.asrReport.bySkus['2m+'],
      dash.minMaxReport.activeSkus
    );

    const patchRes = await fetch(`${baseUrl}/api/settings`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ storeName: 'BookPulse Test Store' }),
    });
    assert.equal(patchRes.status, 200);
    const updatedSettings = (await patchRes.json()) as { storeName?: string };
    assert.equal(updatedSettings.storeName, 'BookPulse Test Store');

    // Restore default storeName for clean state
    await fetch(`${baseUrl}/api/settings`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ storeName: boot.settings.storeName ?? 'ANZ Holding' }),
    });
  });

  it('scans ISBN-13 barcode, publishes listing to FBA batch, runs repricer, and submits refund claim', async () => {
    const scanRes = await fetch(`${baseUrl}/api/scout/scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: '9781491950357', buyCostCents: 400, channel: 'FBA', condition: 'USED' }),
    });
    assert.equal(scanRes.status, 200);
    const scan = (await scanRes.json()) as { product: { asin: string }; evaluation: { verdict: string } };
    assert.equal(scan.product.asin, '1491950358');
    assert.equal(scan.evaluation.verdict, 'STRONG_BUY');

    const listRes = await fetch(`${baseUrl}/api/lister/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        asin: '1491950358',
        condition: 'USED_VERY_GOOD',
        conditionNote: 'Clean test copy',
        channel: 'FBA',
        qty: 2,
        buyCostCents: 400,
        listPriceCents: 3490,
        shelfLocation: 'FBA-TEST',
      }),
    });
    assert.equal(listRes.status, 201);

    const repriceRes = await fetch(`${baseUrl}/api/repricer/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(repriceRes.status, 200);
    const repriced = (await repriceRes.json()) as { repricedCount: number };
    assert.ok(repriced.repricedCount >= 1);

    const patchInvRes = await fetch(`${baseUrl}/api/inventory/BP-KNTH-023`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPriceCents: 6500, manualPriceLock: true }),
    });
    assert.equal(patchInvRes.status, 200);
    const updatedKnuth = (await patchInvRes.json()) as { tags: string[] };
    assert.equal(updatedKnuth.tags.includes('HIGH_PRICE_ALERT'), false);
    assert.equal(updatedKnuth.tags.includes('MANUAL_LOCK'), true);

    const claimRes = await fetch(`${baseUrl}/api/refunds/CLM-2041/submit`, { method: 'POST' });
    assert.equal(claimRes.status, 200);
    const claim = (await claimRes.json()) as { status: string; caseId: string };
    assert.equal(claim.status, 'SUBMITTED');
    assert.ok(claim.caseId.startsWith('AMZ-CASE-'));
  });

  it('masks secrets in PATCH /api/settings and GET /api/bootstrap while storing them safely', async () => {
    const res = await fetch(`${baseUrl}/api/settings`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        spApi: { clientId: 'amzn1.application-oa2-client.abc' },
        secrets: { spApiClientSecret: 'super-secret-value', keepaApiKey: 'keepa-secret-key' },
      }),
    });
    assert.equal(res.status, 200);
    const settings = (await res.json()) as {
      spApi: { clientId: string; hasClientSecret: boolean };
      keepa: { hasApiKey: boolean };
      [k: string]: unknown;
    };
    assert.equal(settings.spApi.hasClientSecret, true);
    assert.equal(settings.keepa.hasApiKey, true);
    assert.equal(JSON.stringify(settings).includes('super-secret-value'), false);
    assert.equal(JSON.stringify(settings).includes('keepa-secret-key'), false);

    const bootRes = await fetch(`${baseUrl}/api/bootstrap`);
    const bootText = await bootRes.text();
    assert.equal(bootText.includes('super-secret-value'), false);
    assert.equal(bootText.includes('keepa-secret-key'), false);
  });

  it('supports Keepa Finder, Deals, Product Detail, Alerts, Tasks, Bulk Removal, and Demo Reset', async () => {
    const finderRes = await fetch(`${baseUrl}/api/keepa/finder`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ maxAsr: 150000, minSoldDays: 15 }),
    });
    assert.equal(finderRes.status, 200);
    const finder = (await finderRes.json()) as { items: Array<{ asin: string }> };
    assert.ok(finder.items.length >= 3);

    const dealsRes = await fetch(`${baseUrl}/api/keepa/deals?minDropPct=20&interval=7d`);
    assert.equal(dealsRes.status, 200);
    const deals = (await dealsRes.json()) as { items: unknown[] };
    assert.ok(deals.items.length >= 3);

    const detailRes = await fetch(`${baseUrl}/api/keepa/product/1491950358`);
    assert.equal(detailRes.status, 200);
    const detail = (await detailRes.json()) as { product: { asin: string }; stats: { buyBox: { avg30: number } } };
    assert.equal(detail.product.asin, '1491950358');
    assert.ok(detail.stats.buyBox.avg30 > 0);

    const alertRes = await fetch(`${baseUrl}/api/alerts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        asin: '1491950358',
        title: 'DDIA',
        metric: 'USED',
        targetValue: 2200,
        notifyEmail: true,
        notifyTelegram: false,
        notifyWebhook: false,
      }),
    });
    assert.equal(alertRes.status, 201);
    const createdAlert = (await alertRes.json()) as { id: string };

    const delAlertRes = await fetch(`${baseUrl}/api/alerts/${createdAlert.id}`, { method: 'DELETE' });
    assert.equal(delAlertRes.status, 200);

    const taskRes = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Verify removal queue', category: 'INVENTORY', priority: 'HIGH' }),
    });
    assert.equal(taskRes.status, 201);
    const createdTask = (await taskRes.json()) as { id: string };

    const toggleRes = await fetch(`${baseUrl}/api/tasks/${createdTask.id}/toggle`, { method: 'POST' });
    assert.equal(toggleRes.status, 200);

    const bulkRes = await fetch(`${baseUrl}/api/inventory/bulk`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ skus: ['BP-MILL-018'], action: 'CREATE_REMOVAL', removalType: 'RETURN' }),
    });
    assert.equal(bulkRes.status, 200);
    const bulk = (await bulkRes.json()) as { updatedCount: number; removalOrder: { id: string } };
    assert.equal(bulk.updatedCount, 1);
    assert.ok(bulk.removalOrder.id.startsWith('REM-'));

    const resetRes = await fetch(`${baseUrl}/api/demo/reset`, { method: 'POST' });
    assert.equal(resetRes.status, 200);
  });
});
