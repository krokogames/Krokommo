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

const maxPaymentReward = 1_000_000;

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
  private readonly providers: PaymentProviders;
  private readonly now: () => Date;
  private settings: PaymentSettings | null = null;

  constructor(
    private readonly repository: GameRepository,
    private readonly config: PaymentsConfig,
    options: PaymentServiceOptions = {}
  ) {
    const fetchImpl = options.fetch ?? fetch;
    this.now = options.now ?? (() => new Date());
    this.providers = options.providers ?? {
      paypal: new PaypalProvider(config.paypal, fetchImpl, () => this.now().getTime()),
      gopay: new GopayProvider(config.gopay, fetchImpl, () => this.now().getTime())
    };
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
    await this.getSettings();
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
    const next: PaymentSettings = { providers, packages };
    await this.repository.savePaymentSettings(next);
    this.settings = next;
    return this.getAdminPaymentSettings();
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

  private async getSettings(): Promise<PaymentSettings> {
    if (this.settings) {
      return this.settings;
    }
    const defaults = createDefaultPaymentSettings();
    defaults.providers = {
      paypal: this.config.paypal.enabled,
      gopay: this.config.gopay.enabled
    };
    const stored = await this.repository.getPaymentSettings();
    if (!stored) {
      this.settings = defaults;
      await this.repository.savePaymentSettings(defaults);
      return defaults;
    }
    this.settings = this.normalizeSettings(stored, defaults);
    return this.settings;
  }

  private normalizeSettings(stored: PaymentSettings, defaults: PaymentSettings): PaymentSettings {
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
      packages
    };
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

  private cloneSettings(settings: PaymentSettings): PaymentSettings {
    return {
      providers: { ...settings.providers },
      packages: settings.packages.map((item) => ({ ...item }))
    };
  }

  private matchesPayment(payment: PaymentRecord, details: ProviderPaymentDetails): boolean {
    return details.referenceId === payment.id &&
      details.amountCzk === payment.amountCzk &&
      details.currency === payment.currency;
  }
}
