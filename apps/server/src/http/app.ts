import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import { isLocale, storyChapters, type CreatePaymentInput, type PaymentSettings, type ApiKeyScope, type CreateApiKeyInput, type AdminSecurityOverview } from '@krokommo/shared';
import type { ApiKeyService } from '../apiKeys.js';
import type { Config } from '../config.js';
import { HttpError } from '../errors.js';
import type { GameService } from '../game/service.js';
import { PaymentService } from '../payments/service.js';
import { verifyToken } from '../security.js';
import { rateLimit, webSocketRateLimit } from './rateLimit.js';

interface AuthRequest extends Request {
  userId: string;
  apiKeyId?: string;
}

interface RawBodyRequest extends Request {
  rawBody?: Buffer;
}

type AsyncHandler = (req: Request, res: Response) => Promise<unknown>;

const rateLimitWindowMs = 60_000;
const generalRateLimitMax = 240;
const authRateLimitMax = 30;
const apiKeyRateLimitMax = 60;
const securityHeaders = [
  ['X-Content-Type-Options', 'nosniff'],
  ['X-Frame-Options', 'DENY'],
  ['Referrer-Policy', 'no-referrer'],
  ['Permissions-Policy', 'camera=(), microphone=(), geolocation=()']
] as const;

function asyncRoute(handler: AsyncHandler) {
  return (req: Request, res: Response, next: NextFunction) => {
    handler(req, res).catch(next);
  };
}

export function createApp(service: GameService, config: Config, clientDistPath?: string, paymentService?: PaymentService, apiKeyService?: ApiKeyService) {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    for (const [name, value] of securityHeaders) {
      res.setHeader(name, value);
    }
    next();
  });
  app.use(cors({ origin: config.clientUrl, credentials: true }));
  app.use(express.json({
    limit: '20kb',
    verify: (req, _res, buffer) => {
      (req as unknown as RawBodyRequest).rawBody = buffer;
    }
  }));

  app.use('/api', rateLimit({
    windowMs: rateLimitWindowMs,
    max: generalRateLimitMax,
    key: (req) => req.ip || req.socket.remoteAddress || 'unknown'
  }));
  app.use('/api/auth', rateLimit({
    windowMs: rateLimitWindowMs,
    max: authRateLimitMax,
    key: (req) => req.ip || req.socket.remoteAddress || 'unknown'
  }));

  const apiKeyRateLimit = rateLimit({
    windowMs: rateLimitWindowMs,
    max: apiKeyRateLimitMax,
    key: (req) => (req as AuthRequest).apiKeyId ?? 'unknown'
  });

  const requireAuth = (req: Request, res: Response, next: NextFunction) => {
    const header = req.headers.authorization;
    if (header?.startsWith('Bearer ')) {
      try {
        const payload = verifyToken(header.slice(7), config.jwtSecret);
        (req as AuthRequest).userId = payload.userId;
        next();
      } catch {
        res.status(401).json({ error: 'invalidCredentials' });
      }
      return;
    }
    const secret = req.header('x-api-key');
    if (secret && req.originalUrl.startsWith('/api/game/') && apiKeyService) {
      void apiKeyService.authenticate(secret).then((principal) => {
        if (!principal) {
          res.status(401).json({ error: 'invalidCredentials' });
          return;
        }
        const requiredScope: ApiKeyScope = req.method === 'GET' || req.method === 'HEAD' ? 'game:read' : 'game:write';
        if (!principal.scopes.includes(requiredScope)) {
          res.status(403).json({ error: 'insufficientScope' });
          return;
        }
        (req as AuthRequest).userId = principal.userId;
        (req as AuthRequest).apiKeyId = principal.keyId;
        apiKeyRateLimit(req, res, next);
      }).catch(next);
      return;
    }
    res.status(401).json({ error: 'invalidCredentials' });
  };

  const requireAdmin = (req: Request, res: Response, next: NextFunction) => {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      res.status(401).json({ error: 'invalidCredentials' });
      return;
    }
    try {
      const payload = verifyToken(header.slice(7), config.jwtSecret);
      void service.isAdmin(payload.userId).then((allowed) => {
        if (!allowed) {
          res.status(403).json({ error: 'notAdmin' });
          return;
        }
        (req as AuthRequest).userId = payload.userId;
        next();
      }).catch(next);
    } catch {
      res.status(401).json({ error: 'invalidCredentials' });
    }
  };

  const requirePaymentService = (): PaymentService => {
    if (!paymentService) {
      throw new HttpError(503, 'paymentsUnavailable');
    }
    return paymentService;
  };

  const requireApiKeyService = (): ApiKeyService => {
    if (!apiKeyService) {
      throw new HttpError(503, 'apiKeysUnavailable');
    }
    return apiKeyService;
  };

  app.get('/api/admin/security', requireAdmin, asyncRoute(async (_req, res) => {
    const configuredProviders = paymentService?.getConfiguredProviders() ?? [];
    const overview: AdminSecurityOverview = {
      jwtAlgorithm: 'HS256',
      passwordHashAlgorithm: 'scrypt',
      adminAuthorization: 'database',
      webSocketAuthentication: 'jwt',
      apiKeys: {
        enabled: Boolean(apiKeyService),
        hashAlgorithm: 'sha256',
        scopes: ['game:read', 'game:write']
      },
      rateLimits: {
        windowSeconds: rateLimitWindowMs / 1000,
        general: generalRateLimitMax,
        auth: authRateLimitMax,
        apiKey: apiKeyRateLimitMax,
        webSocket: webSocketRateLimit.max,
        storage: 'memory'
      },
      securityHeaders: securityHeaders.map(([name, value]) => `${name}: ${value}`),
      paymentWebhooks: {
        paypal: configuredProviders.includes('paypal'),
        gopay: configuredProviders.includes('gopay')
      }
    };
    res.json(overview);
  }));

  app.get('/api/admin/config', requireAdmin, asyncRoute(async (_req, res) => {
    res.json(await service.getAdminConfig());
  }));

  app.put('/api/admin/config', requireAdmin, asyncRoute(async (req, res) => {
    await service.saveAdminConfig(req.body);
    res.json(await service.getAdminConfig());
  }));

  app.get('/api/admin/payments', requireAdmin, asyncRoute(async (_req, res) => {
    res.json({ payments: await requirePaymentService().listAllPayments() });
  }));

  app.get('/api/admin/payment-settings', requireAdmin, asyncRoute(async (_req, res) => {
    res.json(await requirePaymentService().getAdminPaymentSettings());
  }));

  app.put('/api/admin/payment-settings', requireAdmin, asyncRoute(async (req, res) => {
    res.json(await requirePaymentService().saveAdminPaymentSettings(req.body as PaymentSettings));
  }));

  app.get('/api/security/api-keys', requireAuth, asyncRoute(async (req, res) => {
    res.json({ keys: await requireApiKeyService().list((req as AuthRequest).userId) });
  }));

  app.post('/api/security/api-keys', requireAuth, asyncRoute(async (req, res) => {
    res.status(201).json(await requireApiKeyService().create(
      (req as AuthRequest).userId,
      req.body as CreateApiKeyInput
    ));
  }));

  app.delete('/api/security/api-keys/:keyId', requireAuth, asyncRoute(async (req, res) => {
    res.json(await requireApiKeyService().revoke((req as AuthRequest).userId, req.params.keyId));
  }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.get('/api/payments/options', requireAuth, asyncRoute(async (req, res) => {
    res.json(await requirePaymentService().getOptions((req as AuthRequest).userId));
  }));

  app.get('/api/payments', requireAuth, asyncRoute(async (req, res) => {
    res.json({ payments: await requirePaymentService().listPayments((req as AuthRequest).userId) });
  }));

  app.post('/api/payments', requireAuth, asyncRoute(async (req, res) => {
    res.status(201).json(await requirePaymentService().createPayment(
      (req as AuthRequest).userId,
      (req.body ?? {}) as CreatePaymentInput
    ));
  }));

  app.post('/api/payments/webhooks/paypal', asyncRoute(async (req, res) => {
    const rawBody = (req as RawBodyRequest).rawBody;
    if (!rawBody) {
      throw new HttpError(400, 'invalidWebhook');
    }
    await requirePaymentService().handlePaypalWebhook(rawBody, req.headers);
    res.json({ received: true });
  }));

  const handleGopayWebhook = asyncRoute(async (req, res) => {
    const providerPaymentId = String(
      req.query.paymentId ?? req.query.payment_id ?? req.query.id ?? req.body?.paymentId ?? req.body?.payment_id ?? req.body?.id ?? ''
    );
    await requirePaymentService().handleGopayNotification(providerPaymentId);
    res.json({ received: true });
  });
  app.get('/api/payments/webhooks/gopay', handleGopayWebhook);
  app.post('/api/payments/webhooks/gopay', handleGopayWebhook);

  app.get('/api/content/story', (req, res) => {
    const locale = isLocale(req.query.locale) ? req.query.locale : 'en';
    res.json(storyChapters[locale]);
  });

  app.post('/api/auth/register', asyncRoute(async (req, res) => {
    const result = await service.register(req.body ?? {});
    res.status(201).json(result);
  }));

  app.post('/api/auth/login', asyncRoute(async (req, res) => {
    const result = await service.login(req.body ?? {});
    res.json(result);
  }));

  app.get('/api/game/state', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.getState((req as AuthRequest).userId));
  }));

  app.get('/api/game/tournaments', requireAuth, asyncRoute(async (req, res) => {
    res.json({ tournaments: await service.getTournaments((req as AuthRequest).userId) });
  }));

  app.post('/api/game/tournaments/:tournamentId/register', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.registerTournament((req as AuthRequest).userId, req.params.tournamentId));
  }));

  app.post('/api/game/tournaments/:tournamentId/fight', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.fightTournament((req as AuthRequest).userId, req.params.tournamentId));
  }));

  app.post('/api/game/tournaments/:tournamentId/claim', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.claimTournament((req as AuthRequest).userId, req.params.tournamentId));
  }));

  app.post('/api/game/crafting/:recipeId', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.craftItem((req as AuthRequest).userId, req.params.recipeId));
  }));

  app.post('/api/game/missions/:missionId/start', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.startMission((req as AuthRequest).userId, req.params.missionId));
  }));

  app.post('/api/game/missions/:missionId/complete', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.completeMission((req as AuthRequest).userId, req.params.missionId));
  }));

  app.post('/api/game/missions/:missionId/claim', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.claimMission((req as AuthRequest).userId, req.params.missionId));
  }));

  app.post('/api/game/achievements/:achievementId/claim', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.claimAchievement((req as AuthRequest).userId, req.params.achievementId));
  }));

  app.post('/api/game/market/:inventoryItemId/list', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.setMarketListing((req as AuthRequest).userId, req.params.inventoryItemId, true));
  }));

  app.post('/api/game/market/:inventoryItemId/unlist', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.setMarketListing((req as AuthRequest).userId, req.params.inventoryItemId, false));
  }));

  app.post('/api/game/market/:inventoryItemId/buy', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.buyMarketItem((req as AuthRequest).userId, req.params.inventoryItemId));
  }));

  app.post('/api/game/bosses/:bossId/fight', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.fightBoss((req as AuthRequest).userId, req.params.bossId));
  }));

  app.post('/api/game/dungeons/:dungeonId/start', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.startDungeon((req as AuthRequest).userId, req.params.dungeonId));
  }));

  app.post('/api/game/dungeons/:dungeonId/complete', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.completeDungeon((req as AuthRequest).userId, req.params.dungeonId));
  }));

  app.post('/api/game/dungeons/:dungeonId/claim', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.claimDungeon((req as AuthRequest).userId, req.params.dungeonId));
  }));

  app.post('/api/game/season/claim', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.claimSeasonReward((req as AuthRequest).userId));
  }));

  app.post('/api/game/guild-bosses/:bossId/fight', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.fightGuildBoss((req as AuthRequest).userId, req.params.bossId));
  }));

  app.post('/api/game/world-events/:eventId/fight', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.fightWorldEvent((req as AuthRequest).userId, req.params.eventId));
  }));

  app.post('/api/game/world-events/claim', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.claimWorldEventReward((req as AuthRequest).userId));
  }));

  app.post('/api/game/guild/treasury/contribute', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.contributeGuild((req as AuthRequest).userId, req.body?.amount ?? 0));
  }));

  app.post('/api/game/guild/treasury/upgrade', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.upgradeGuildTreasury((req as AuthRequest).userId));
  }));

  app.post('/api/game/runes/:runeId/apply', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.applyRune((req as AuthRequest).userId, req.params.runeId, req.body?.inventoryItemId ?? ''));
  }));

  app.post('/api/game/titles/:titleId/equip', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.equipTitle((req as AuthRequest).userId, req.params.titleId));
  }));

  app.post('/api/game/titles/unequip', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.unequipTitle((req as AuthRequest).userId));
  }));

  app.post('/api/game/pets/:petId/unlock', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.unlockPet((req as AuthRequest).userId, req.params.petId));
  }));

  app.post('/api/game/pets/:petId/equip', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.equipPet((req as AuthRequest).userId, req.params.petId));
  }));

  app.post('/api/game/pets/unequip', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.unequipPet((req as AuthRequest).userId));
  }));

  app.post('/api/game/pets/upgrade', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.upgradePet((req as AuthRequest).userId));
  }));

  app.post('/api/game/daily/tasks/:taskId/claim', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.claimDailyTask((req as AuthRequest).userId, req.params.taskId));
  }));

  app.post('/api/game/daily/login/claim', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.claimDailyLogin((req as AuthRequest).userId));
  }));

  app.get('/api/game/guild-chat', requireAuth, asyncRoute(async (req, res) => {
    res.json({ messages: await service.listGuildChatMessages((req as AuthRequest).userId) });
  }));

  app.post('/api/game/training/start', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.startTraining((req as AuthRequest).userId));
  }));

  app.post('/api/game/training/claim', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.claimTraining((req as AuthRequest).userId));
  }));

  app.post('/api/game/training/skip', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.skipTraining((req as AuthRequest).userId));
  }));

  app.post('/api/game/tavern/quests/:questId/start', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.startTavernQuest((req as AuthRequest).userId, req.params.questId));
  }));

  app.post('/api/game/tavern/quests/:questId/complete', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.completeTavernQuest((req as AuthRequest).userId, req.params.questId));
  }));

  app.post('/api/game/tavern/quests/:questId/skip', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.skipTavernQuest((req as AuthRequest).userId, req.params.questId));
  }));

  app.post('/api/game/fight', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.fight((req as AuthRequest).userId, req.body ?? {}));
  }));

  app.post('/api/game/upgrades', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.upgrade((req as AuthRequest).userId, req.body ?? {}));
  }));

  app.post('/api/game/shop/buy', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.buyItem(
      (req as AuthRequest).userId,
      req.body?.itemId ?? '',
      req.body?.currency ?? 'gold'
    ));
  }));

  app.post('/api/game/inventory/:inventoryItemId/equip', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.equipItem((req as AuthRequest).userId, req.params.inventoryItemId));
  }));

  app.post('/api/game/inventory/:inventoryItemId/unequip', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.unequipItem((req as AuthRequest).userId, req.params.inventoryItemId));
  }));

  app.post('/api/game/guilds', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.createGuild((req as AuthRequest).userId, req.body ?? {}));
  }));

  app.post('/api/game/guilds/war', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.guildWar((req as AuthRequest).userId, req.body ?? {}));
  }));

  app.post('/api/game/story/advance', requireAuth, asyncRoute(async (req, res) => {
    res.json(await service.advanceStory((req as AuthRequest).userId));
  }));

  app.get('/api/chat', requireAuth, asyncRoute(async (_req, res) => {
    res.json({ messages: await service.listChatMessages() });
  }));

  if (clientDistPath && existsSync(clientDistPath)) {
    app.use(express.static(clientDistPath));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/socket.io/')) {
        next();
        return;
      }
      res.sendFile(resolve(clientDistPath, 'index.html'));
    });
  }

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (error instanceof HttpError) {
      res.status(error.status).json({ error: error.code });
      return;
    }
    console.error(error);
    res.status(500).json({ error: 'errorGeneric' });
  });

  return app;
}
