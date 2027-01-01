import { describe, expect, it } from 'vitest';
import {
  getItemRubyPrice,
  shopItems,
  tavernSkipRubyCost,
  trainingSkipRubyCost,
  type PaymentRecord
} from '@krokommo/shared';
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

async function register(service: GameService) {
  return service.register({ username: 'premium', password: 'password123', locale: 'en' });
}

async function setPlayer(repository: InMemoryRepository, userId: string, changes: Record<string, unknown>) {
  const player = await repository.getPlayerByUserId(userId);
  if (!player) {
    throw new Error('Player missing.');
  }
  await repository.savePlayers([{ ...player, ...changes }]);
}

describe('premium rubies', () => {
  it('credits rubies once after a verified GoPay payment', async () => {
    const repository = new InMemoryRepository();
    const game = new GameService(repository, 'test-secret');
    const registered = await register(game);
    let createdPayment: PaymentRecord | null = null;
    const providers = makeProviders();
    providers.gopay.createPayment = async (payment) => {
      createdPayment = payment;
      return { providerPaymentId: 'ruby-order', approvalUrl: 'https://gw.sandbox.gopay.com/gw/test' };
    };
    providers.gopay.getPayment = async () => ({
      referenceId: createdPayment?.id ?? '',
      amountCzk: 100,
      currency: 'CZK',
      status: 'PAID'
    });
    const service = new PaymentService(repository, makeConfig(), { providers });
    const created = await service.createPayment(registered.user.id, { provider: 'gopay', packageId: 'ruby-starter' });
    expect(created.payment.rewardCurrency).toBe('rubies');
    expect(created.payment.rubyReward).toBe(10);
    await service.handleGopayNotification('ruby-order');
    await service.handleGopayNotification('ruby-order');
    const player = await repository.getPlayerByUserId(registered.user.id);
    expect(player?.rubies).toBe(10);
    expect(player?.gold).toBe(100);
    expect((await repository.findPaymentByProviderPaymentId('gopay', 'ruby-order'))?.status).toBe('paid');
  });

  it('lets admin edit ruby package rewards', async () => {
    const repository = new InMemoryRepository();
    const service = new PaymentService(repository, makeConfig(), { providers: makeProviders() });
    const current = await service.getAdminPaymentSettings();
    const saved = await service.saveAdminPaymentSettings({
      ...current.settings,
      packages: current.settings.packages.map((item) => item.id === 'ruby-starter' ? { ...item, rubyReward: 42 } : item)
    });
    expect(saved.settings.packages.find((item) => item.id === 'ruby-starter')?.rubyReward).toBe(42);
  });

  it('normalizes gold-only saved settings with ruby packages', async () => {
    const repository = new InMemoryRepository();
    const initialService = new PaymentService(repository, makeConfig(), { providers: makeProviders() });
    const initial = await initialService.getAdminPaymentSettings();
    await repository.savePaymentSettings({
      providers: initial.settings.providers,
      packages: initial.settings.packages.filter((item) => !item.id.startsWith('ruby-'))
    });
    const reloaded = new PaymentService(repository, makeConfig(), { providers: makeProviders() });
    const settings = await reloaded.getAdminPaymentSettings();
    expect(settings.settings.packages).toHaveLength(6);
    expect(settings.settings.packages.find((item) => item.id === 'ruby-starter')?.rubyReward).toBe(10);
  });

  it('buys an item with rubies without spending gold', async () => {
    const repository = new InMemoryRepository();
    const service = new GameService(repository, 'test-secret');
    const registered = await register(service);
    const state = await service.getState(registered.user.id);
    const item = state.items.find((candidate) => candidate.id === 'rusty-sword');
    if (!item) {
      throw new Error('Item missing.');
    }
    await setPlayer(repository, registered.user.id, {
      rubies: 20,
      shopRotation: {
        startedAt: new Date().toISOString(),
        finishesAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        itemIds: shopItems.map((candidate) => candidate.id)
      }
    });
    const rubyCost = getItemRubyPrice(item);
    const result = await service.buyItem(registered.user.id, item.id, 'rubies');
    expect(result.state.player.rubies).toBe(20 - rubyCost);
    expect(result.state.player.gold).toBe(state.player.gold);
    expect(result.state.inventory.some((inventoryItem) => inventoryItem.itemId === item.id)).toBe(true);
  });

  it('rejects a ruby purchase without enough rubies', async () => {
    const repository = new InMemoryRepository();
    const service = new GameService(repository, 'test-secret');
    const registered = await register(service);
    const state = await service.getState(registered.user.id);
    await setPlayer(repository, registered.user.id, {
      rubies: 0,
      shopRotation: {
        startedAt: new Date().toISOString(),
        finishesAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        itemIds: shopItems.map((candidate) => candidate.id)
      }
    });
    await expect(service.buyItem(registered.user.id, 'rusty-sword', 'rubies')).rejects.toMatchObject({
      status: 400,
      code: 'needRubies'
    });
    expect((await repository.getPlayerByUserId(registered.user.id))?.rubies).toBe(0);
    expect(state.inventory).toHaveLength(0);
  });

  it('skips training once and then claims its rewards', async () => {
    const repository = new InMemoryRepository();
    const now = new Date('2026-01-01T00:00:00.000Z');
    const service = new GameService(repository, 'test-secret', () => now);
    const registered = await register(service);
    await setPlayer(repository, registered.user.id, { rubies: 20 });
    const started = await service.startTraining(registered.user.id);
    expect(started.state.player.training).not.toBeNull();
    const skipped = await service.skipTraining(registered.user.id);
    expect(skipped.state.player.rubies).toBe(20 - trainingSkipRubyCost);
    expect(new Date(skipped.state.player.training?.finishesAt ?? '').getTime()).toBe(now.getTime());
    const skippedAgain = await service.skipTraining(registered.user.id);
    expect(skippedAgain.state.player.rubies).toBe(20 - trainingSkipRubyCost);
    const claimed = await service.claimTraining(registered.user.id);
    expect(claimed.state.player.training).toBeNull();
    expect(claimed.rewardXp).toBeGreaterThan(0);
  });

  it('does not skip training without enough rubies', async () => {
    const repository = new InMemoryRepository();
    const service = new GameService(repository, 'test-secret');
    const registered = await register(service);
    await setPlayer(repository, registered.user.id, { rubies: 0 });
    await service.startTraining(registered.user.id);
    await expect(service.skipTraining(registered.user.id)).rejects.toMatchObject({ code: 'needRubies' });
    expect((await repository.getPlayerByUserId(registered.user.id))?.rubies).toBe(0);
  });

  it('skips a tavern quest and keeps its normal completion rewards', async () => {
    const repository = new InMemoryRepository();
    const now = new Date('2026-01-01T00:00:00.000Z');
    const service = new GameService(repository, 'test-secret', () => now, () => 0.1);
    const registered = await register(service);
    const state = await service.getState(registered.user.id);
    const quest = state.player.tavernQuests[0];
    if (!quest) {
      throw new Error('Quest missing.');
    }
    await setPlayer(repository, registered.user.id, { rubies: 20 });
    await service.startTavernQuest(registered.user.id, quest.id);
    const skipped = await service.skipTavernQuest(registered.user.id, quest.id);
    expect(skipped.state.player.rubies).toBe(20 - tavernSkipRubyCost);
    const completed = await service.completeTavernQuest(registered.user.id, quest.id);
    expect(completed.state.player.gold).toBe(state.player.gold + quest.rewardGold);
    expect(completed.state.inventory).toHaveLength(1);
    expect(completed.state.player.tavernQuests).toHaveLength(3);
  });

  it('rejects a stale ruby spend in the repository', async () => {
    const repository = new InMemoryRepository();
    const service = new GameService(repository, 'test-secret');
    const registered = await register(service);
    await setPlayer(repository, registered.user.id, { rubies: 10 });
    const player = await repository.getPlayerByUserId(registered.user.id);
    if (!player) {
      throw new Error('Player missing.');
    }
    expect(await repository.savePlayerWithRubySpend({ ...player, rubies: 5 }, 5)).toBe(true);
    expect(await repository.savePlayerWithRubySpend({ ...player, rubies: 5 }, 5)).toBe(false);
    expect((await repository.getPlayerByUserId(registered.user.id))?.rubies).toBe(5);
  });
});
