import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import type { Db } from '../src/db.js';

export interface TestApp {
  app: FastifyInstance;
  db: Db;
  close: () => void;
}

/** 每个测试用例一个独立临时文件库，互不污染 */
export function newTestApp(): TestApp {
  const e = buildApp();
  return {
    app: e.app,
    db: e.db,
    close: () => { void e.app.close(); e.db.close(); },
  };
}
