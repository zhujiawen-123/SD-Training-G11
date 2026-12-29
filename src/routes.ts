import type { FastifyInstance } from 'fastify';
import type { Db } from './db.js';
import {
  createTask,
  assignTask,
  startTask,
  reportTemperature,
  signTask,
  DomainError,
} from './domain.js';
import { z } from 'zod';

/** HTTP 薄壳：只做参数校验与错误码映射，业务规则全部在 domain.ts。
 *  测试通过 app.inject() 走真实入口（形态层=Web 服务）。 */

const STATUS_CODE: Record<string, number> = {
  TASK_NOT_FOUND: 404,
  NO_VEHICLE_AVAILABLE: 409,
  VEHICLE_BUSY: 409,
  TASK_NOT_ASSIGNABLE: 409,
  TASK_ALREADY_SIGNED: 409,
  REPORT_FORBIDDEN: 409,
};

const createTaskBody = z.object({
  origin: z.string().min(1),
  destination: z.string().min(1),
  cargo: z.string().min(1),
  zone: z.enum(['冷藏', '冷冻']),
});

const assignBody = z.object({
  vehicleId: z.number().int().positive(),
  driverId: z.number().int().positive(),
});

const reportBody = z.object({
  tempC: z.number(),
});

export function registerRoutes(app: FastifyInstance, db: Db) {
  app.get('/health', async () => ({
    ok: true,
    tasks: (db.prepare(`SELECT COUNT(*) AS n FROM tasks`).get() as { n: number }).n,
  }));

  app.post('/tasks', async (req, reply) => {
    const parsed = createTaskBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: '参数不合法', detail: parsed.error.flatten() });
    const task = createTask(db, parsed.data);
    return reply.code(201).send(task);
  });

  app.post('/tasks/:id/assign', async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const parsed = assignBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: '参数不合法', detail: parsed.error.flatten() });
    try {
      const task = assignTask(db, id, parsed.data);
      return reply.code(200).send(task);
    } catch (e) {
      if (e instanceof DomainError) return reply.code(STATUS_CODE[e.code] ?? 409).send({ error: e.message, code: e.code });
      throw e;
    }
  });

  app.post('/tasks/:id/start', async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    try {
      const task = startTask(db, id);
      return reply.code(200).send(task);
    } catch (e) {
      if (e instanceof DomainError) return reply.code(STATUS_CODE[e.code] ?? 409).send({ error: e.message, code: e.code });
      throw e;
    }
  });

  app.post('/tasks/:id/report', async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const parsed = reportBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: '参数不合法', detail: parsed.error.flatten() });
    try {
      const r = reportTemperature(db, id, parsed.data.tempC);
      return reply.code(201).send(r);
    } catch (e) {
      if (e instanceof DomainError) return reply.code(STATUS_CODE[e.code] ?? 409).send({ error: e.message, code: e.code });
      throw e;
    }
  });

  app.post('/tasks/:id/sign', async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    try {
      const task = signTask(db, id);
      return reply.code(200).send(task);
    } catch (e) {
      if (e instanceof DomainError) return reply.code(STATUS_CODE[e.code] ?? 409).send({ error: e.message, code: e.code });
      throw e;
    }
  });

  app.get('/tasks/:id', async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const row = db.prepare(`SELECT * FROM tasks WHERE id = ?`).get(id);
    if (!row) return reply.code(404).send({ error: `任务 #${id} 不存在` });
    return row;
  });
}
