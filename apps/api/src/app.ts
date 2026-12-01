import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { URL } from 'node:url';
import type { ProductFinderQuery } from '@bookpulse/core';
import type { BookPulseService } from './service.js';

function sendJson(res: ServerResponse, status: number, body: unknown) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  });
  res.end(payload);
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw) as Record<string, unknown>;
}

export function createApiServer(service: BookPulseService) {
  return createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      });
      res.end();
      return;
    }

    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const path = reqUrl.pathname;
    const method = req.method || 'GET';

    try {
      if (method === 'GET' && path === '/api/health') {
        sendJson(res, 200, { ok: true, service: 'bookpulse-api', ts: new Date().toISOString() });
        return;
      }

      if (method === 'GET' && path === '/api/bootstrap') {
        sendJson(res, 200, service.getBootstrap());
        return;
      }

      if (method === 'GET' && path === '/api/dashboard') {
        sendJson(res, 200, service.getDashboardSummary());
        return;
      }

      if (method === 'POST' && path === '/api/scout/scan') {
        const body = await readJsonBody(req);
        const query = String(body.query ?? '');
        const result = await service.lookupAndScan({
          query,
          buyCostCents: typeof body.buyCostCents === 'number' ? body.buyCostCents : undefined,
          channel: body.channel === 'FBM' ? 'FBM' : body.channel === 'FBA' ? 'FBA' : undefined,
          condition: body.condition === 'NEW' ? 'NEW' : body.condition === 'USED' ? 'USED' : undefined,
          customListPriceCents:
            typeof body.customListPriceCents === 'number' ? body.customListPriceCents : undefined,
          recordHistory: body.recordHistory !== false,
        });
        if (!result) {
          sendJson(res, 404, { error: `No book found matching "${query}"` });
          return;
        }
        sendJson(res, 200, result);
        return;
      }

      if (method === 'GET' && path.startsWith('/api/keepa/product/')) {
        const asin = decodeURIComponent(path.replace('/api/keepa/product/', ''));
        const detail = service.getProductAnalytics(asin);
        if (!detail) {
          sendJson(res, 404, { error: 'ASIN not found' });
          return;
        }
        sendJson(res, 200, detail);
        return;
      }

      if (method === 'POST' && path === '/api/keepa/finder') {
        const body = (await readJsonBody(req)) as ProductFinderQuery;
        sendJson(res, 200, { items: service.runFinder(body) });
        return;
      }

      if (method === 'GET' && path === '/api/keepa/deals') {
        const minDropPct = Number(reqUrl.searchParams.get('minDropPct') ?? '15');
        const interval = reqUrl.searchParams.get('interval') === '30d' ? '30d' : '7d';
        const categoryId = reqUrl.searchParams.get('categoryId') || undefined;
        const maxRankParam = reqUrl.searchParams.get('maxRank');
        const maxRank = maxRankParam ? Number(maxRankParam) : undefined;
        const cond = (reqUrl.searchParams.get('condition') || 'ALL') as
          | 'ALL'
          | 'NEW'
          | 'USED'
          | 'WAREHOUSE';
        sendJson(res, 200, {
          items: service.runDeals({ minDropPct, interval, categoryId, maxRank, condition: cond }),
        });
        return;
      }

      if (method === 'POST' && path === '/api/lister/publish') {
        const body = await readJsonBody(req);
        const result = service.publishListing(body as unknown as Parameters<BookPulseService['publishListing']>[0]);
        sendJson(res, 201, result);
        return;
      }

      if (method === 'PATCH' && path.startsWith('/api/inventory/')) {
        const sku = decodeURIComponent(path.replace('/api/inventory/', ''));
        const body = await readJsonBody(req);
        const updated = service.updateInventoryItem(sku, body);
        if (!updated) {
          sendJson(res, 404, { error: 'SKU not found' });
          return;
        }
        sendJson(res, 200, updated);
        return;
      }

      if (method === 'POST' && path === '/api/inventory/bulk') {
        const body = await readJsonBody(req);
        const result = service.bulkInventoryAction(
          body as unknown as Parameters<BookPulseService['bulkInventoryAction']>[0]
        );
        sendJson(res, 200, result);
        return;
      }

      if (method === 'POST' && path === '/api/repricer/run') {
        const body = await readJsonBody(req);
        const skus = Array.isArray(body.skus) ? (body.skus as string[]) : undefined;
        const result = await service.runRepriceCycle(skus);
        sendJson(res, 200, result);
        return;
      }

      if (method === 'POST' && path === '/api/repricer/rules') {
        const body = await readJsonBody(req);
        const rules = service.saveRepricerRule(
          body as unknown as Parameters<BookPulseService['saveRepricerRule']>[0]
        );
        sendJson(res, 200, { rules });
        return;
      }

      if (method === 'POST' && path === '/api/triggers') {
        const body = await readJsonBody(req);
        const triggers = service.saveTrigger(
          body as unknown as Parameters<BookPulseService['saveTrigger']>[0]
        );
        sendJson(res, 200, { triggers });
        return;
      }

      if (method === 'DELETE' && path.startsWith('/api/triggers/')) {
        const id = decodeURIComponent(path.replace('/api/triggers/', ''));
        sendJson(res, 200, { triggers: service.deleteTrigger(id) });
        return;
      }

      if (method === 'POST' && path.startsWith('/api/refunds/') && path.endsWith('/submit')) {
        const id = decodeURIComponent(path.replace('/api/refunds/', '').replace('/submit', ''));
        const claim = service.submitRefundClaim(id);
        if (!claim) {
          sendJson(res, 404, { error: 'Claim not found' });
          return;
        }
        sendJson(res, 200, claim);
        return;
      }

      if (method === 'POST' && path === '/api/alerts') {
        const body = await readJsonBody(req);
        const alert = service.createAlert(
          body as unknown as Parameters<BookPulseService['createAlert']>[0]
        );
        sendJson(res, 201, alert);
        return;
      }

      if (method === 'DELETE' && path.startsWith('/api/alerts/')) {
        const id = decodeURIComponent(path.replace('/api/alerts/', ''));
        sendJson(res, 200, { alerts: service.deleteAlert(id) });
        return;
      }

      if (method === 'POST' && path === '/api/tasks') {
        const body = await readJsonBody(req);
        const task = service.addTask(body as unknown as Parameters<BookPulseService['addTask']>[0]);
        sendJson(res, 201, task);
        return;
      }

      if (method === 'POST' && path.startsWith('/api/tasks/') && path.endsWith('/toggle')) {
        const id = decodeURIComponent(path.replace('/api/tasks/', '').replace('/toggle', ''));
        sendJson(res, 200, { tasks: service.toggleTask(id) });
        return;
      }

      if (method === 'PATCH' && path === '/api/settings') {
        const body = await readJsonBody(req);
        const settings = service.updateSettings(body);
        sendJson(res, 200, settings);
        return;
      }

      if (method === 'POST' && path === '/api/settings/test-sp-api') {
        const body = await readJsonBody(req);
        const result = await service.testSpApiConnection(body);
        sendJson(res, 200, result);
        return;
      }

      if (method === 'POST' && path === '/api/settings/test-keepa') {
        const body = await readJsonBody(req);
        const result = await service.testKeepaConnection(
          typeof body.apiKey === 'string' ? body.apiKey : undefined
        );
        sendJson(res, 200, result);
        return;
      }

      if (method === 'POST' && path === '/api/settings/sync-offline-db') {
        sendJson(res, 200, service.syncOfflineDb());
        return;
      }

      if (method === 'POST' && path === '/api/demo/reset') {
        sendJson(res, 200, service.resetDemo());
        return;
      }

      sendJson(res, 404, { error: `Route not found: ${method} ${path}` });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Internal server error';
      sendJson(res, 400, { error: message });
    }
  });
}
