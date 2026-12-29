# 迭代 1 · 红证据与反向验证记录

> 只贴失败输出原文，不改写。生成时间：2026-12-29。

## 红证据（测试先于实现）

红阶段操作：将 `src/routes.ts` 替换为仅含 `/health` 的空壳（业务路由未接线），4 条验收测试全红——证明测试确实在验"实现"，不是恒真断言。

<!-- ev AC-1.1 red 2026-12-29T11:19:08 -->
```
× 迭代1 · 任务创建与指派 > AC-1.1 创建任务并指派成功：待执行、车辆占用、新增一条记录
  → expected 404 to be 201 // Object.is equality
```

<!-- ev AC-1.3 red 2026-12-29T11:19:08 -->
```
× 迭代1 · 任务创建与指派 > AC-1.3 空台账指派被拒：无可指派车辆、停留待指派、不产生占用
  → expected 404 to be 409 // Object.is equality
```

<!-- ev AC-2.1 red 2026-12-29T11:19:08 -->
```
× 迭代1 · 司机执行与温度上报 > AC-2.1 司机开始任务成功：状态变在途、记录开始时间
  → expected 404 to be 200 // Object.is equality
```

<!-- ev AC-3.4 red 2026-12-29T11:19:08 -->
```
× 迭代1 · 司机执行与温度上报 > AC-3.4 无效温度上报被拒：已签收任务再上报 → 拒绝、不入库
  → expected 404 to be 409 // Object.is equality
```

红阶段汇总（原始输出节选）：
```
 Test Files  1 failed (1)
      Tests  4 failed (4)
```

## 绿证据（实现后）

恢复 `src/routes.ts` 完整实现后：

<!-- ev AC-1.1 green 2026-12-29T11:19:54 -->
<!-- ev AC-1.3 green 2026-12-29T11:19:54 -->
<!-- ev AC-2.1 green 2026-12-29T11:19:54 -->
<!-- ev AC-3.4 green 2026-12-29T11:19:54 -->
```
 ✓ tests/iter1-slice.test.ts (4 tests) 110ms
 Test Files  1 passed (1)
      Tests  4 passed (4)
```

## 变异验证（反向验证）

### 变异 1（对应 A3 变异 1，验证 AC-3.4）

操作：`src/domain.ts` 的 `reportTemperature` 中 `if (task.status !== '在途')` → `if (false)`。

<!-- ev AC-3.4 mutation 2026-12-29T11:20:29 -->
```
结果：AC-3.4 变红（唯一失败用例）——测试能抓住"终态放行上报"的退化
 Test Files  1 failed (1)
      Tests  1 failed | 3 passed (4)
```
已还原并复绿：`4 passed (4)`。

### 变异 2（对应 A3 变异 2，验证 AC-1.1）

操作：`assignTask` 里 `SET status = '占用'` → `SET status = '空闲'`。

<!-- ev AC-1.1 mutation 2026-12-29T11:22:09 -->
```
结果：AC-1.1 变红，连带 AC-2.1（两条用例都断言车辆占用）——测试能抓住"指派不占用"的退化
 Test Files  1 failed (1)
      Tests  2 failed | 2 passed (4)
```
已还原并复绿：`4 passed (4)`。

## 结论

- 4 条 AC：红 → 绿 顺序成立；
- 2 次变异均被测试捕获，还原后复绿；
- 无豁免项。
