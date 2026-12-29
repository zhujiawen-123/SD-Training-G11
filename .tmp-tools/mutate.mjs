// 变异操作脚本（课程《变异操作卡》流程）：注入 → 跑红 → 还原 → 跑绿
// 用法：node mutate.mjs <注入|还原> <文件> <查找字面量> <替换字面量> <输出文件>
import fs from 'node:fs';

const [, , action, file, find, replace, out] = process.argv;
const orig = fs.readFileSync(file, 'utf8');
if (action === '注入') {
  if (!orig.includes(find)) { console.error('未找到目标字面量，注入失败'); process.exit(1); }
  fs.writeFileSync(file, orig.replace(find, replace));
  console.log(`已注入变异：${find.slice(0, 40)} → ${replace.slice(0, 40)}`);
} else {
  fs.writeFileSync(file, orig.includes(replace) ? orig.replace(replace, find) : orig);
  console.log('已还原');
}
void out;
