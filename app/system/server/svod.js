/* Сводный реестр «Статистики» — вымышленный: ведомства и числа макета, не настоящие описи. */
import { INST, REGION, USERS, int } from './data.js';

export const SVOD_REGIONS = REGION.map((r) => r.name);
const LIMIT = [6, 40, 30, 20, 900, 1400, 2, 5];
const row = (name) => [name, LIMIT.map((max) => int(0, max)), int(0, SVOD_REGIONS.length - 1)];
/** n — ведомство, c — ответственный, t — итоги по видам имущества, r — подведомственные: имя, числа, область */
export const SVOD = INST.filter((n) => n.level === 2).map((top, i) => {
  const r = [top, ...INST.filter((n) => n.parent === top.id)].map((n) => row(n.name));
  return { n: top.name, c: USERS[(i * 3 + 1) % USERS.length].name, t: LIMIT.map((_, k) => r.reduce((sum, x) => sum + x[1][k], 0)), r };
});
