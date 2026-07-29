const assert = require('node:assert/strict');

const baseUrl = (process.env.TEST_API_URL || process.env.VITE_API_URL || 'http://localhost:3001').replace(/\/$/, '');

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, options);
  const text = await response.text();
  let body = text;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { response, body };
}

async function main() {
  const health = await request('/health');
  assert.equal(health.response.status, 200, 'health should respond 200');
  assert.equal(health.body.status, 'ok', 'database health should be ok');

  const profiles = await request('/rest/v1/perfiles?select=id&limit=1');
  assert.equal(profiles.response.status, 200, 'REST perfiles should respond 200');
  assert.ok(Array.isArray(profiles.body), 'REST perfiles should return an array');

  const summary = await request('/dashboard/superadmin-summary');
  assert.equal(summary.response.status, 200, 'superadmin summary should respond 200');
  assert.ok(summary.body.stats, 'superadmin summary should include stats');
  assert.ok(Array.isArray(summary.body.clubFinancials), 'superadmin summary should include clubFinancials');

  const storagePath = `/storage/v1/object/smoke-tests/backend-${Date.now()}.txt`;
  const upload = await request(storagePath, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body: 'backend smoke test',
  });
  assert.equal(upload.response.status, 200, 'storage upload should respond 200');

  const publicPath = storagePath.replace('/storage/v1/object/', '/storage/v1/object/public/');
  const readFile = await request(publicPath);
  assert.equal(readFile.response.status, 200, 'storage public read should respond 200');
  assert.equal(readFile.body, 'backend smoke test', 'storage public read should return uploaded content');

  const remove = await request(storagePath, { method: 'DELETE' });
  assert.equal(remove.response.status, 200, 'storage delete should respond 200');

  console.log(`Backend smoke tests passed against ${baseUrl}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
