import Fastify, { type FastifyInstance } from 'fastify';
import { openDb } from './db.js';
import { registerRoutes } from './routes.js';

/** 构建应用（测试与生产共用同一入口）。
 *  默认内存库用于测试；生产用 DB_FILE 环境变量指定文件。 */
export function buildApp(dbFile?: string): { app: FastifyInstance; db: ReturnType<typeof openDb> } {
  const db = openDb(dbFile ?? process.env.DB_FILE ?? ':memory:');
  const app = Fastify({ logger: false });
  registerRoutes(app, db);
  return { app, db };
}
