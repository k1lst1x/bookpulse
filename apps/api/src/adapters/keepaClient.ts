import { decodeKeepaCsvStream } from '@bookpulse/core';

export interface KeepaClientOptions {
  apiKey: string;
  domainId?: number;
  fetchFn?: typeof fetch;
}

export interface KeepaTokenStatus {
  tokensLeft: number;
  refillIn: number;
  refillRate: number;
  tokenFlowReduction?: number;
}

/**
 * Clean-room Keepa API client with token bucket monitoring and csv[0..35] decoding.
 */
export class KeepaClient {
  private apiKey: string;
  private domainId: number;
  private fetchFn: typeof fetch;
  public lastTokenStatus: KeepaTokenStatus = {
    tokensLeft: 0,
    refillIn: 60000,
    refillRate: 0,
  };

  constructor(options: KeepaClientOptions) {
    this.apiKey = options.apiKey;
    this.domainId = options.domainId ?? 1;
    this.fetchFn = options.fetchFn ?? fetch;
  }

  private updateTokenStatus(payload: Partial<KeepaTokenStatus>) {
    if (typeof payload.tokensLeft === 'number') {
      this.lastTokenStatus = {
        tokensLeft: payload.tokensLeft,
        refillIn: payload.refillIn ?? this.lastTokenStatus.refillIn,
        refillRate: payload.refillRate ?? this.lastTokenStatus.refillRate,
      };
    }
  }

  async checkTokens(): Promise<KeepaTokenStatus> {
    if (!this.apiKey) throw new Error('Keepa API key is required.');
    const res = await this.fetchFn(`https://api.keepa.com/token?key=${encodeURIComponent(this.apiKey)}`);
    const json = (await res.json()) as KeepaTokenStatus & { error?: { message?: string } };
    if (!res.ok || json.error) {
      throw new Error(`Keepa token check failed (${res.status}): ${json.error?.message || 'Invalid key'}`);
    }
    this.updateTokenStatus(json);
    return this.lastTokenStatus;
  }

  async fetchProducts(asins: string[], statsDays = 180, offers = 20) {
    if (!this.apiKey) throw new Error('Keepa API key is required.');
    const qs = new URLSearchParams({
      key: this.apiKey,
      domain: String(this.domainId),
      asin: asins.join(','),
      stats: String(statsDays),
      offers: String(offers),
      buybox: '1',
    });
    const res = await this.fetchFn(`https://api.keepa.com/product?${qs.toString()}`);
    const json = (await res.json()) as KeepaTokenStatus & {
      products?: Array<{
        asin: string;
        title?: string;
        csv?: Array<number[] | null>;
        stats?: Record<string, unknown>;
      }>;
      error?: { message?: string };
    };
    if (!res.ok || json.error) {
      throw new Error(`Keepa product query failed (${res.status}): ${json.error?.message || 'Error'}`);
    }
    this.updateTokenStatus(json);

    return (json.products ?? []).map((p) => ({
      asin: p.asin,
      title: p.title ?? '',
      amazonSeries: decodeKeepaCsvStream(p.csv?.[0]),
      newSeries: decodeKeepaCsvStream(p.csv?.[1]),
      usedSeries: decodeKeepaCsvStream(p.csv?.[2]),
      salesRankSeries: decodeKeepaCsvStream(p.csv?.[3]),
      buyBoxSeries: decodeKeepaCsvStream(p.csv?.[18]),
      stats: p.stats ?? null,
    }));
  }
}
