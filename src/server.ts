import { buildApp } from './app.js';

const dbFile = process.env.DB_FILE ?? 'data/g11.db';
const { app } = buildApp(dbFile);

const port = Number(process.env.PORT ?? 3000);
app.listen({ port, host: '127.0.0.1' }).catch((err) => {
  app.log.error(err);
  process.exit(1);
});
