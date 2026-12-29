import { describe, it, expect, afterAll } from 'vitest';
import { newTestApp, type TestApp } from './helpers.js';

/** 迭代 1 · 端到端垂直切片（AC-1.1 / AC-1.3 / AC-2.1 / AC-3.4，编号照抄 PRD §6）
 *  全部走 HTTP 真实入口 app.inject()；夹具数据经返回的 db 句柄直接写库（台账接口属迭代 2）。
 */

const envs: TestApp[] = [];
afterAll(() => { for (const e of envs) e.close(); });

function newApp(): TestApp {
  const e = newTestApp();
  envs.push(e);
  return e;
}

describe('迭代1 · 任务创建与指派', () => {
  it('AC-1.1 创建任务并指派成功：待执行、车辆占用、新增一条记录', async () => { // @ac AC-1.1
    const env = newApp();
    // Given：库里有空闲车辆 V1 与司机 D1（夹具直写；台账接口属迭代 2 的 AC-5.x）
    const veh = env.db
      .prepare(`INSERT INTO vehicles (plate, status) VALUES ('鲁A-11111','空闲') RETURNING id`)
      .get() as { id: number };
    const drv = env.db
      .prepare(`INSERT INTO drivers (name) VALUES ('司机D1') RETURNING id`)
      .get() as { id: number };
    const before = (env.db.prepare(`SELECT COUNT(*) AS n FROM tasks`).get() as { n: number }).n;

    // When：创建任务（起点、终点、货品、温区）并指派 V1、D1
    const created = await env.app.inject({
      method: 'POST',
      url: '/tasks',
      payload: { origin: '济南', destination: '北京', cargo: '冷冻虾仁', zone: '冷冻' },
    });
    const task = created.json();
    const assigned = await env.app.inject({
      method: 'POST',
      url: `/tasks/${task.id}/assign`,
      payload: { vehicleId: veh.id, driverId: drv.id },
    });

    // Then：创建 201 且待指派；指派 200 且待执行、车辆被占用；库里新增一条
    expect(created.statusCode).toBe(201);
    expect(task.status).toBe('待指派');
    expect(assigned.statusCode).toBe(200);
    expect(assigned.json().status).toBe('待执行');
    expect(assigned.json().vehicle_id).toBe(veh.id);
    const v = env.db.prepare(`SELECT status FROM vehicles WHERE id = ?`).get(veh.id) as { status: string };
    expect(v.status).toBe('占用');
    const after = (env.db.prepare(`SELECT COUNT(*) AS n FROM tasks`).get() as { n: number }).n;
    expect(after).toBe(before + 1);
  });

  it('AC-1.3 空台账指派被拒：无可指派车辆、停留待指派、不产生占用', async () => { // @ac AC-1.3
    const env = newApp(); // 全新空库：没有任何车辆
    // When：创建任务后尝试指派不存在的车辆
    const created = await env.app.inject({
      method: 'POST',
      url: '/tasks',
      payload: { origin: '青岛', destination: '上海', cargo: '冷藏鲜奶', zone: '冷藏' },
    });
    const task = created.json();
    const assigned = await env.app.inject({
      method: 'POST',
      url: `/tasks/${task.id}/assign`,
      payload: { vehicleId: 999, driverId: 1 },
    });

    // Then：拒绝且提示；任务停留待指派；无占用关系
    expect(assigned.statusCode).toBe(409);
    expect(assigned.json().error).toContain('无可指派车辆');
    const t = env.db.prepare(`SELECT status, vehicle_id FROM tasks WHERE id = ?`).get(task.id) as {
      status: string;
      vehicle_id: number | null;
    };
    expect(t.status).toBe('待指派');
    expect(t.vehicle_id).toBeNull();
  });
});

describe('迭代1 · 司机执行与温度上报', () => {
  it('AC-2.1 司机开始任务成功：状态变在途、记录开始时间', async () => { // @ac AC-2.1
    const env = newApp();
    // Given：司机 D1 被指派任务 T1（待执行）
    const veh = env.db
      .prepare(`INSERT INTO vehicles (plate, status) VALUES ('鲁A-22222','空闲') RETURNING id`)
      .get() as { id: number };
    const drv = env.db
      .prepare(`INSERT INTO drivers (name) VALUES ('司机D2') RETURNING id`)
      .get() as { id: number };
    const created = await env.app.inject({
      method: 'POST',
      url: '/tasks',
      payload: { origin: '潍坊', destination: '天津', cargo: '冷藏蔬菜', zone: '冷藏' },
    });
    const taskId = created.json().id;
    await env.app.inject({ method: 'POST', url: `/tasks/${taskId}/assign`, payload: { vehicleId: veh.id, driverId: drv.id } });

    // When：D1 开始 T1
    const started = await env.app.inject({ method: 'POST', url: `/tasks/${taskId}/start` });

    // Then：状态变在途、开始时间非空
    expect(started.statusCode).toBe(200);
    expect(started.json().status).toBe('在途');
    expect(started.json().started_at).not.toBeNull();
  });

  it('AC-3.4 无效温度上报被拒：已签收任务再上报 → 拒绝、不入库', async () => { // @ac AC-3.4
    const env = newApp();
    // Given：任务 T1 走完整链路到已签收
    const veh = env.db
      .prepare(`INSERT INTO vehicles (plate, status) VALUES ('鲁A-33333','空闲') RETURNING id`)
      .get() as { id: number };
    const drv = env.db
      .prepare(`INSERT INTO drivers (name) VALUES ('司机D3') RETURNING id`)
      .get() as { id: number };
    const created = await env.app.inject({
      method: 'POST',
      url: '/tasks',
      payload: { origin: '临沂', destination: '南京', cargo: '冷冻水饺', zone: '冷冻' },
    });
    const taskId = created.json().id;
    await env.app.inject({ method: 'POST', url: `/tasks/${taskId}/assign`, payload: { vehicleId: veh.id, driverId: drv.id } });
    await env.app.inject({ method: 'POST', url: `/tasks/${taskId}/start` });
    await env.app.inject({ method: 'POST', url: `/tasks/${taskId}/sign` });
    const before = (env.db.prepare(`SELECT COUNT(*) AS n FROM temp_records`).get() as { n: number }).n;

    // When：再上报温度记录
    const res = await env.app.inject({ method: 'POST', url: `/tasks/${taskId}/report`, payload: { tempC: -20 } });

    // Then：上报被拒；记录不入库
    expect(res.statusCode).toBe(409);
    expect(res.json().error).toContain('不允许上报温度');
    const after = (env.db.prepare(`SELECT COUNT(*) AS n FROM temp_records`).get() as { n: number }).n;
    expect(after).toBe(before);
  });
});
