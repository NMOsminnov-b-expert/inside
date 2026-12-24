// Архив документов — отдельный экран (решение пользователя 2026-09-02).
//
// Документ, убранный из карточки, не исчезает: он переезжает сюда, где его
// можно найти поиском и вернуть на место. Экран общий для всех типов ОЦ —
// сам он ни одного из них не знает, а собирает архив через реестр модулей
// (kernel/archive.js).
//
// Права: администратор и «любая роль» видят весь архив, остальные — только по
// своим учреждениям (kernel/session.js). Это то же правило, по которому
// открывается лог действий: доступ к истории объекта — одно понятие, а не два.
import { esc } from '../../kernel/dom.js';
import { fmtEni, dateRu } from '../../kernel/fmt.js';
import { createTable } from '../../kit/table.js';
import { chipHTML, toneOf } from '../../kit/kernel/chip.js';
import {
  queryArchive, findRecordOf, restoreEntry, canRestore, entryById,
} from '../../kernel/archive.js';
import { canSeeInstitution, seesEverything, myInstitutions, session } from '../../kernel/session.js';
import { sortedTypes } from '../../kernel/registry.js';
import { setCrumbs, setActiveNav } from '../../shell/shell.js';

// Вид записи: значок и подпись по-русски. Ключи (`oc`, `oi`, …) — внутренние,
// человеку они не показываются (ТЗ docs/тз/20-arhiv.md, §8.3).
const KIND = {
  document: { label: 'Документ' },
  oc: { label: 'Объект оценки' },
  oi: { label: 'Объект имущества' },
  institution: { label: 'Учреждение' },
  dict: { label: 'Справочник' },
};

const KIND_LABEL = (kind) => (KIND[kind] || { label: 'Запись' }).label;

// Доступ к самому экрану: сотруднику без учреждений показывать нечего.
export function canViewArchive() {
  return seesEverything() || myInstitutions().length > 0;
}

const KIND_TONE = { document: 'blue', oc: 'violet', oi: 'teal', institution: 'amber', dict: 'slate' };
const cut = (v) => `<span class="ell" title="${esc(v || '')}">${esc(v || '—')}</span>`;
const COLS = [
  { key: 'kind', label: 'Вид', width: 160, filter: 'list', html: (r) => chipHTML(r.kind, { tone: KIND_TONE[r.entry.kind] }) },
  { key: 'title', label: 'Что убрано', width: 260, filter: 'text', html: (r) => cut([r.title, r.entry.subtitle].filter(Boolean).join(' · ')) },
  { key: 'docType', label: 'Тип документа', width: 150, filter: 'list', html: (r) => (r.docType ? chipHTML(r.docType, { tone: toneOf(r.docType) }) : '—') },
  { key: 'from', label: 'Откуда', width: 260, filter: 'text', html: (r) => cut(r.from) },
  { key: 'type', label: 'Тип ОЦ', width: 150, filter: 'list', html: (r) => cut(r.type) },
  { key: 'institution', label: 'Учреждение', width: 200, filter: 'list', html: (r) => cut(r.institution) },
  { key: 'by', label: 'Убрал', width: 140, filter: 'list', html: (r) => cut(r.by) },
  { key: 'at', label: 'Дата', width: 110, filter: 'date', html: (r) => esc(dateRu(r.at) || '—') },
  { key: 'act', label: 'Действия', width: 250, html: actionsHTML },
];

function rowsOf() {
  const types = Object.fromEntries(sortedTypes().map((t) => [t.manifest.id, t.manifest.label]));
  return queryArchive({ q: '', kind: [], docType: [], institution: [], typeId: [], from: '', to: '' }, canSeeInstitution).map((entry) => {
    const from = entry.from; const doc = entry.payload?.doc || {};
    return {
      entry, doc, kind: KIND_LABEL(entry.kind), title: entry.title || doc.name || KIND_LABEL(entry.kind), docType: doc.type || '',
      from: [from.eni && fmtEni(from.eni), from.ocTitle, from.scopeLabel].filter(Boolean).join(' · '), type: types[from.typeId] || '',
      institution: from.institution || '', by: entry.archivedBy || '', at: String(entry.archivedAt || '').slice(0, 10),
    };
  });
}

function actionsHTML({ entry, doc }) {
  const may = canRestore(entry);
  return `<span class="arc-act">${doc.file ? `<a class="btn btn-ghost btn-sm" href="${esc(doc.file.dataUrl)}" target="_blank" rel="noopener">Открыть</a>` : ''}
    ${entry.from.ocId ? `<button class="btn btn-ghost btn-sm" data-arc-goto="${esc(entry.from.typeId)}|${esc(entry.from.ocId)}">К объекту</button>` : ''}
    <button class="btn btn-primary btn-sm" data-arc-restore="${esc(entry.id)}" ${may ? '' : 'disabled title="Вернуть может администратор или сотрудник этого объекта"'}>Вернуть</button></span>`;
}

export function mountArchive(host) {
  const scope = host.scope;
  document.body.dataset.page = 'archive';
  setActiveNav('archive');
  setCrumbs([{ label: 'Главная', to: '#/' }, { label: 'Архив', current: true }]);

  function render() {
    scope.setHTML('<div data-arc-table></div>');
    createTable(scope.$('[data-arc-table]'), {
      id: 'archive', page: true, size: 50, title: 'Архив', cols: COLS, rows: rowsOf(), sort: { key: 'at', dir: 'desc' },
      placeholder: 'Поиск по названию, объекту, ЕНИ и учреждению', empty: ['В архиве пока ничего нет', 'Сюда попадает всё, что убирают из работы. Ничего не удаляется безвозвратно.'],
      onPaint: bind,
    });
  }

  function bind() {
    scope.$$('[data-arc-goto]').forEach((b) => b.onclick = () => {
      const [typeId, ocId] = b.dataset.arcGoto.split('|');
      location.hash = `#/oc/${encodeURIComponent(typeId)}/${encodeURIComponent(ocId)}`;
    });

    scope.$$('[data-arc-restore]').forEach((b) => b.onclick = () => {
      const entry = entryById(b.dataset.arcRestore);
      if (!entry) return;

      // Право проверяется и здесь, а не только при отрисовке кнопки: иначе
      // выключенная кнопка была бы единственной защитой.
      if (!canRestore(entry)) {
        host.toast('Вернуть может администратор или сотрудник этого объекта', 'warn');
        return;
      }

      // Документ карточки возвращается в свой объект, документ реестра — в
      // реестр: способ выбирает ядро по виду записи.
      //
      // Проверка «объект существует» относится ТОЛЬКО к документам и литерам:
      // у записи самого объекта его в реестре и не должно быть — он же в
      // архиве. Из-за этого возврат объекта раньше молча отказывал.
      const needsRecord = entry.kind === 'document' || entry.kind === 'oi';
      const fromCard = entry.from.place === 'oc' || entry.from.place === 'oi';
      if (needsRecord && fromCard && !findRecordOf(entry)) {
        host.toast('Объект оценки не найден — вернуть документ некуда', 'warn');
        return;
      }

      const res = restoreEntry(entry.id);
      render();
      if (!res) {
        host.toast('Вернуть эту запись пока нельзя', 'warn');
        return;
      }

      if (res.blocked === 'oc') {
        host.toast('Сначала верните объект оценки — литеру некуда положить', 'warn');
        return;
      }
      if (res.blocked === 'eni') {
        host.toast('Код ЕНИ занят живой записью — возврат запрещён настройкой уникальности кода', 'warn');
        return;
      }
      if (entry.kind === 'oc') {
        host.toast(res.lostInstitution
          ? 'Объект возвращён нераспределённым: его учреждение в архиве'
          : `Объект оценки возвращён: ${res.oiCount} ОИ, ${res.docs} документов`, 'ok');
        return;
      }
      if (entry.kind === 'oi') {
        host.toast(`Объект имущества возвращён: ${res.restoredTo || 'объект оценки'}`, 'ok');
        return;
      }

      if (res.movedToOc) {
        host.toast('Литеры уже нет — документ возвращён в документы объекта оценки', 'ok');
      } else if (res.lostLinks && res.lostLinks.length) {
        host.toast(`Документ возвращён в реестр. Не восстановлены привязки: ${res.lostLinks.join(', ')}`, 'warn');
      } else {
        host.toast(`Документ возвращён: ${res.restoredTo}`, 'ok');
      }
    });
  }

  render();

  // Смена роли или списка учреждений меняет видимый архив — перерисовываем.
  const off = session.subscribe(() => render());

  return {
    onRoute() { render(); },
    destroy() { if (off) off(); },
  };
}
