// Переносит контролы E-state в макет: app/kit/.
// Запуск из корня макета: node tools/kit/sync.mjs <папка inside-adm>
// Файлы app/kit/kernel, app/kit/kit.css и app/kit/localization собираются — руками их не править.
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve, basename } from 'node:path';
import { pathToFileURL } from 'node:url';

const front = resolve(process.argv[2] || '');
const src = join(front, 'src');
if (!existsSync(join(src, 'kernel/dialog.js'))) throw new Error('Укажите папку inside-adm: node tools/kit/sync.mjs <путь>');
const ts = createRequire(join(front, 'package.json'))('typescript');
const out = resolve('app/kit');

const ROOTS = ['dialog', 'toast', 'selectSkin', 'multiSelect', 'chip', 'tabs', 'viewSwitch', 'glassMenu', 'dataTable',
  'columns', 'colFilter', 'tableFilters', 'facetsPanel', 'period', 'dayPicker', 'treePane', 'collapsibleCards', 'rowGlide',
  'skeleton', 'layers', 'motion', 'dropLayer', 'layoutMemory', 'yearField', 'fmt', 'dateField', 'tableLegend', 'typeIcons', 'staffGap', 'docSection', 'docIcons', 'sectionCard',
  'lifecycleBar', 'plateShape', 'viewerChrome', 'ocSections'];
// Связи с сервером, сессией и журналом макету не нужны — вместо них заглушки (stubs.js)
const STUB = new Set(['api', 'dictionaryLabels', 'bugTrail', 'leaveGuard', 'draftRescue', 'authStorage', 'statusStage', 'cardReadOnly', 'operatorFiles', 'photoSize', 'phoneKit']);
// Порядок — как в main.tsx системы, затем стили карточек и разделов
const CSS = [
  ...'tokens effects skeleton readOnly operatorFiles dataTable deck parties'.split(' ').map((f) => `kernel/${f}`),
  'shell/shell', 'shell/brand', 'shell/navVariants',
  ...'selectSkin viewSwitch tabs plate facetsPanel colFilter columnsPanel exportDialog treePane tableFilters period dayPicker'.split(' ').map((f) => `kernel/${f}`),
  'kernel/staffGap', 'kernel/mlTransfer', 'pages/ocMenu/ocMenu', 'pages/docs/docs', 'kernel/viewerChrome',
  ...'module movable cardStatus docIcon documentForm dropzone ocLocation ocSections contacts lightbox photoAlbum attachModal collapsibleCards'.split(' ').map((f) => `kernel/${f}`),
  ...'civil residential-house apartment land-plot'.split(' ').map((m) => `modules/${m}/module`),
  'pages/cod/cod', 'pages/cod/sectionCard', 'pages/inspectionScans/scans', 'pages/dictionaries/dictionaries', 'kernel/inspection/tab', 'kernel/inspection/fieldMarks', 'kernel/inspection/drawer',
  ...'inspections todayTree planQueue planPoint people personTables personStats personInsights profileGrid tripCalendar'.split(' ').map((f) => `pages/inspections/${f}`),
  'shell/responsive',
].filter((f) => existsSync(join(src, `${f}.css`)));

const strip = (code) => ts.transpileModule(code, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, removeComments: true },
}).outputText;

rmSync(join(out, 'kernel'), { recursive: true, force: true });
rmSync(join(out, 'localization'), { recursive: true, force: true });
mkdirSync(join(out, 'kernel'), { recursive: true });
mkdirSync(join(out, 'localization'), { recursive: true });

const done = new Map();
const queue = [...ROOTS];
while (queue.length) {
  const name = queue.pop();
  if (done.has(name)) continue;
  const file = ['kernel', 'pages/docs', 'pages/cod'].map((dir) => join(src, dir, `${name}.js`)).find(existsSync);
  let code = strip(readFileSync(file, 'utf8'));
  code = code.replace(/^import '[^']+(\.css|\/pageZoom\.js)';\n/gm, '')
    .replace(/(from |import\()'([^']+)'/g, (m, how, path) => {
      if (path.includes('localization/index')) return `${how}'../localization/index.js'`;
      if (path.includes('sheetHistory')) return `${how}'../stubs.js'`;
      const dep = basename(path).replace(/\.js$/, '');
      if (STUB.has(dep)) return `${how}'../stubs.js'`;
      if (!/^(\.\/|\.\.\/\.\.\/kernel\/)/.test(path)) throw new Error(`${name}: непонятная связь ${path}`);
      queue.push(dep);
      return `${how}'./${dep}.js'`;
    });
  // docs-viewer: просмотрщик раздела «Документы» в макете стоит и в сканах, и в учреждениях
  if (name === 'viewerChrome') code = code.replace('body[data-page="docs"] .viewer', ':is(.dd-main, .idoc-view, .icq-view) > .viewer, body[data-page="docs"] .viewer');
  done.set(name, code);
}
for (const [name, code] of done) writeFileSync(join(out, 'kernel', `${name}.js`), code);

// Строки: только те, что названы в перенесённом коде
const part = async (f) => (await import(pathToFileURL(join(src, 'localization', f)))).default;
const ru = Object.assign({}, await part('ru.js'), await part('dict.ru.js'), await part('stats.ru.js'));
const all = [...done.values()].join('\n');
const keys = Object.keys(ru).filter((k) => all.includes(`'${k}'`) || all.includes(`"${k}"`));
const prefixes = [...all.matchAll(/`((?:cards|pages|common|status)\.[\w.]*)\$\{/g)].map((m) => m[1]);
const named = /^(cards\.status[A-Z]\w*|insp\.filters\.\w+)$/;
Object.keys(ru).forEach((k) => { if ((named.test(k) || prefixes.some((p) => p.split('.').length > 2 && k.startsWith(p))) && !keys.includes(k)) keys.push(k); });
const asked = [...all.matchAll(/(?:translate|pageText|\bt)\('([\w.]+)'/g)].map((m) => m[1]);
const lost = [...new Set(asked.filter((k) => !(k in ru)))];
if (lost.length) console.log('Нет строк:', lost.join(', '));
writeFileSync(join(out, 'localization/ru.js'), `export default ${JSON.stringify(Object.fromEntries(keys.sort().map((k) => [k, ru[k]])), null, 2)};\n`);
writeFileSync(join(out, 'localization/index.js'), `import ru from './ru.js';
export const languages = [{ code: 'ru', label: 'RU', name: 'Русский', format: 'ru-RU' }];
export const getLocale = () => 'ru';
export const getFormatLocale = () => 'ru-RU';
export const canonicalLabel = (text) => text;
export function t(key, params = {}) {
  return (ru[key] ?? key).replace(/\\{(\\w+)\\}/g, (m, name) => (Object.hasOwn(params, name) ? String(params[name]) : m));
}
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const pageText = (key, params = {}) => t(key, params).replace(/[&<>"']/g, (ch) => ESC[ch]);
`);

// Стили: телефонные правила приложения (.mshell) остаются — у макета такого корня нет, они просто не сработают
const css = CSS.map((f) => `/* ${basename(f)} */\n${readFileSync(join(src, `${f}.css`), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\n\s*\n+/g, '\n').trim()}`).join('\n');
const asset = css.match(/url\((?!["']?(?:data:|#))[^)]*\)/g);
if (asset) console.log('Ссылки на файлы в стилях:', [...new Set(asset)].join(', '));
// Сбросы для голых тегов (*, button, input) — в нижний слой base: иначе они перебили бы стили страниц макета
function split(text) {
  const base = []; const rest = [];
  for (let i = 0; i < text.length;) {
    const open = text.indexOf('{', i);
    const semi = text.indexOf(';', i);
    if (open < 0) { rest.push(text.slice(i)); break; }
    if (semi >= 0 && semi < open) { rest.push(text.slice(i, semi + 1)); i = semi + 1; continue; }
    let end = open + 1;
    for (let depth = 1; depth; end += 1) depth += { '{': 1, '}': -1 }[text[end]] || 0;
    const head = text.slice(i, open).trim();
    const body = text.slice(open + 1, end - 1);
    if (/^@(media|supports)/.test(head)) {
      const [b, r] = split(body);
      if (b.trim()) base.push(`${head}{${b}}`);
      if (r.trim()) rest.push(`${head}{${r}}`);
    } else if (!head.startsWith('@') && !/[.#[]|:root/.test(head)) base.push(`${head}{${body}}`);
    else rest.push(`${head}{${body}}`);
    i = end;
  }
  return [base.join('\n'), rest.join('\n')];
}
const [base, rules] = split(css.replace(/\/\*[\s\S]*?\*\//g, ''));
writeFileSync(join(out, 'kit.css'), `/* Собрано tools/kit/sync.mjs из E-state — руками не править. */\n@layer base, mock, dark;\n@layer base {\n${base}\n}\n${rules}\n`);
console.log(`Модулей ${done.size}, строк ${keys.length}, стили ${Math.round(css.length / 1024)} КБ`);

// Телефон: узкие правила общих стилей и слой .mshell. Страница осмотрщика показывает телефон и на широком экране —
// колонкой, поэтому условие ширины снято, а файл подключается только на ней (app/pages/osmotr).
const PHONE = ['shell/mobile-shared', 'shell/inbox', ...'phoneCard phoneInspectionControls phonePhotos phoneCalendar'.split(' ').map((f) => `kernel/${f}`),
  ...'inspector phoneVisits workspace plansPhone voiceNotes'.split(' ').map((f) => `pages/inspector/${f}`), 'pages/inspections/tripPhone',
  ...[...readFileSync(join(src, 'shell/phoneLayer.js'), 'utf8').matchAll(/import '\.\/([\w-]+)\.css'/g)].map((m) => `shell/${m[1]}`)]
  .filter((f) => existsSync(join(src, `${f}.css`)));
const bare = (f) => readFileSync(join(src, `${f}.css`), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').trim();
function blocks(text) {
  const list = [];
  for (let i = 0; i < text.length;) {
    const open = text.indexOf('{', i);
    if (open < 0) break;
    let end = open + 1;
    for (let depth = 1; depth; end += 1) depth += { '{': 1, '}': -1 }[text[end]] || 0;
    list.push([text.slice(i, open).trim(), text.slice(open + 1, end - 1)]);
    i = end;
  }
  return list;
}
const NARROW = /max-width:\s*(\d+)px/;
const onlyNarrow = (text) => blocks(text).filter(([h]) => /^@media/.test(h) && Number((h.match(NARROW) || [])[1]) >= 600 && !/min-width/.test(h))
  .map(([h, b]) => `${h}{${b}}`).join('\n');
const widen = (text) => text.replace(/@media[^{]*/g, (h) => h
  .replace(/\(max-width:\s*(\d+)px\)/g, (m, n) => (Number(n) >= 600 ? '(min-width:0px)' : m))
  .replace(/\(min-width:\s*(\d+)px\)/g, (m, n) => (Number(n) >= 480 ? '(max-width:0px)' : m)))
  .replace(/#content(?![\w-])/g, ':is(#content,.ps-content)');
const phone = [...CSS.map((f) => onlyNarrow(bare(f))), ...PHONE.map((f) => `/* ${basename(f)} */\n${bare(f)}`)].filter(Boolean).join('\n');
const [phoneBase, phoneRules] = split(widen(phone).replace(/\/\*[\s\S]*?\*\//g, ''));
writeFileSync(join(out, 'phone.css'), `/* Собрано tools/kit/sync.mjs из E-state — руками не править. */\n@layer base {\n${phoneBase}\n}\n${phoneRules}\n`);
console.log(`Телефон: ${PHONE.length} файлов, ${Math.round(phone.length / 1024)} КБ`);
