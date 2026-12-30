import { PostgresRepository } from '../game/postgresRepository.js';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL is required for migrations.');
}

const repository = new PostgresRepository(databaseUrl);
try {
  await repository.ensureSchema();
  console.log('Database schema is up to date.');
} finally {
  await repository.close();
}
