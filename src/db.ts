import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

/** 车辆状态：与 PRD §3/§4 一致 */
export type VehicleStatus = '空闲' | '占用';
/** 任务状态：与 PRD §4.1 主流程一致 */
export type TaskStatus = '待指派' | '待执行' | '在途' | '已签收' | '已取消';
/** 温区：与 PRD §4.3 一致 */
export type TempZone = '冷藏' | '冷冻';

export type Vehicle = {
  id: number;
  plate: string;
  status: VehicleStatus;
};

export type Driver = {
  id: number;
  name: string;
};

export type Task = {
  id: number;
  origin: string;
  destination: string;
  cargo: string;
  zone: TempZone;
  status: TaskStatus;
  vehicle_id: number | null;
  driver_id: number | null;
  created_at: string;
  started_at: string | null;
  signed_at: string | null;
  canceled_at: string | null;
};

export type TempRecord = {
  id: number;
  task_id: number;
  temp_c: number;
  recorded_at: string;
};

export type Alert = {
  id: number;
  task_id: number;
  consecutive_count: number;
  created_at: string;
};

const SCHEMA = `
CREATE TABLE IF NOT EXISTS drivers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS vehicles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  plate TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT '空闲' CHECK (status IN ('空闲','占用'))
);

CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  origin TEXT NOT NULL,
  destination TEXT NOT NULL,
  cargo TEXT NOT NULL,
  zone TEXT NOT NULL CHECK (zone IN ('冷藏','冷冻')),
  status TEXT NOT NULL DEFAULT '待指派'
    CHECK (status IN ('待指派','待执行','在途','已签收','已取消')),
  vehicle_id INTEGER REFERENCES vehicles(id),
  driver_id INTEGER REFERENCES drivers(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  started_at TEXT,
  signed_at TEXT,
  canceled_at TEXT
);

CREATE TABLE IF NOT EXISTS temp_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER NOT NULL REFERENCES tasks(id),
  temp_c REAL NOT NULL,
  recorded_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- 温度告警（迭代 3 启用；表结构先行，行为未实现）
CREATE TABLE IF NOT EXISTS alerts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER NOT NULL REFERENCES tasks(id),
  consecutive_count INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
`;

export type Db = Database.Database;

/** 打开（或创建）数据库并初始化表结构。file=':memory:' 时用于测试。 */
export function openDb(file: string): Db {
  if (file !== ':memory:') {
    fs.mkdirSync(path.dirname(file), { recursive: true });
  }
  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(SCHEMA);
  return db;
}
