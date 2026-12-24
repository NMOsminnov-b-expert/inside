/* Перенос экранов E-state в макет: копирует нужные файлы src → app/system без сборщика.
   Меняются только пути импорта, подключение стилей и адрес сервера (server/index.js).
   Запуск: node tools/from-system.cjs <путь к inside-adm>. Правки экранов в app/system он перезапишет. */
const fs = require('fs'), P = require('path');
const FROM = P.resolve(process.argv[2]), S = P.join(FROM, 'src') + '/', OUT = P.resolve(__dirname, '../app/system') + '/';
const ts = require(P.join(FROM, 'node_modules/typescript'));
const START = ['kernel/mount.js', 'shell/shellStore.js', 'kernel/layers.js', ...['kernel/photoAlbum', 'pages/users/users', 'pages/photos/photos', 'pages/notes/notes', 'shell/inbox', 'pages/valuation/valuation', 'shell/responsive', 'shell/mobile-shared'].map((f) => `${f}.css`)];
// Экраны, которые макет ведёт сам, и чужие языки не переносятся
// Чего в макете нет: реестр, карточка и экран осмотрщика — свои, а ключ карточки — слово, не число
const PATCH = [
  ['kernel/mount.js', "preloadPage('menu');\npreloadPage('inspector');\ninstallCardWarm();", ''],
  ['kernel/mount.js', 'setTimeout(() => idle(warmUp, { timeout: 4000 }), 2500);', ''],
  ['pages/photos/source.js', 'wanted.map((i) => Number(i.cardId))', 'wanted.map((i) => i.cardId)'],
];
const SKIP = /\/(en|ky|[a-z]+\.(en|ky))\.js$|pages\/(ocMenu\/ocMenu|inspector\/inspector|docs\/docs|dictionaries\/dictionaries|inspections\/inspections|inspectionScans\/scans|institutions\/institutions|valuation\/(valuation|dashboard))\.js$|modules\/[^/]+\/(index|records)\.js$/;
const find = (f, s) => { const p = P.resolve(P.dirname(f), s.split('?')[0]); return [p, p + '.js', p + '.ts', p + '.tsx', p + '/index.js'].find((c) => fs.existsSync(c) && fs.statSync(c).isFile()); };
const seen = new Set(), left = new Set(), todo = START.map((x) => S + x);
const rel = (a, b) => { const r = P.relative(P.dirname(a), b).replace(/\.tsx?$/, '.js'); return r.startsWith('.') ? r : './' + r; };
while (todo.length) {
  const f = todo.pop();
  if (seen.has(f)) continue;
  seen.add(f);
  const to = OUT + f.slice(S.length).replace(/\.tsx?$/, '.js');
  fs.mkdirSync(P.dirname(to), { recursive: true });
  if (!/\.(js|ts|tsx)$/.test(f)) {
    if (f.endsWith('.css')) fs.writeFileSync(to, fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\n\s*\n+/g, '\n'));
    else fs.copyFileSync(f, to);
    continue;
  }
  let t = fs.readFileSync(f, 'utf8');
  if (!f.endsWith('.js')) t = ts.transpileModule(t, { compilerOptions: { target: 99, module: 99, jsx: 2 } }).outputText;
  const sf = ts.createSourceFile(f, t, 99, true, 1), cuts = [], head = [];
  const add = (n, text) => cuts.push([n.getStart(sf), n.getEnd(), text]);
  const style = () => { if (!head.includes('css')) head.push('css'); };
  const visit = (n) => {
    const stat = (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier;
    const dyn = ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword && n.arguments[0] && n.arguments[0].text !== undefined && n.arguments[0];
    const lit = stat || dyn;
    if (lit) {
      // Настоящий сводный реестр — не для макета: вместо него вымышленный
      if (/svod-data\.js$/.test(lit.text)) { add(lit, `'${rel(f, S + 'server/svod.js')}'`); return; }
      const src = lit.text.startsWith('.') && find(f, lit.text);
      if (lit.text === 'react') { add(n, 'const useEffect = () => {}'); return; }
      if (!src) left.add(`${f.slice(S.length)} ← ${lit.text}`);
      else if (dyn && SKIP.test(src)) add(lit, `'${rel(f, src)}'`);
      else {
        todo.push(src);
        const url = `new URL('${rel(f, src)}', import.meta.url).href`;
        if (/\?(raw|inline)$/.test(lit.text)) { head.push('text'); add(n, stat ? `const ${n.importClause.name.text} = await __text(${url})` : `__text(${url}).then((d) => ({ default: d }))`); }
        else if (/\?url$/.test(lit.text)) add(n, stat ? `const ${n.importClause.name.text} = ${url}` : `Promise.resolve({ default: ${url} })`);
        else if (/\.css$/.test(src)) { style(); add(n, stat ? `await __css(${url})` : `__css(${url})`); return; }
        else if (/\.json$/.test(src)) add(n, `const ${n.importClause.name.text} = await fetch(${url}).then((r) => r.json())`);
        else if (/\.(svg|png|webp|jpe?g|woff2)$/.test(src)) add(n, `const ${n.importClause.name.text} = ${url}`);
        else add(lit, `'${rel(f, src)}'`);
      }
      if (stat) return;
    }
    if (ts.isPropertyAccessExpression(n) && n.getText(sf) === 'import.meta.env') { head.push('env'); add(n, '__env'); return; }
    // Единственный выход экранов на сервер — kernel/api.js
    if (/kernel\/api\.js$/.test(f) && ts.isCallExpression(n) && n.expression.getText(sf) === 'fetch') { head.push('server'); add(n.expression, '__server'); }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  cuts.sort((a, b) => b[0] - a[0]).forEach(([a, b, x]) => { t = t.slice(0, a) + x + t.slice(b); });
  const uses = new Set(head);
  const names = { css: '__css', text: '__text', env: '__env' };
  const kit = Object.keys(names).filter((k) => uses.has(k)).map((k) => names[k]);
  for (const [file, from, to] of PATCH) if (f.endsWith(file)) { if (!t.includes(from)) throw Error(`нет места правки: ${file} ← ${from}`); t = t.replace(from, to); }
  let top = '';
  if (kit.length) top += `import { ${kit.join(', ')} } from '${rel(f, S + 'env.js')}';\n`;
  if (uses.has('server')) top += `import { server as __server } from '${rel(f, S + 'server/index.js')}';\n`;
  t = top + t;
  // Пометки разработчиков системы (имена, решения) в макет не едут; лицензии библиотек остаются
  if (!/\/vendor\//.test(f)) t = ts.transpileModule(t, { compilerOptions: { target: 'ESNext', module: 'ESNext', removeComments: true, verbatimModuleSyntax: true } }).outputText;
  fs.writeFileSync(to, t);
}
console.log('файлов', seen.size, 'без замены:', [...left]);
