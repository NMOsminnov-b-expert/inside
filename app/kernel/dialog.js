// Окна — из набора контролов (app/kit); здесь только закрытие при смене экрана.
import { closeModal } from '../kit/kernel/motion.js';

export * from '../kit/kernel/dialog.js';

// Диалоги, ждущие ответа, получают «отмена» — как от щелчка по подложке
export function closeModals() {
  document.querySelectorAll('.modal-back').forEach((back) => {
    back.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    if (back.isConnected) closeModal(back);
  });
}
