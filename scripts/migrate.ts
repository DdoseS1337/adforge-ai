import './load-env';
import { env } from '@/server/env';
import { migrateDatabase } from '@/server/migrate';

await migrateDatabase(env.databaseOwnerUrl, env.databaseUrl);
console.log('База готова.');
