// Тесты цепочки анализа изображений (backend).
// Проверяют, что запрос к GigaChat формируется корректно:
// - attachments передаётся как массив строк с ID файла (не объект);
// - загрузка файла использует FormData и purpose=general;
// - проверяется наличие id в ответе загрузки;
// - ошибки GigaChat возвращают настоящий HTTP-код.
const fs = require('fs');
const path = require('path');

const serverPath = path.join(__dirname, '../server/index.js');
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

// 1. attachments должен быть массивом строк с ID файла.
assert(
  'attachments is array of file-id strings',
  /attachments: \[uploadData\.id\]/.test(server)
);
assert(
  'attachments is NOT an array of objects',
  !/attachments: \[\{ id: uploadData\.id \}\]/.test(server)
);

// 2. Загрузка файла в GigaChat: FormData + purpose=general.
assert(
  'file upload uses FormData',
  /const form = new FormData\(\);/.test(server)
);
assert(
  'file appended with MIME type',
  /form\.append\('file', new Blob\(\[buffer\], \{ type: mimeType \}\),/.test(server)
);
assert(
  'purpose=general appended',
  /form\.append\('purpose', 'general'\)/.test(server)
);

// 3. Проверка наличия id в ответе загрузки.
assert(
  'upload response id is checked',
  /!uploadResponse\.ok \|\| !uploadData\.id/.test(server)
);

// 4. Модель анализа — мультимодальная (GigaChat-2-Pro).
assert(
  'multimodal model used for analysis',
  /'GigaChat-2-Pro'/.test(server)
);

// 5. Ошибки GigaChat возвращают настоящий HTTP-код.
assert(
  'upload error carries HTTP status',
  /err\.status = uploadResponse\.status/.test(server)
);
assert(
  'askAI error carries HTTP status',
  /err\.status = response\.status/.test(server)
);
assert(
  'analyze catch uses error.status when available',
  /Number\.isInteger\(error\.status\) && error\.status >= 400 \? error\.status : 502/.test(server)
);

// 6. Диагностика этапов без раскрытия секретов.
assert(
  'stage-based diagnostic logging present',
  /Ошибка анализа фото \(этап: \$\{stage\}\)/.test(server)
);

console.log(passed + '/' + (passed + failed) + ' passed');
process.exit(failed ? 1 : 0);
