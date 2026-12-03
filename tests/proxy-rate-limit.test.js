const fs = require('fs');
const path = require('path');

const serverPath = path.join(__dirname, '..', 'server', 'index.js');
const source = fs.readFileSync(serverPath, 'utf8');

let passed = 0;
let failed = 0;

function assert(name, cond) {
  if (cond) {
    passed++;
    console.log('PASS ' + name);
  } else {
    failed++;
    console.log('FAIL ' + name);
  }
}

// 1. trust proxy настроен безопасным способом (ровно 1 хоп, не true)
assert('trust proxy set to 1', /app\.set\('trust proxy', 1\)/.test(source));
assert('trust proxy is not blanket true', !/app\.set\('trust proxy', true\)/.test(source));

// 2. trust proxy установлен ДО создания rateLimiter и применения middleware
const trustProxyIndex = source.indexOf("app.set('trust proxy', 1)");
const rateLimitIndex = source.indexOf('const apiLimiter = rateLimit(');
assert('trust proxy set before rateLimiter', trustProxyIndex !== -1 && rateLimitIndex !== -1 && trustProxyIndex < rateLimitIndex);

// 3. rate limit имеет разумные настройки
const limiterBlock = source.slice(rateLimitIndex, source.indexOf('});', rateLimitIndex) + 3);
assert('rate limit windowMs 60000', /windowMs:\s*60\s*\*\s*1000/.test(limiterBlock));
assert('rate limit max 20', /max:\s*20/.test(limiterBlock));

// 4. apiLimiter применяется к чувствительным маршрутам
assert('limiter on /api/generate', /app\.post\('\/api\/generate', apiLimiter/.test(source));
assert('limiter on /api/analyze-image', /app\.post\('\/api\/analyze-image', apiLimiter/.test(source));

// 5. rate limit использует req.ip (по умолчанию), который с trust proxy корректно определяет IP клиента
assert('rate limit uses default req.ip (no custom keyGenerator)', !/keyGenerator/.test(limiterBlock));

console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed === 0 ? 0 : 1);
