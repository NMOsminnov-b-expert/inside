// Сообщения — из набора контролов. Прежний вызов с { ms } и { action } работает как раньше.
import { toast as show } from '../kit/kernel/toast.js';

export const toast = (msg, type, opts) => show(msg, type, opts);
