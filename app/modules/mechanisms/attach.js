// «Прикрепить к ОЦ» — карточка «Механизмы и оборудование» уходит объектом имущества в другой ОЦ (задание графа
// tz-mehanizmy-kartochki-iz-opisi-osmotrschik-gruppiruet-cod-validiruet; пользователь 04.12.2026: «Добавь возможность
// прикрепить к ОЦ через кнопку в карточке»; ответы — «Уходит из ОЦ», «Того же учреждения, либо к его подведу (грубо
// говоря по поддереву)»).
//
// Куда — ОЦ учреждения карточки и его подведов на любую глубину (дерево учреждений, kernel/institutions.js
// subtreeRowsOf), у которых в составе бывает ОИ механизмов (не ТС и не сами механизмы). Что — состав карточки (rec.mech — тот же вид, что у ОИ «Механизмы и
// оборудование» в любом ОЦ) копией становится новым ОИ выбранного ОЦ. Карточка получает отметку attached и уходит из
// реестра «Оборудование» (records.js shown); по прямой ссылке она открывается со ссылкой на ОЦ, куда ушла.
//
// Реестр и дерево учреждений подгружаются при открытии окна, а не статически: реестр сам загружает этот модуль
// (иначе — цикл загрузки, как с OC_TYPES 04.12.2026).
//
// ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: прикрепление — одна транзакция на две записи (новый ОИ в ОЦ и отметка карточки), с журналом
// «кто, когда, куда»; снимки единиц переезжают ссылками на файлы, а не копией.
import { esc } from '../../kernel/dom.js';
import { openAnchorPop, closeAnchorPop } from '../../kernel/anchorPop.js';
import { scheduleSave } from '../../kernel/persist.js';
import { localIso } from '../../kernel/fmt.js';
import { session } from '../../kernel/session.js';

const SHOW = 200;
const norm = (v) => String(v || '').toLowerCase().replace(/ё/g, 'е');

// Узел дерева учреждений карточки: подвед, иначе учреждение.
function nodeOf(inst, rec) {
  if (rec.institutionId && inst.getNode(rec.institutionId)) return inst.getNode(rec.institutionId);
  const name = rec.podved || rec.institution;
  if (!name) return null;
  return inst.allNodes().find((n) => n.name === name && (!rec.podved || ((inst.pathOf(n.id)[1] || {}).name === rec.institution))) || null;
}

// ОЦ, к которым можно прикрепить карточку.
async function targetsOf(rec) {
  const [inst, { getType }] = await Promise.all([import('../../kernel/institutions.js'), import('../../kernel/registry.js')]);
  const node = nodeOf(inst, rec);
  if (!node) return [];
  // Только типы ОЦ, у которых в составе бывает ОИ «Механизмы и оборудование» (oiTypes с card 'mech'): у ТС и самих
  // механизмов состава ОИ нет.
  const takes = (typeId) => { const t = getType(typeId); return !!t && (t.records.oiTypes || []).some((x) => x.card === 'mech'); };
  return inst.subtreeRowsOf(node).filter((r) => takes(r.typeId));
}

// Прикрепить: новый ОИ в выбранном ОЦ, отметка карточки. Возвращает ОИ.
async function attachTo(rec, typeId, ocId) {
  const { getType } = await import('../../kernel/registry.js');
  const t = getType(typeId);
  const target = t && t.records.loadRecord(ocId);
  if (!target) throw new Error('ОЦ не найден');
  const at = localIso();
  const oi = {
    ...JSON.parse(JSON.stringify(rec.mech)),
    id: `${rec.id}-oi`,
    card: 'mech',
    origin: 'attached',
    flags: { entered: true, matched: false },
    from: { typeId: 'mechanisms', ocId: rec.id, at },
  };
  target.oi = [...(target.oi || []), oi];
  target.updatedAt = at;
  rec.attached = { typeId, ocId, oiId: oi.id, title: target.address || target.title || target.eni || ocId, at, by: session.state.person || '' };
  rec.updatedAt = at;
  scheduleSave();
  return oi;
}

function listHTML(st) {
  const words = norm(st.q).split(/\s+/).filter(Boolean);
  const hit = st.rows.filter((r) => words.every((w) => norm(`${r.title} ${r.eni} ${r.typeLabel} ${r.nodeName}`).includes(w)));
  const rows = hit.slice(0, SHOW).map((r) => `<button type="button" class="mu-att-row${st.pick === r.typeId + '|' + r.id ? ' on' : ''}" data-mu-att="${esc(r.typeId + '|' + r.id)}">
      <span class="mu-clip"><b>${esc(r.title || r.eni || r.id)}</b></span>
      <small class="mu-clip">${esc([r.typeLabel, r.eni, r.nodeName].filter(Boolean).join(' · '))}</small></button>`).join('');
  return `${hit.length ? `<div class="mu-att-list" role="listbox" aria-label="ОЦ">${rows}</div>` : '<p class="mu-hint">ОЦ не найдено.</p>'}
    ${hit.length > SHOW ? `<p class="mu-hint">Показано ${SHOW} из ${hit.length}</p>` : ''}`;
}

export async function openAttach(ctx, anchor) {
  const st = { q: '', pick: '', err: '', rows: await targetsOf(ctx.rec) };
  openAnchorPop(anchor, {
    label: 'Прикрепить к ОЦ',
    width: 460,
    className: 'mu-att-pop',
    draw: (el) => {
      el.innerHTML = `<div class="apop-h">Прикрепить к ОЦ</div>
        <div class="apop-b">
          <p class="mu-hint">${esc(ctx.rec.podved || ctx.rec.institution || 'Учреждение не указано')} и подведомственные</p>
          ${st.rows.length ? `<input class="input" data-mu-att-q value="${esc(st.q)}" autocomplete="off" placeholder="Адрес, ЕНИ, тип ОЦ, учреждение" aria-label="Поиск ОЦ">
          <div data-mu-att-box>${listHTML(st)}</div>` : '<p class="mu-hint">У учреждения карточки и его подведомственных нет ОЦ.</p>'}
          ${st.err ? `<p class="mu-att-err" role="alert">${esc(st.err)}</p>` : ''}
        </div>
        <div class="apop-f"><button type="button" class="btn btn-ghost btn-sm" data-apop-close>Отмена</button>
          <button type="button" class="btn btn-primary btn-sm" data-mu-att-go ${st.pick ? '' : 'disabled'}>Прикрепить</button></div>`;
    },
    onOpen: (el, pop) => {
      el.addEventListener('input', (ev) => {
        if (!ev.target.matches('[data-mu-att-q]')) return;
        st.q = ev.target.value;
        el.querySelector('[data-mu-att-box]').innerHTML = listHTML(st);
      });
      el.addEventListener('click', async (ev) => {
        const row = ev.target.closest('[data-mu-att]');
        if (row) {
          st.pick = row.dataset.muAtt;
          el.querySelectorAll('[data-mu-att]').forEach((b) => b.classList.toggle('on', b === row));
          el.querySelector('[data-mu-att-go]').disabled = false;
          return;
        }
        if (!ev.target.closest('[data-mu-att-go]') || !st.pick) return;
        const [typeId, ocId] = st.pick.split('|');
        try {
          await attachTo(ctx.rec, typeId, ocId);
        } catch (x) {
          st.err = x.message;
          pop.redraw();
          return;
        }
        closeAnchorPop();
        ctx.toast(`Прикреплено к ОЦ «${ctx.rec.attached.title}» объектом имущества`, 'ok');
        location.hash = `#/oc/${typeId}/${ocId}`;
      });
    },
  });
}
