// Блок «Опись» карточки ОЦ механизмов — обработчики (разметка и смысл — invPanel.view.js).
import { allRecords, createRecord } from './records.js';
import { takeItems, splitItems, takeExtra } from './fromInventory.js';
import { invState, invRows } from './invPanel.view.js';
import { resolveConflict, unresolveConflict, extrasOf, rejectExtra } from '../../kernel/inventories.js';
import { session } from '../../kernel/session.js';
import { toast } from '../../kernel/toast.js';

const STORE = { allRecords, createRecord };

export function bindInvPanel(ctx) {
  const s = ctx.scope;
  if (!s.$('#q-mech-inv [data-mi-q]') && !s.$('[data-mi-inv]')) return;
  const st = invState(ctx);
  const redraw = () => ctx.render();

  const inv = s.$('[data-mi-inv]');
  if (inv) inv.onchange = () => { st.invId = inv.value; st.sel = []; redraw(); };

  const q = s.$('[data-mi-q]');
  if (q) {
    let t = 0;
    q.oninput = () => {
      clearTimeout(t);
      t = setTimeout(async () => {
        st.q = q.value;
        await redraw();
        const el = s.$('[data-mi-q]');
        if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
      }, 220);
    };
  }
  const clear = s.$('[data-mi-q-clear]');
  if (clear) clear.onclick = () => { st.q = ''; redraw(); };

  s.$$('[data-mi-tab]').forEach((b) => b.onclick = () => { st.tab = b.dataset.miTab; redraw(); });

  s.$$('[data-mi-sel]').forEach((c) => c.onchange = () => {
    const id = c.dataset.miSel;
    st.sel = c.checked ? [...new Set([...st.sel, id])] : st.sel.filter((x) => x !== id);
    redraw();
  });
  const all = s.$('[data-mi-sel-all]');
  if (all) {
    all.onchange = () => {
      const ids = [...s.$$('[data-mi-sel]')].map((c) => c.dataset.miSel);
      st.sel = all.checked ? [...new Set([...st.sel, ...ids])] : st.sel.filter((x) => !ids.includes(x));
      redraw();
    };
  }
  const selClear = s.$('[data-mi-sel-clear]');
  if (selClear) selClear.onclick = () => { st.sel = []; redraw(); };

  const take = s.$('[data-mi-take]');
  if (take) {
    take.onclick = () => {
      const { added, moved } = takeItems(STORE, ctx.rec, st.invId, st.sel);
      st.sel = [];
      redraw();
      ctx.toast(`В карточке: новых ${added}, перенесено из других карточек ${moved}`, 'ok');
    };
  }
  const split = s.$('[data-mi-split]');
  if (split) {
    split.onclick = async () => {
      const here = invRows(ctx.rec, st.invId).filter((r) => st.sel.includes(r.it.id) && r.place === 'here').length;
      if (here && here >= ((ctx.rec.mech || {}).mechanisms || []).length) {
        const ok = await ctx.host.confirm({ title: 'В новую карточку', text: 'Все позиции этой карточки уйдут в новую — эта карточка останется пустой.', okLabel: 'Выделить' });
        if (!ok) return;
      }
      const card = splitItems(STORE, ctx.rec, st.invId, st.sel);
      st.sel = [];
      redraw();
      ctx.toast(`Новая карточка: ${(card.mech.mechanisms || []).length} поз.`, 'ok');
    };
  }

  // Разные отметки: ЦОД признаёт верной одну из двух (ответ 08.12.2026 «разбирает ЦОД»); отмена — из уведомления.
  const me = () => session.state.person || '';
  s.$$('[data-mi-conf]').forEach((b) => b.onclick = () => {
    const itemId = b.dataset.miConf;
    const m = resolveConflict(st.invId, itemId, b.dataset.pick, { by: me() });
    if (!m) return;
    redraw();
    toast(`Верна отметка: ${m.resolved.whose || '—'}`, 'ok', { action: { label: 'Отменить', run: () => { unresolveConflict(st.invId, itemId); redraw(); } } });
  });

  // «Нет в описи»: в эту карточку или отклонить с причиной.
  const extra = (id) => extrasOf(st.invId).find((x) => x.id === id);
  s.$$('[data-mi-ex-take]').forEach((b) => b.onclick = () => {
    if (!takeExtra(STORE, ctx.rec, st.invId, extra(b.dataset.miExTake))) return;
    redraw();
    ctx.toast('Предмет взят в карточку', 'ok');
  });
  s.$$('[data-mi-ex-rej]').forEach((b) => b.onclick = async () => {
    st.rejecting = b.dataset.miExRej;
    await redraw();
    const f = s.$('[data-mi-ex-why]');
    if (f) f.focus();
  });
  const rejCancel = s.$('[data-mi-ex-rej-cancel]');
  if (rejCancel) rejCancel.onclick = () => { st.rejecting = ''; redraw(); };
  const rejGo = s.$('[data-mi-ex-rej-go]');
  if (rejGo) {
    const why = s.$('[data-mi-ex-why]');
    const go = () => {
      const text = why ? why.value.trim() : '';
      if (!text) { if (why) why.focus(); return; }
      const id = rejGo.dataset.miExRejGo;
      rejectExtra(st.invId, id, text, { by: me() });
      st.rejecting = '';
      redraw();
      toast('Предмет отклонён', 'ok', { action: { label: 'Отменить', run: () => { rejectExtra(st.invId, id, ''); redraw(); } } });
    };
    rejGo.onclick = go;
    if (why) why.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } };
  }
  s.$$('[data-mi-ex-back]').forEach((b) => b.onclick = () => { rejectExtra(st.invId, b.dataset.miExBack, ''); redraw(); });
}
