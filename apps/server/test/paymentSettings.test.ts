import { describe, expect, it } from 'vitest';
import type { PaymentRecord } from '@krokommo/shared';
import { InMemoryRepository } from '../src/game/memoryRepository.js';
import { GameService } from '../src/game/service.js';
import type { PaymentsConfig } from '../src/payments/config.js';
import type { PaymentProviderAdapter, PaypalWebhookAdapter } from '../src/payments/providers.js';
import { PaymentService } from '../src/payments/service.js';

function makeConfig(): PaymentsConfig {
  return {
    paypal: {
      enabled: true,
      environment: 'sandbox',
      clientId: 'test-client',
      clientSecret: 'test-secret',
      webhookId: 'test-webhook',
      returnUrl: 'https://game.example/return',
      cancelUrl: 'https://game.example/cancel'
    },
    gopay: {
      enabled: true,
      environment: 'test',
      clientId: 'test-client',
      clientSecret: 'test-secret',
      goId: '12345',
      returnUrl: 'https://game.example/return',
      notificationUrl: 'https://game.example/api/payments/webhooks/gopay'
    }
  };
}

function makeProviders() {
  const paypal: PaypalWebhookAdapter = {
    createPayment: async (payment) => ({
      providerPaymentId: `paypal-${payment.id}`,
      approvalUrl: 'https://www.sandbox.paypal.com/checkout'
    }),
    getPayment: async () => {
      throw new Error('Not used.');
    },
    verifyWebhook: async () => null
  };
  const gopay: PaymentProviderAdapter = {
    createPayment: async (payment) => ({
      providerPaymentId: `gopay-${payment.id}`,
      approvalUrl: 'https://gw.sandbox.gopay.com/gw/test'
    }),
    getPayment: async () => {
      throw new Error('Not used.');
    }
  };
  return { paypal, gopay };
}

function makeService(repository: InMemoryRepository, config = makeConfig()) {
  return new PaymentService(repository, config, { providers: makeProviders() });
}

describe('admin payment settings', () => {
  it('persists provider switches and package rewards', async () => {
    const repository = new InMemoryRepository();
    const service = makeService(repository);
    const initial = await service.getAdminPaymentSettings();
    expect(initial.configuredProviders).toEqual(['paypal', 'gopay']);
    expect(initial.settings.providers).toEqual({ paypal: true, gopay: true });
    const updated = await service.saveAdminPaymentSettings({
      ...initial.settings,
      providers: { paypal: false, gopay: true },
      packages: initial.settings.packages.map((item, index) => index === 0 ? { ...item, goldReward: 123 } : item)
    });
    expect(updated.settings.providers.paypal).toBe(false);
    expect(updated.settings.packages[0].goldReward).toBe(123);
    const reloaded = makeService(repository);
    const persisted = await reloaded.getAdminPaymentSettings();
    expect(persisted.settings.providers.paypal).toBe(false);
    expect(persisted.settings.packages[0].goldReward).toBe(123);
  });

  it('allows enabling an already configured provider', async () => {
    const config = makeConfig();
    config.paypal.enabled = false;
    const service = makeService(new InMemoryRepository(), config);
    const current = await service.getAdminPaymentSettings();
    expect(current.settings.providers.paypal).toBe(false);
    expect(current.configuredProviders).toContain('paypal');
    const saved = await service.saveAdminPaymentSettings({
      ...current.settings,
      providers: { ...current.settings.providers, paypal: true }
    });
    expect(saved.settings.providers.paypal).toBe(true);
  });

  it('rejects enabling a provider without configured credentials', async () => {
    const repository = new InMemoryRepository();
    const config = makeConfig();
    config.paypal.enabled = false;
    config.paypal.clientId = '';
    const service = makeService(repository, config);
    const current = await service.getAdminPaymentSettings();
    expect(current.configuredProviders).toEqual(['gopay']);
    await expect(service.saveAdminPaymentSettings({
      ...current.settings,
      providers: { ...current.settings.providers, paypal: true }
    })).rejects.toMatchObject({ status: 409, code: 'paymentProviderNotConfigured' });
  });

  it('rejects tampered package prices and invalid rewards', async () => {
    const service = makeService(new InMemoryRepository());
    const current = await service.getAdminPaymentSettings();
    await expect(service.saveAdminPaymentSettings({
      ...current.settings,
      packages: current.settings.packages.map((item, index) => index === 0 ? { ...item, amountCzk: 1 } : item)
    })).rejects.toMatchObject({ status: 400, code: 'invalidInput' });
    await expect(service.saveAdminPaymentSettings({
      ...current.settings,
      packages: current.settings.packages.map((item, index) => index === 0 ? { ...item, goldReward: -1 } : item)
    })).rejects.toMatchObject({ status: 400, code: 'invalidInput' });
  });

  it('keeps the original reward for an existing pending payment', async () => {
    const repository = new InMemoryRepository();
    const game = new GameService(repository, 'test-secret');
    const registered = await game.register({ username: 'buyer', password: 'password123', locale: 'en' });
    let createdPayment: PaymentRecord | null = null;
    const providers = makeProviders();
    providers.gopay.createPayment = async (payment) => {
      createdPayment = payment;
      return { providerPaymentId: 'gopay-order', approvalUrl: 'https://gw.sandbox.gopay.com/gw/test' };
    };
    providers.gopay.getPayment = async () => ({
      referenceId: createdPayment?.id ?? '',
      amountCzk: 100,
      currency: 'CZK',
      status: 'PAID'
    });
    const service = new PaymentService(repository, makeConfig(), { providers });
    await service.createPayment(registered.user.id, { provider: 'gopay', packageId: 'starter' });
    const current = await service.getAdminPaymentSettings();
    await service.saveAdminPaymentSettings({
      ...current.settings,
      providers: { ...current.settings.providers, gopay: false },
      packages: current.settings.packages.map((item, index) => index === 0 ? { ...item, goldReward: 999 } : item)
    });
    await service.handleGopayNotification('gopay-order');
    const player = await repository.getPlayerByUserId(registered.user.id);
    expect(player?.gold).toBe(200);
    const payment = await repository.findPaymentByProviderPaymentId('gopay', 'gopay-order');
    expect(payment?.goldReward).toBe(100);
    expect(payment?.status).toBe('paid');
  });
});
