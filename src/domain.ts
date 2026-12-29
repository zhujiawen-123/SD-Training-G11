import type { Db, Task, TaskStatus, TempZone, Vehicle } from './db.js';

/** 业务错误：HTTP 层据此映射状态码；测试据此断言中文提示 */
export class DomainError extends Error {
  constructor(
    public readonly code:
      | 'TASK_NOT_FOUND'
      | 'NO_VEHICLE_AVAILABLE'
      | 'VEHICLE_BUSY'
      | 'TASK_NOT_ASSIGNABLE'
      | 'TASK_ALREADY_SIGNED'
      | 'REPORT_FORBIDDEN',
    message: string,
  ) {
    super(message);
    this.name = 'DomainError';
  }
}

/** 事务包裹：better-sqlite3 同步驱动，互斥由「查+写同事务」保证 */
function tx<T>(db: Db, fn: () => T): T {
  return db.transaction(fn)();
}

/** 创建运输任务（AC-1.1 前半）：创建后状态=待执行，可再指派 */
export function createTask(
  db: Db,
  input: { origin: string; destination: string; cargo: string; zone: TempZone },
): Task {
  const stmt = db.prepare(
    `INSERT INTO tasks (origin, destination, cargo, zone) VALUES (?, ?, ?, ?)`,
  );
  const id = tx(db, () => Number(stmt.run(input.origin, input.destination, input.cargo, input.zone).lastInsertRowid));
  return getTask(db, id);
}

/** 指派车辆与司机（AC-1.1 / AC-1.3）。
 *  AC-1.2 的互斥在迭代 2 实现——本轮先把"车辆占用"状态写对（指派成功 → 车辆占用）。
 */
export function assignTask(
  db: Db,
  taskId: number,
  input: { vehicleId: number; driverId: number },
): Task {
  return tx(db, () => {
    const task = getTask(db, taskId);
    if (task.status !== '待指派') {
      throw new DomainError('TASK_NOT_ASSIGNABLE', `任务 #${taskId} 当前状态「${task.status}」，不能指派`);
    }
    const vehicle = db.prepare(`SELECT * FROM vehicles WHERE id = ?`).get(input.vehicleId) as Vehicle | undefined;
    if (!vehicle) {
      // AC-1.3：空台账（或车辆不存在）→ 拒绝指派，任务保持待指派
      throw new DomainError('NO_VEHICLE_AVAILABLE', '无可指派车辆');
    }
    const setV = db.prepare(`UPDATE vehicles SET status = '占用' WHERE id = ?`);
    const setT = db.prepare(`UPDATE tasks SET status = '待执行', vehicle_id = ?, driver_id = ? WHERE id = ?`);
    setV.run(input.vehicleId);
    setT.run(input.vehicleId, input.driverId, taskId);
    return getTask(db, taskId);
  });
}

/** 司机开始任务（AC-2.1）：待执行 → 在途，记录开始时间 */
export function startTask(db: Db, taskId: number): Task {
  const task = getTask(db, taskId);
  if (task.status !== '待执行') {
    throw new DomainError('TASK_NOT_ASSIGNABLE', `任务 #${taskId} 当前状态「${task.status}」，不能开始`);
  }
  tx(db, () => {
    db.prepare(`UPDATE tasks SET status = '在途', started_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?`).run(taskId);
    if (task.vehicle_id) {
      db.prepare(`UPDATE vehicles SET status = '占用' WHERE id = ?`).run(task.vehicle_id);
    }
  });
  return getTask(db, taskId);
}

/** 上报温度记录（AC-3.4 是本轮的"无效上报被拒"；告警判定迭代 3 接入） */
export function reportTemperature(db: Db, taskId: number, tempC: number): { id: number } {
  const task = getTask(db, taskId);
  if (task.status !== '在途') {
    // AC-3.4：任务不在途（已签收/已取消/待执行）→ 拒绝上报
    throw new DomainError('REPORT_FORBIDDEN', `任务 #${taskId} 状态「${task.status}」，不允许上报温度`);
  }
  const stmt = db.prepare(`INSERT INTO temp_records (task_id, temp_c) VALUES (?, ?)`);
  const id = tx(db, () => Number(stmt.run(taskId, tempC).lastInsertRowid));
  return { id };
}

/** 签收（本轮垂直切片的最小实现：状态流转；回单内容迭代 4 补） */
export function signTask(db: Db, taskId: number): Task {
  const task = getTask(db, taskId);
  if (task.status !== '在途') {
    throw new DomainError('TASK_ALREADY_SIGNED', `任务 #${taskId} 当前状态「${task.status}」，不能签收`);
  }
  tx(db, () => {
    db.prepare(`UPDATE tasks SET status = '已签收', signed_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?`).run(taskId);
    if (task.vehicle_id) {
      db.prepare(`UPDATE vehicles SET status = '空闲' WHERE id = ?`).run(task.vehicle_id);
    }
  });
  return getTask(db, taskId);
}

export function getTask(db: Db, id: number): Task {
  const row = db.prepare(`SELECT * FROM tasks WHERE id = ?`).get(id) as Task | undefined;
  if (!row) throw new DomainError('TASK_NOT_FOUND', `任务 #${id} 不存在`);
  return row;
}
