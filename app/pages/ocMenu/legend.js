import { FLAGS } from '../../kernel/flagBadges.js';
import { esc } from '../../kernel/dom.js';
import { sortedTypes } from '../../kernel/registry.js';
import { tableLegendHTML } from '../../kit/kernel/tableLegend.js';
import { typeIconHTML } from '../../kit/kernel/typeIcons.js';
import { staffIconHTML } from '../../kit/kernel/staffGap.js';
import { isMovableTab, tabOf, tabOfType } from './state.js';
import { REG_STAFF } from './table.js';

// Обозначения реестра — кнопками в подвале таблицы, как в E-state (kit/kernel/tableLegend.js).
const ICONS = {
  flags: '<path d="M5 3v18M5 4c4-4 9 3 15 0v10c-6 3-11-4-15 0"/>',
  ml: '<rect x="3" y="3" width="18" height="18" rx="5"/><path d="m7.5 12 3 3 6-6"/>',
  staff: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20v-1a6 5 0 0 1 6-5h2a6 5 0 0 1 6 5v1m0-15a3.5 3.5 0 0 1 0 6.5m2 3a5 5 0 0 1 4 5"/>',
  kinds: '<path d="m2 10 10-8 10 8M5 8v13h14V8m-9 13v-8h4v8"/>',
};
const icon = (key) => `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[key]}</svg>`;
const MOVABLE_FLAGS = ['pendingNotes', 'earlySent', 'earlyDone'];
const STAFF = { cod: 'нет оператора ЦОД', insp: 'нет осмотрщика', appr: 'нет оценщика' };

export function legendHTML(tab) {
  const movable = isMovableTab(tab);
  const flags = FLAGS.filter((f) => !movable || MOVABLE_FLAGS.includes(f.key));
  const types = sortedTypes().filter((t) => tabOfType(t.manifest.id) === tab);
  return tableLegendHTML([
    { key: 'flags', label: 'Признаки', items: flags.map((f) => [`<span class="reg-badge ${f.cls}">${f.icon}</span>`, f.title]) },
    { key: 'ml', label: 'Сверка ML', items: movable ? [] : [['<span class="ml-pill pend ml-legend">ML</span>', 'импорт ML не сверен'], ['<span class="ml-pill closed ml-legend">ML ✓</span>', 'импорт ML сверен']] },
    { key: 'staff', label: 'Ответственные', items: REG_STAFF.map((k) => [staffIconHTML(k, 'reg-staff-key'), STAFF[k]]) },
    { key: 'kinds', label: 'Виды ОЦ', items: types.map(({ manifest }) => [typeIconHTML(manifest.id), movable ? tabOf(tab).label : manifest.label]) },
  ].filter((g) => g.items.length).map((g) => ({ ...g, label: esc(g.label), glyph: icon(g.key) })));
}
