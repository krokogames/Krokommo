import { randomUUID } from 'node:crypto';
import type { IncomingHttpHeaders } from 'node:http';
import {
  createDefaultPaymentSettings,
  getPaymentPackage,
  getPaymentReward,
  type AdminPaymentSettings,
  type CreatePaymentInput,
  type CreatePaymentResponse,
  type PaymentOptions,
  type PaymentProvider,
  type PaymentProviderSettings,
  type PaymentRecord,
  type PaymentSettings
} from '@krokommo/shared';
import { HttpError } from '../errors.js';
import type { GameRepository } from '../game/repository.js';
import type { PaymentsConfig } from './config.js';
import {
  GopayProvider,
  PaypalProvider,
  type CreatedProviderPayment,
  type PaymentProviderAdapter,
  type PaypalWebhookAdapter,
  type ProviderPaymentDetails
} from './providers.js';

type Fetch = typeof fetch;
type ResolvedPaymentSettings = PaymentSettings & { providerSettings: PaymentProviderSettings };

const maxPaymentReward = 1_000_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPaypalEnvironment(value: unknown): value is 'sandbox' | 'live' {
  return value === 'sandbox' || value === 'live';
}

function isGopayEnvironment(value: unknown): value is 'test' | 'production' {
  return value === 'test' || value === 'production';
}

function isValidPaymentUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 2048) {
    return false;
  }
  try {
    const url = new URL(value);
    if (url.username || url.password) {
      return false;
    }
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

function resolveProviderSettings(
  candidate: unknown,
  fallback: PaymentProviderSettings,
  strict: boolean
): PaymentProviderSettings {
  if (candidate === undefined) {
    return fallback;
  }
  if (!isRecord(candidate)) {
    if (strict) {
      throw new HttpError(400, 'invalidInput');
    }
    return fallback;
  }
  const paypalCandidate = candidate.paypal;
  const gopayCandidate = candidate.gopay;
  if (strict && (
    (paypalCandidate !== undefined && !isRecord(paypalCandidate)) ||
    (gopayCandidate !== undefined && !isRecord(gopayCandidate))
  )) {
    throw new HttpError(400, 'invalidInput');
  }
  const paypal = isRecord(paypalCandidate) ? paypalCandidate : {};
  const gopay = isRecord(gopayCandidate) ? gopayCandidate : {};
  const paypalEnvironment = paypal.environment === undefined ? fallback.paypal.environment : paypal.environment;
  const paypalReturnUrl = paypal.returnUrl === undefined ? fallback.paypal.returnUrl : paypal.returnUrl;
  const paypalCancelUrl = paypal.cancelUrl === undefined ? fallback.paypal.cancelUrl : paypal.cancelUrl;
  const gopayEnvironment = gopay.environment === undefined ? fallback.gopay.environment : gopay.environment;
  const gopayReturnUrl = gopay.returnUrl === undefined ? fallback.gopay.returnUrl : gopay.returnUrl;
  const gopayNotificationUrl = gopay.notificationUrl === undefined ? fallback.gopay.notificationUrl : gopay.notificationUrl;
  if (strict && (
    !isPaypalEnvironment(paypalEnvironment) ||
    !isValidPaymentUrl(paypalReturnUrl) ||
    !isValidPaymentUrl(paypalCancelUrl) ||
    !isGopayEnvironment(gopayEnvironment) ||
    !isValidPaymentUrl(gopayReturnUrl) ||
    !isValidPaymentUrl(gopayNotificationUrl)
  )) {
    throw new HttpError(400, 'invalidInput');
  }
  return {
    paypal: {
      environment: isPaypalEnvironment(paypalEnvironment) ? paypalEnvironment : fallback.paypal.environment,
      returnUrl: isValidPaymentUrl(paypalReturnUrl) ? paypalReturnUrl : fallback.paypal.returnUrl,
      cancelUrl: isValidPaymentUrl(paypalCancelUrl) ? paypalCancelUrl : fallback.paypal.cancelUrl
    },
    gopay: {
      environment: isGopayEnvironment(gopayEnvironment) ? gopayEnvironment : fallback.gopay.environment,
      returnUrl: isValidPaymentUrl(gopayReturnUrl) ? gopayReturnUrl : fallback.gopay.returnUrl,
      notificationUrl: isValidPaymentUrl(gopayNotificationUrl) ? gopayNotificationUrl : fallback.gopay.notificationUrl
    }
  };
}

function providerSettingsFromConfig(config: PaymentsConfig): PaymentProviderSettings {
  return {
    paypal: {
      environment: config.paypal.environment,
      returnUrl: config.paypal.returnUrl,
      cancelUrl: config.paypal.cancelUrl
    },
    gopay: {
      environment: config.gopay.environment,
      returnUrl: config.gopay.returnUrl,
      notificationUrl: config.gopay.notificationUrl
    }
  };
}

export interface PaymentProviders {
  paypal: PaypalWebhookAdapter;
  gopay: PaymentProviderAdapter;
}

export interface PaymentServiceOptions {
  fetch?: Fetch;
  now?: () => Date;
  providers?: PaymentProviders;
}

export class PaymentService {
  private providers: PaymentProviders;
  private readonly now: () => Date;
  private readonly fetchImpl: Fetch;
  private readonly providersOverride?: PaymentProviders;
  private settings: ResolvedPaymentSettings | null = null;

  constructor(
    private readonly repository: GameRepository,
    private readonly config: PaymentsConfig,
    options: PaymentServiceOptions = {}
  ) {
    this.fetchImpl = options.fetch ?? fetch;
    this.now = options.now ?? (() => new Date());
    this.providersOverride = options.providers;
    this.providers = options.providers ?? this.createProviders(config);
  }

  async initialize(): Promise<void> {
    await this.getSettings();
  }

  async getOptions(userId: string): Promise<PaymentOptions> {
    const [settings, payments] = await Promise.all([
      this.getSettings(),
      this.repository.listPaymentsByUserId(userId)
    ]);
    const safeSettings = this.cloneSettings(settings);
    return {
      packages: safeSettings.packages,
      providers: this.availableProviders(settings),
      payments
    };
  }

  async getAdminPaymentSettings(): Promise<AdminPaymentSettings> {
    const settings = await this.getSettings();
    return {
      settings: this.cloneSettings(settings),
      configuredProviders: this.configuredProviders()
    };
  }

  getConfiguredProviders(): PaymentProvider[] {
    return this.configuredProviders();
  }

  async saveAdminPaymentSettings(input: PaymentSettings): Promise<AdminPaymentSettings> {
    const current = await this.getSettings();
    if (!input || !input.providers || !Array.isArray(input.packages)) {
      throw new HttpError(400, 'invalidInput');
    }
    const paypalEnabled = input.providers.paypal;
    const gopayEnabled = input.providers.gopay;
    if (typeof paypalEnabled !== 'boolean' || typeof gopayEnabled !== 'boolean') {
      throw new HttpError(400, 'invalidInput');
    }
    const providers: Record<PaymentProvider, boolean> = {
      paypal: paypalEnabled,
      gopay: gopayEnabled
    };
    for (const provider of ['paypal', 'gopay'] as const) {
      if (providers[provider] && !this.hasCredentials(provider)) {
        throw new HttpError(409, 'paymentProviderNotConfigured');
      }
    }
    const definitions = createDefaultPaymentSettings().packages;
    if (input.packages.length !== definitions.length) {
      throw new HttpError(400, 'invalidInput');
    }
    const packages = definitions.map((definition) => {
      const candidate = input.packages.find((item) => item?.id === definition.id);
      const reward = getPaymentReward(definition);
      const candidateReward = reward.currency === 'rubies' ? candidate?.rubyReward : candidate?.goldReward;
      if (
        !candidate ||
        candidate.amountCzk !== definition.amountCzk ||
        typeof candidateReward !== 'number' ||
        !Number.isInteger(candidateReward) ||
        candidateReward < 0 ||
        candidateReward > maxPaymentReward
      ) {
        throw new HttpError(400, 'invalidInput');
      }
      return {
        ...definition,
        goldReward: reward.currency === 'gold' ? candidateReward : definition.goldReward,
        rubyReward: reward.currency === 'rubies' ? candidateReward : definition.rubyReward
      };
    });
    const providerSettings = input.providerSettings === undefined
      ? current.providerSettings
      : resolveProviderSettings(input.providerSettings, current.providerSettings, true);
    const next: ResolvedPaymentSettings = { providers, packages, providerSettings };
    await this.repository.savePaymentSettings(next);
    this.settings = next;
    this.refreshProviders(next);
    return {
      settings: this.cloneSettings(next),
      configuredProviders: this.configuredProviders()
    };
  }

  async listPayments(userId: string): Promise<PaymentRecord[]> {
    return this.repository.listPaymentsByUserId(userId);
  }

  async listAllPayments(): Promise<PaymentRecord[]> {
    return this.repository.listPayments();
  }

  async createPayment(userId: string, input: CreatePaymentInput): Promise<CreatePaymentResponse> {
    if (!input || (input.provider !== 'paypal' && input.provider !== 'gopay')) {
      throw new HttpError(400, 'invalidInput');
    }
    const settings = await this.getSettings();
    const paymentPackage = getPaymentPackage(typeof input.packageId === 'string' ? input.packageId : '', settings.packages);
    if (!paymentPackage) {
      throw new HttpError(400, 'invalidInput');
    }
    if (!settings.providers[input.provider] || !this.hasCredentials(input.provider)) {
      throw new HttpError(503, 'paymentsUnavailable');
    }
    const reward = getPaymentReward(paymentPackage);
    const timestamp = this.now().toISOString();
    const payment: PaymentRecord = {
      id: randomUUID(),
      userId,
      provider: input.provider,
      packageId: paymentPackage.id,
      amountCzk: paymentPackage.amountCzk,
      currency: 'CZK',
      goldReward: reward.currency === 'gold' ? reward.amount : 0,
      rubyReward: reward.currency === 'rubies' ? reward.amount : 0,
      rewardCurrency: reward.currency,
      status: 'pending',
      providerPaymentId: null,
      createdAt: timestamp,
      updatedAt: timestamp,
      paidAt: null
    };
    await this.repository.createPayment(payment);
    let created: CreatedProviderPayment;
    try {
      created = await this.providers[input.provider].createPayment(payment);
    } catch (error) {
      await this.repository.savePayment({ ...payment, status: 'failed', updatedAt: this.now().toISOString() });
      if (error instanceof HttpError) {
        throw error;
      }
      throw new HttpError(502, 'paymentProviderError');
    }
    const updated: PaymentRecord = {
      ...payment,
      providerPaymentId: created.providerPaymentId,
      updatedAt: this.now().toISOString()
    };
    await this.repository.savePayment(updated);
    return { payment: updated, approvalUrl: created.approvalUrl };
  }

  async handlePaypalWebhook(rawBody: Buffer, headers: IncomingHttpHeaders): Promise<void> {
    await this.getSettings();
    const event = await this.providers.paypal.verifyWebhook(rawBody, headers);
    if (!event) {
      throw new HttpError(400, 'invalidWebhook');
    }
    if (event.event_type !== 'PAYMENT.CAPTURE.COMPLETED') {
      return;
    }
    const orderId = event.resource?.supplementary_data?.related_ids?.order_id;
    if (!orderId) {
      return;
    }
    const payment = await this.repository.findPaymentByProviderPaymentId('paypal', orderId);
    if (!payment || payment.status !== 'pending') {
      return;
    }
    const details = await this.providers.paypal.getPayment(orderId);
    if (!this.matchesPayment(payment, details)) {
      return;
    }
    if (details.status === 'COMPLETED') {
      await this.repository.completePayment(payment.id, orderId);
    }
  }

  async handleGopayNotification(providerPaymentId: string): Promise<void> {
    if (!providerPaymentId) {
      throw new HttpError(400, 'invalidInput');
    }
    await this.getSettings();
    const payment = await this.repository.findPaymentByProviderPaymentId('gopay', providerPaymentId);
    if (!payment || payment.status !== 'pending') {
      return;
    }
    const details = await this.providers.gopay.getPayment(providerPaymentId);
    if (!this.matchesPayment(payment, details)) {
      return;
    }
    if (details.status === 'PAID') {
      await this.repository.completePayment(payment.id, providerPaymentId);
      return;
    }
    if (details.status === 'CANCELED' || details.status === 'TIMEOUTED') {
      await this.repository.updatePaymentStatus(payment.id, providerPaymentId, 'cancelled');
    }
  }

  private async getSettings(): Promise<ResolvedPaymentSettings> {
    if (this.settings) {
      return this.settings;
    }
    const defaults: ResolvedPaymentSettings = {
      ...createDefaultPaymentSettings(),
      providers: {
        paypal: this.config.paypal.enabled,
        gopay: this.config.gopay.enabled
      },
      providerSettings: providerSettingsFromConfig(this.config)
    };
    const stored = await this.repository.getPaymentSettings();
    if (!stored) {
      this.settings = defaults;
      await this.repository.savePaymentSettings(defaults);
      this.refreshProviders(defaults);
      return defaults;
    }
    this.settings = this.normalizeSettings(stored, defaults);
    this.refreshProviders(this.settings);
    return this.settings;
  }

  private normalizeSettings(stored: PaymentSettings, defaults: ResolvedPaymentSettings): ResolvedPaymentSettings {
    const packages = defaults.packages.map((definition) => {
      const candidate = Array.isArray(stored.packages)
        ? stored.packages.find((item) => item?.id === definition.id)
        : undefined;
      const reward = getPaymentReward(definition);
      const candidateReward = reward.currency === 'rubies' ? candidate?.rubyReward : candidate?.goldReward;
      const validReward = typeof candidateReward === 'number' &&
        Number.isInteger(candidateReward) &&
        candidateReward >= 0 &&
        candidateReward <= maxPaymentReward;
      return {
        ...definition,
        goldReward: reward.currency === 'gold' && validReward ? candidateReward : definition.goldReward,
        rubyReward: reward.currency === 'rubies' && validReward ? candidateReward : definition.rubyReward
      };
    });
    return {
      providers: {
        paypal: typeof stored.providers?.paypal === 'boolean' ? stored.providers.paypal : defaults.providers.paypal,
        gopay: typeof stored.providers?.gopay === 'boolean' ? stored.providers.gopay : defaults.providers.gopay
      },
      packages,
      providerSettings: resolveProviderSettings(stored.providerSettings, defaults.providerSettings, false)
    };
  }

  private createProviders(config: PaymentsConfig): PaymentProviders {
    return {
      paypal: new PaypalProvider(config.paypal, this.fetchImpl, () => this.now().getTime()),
      gopay: new GopayProvider(config.gopay, this.fetchImpl, () => this.now().getTime())
    };
  }

  private effectiveConfig(settings: ResolvedPaymentSettings): PaymentsConfig {
    return {
      paypal: {
        ...this.config.paypal,
        enabled: settings.providers.paypal,
        environment: settings.providerSettings.paypal.environment,
        returnUrl: settings.providerSettings.paypal.returnUrl,
        cancelUrl: settings.providerSettings.paypal.cancelUrl
      },
      gopay: {
        ...this.config.gopay,
        enabled: settings.providers.gopay,
        environment: settings.providerSettings.gopay.environment,
        returnUrl: settings.providerSettings.gopay.returnUrl,
        notificationUrl: settings.providerSettings.gopay.notificationUrl
      }
    };
  }

  private refreshProviders(settings: ResolvedPaymentSettings): void {
    if (!this.providersOverride) {
      this.providers = this.createProviders(this.effectiveConfig(settings));
    }
  }

  private availableProviders(settings: PaymentSettings): PaymentProvider[] {
    return (['paypal', 'gopay'] as const).filter(
      (provider) => settings.providers[provider] && this.hasCredentials(provider)
    );
  }

  private configuredProviders(): PaymentProvider[] {
    return (['paypal', 'gopay'] as const).filter((provider) => this.hasCredentials(provider));
  }

  private hasCredentials(provider: PaymentProvider): boolean {
    if (provider === 'paypal') {
      return Boolean(this.config.paypal.clientId && this.config.paypal.clientSecret && this.config.paypal.webhookId);
    }
    return Boolean(this.config.gopay.clientId && this.config.gopay.clientSecret && this.config.gopay.goId);
  }

  private cloneSettings(settings: ResolvedPaymentSettings): ResolvedPaymentSettings {
    return {
      providers: { ...settings.providers },
      packages: settings.packages.map((item) => ({ ...item })),
      providerSettings: {
        paypal: { ...settings.providerSettings.paypal },
        gopay: { ...settings.providerSettings.gopay }
      }
    };
  }

  private matchesPayment(payment: PaymentRecord, details: ProviderPaymentDetails): boolean {
    return details.referenceId === payment.id &&
      details.amountCzk === payment.amountCzk &&
      details.currency === payment.currency;
  }
}
