import { t as translate } from '../localization/index.js';
import { esc } from './dom.js';
const GRID = `<svg viewBox="0 0 16 16" aria-hidden="true">
  <rect x="1.5" y="1.5" width="5.5" height="5.5" rx="1.4"/>
  <rect x="9" y="1.5" width="5.5" height="5.5" rx="1.4"/>
  <rect x="1.5" y="9" width="5.5" height="5.5" rx="1.4"/>
  <rect x="9" y="9" width="5.5" height="5.5" rx="1.4"/>
</svg>`;
const LIST = `<svg viewBox="0 0 16 16" aria-hidden="true">
  <circle cx="2.6" cy="3.4" r="1.2"/>
  <circle cx="2.6" cy="8" r="1.2"/>
  <circle cx="2.6" cy="12.6" r="1.2"/>
  <rect x="5.6" y="2.6" width="9" height="1.6" rx="0.8"/>
  <rect x="5.6" y="7.2" width="9" height="1.6" rx="0.8"/>
  <rect x="5.6" y="11.8" width="9" height="1.6" rx="0.8"/>
</svg>`;
export function viewSwitchHTML({ attr, stacks, stacksHint, listHint }) {
    const btn = (mode, on, icon, hint) => `<button class="vsw-btn ${on ? 'on' : ''}"
    ${esc(attr)}="${mode}" aria-pressed="${on}" title="${esc(hint)}" aria-label="${esc(hint)}">${icon}</button>`;
    return `<span class="vsw" role="group" aria-label="${translate('cards.listView')}">
    ${btn('stacks', stacks, GRID, stacksHint)}
    ${btn('all', !stacks, LIST, listHint)}
  </span>`;
}
