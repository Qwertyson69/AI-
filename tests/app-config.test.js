// Тесты конфигурации приложения: адрес API и обработка ошибок.
// Читают реальные исходники web/index.html и server/index.js,
// чтобы проверяемая логика совпадала с рабочей.
const fs = require('fs');
const path = require('path');

const htmlPath = path.join(__dirname, '../web/index.html');
const serverPath = path.join(__dirname, '../server/index.js');
const html = fs.readFileSync(htmlPath, 'utf8');
const server = fs.readFileSync(serverPath, 'utf8');

let passed = 0;
let failed = 0;

function assert(name, cond) {
  if (cond) {
    console.log('PASS ' + name);
    passed++;
  } else {
    console.log('FAIL ' + name);
    failed++;
  }
}

// 1. Адрес API — должен указывать на сервер Render, а не на относительный путь,
//    чтобы Android (capacitor://localhost) не обращался к несуществующему хосту.
assert(
  'API_BASE points to Render server',
  /const API_BASE = 'https:\/\/cardmaker-ai\.onrender\.com';/.test(html)
);
assert(
  'API_BASE is not empty/relative',
  !/const API_BASE = '';/.test(html)
);

// 2. Обработка ошибок генерации: не должно быть фиктивного черновика,
//    выдаваемого за успешный результат.
assert(
  'No fake draft marker in generate error path',
  !html.includes('ЧЕРНОВИК')
);
assert(
  'Generate error displays real error',
  /Не удалось создать карточку: '\s*\+\s*e\.message/.test(html)
);
assert(
  'Analyze error displays real error',
  /Не удалось выполнить AI-анализ: '\s*\+\s*e\.message/.test(html)
);
assert(
  'Generate success path still saves history',
  /if \(success && currentText\) await saveHistory\(currentText, p\);/.test(html)
);

// 3. Supabase инициализируется через API_BASE.
assert(
  'Supabase config loaded from API_BASE',
  html.includes('${API_BASE}/api/config')
);

// 4. CORS сервера совместим с Capacitor Android.
assert(
  'CORS allows capacitor://localhost',
  server.includes("'capacitor://localhost'")
);
assert(
  'CORS allows Render origin',
  server.includes("'https://cardmaker-ai.onrender.com'")
);

console.log(passed + '/' + (passed + failed) + ' passed');
process.exit(failed ? 1 : 0);
