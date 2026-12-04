import { inspectionViewerCtx } from '../../kernel/inspectionTab.js';
import { bindViewer } from '../../kernel/viewer/ctrl.js';
import { bindSplitPanes } from '../../kernel/viewer/shell.js';
import { bindStatusFlow } from '../../kernel/status/flow.ctrl.js';
import { bindParties } from './parties.ctrl.js';
import { bindMechForm } from './form/ctrl.js';
import { bindInvPanel } from './invPanel.ctrl.js';
import { openAttach } from './attach.js';
import { mechOf } from './records.js';
import { localIso } from '../../kernel/fmt.js';

// Контроллер карточки ОЦ «Механизмы и оборудование»: форма перечня — общая с
// объектом имущества (form/ctrl.js), стороны, шкала статусов и просмотрщик —
// как у ОЦ «Транспортные средства».
export function bindMech(ctx) {
  const s = ctx.scope;
  bindMechForm(ctx, mechOf(ctx.rec));
  bindInvPanel(ctx);

  bindParties(ctx);
  bindStatusFlow(ctx);
  // На вкладке «Результаты осмотра» — снимки осмотра (kernel/inspectionTab.js).
  bindViewer(inspectionViewerCtx(ctx));
  bindSplitPanes(ctx);

  const save = s.$('[data-mech-save]');
  if (save) {
    save.onclick = () => {
      ctx.rec.updatedAt = localIso();
      ctx.toast('ОЦ механизмов и оборудования сохранён', 'ok');
    };
  }

  s.$$('[data-mech-back]').forEach((button) => button.onclick = () => ctx.host.toMenu());
  const attach = s.$('[data-mech-attach]');
  if (attach) attach.onclick = () => openAttach(ctx, attach);
}
