// Тесты для isMissingFormColumn().
// Функция распознаёт отсутствие колонки "form" в Supabase,
// но НЕ должна срабатывать на других ошибках с кодами PGRST204/42703.

const fs = require('fs');
const path = require('path');

// Актуальная реализация (синхронизирована с web/index.html).
function isMissingFormColumn(error) {
  if (!error) return false;
  const code = error.code || '';
  const msg = String(error.message || '');
  const missingFormMsg =
    /could not find the ['"]?form['"]? column/i.test(msg) ||
    /column ['"]?form['"]? does not exist/i.test(msg);
  const codeWithForm =
    (code === 'PGRST204' || code === '42703') && /form/i.test(msg);
  return missingFormMsg || codeWithForm;
}

const tests = [
  { name: 'PGRST204 with form', error: { code: 'PGRST204', message: 'Could not find the form column' }, expect: true },
  { name: '42703 with form', error: { code: '42703', message: 'column "form" does not exist' }, expect: true },
  { name: 'schema cache mentions form', error: { code: 'PGRST204', message: "Could not find the 'form' column in the schema cache" }, expect: true },
  { name: 'other column missing', error: { code: '42703', message: 'column "price" does not exist' }, expect: false },
  { name: 'unrelated supabase error', error: { code: '23505', message: 'duplicate key value violates unique constraint' }, expect: false },
  { name: 'empty error', error: {}, expect: false },
];

let passed = 0;
for (const t of tests) {
  const got = isMissingFormColumn(t.error);
  const ok = got === t.expect;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${t.name} => ${got}`);
  if (ok) passed++;
}

// Проверка, что актуальная реализация в web/index.html содержит ту же логику.
const htmlPath = path.join(__dirname, '..', 'web', 'index.html');
const html = fs.readFileSync(htmlPath, 'utf8');
const htmlChecks = [
  ['missingFormMsg logic', 'const missingFormMsg ='],
  ['codeWithForm logic', 'const codeWithForm ='],
  ['PGRST204 + form combo', "(code === 'PGRST204' || code === '42703') && /form/i.test(msg)"],
  ['does not exist regex', "/column ['\"]?form['\"]? does not exist/i"],
  ['schema cache regex', "/could not find the ['\"]?form['\"]? column/i"],
];
let htmlOk = true;
for (const [name, needle] of htmlChecks) {
  const has = html.includes(needle);
  console.log(`${has ? 'PASS' : 'FAIL'} index.html contains ${name}`);
  if (!has) htmlOk = false;
}

console.log(`\n${passed}/${tests.length} logic tests passed`);
process.exit(passed === tests.length && htmlOk ? 0 : 1);
