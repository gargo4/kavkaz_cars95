// Делает сборщики карт «нарезаемыми»: function buildX(...) → function* buildX(...) и расставляет `yield;`
// после каждого верхнеуровневого оператора и в начале тел циклов (кроме вложенных функций).
// Запуск: node tools/genify.js mobile/grozny.js buildGrozny [ещё файл функция ...]
// Идемпотентно: уже превращённые (function*) функции пропускаются.
const ts = require('typescript');
const fs = require('fs');
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i += 2) {
  const file = args[i], name = args[i + 1];
  let src = fs.readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true);
  let fn = null;
  sf.forEachChild((n) => { if (ts.isFunctionDeclaration(n) && n.name && n.name.text === name) fn = n; });
  if (!fn) throw new Error(name + ' не найдена в ' + file);
  if (fn.asteriskToken) { console.log(file, name, 'уже генератор'); continue; }
  const ins = [];   // [позиция, текст]
  const isFn = (n) => ts.isFunctionLike(n) || ts.isClassLike(n);
  const loopBody = (n) => (ts.isForStatement(n) || ts.isForOfStatement(n) || ts.isForInStatement(n) || ts.isWhileStatement(n) || ts.isDoStatement(n)) ? n.statement : null;
  const visit = (n) => {
    if (isFn(n)) return;
    const b = loopBody(n);
    if (b && ts.isBlock(b)) ins.push([b.getStart(sf) + 1, ' yield;']);
    n.forEachChild(visit);
  };
  for (const st of fn.body.statements) {
    if (!ts.isReturnStatement(st) && !ts.isFunctionDeclaration(st)) ins.push([st.getEnd(), '\n  yield;']);
    visit(st);
  }
  // звёздочка после слова function
  const fpos = fn.getStart(sf) + 'function'.length;
  ins.push([fpos, '*']);
  ins.sort((a, b) => b[0] - a[0]);
  for (const [p, t] of ins) src = src.slice(0, p) + t + src.slice(p);
  fs.writeFileSync(file, src);
  console.log(file, name, 'yield-ов:', ins.length - 1);
}
