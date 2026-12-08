import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  buildSeedCatalog,
  buildSeedInventory,
  DEFAULT_ALERTS,
  DEFAULT_DAILY_SALES,
  DEFAULT_REFUND_CLAIMS,
  DEFAULT_REMOVAL_ORDERS,
  DEFAULT_REPRICER_RULES,
  DEFAULT_SCAN_HISTORY,
  DEFAULT_SETTINGS,
  DEFAULT_SHIPMENTS,
  DEFAULT_SOLD_TODAY,
  DEFAULT_TASKS,
  DEFAULT_TRIGGERS,
  type AppSettings,
  type BookProduct,
  type DailySalesPoint,
  type DashboardTask,
  type FbaShipmentBatch,
  type InventoryItem,
  type PriceAlertRule,
  type RefundClaim,
  type RemovalOrder,
  type RepriceAuditEntry,
  type RepricerRule,
  type ScanHistoryItem,
  type SoldTodayRecord,
  type TriggerCondition,
} from '@bookpulse/core';

export interface SecretCredentials {
  spApiClientSecret: string;
  spApiRefreshToken: string;
  keepaApiKey: string;
}

export interface WorkspaceState {
  settings: AppSettings;
  catalog: BookProduct[];
  inventory: InventoryItem[];
  triggers: TriggerCondition[];
  repricerRules: RepricerRule[];
  repriceAudit: RepriceAuditEntry[];
  refundClaims: RefundClaim[];
  removalOrders: RemovalOrder[];
  alerts: PriceAlertRule[];
  shipments: FbaShipmentBatch[];
  tasks: DashboardTask[];
  scanHistory: ScanHistoryItem[];
  soldToday: SoldTodayRecord[];
  dailySales: DailySalesPoint[];
}

export class BookPulseStore {
  private db: DatabaseSync;

  constructor(sqlitePath: string) {
    if (sqlitePath !== ':memory:') {
      mkdirSync(dirname(sqlitePath), { recursive: true });
    }
    this.db = new DatabaseSync(sqlitePath);
    this.initSchema();
    this.ensureSeeded();
  }

  private initSchema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS state_buckets (
        bucket_key TEXT PRIMARY KEY,
        payload TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS secrets_store (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        sp_api_client_secret TEXT NOT NULL DEFAULT '',
        sp_api_refresh_token TEXT NOT NULL DEFAULT '',
        keepa_api_key TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL
      );
    `);
  }

  private writeBucket(key: string, value: unknown) {
    const stmt = this.db.prepare(`
      INSERT INTO state_buckets (bucket_key, payload, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(bucket_key) DO UPDATE SET
        payload = excluded.payload,
        updated_at = excluded.updated_at
    `);
    stmt.run(key, JSON.stringify(value), new Date().toISOString());
  }

  private readBucket<T>(key: string): T | null {
    const row = this.db
      .prepare('SELECT payload FROM state_buckets WHERE bucket_key = ?')
      .get(key) as { payload: string } | undefined;
    if (!row) return null;
    return JSON.parse(row.payload) as T;
  }

  private ensureSeeded() {
    const existing = this.readBucket<AppSettings>('settings');
    if (!existing) {
      this.resetToSeed();
    }
    const secretRow = this.db.prepare('SELECT id FROM secrets_store WHERE id = 1').get();
    if (!secretRow) {
      this.db
        .prepare(
          `INSERT INTO secrets_store (id, sp_api_client_secret, sp_api_refresh_token, keepa_api_key, updated_at)
           VALUES (1, ?, ?, ?, ?)`
        )
        .run(
          process.env.SP_API_CLIENT_SECRET ?? '',
          process.env.SP_API_REFRESH_TOKEN ?? '',
          process.env.KEEPA_API_KEY ?? '',
          new Date().toISOString()
        );
    }
  }

  resetToSeed(): WorkspaceState {
    const catalog = buildSeedCatalog();
    const inventory = buildSeedInventory(catalog);
    const settings: AppSettings = structuredClone(DEFAULT_SETTINGS);
    if (process.env.DATA_MODE === 'live' || process.env.DATA_MODE === 'hybrid') {
      settings.dataMode = process.env.DATA_MODE;
    }
    if (process.env.SP_API_CLIENT_ID) settings.spApi.clientId = process.env.SP_API_CLIENT_ID;
    if (process.env.SP_API_SELLER_ID) settings.spApi.sellerId = process.env.SP_API_SELLER_ID;
    if (process.env.SP_API_MARKETPLACE_ID)
      settings.spApi.marketplaceId = process.env.SP_API_MARKETPLACE_ID;
    if (process.env.SP_API_ENV === 'production') settings.spApi.environment = 'production';
    if (process.env.SP_API_CLIENT_SECRET) settings.spApi.hasClientSecret = true;
    if (process.env.SP_API_REFRESH_TOKEN) settings.spApi.hasRefreshToken = true;
    if (process.env.KEEPA_API_KEY) settings.keepa.hasApiKey = true;

    const state: WorkspaceState = {
      settings,
      catalog,
      inventory,
      triggers: structuredClone(DEFAULT_TRIGGERS),
      repricerRules: structuredClone(DEFAULT_REPRICER_RULES),
      repriceAudit: [],
      refundClaims: structuredClone(DEFAULT_REFUND_CLAIMS),
      removalOrders: structuredClone(DEFAULT_REMOVAL_ORDERS),
      alerts: structuredClone(DEFAULT_ALERTS),
      shipments: structuredClone(DEFAULT_SHIPMENTS),
      tasks: structuredClone(DEFAULT_TASKS),
      scanHistory: structuredClone(DEFAULT_SCAN_HISTORY),
      soldToday: structuredClone(DEFAULT_SOLD_TODAY),
      dailySales: structuredClone(DEFAULT_DAILY_SALES),
    };

    for (const [k, v] of Object.entries(state)) {
      this.writeBucket(k, v);
    }
    return state;
  }

  getState(): WorkspaceState {
    return {
      settings: this.readBucket('settings') ?? structuredClone(DEFAULT_SETTINGS),
      catalog: this.readBucket('catalog') ?? buildSeedCatalog(),
      inventory: this.readBucket('inventory') ?? [],
      triggers: this.readBucket('triggers') ?? structuredClone(DEFAULT_TRIGGERS),
      repricerRules: this.readBucket('repricerRules') ?? structuredClone(DEFAULT_REPRICER_RULES),
      repriceAudit: this.readBucket('repriceAudit') ?? [],
      refundClaims: this.readBucket('refundClaims') ?? structuredClone(DEFAULT_REFUND_CLAIMS),
      removalOrders: this.readBucket('removalOrders') ?? structuredClone(DEFAULT_REMOVAL_ORDERS),
      alerts: this.readBucket('alerts') ?? structuredClone(DEFAULT_ALERTS),
      shipments: this.readBucket('shipments') ?? structuredClone(DEFAULT_SHIPMENTS),
      tasks: this.readBucket('tasks') ?? structuredClone(DEFAULT_TASKS),
      scanHistory: this.readBucket('scanHistory') ?? structuredClone(DEFAULT_SCAN_HISTORY),
      soldToday: this.readBucket('soldToday') ?? structuredClone(DEFAULT_SOLD_TODAY),
      dailySales: this.readBucket('dailySales') ?? structuredClone(DEFAULT_DAILY_SALES),
    };
  }

  saveBucket<K extends keyof WorkspaceState>(key: K, value: WorkspaceState[K]) {
    this.writeBucket(key, value);
  }

  getSecrets(): SecretCredentials {
    const row = this.db
      .prepare(
        'SELECT sp_api_client_secret, sp_api_refresh_token, keepa_api_key FROM secrets_store WHERE id = 1'
      )
      .get() as
      | {
          sp_api_client_secret: string;
          sp_api_refresh_token: string;
          keepa_api_key: string;
        }
      | undefined;

    return {
      spApiClientSecret: row?.sp_api_client_secret ?? '',
      spApiRefreshToken: row?.sp_api_refresh_token ?? '',
      keepaApiKey: row?.keepa_api_key ?? '',
    };
  }

  updateSecrets(patch: Partial<SecretCredentials>) {
    const current = this.getSecrets();
    const next = {
      spApiClientSecret: patch.spApiClientSecret ?? current.spApiClientSecret,
      spApiRefreshToken: patch.spApiRefreshToken ?? current.spApiRefreshToken,
      keepaApiKey: patch.keepaApiKey ?? current.keepaApiKey,
    };
    this.db
      .prepare(
        `UPDATE secrets_store
         SET sp_api_client_secret = ?, sp_api_refresh_token = ?, keepa_api_key = ?, updated_at = ?
         WHERE id = 1`
      )
      .run(next.spApiClientSecret, next.spApiRefreshToken, next.keepaApiKey, new Date().toISOString());

    const settings = this.readBucket<AppSettings>('settings') ?? structuredClone(DEFAULT_SETTINGS);
    settings.spApi.hasClientSecret = Boolean(next.spApiClientSecret);
    settings.spApi.hasRefreshToken = Boolean(next.spApiRefreshToken);
    settings.keepa.hasApiKey = Boolean(next.keepaApiKey);
    this.saveBucket('settings', settings);
    return settings;
  }

  close() {
    this.db.close();
  }
}
