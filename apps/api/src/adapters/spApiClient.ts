export type SpApiRegion = 'NA' | 'EU' | 'FE';
export type SpApiEnvironment = 'sandbox' | 'production';

export interface SpApiCredentials {
  environment: SpApiEnvironment;
  region: SpApiRegion;
  marketplaceId: string;
  sellerId: string;
  clientId: string;
  clientSecret: string;
  refreshToken?: string;
}

export interface LwaTokenResponse {
  access_token: string;
  refresh_token?: string;
  token_type: string;
  expires_in: number;
}

const REGION_HOSTS: Record<SpApiRegion, { prod: string; sandbox: string }> = {
  NA: {
    prod: 'https://sellingpartnerapi-na.amazon.com',
    sandbox: 'https://sandbox.sellingpartnerapi-na.amazon.com',
  },
  EU: {
    prod: 'https://sellingpartnerapi-eu.amazon.com',
    sandbox: 'https://sandbox.sellingpartnerapi-eu.amazon.com',
  },
  FE: {
    prod: 'https://sellingpartnerapi-fe.amazon.com',
    sandbox: 'https://sandbox.sellingpartnerapi-fe.amazon.com',
  },
};

export interface SpApiClientOptions {
  fetchFn?: typeof fetch;
  maxRetries?: number;
  baseDelayMs?: number;
}

/**
 * Clean-room Amazon SP-API client using LWA-only OAuth 2.0 (no AWS IAM SigV4).
 * Ready for Sandbox and Production plug-and-play credentials.
 */
export class SpApiClient {
  private creds: SpApiCredentials;
  private fetchFn: typeof fetch;
  private maxRetries: number;
  private baseDelayMs: number;
  private cachedAccessToken: string | null = null;
  private cachedTokenExpiresAt = 0;

  constructor(creds: SpApiCredentials, options: SpApiClientOptions = {}) {
    this.creds = creds;
    this.fetchFn = options.fetchFn ?? fetch;
    this.maxRetries = options.maxRetries ?? 3;
    this.baseDelayMs = options.baseDelayMs ?? 250;
  }

  getBaseUrl(): string {
    const hosts = REGION_HOSTS[this.creds.region] ?? REGION_HOSTS.NA;
    return this.creds.environment === 'production' ? hosts.prod : hosts.sandbox;
  }

  /**
   * Exchanges Refresh Token (or Client Credentials for grantless endpoints) at LWA.
   */
  async getAccessToken(grantlessScope?: string): Promise<LwaTokenResponse> {
    if (!this.creds.clientId || !this.creds.clientSecret) {
      throw new Error('SP-API Client ID and Client Secret are required.');
    }
    if (!grantlessScope && this.cachedAccessToken && Date.now() < this.cachedTokenExpiresAt) {
      return {
        access_token: this.cachedAccessToken,
        token_type: 'bearer',
        expires_in: Math.round((this.cachedTokenExpiresAt - Date.now()) / 1000),
      };
    }

    const params = new URLSearchParams();
    if (grantlessScope) {
      params.set('grant_type', 'client_credentials');
      params.set('scope', grantlessScope);
    } else {
      if (!this.creds.refreshToken) {
        throw new Error(
          'SP-API Refresh Token is required for seller endpoints (Catalog, Pricing, Fees, Listings).'
        );
      }
      params.set('grant_type', 'refresh_token');
      params.set('refresh_token', this.creds.refreshToken);
    }
    params.set('client_id', this.creds.clientId);
    params.set('client_secret', this.creds.clientSecret);

    const res = await this.fetchFn('https://api.amazon.com/auth/o2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: params.toString(),
    });

    const data = (await res.json()) as LwaTokenResponse & { error?: string; error_description?: string };
    if (!res.ok) {
      throw new Error(`LWA Auth failed (${res.status}): ${data.error_description || data.error || 'Unknown'}`);
    }

    if (!grantlessScope) {
      this.cachedAccessToken = data.access_token;
      this.cachedTokenExpiresAt = Date.now() + Math.max(60, data.expires_in - 60) * 1000;
    }
    return data;
  }

  private async request<T>(
    method: 'GET' | 'POST' | 'PATCH' | 'PUT',
    path: string,
    body?: unknown
  ): Promise<{ data: T; rateLimit?: string }> {
    const token = await this.getAccessToken();
    const url = `${this.getBaseUrl()}${path}`;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      const res = await this.fetchFn(url, {
        method,
        headers: {
          'x-amz-access-token': token.access_token,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });

      const rateLimit = res.headers.get('x-amzn-RateLimit-Limit') ?? undefined;
      if (res.status === 429 && attempt < this.maxRetries) {
        const delay = this.baseDelayMs * Math.pow(2, attempt);
        await new Promise((r) => setTimeout(r, delay));
        continue;
      }

      const text = await res.text();
      let parsed: unknown = null;
      try {
        parsed = text ? JSON.parse(text) : null;
      } catch {
        parsed = text;
      }

      if (!res.ok) {
        throw new Error(`SP-API ${method} ${path} failed (${res.status}): ${JSON.stringify(parsed)}`);
      }
      return { data: parsed as T, rateLimit };
    }

    throw new Error(`SP-API ${method} ${path} exceeded retry budget`);
  }

  async getCatalogItem(asin: string) {
    const includedData = 'attributes,classifications,dimensions,identifiers,images,productTypes,salesRanks,summaries';
    return this.request<Record<string, unknown>>(
      'GET',
      `/catalog/2022-04-01/items/${encodeURIComponent(asin)}?marketplaceIds=${encodeURIComponent(this.creds.marketplaceId)}&includedData=${includedData}`
    );
  }

  async searchCatalogItems(identifiers: string[], identifiersType: 'ISBN' | 'UPC' | 'EAN' | 'ASIN' = 'ISBN') {
    const qs = new URLSearchParams({
      marketplaceIds: this.creds.marketplaceId,
      identifiers: identifiers.join(','),
      identifiersType,
      includedData: 'summaries,salesRanks,identifiers,dimensions,images',
    });
    return this.request<Record<string, unknown>>('GET', `/catalog/2022-04-01/items?${qs.toString()}`);
  }

  async getCompetitiveSummary(asins: string[]) {
    const requests = asins.slice(0, 20).map((asin) => ({
      asin,
      marketplaceId: this.creds.marketplaceId,
      includedData: ['featuredBuyingOptions', 'referencePrices', 'lowestPricedOffers'],
      method: 'GET',
      uri: '/products/pricing/2022-05-01/items/competitiveSummary',
    }));
    return this.request<Record<string, unknown>>('POST', '/batches/products/pricing/2022-05-01/items/competitiveSummary', {
      requests,
    });
  }

  async getItemOffersBatch(asins: string[], itemCondition: 'New' | 'Used' = 'Used') {
    const requests = asins.slice(0, 20).map((asin) => ({
      uri: `/products/pricing/v0/items/${asin}/offers`,
      method: 'GET',
      MarketplaceId: this.creds.marketplaceId,
      ItemCondition: itemCondition,
    }));
    return this.request<Record<string, unknown>>('POST', '/batches/products/pricing/v0/itemOffers', {
      requests,
    });
  }

  async getMyFeesEstimateForASIN(
    asin: string,
    listingPriceAmount: number,
    isAmazonFulfilled = true,
    currencyCode = 'USD'
  ) {
    return this.request<Record<string, unknown>>(
      'POST',
      `/products/fees/v0/items/${encodeURIComponent(asin)}/feesEstimate`,
      {
        FeesEstimateRequest: {
          MarketplaceId: this.creds.marketplaceId,
          IsAmazonFulfilled: isAmazonFulfilled,
          Identifier: `bp-${asin}-${Date.now()}`,
          PriceToEstimateFees: {
            ListingPrice: { Amount: listingPriceAmount, CurrencyCode: currencyCode },
          },
        },
      }
    );
  }

  async getListingsRestrictions(asin: string, conditionType: 'new_new' | 'used_good' = 'used_good') {
    const qs = new URLSearchParams({
      asin,
      sellerId: this.creds.sellerId,
      marketplaceIds: this.creds.marketplaceId,
      conditionType,
      reasonLocale: 'en_US',
    });
    return this.request<Record<string, unknown>>('GET', `/listings/2021-08-01/restrictions?${qs.toString()}`);
  }

  async patchListingPrice(sku: string, newPriceAmount: number, productType = 'BOOK', currency = 'USD') {
    const qs = new URLSearchParams({ marketplaceIds: this.creds.marketplaceId });
    return this.request<Record<string, unknown>>(
      'PATCH',
      `/listings/2021-08-01/items/${encodeURIComponent(this.creds.sellerId)}/${encodeURIComponent(sku)}?${qs.toString()}`,
      {
        productType,
        patches: [
          {
            op: 'replace',
            path: '/attributes/purchasable_offer',
            value: [
              {
                marketplace_id: this.creds.marketplaceId,
                currency,
                our_price: [{ schedule: [{ value_with_tax: newPriceAmount }] }],
              },
            ],
          },
        ],
      }
    );
  }
}
