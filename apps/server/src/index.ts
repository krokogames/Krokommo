import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { loadConfig } from './config.js';
import { ApiKeyService } from './apiKeys.js';
import { createApp } from './http/app.js';
import { setupWebsocket } from './http/websocket.js';
import { InMemoryRepository } from './game/memoryRepository.js';
import { PostgresRepository } from './game/postgresRepository.js';
import { GameService } from './game/service.js';
import { loadPaymentsConfig } from './payments/config.js';
import { PaymentService } from './payments/service.js';

async function main(): Promise<void> {
  const config = loadConfig();
  const repository = config.databaseUrl
    ? new PostgresRepository(config.databaseUrl)
    : new InMemoryRepository();
  if (repository instanceof PostgresRepository) {
    await repository.ensureSchema();
  }
  const service = new GameService(repository, config.jwtSecret);
  await service.initialize();
  const paymentService = new PaymentService(
    repository,
    config.payments ?? loadPaymentsConfig({}, config.clientUrl, config.clientUrl)
  );
  await paymentService.initialize();
  const apiKeyService = new ApiKeyService(repository);
  const currentDir = dirname(fileURLToPath(import.meta.url));
  const clientDistPath = resolve(currentDir, '../../client/dist');
  const app = createApp(service, config, clientDistPath, paymentService, apiKeyService);
  const server = createServer(app);
  const io = new Server(server, {
    cors: { origin: config.clientUrl, credentials: true },
    maxHttpBufferSize: 16 * 1024
  });
  setupWebsocket(io, service, config.jwtSecret);

  server.listen(config.port, () => {
    console.log(`Krokommo server listening on port ${config.port}.`);
  });

  const shutdown = () => {
    io.close();
    server.close(() => {
      if (repository instanceof PostgresRepository) {
        void repository.close().then(() => process.exit(0));
      } else {
        process.exit(0);
      }
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

await main();
