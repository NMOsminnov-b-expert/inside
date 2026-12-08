import { localIso } from './fmt.js';

// Когда запись перешла в статус: rec.statusAt — { статус: время перехода }. Нужно очереди регионала — сортировка
// «по дате направления на осмотр» (ответ пользователя 24.11.2026: «можно отсортировать по например дате перевода на
// осмотр, по иным метрикам»). Все смены статуса записи идут через setRecStatus; у записей засева времени нет —
// для них дата неизвестна.
// ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: история статусов — журналом на сервере (кто, когда, откуда куда), а не полем записи.
export function setRecStatus(rec, to) {
  if (!rec) return rec;
  const from = rec.status || '';
  if (from !== to && to) rec.statusAt = { ...(rec.statusAt || {}), [to]: localIso() };
  rec.status = to;
  // Смена статуса — событием: ядро осмотров предупреждает об откате при живом назначении (kernel/inspections.js).
  if (from !== (to || '') && typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('inside:status', { detail: { rec, from, to } }));
  return rec;
}

export const statusSince = (rec, status) => (rec && rec.statusAt && rec.statusAt[status]) || '';
