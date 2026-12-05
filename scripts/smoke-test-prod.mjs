/**
 * Production Smoke Test Script (Disposable Accounts Only)
 *
 * Required environment variables:
 *   API_BASE_URL              e.g. https://docback-backend.onrender.com (or http://127.0.0.1:8080)
 *   SUPABASE_URL              e.g. https://<project-ref>.supabase.co
 *   SUPABASE_ANON_KEY         Supabase anon/publishable key
 *   SUPABASE_SERVICE_ROLE_KEY Backend service-role key (used only to create & purge disposable user)
 *
 * Usage:
 *   node scripts/smoke-test-prod.mjs
 */

import assert from 'node:assert/strict'

const API_BASE = (process.env.API_BASE_URL || '').replace(/\/+$/, '')
const SUPABASE_URL = (process.env.SUPABASE_URL || '').replace(/\/+$/, '')
const ANON_KEY = process.env.SUPABASE_ANON_KEY || ''
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || ''

for (const [name, val] of [
  ['API_BASE_URL', API_BASE],
  ['SUPABASE_URL', SUPABASE_URL],
  ['SUPABASE_ANON_KEY', ANON_KEY],
  ['SUPABASE_SERVICE_ROLE_KEY', SERVICE_ROLE_KEY],
]) {
  if (!val) {
    console.error(`Missing required environment variable: ${name}`)
    process.exit(1)
  }
}

async function reqJson(url, options = {}) {
  const res = await fetch(url, options)
  const text = await res.text()
  let body = null
  try {
    body = text ? JSON.parse(text) : null
  } catch {
    body = text
  }
  return { status: res.status, headers: res.headers, body }
}

async function cleanupStorageBucket(userId, bucket) {
  const adminHeaders = {
    apikey: SERVICE_ROLE_KEY,
    Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
    'Content-Type': 'application/json',
  }

  const paths = []
  async function collect(prefix) {
    const res = await reqJson(`${SUPABASE_URL}/storage/v1/object/list/${bucket}`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ prefix, limit: 200 }),
    })
    if (res.status !== 200 || !Array.isArray(res.body)) return
    for (const item of res.body) {
      if (item.id) {
        paths.push(`${prefix}${item.name}`)
      } else if (item.name) {
        await collect(`${prefix}${item.name}/`)
      }
    }
  }
  await collect(`${userId}/`)
  if (paths.length > 0) {
    await reqJson(`${SUPABASE_URL}/storage/v1/object/${bucket}`, {
      method: 'DELETE',
      headers: adminHeaders,
      body: JSON.stringify({ prefixes: paths }),
    })
  }
}

let disposableUserId = null

try {
  // 1. Health & Readiness probes
  const live = await reqJson(`${API_BASE}/api/health`)
  assert.equal(live.status, 200, `Liveness failed: ${live.status}`)
  assert.equal(live.body?.status, 'UP')

  const ready = await reqJson(`${API_BASE}/api/health/ready`)
  assert.equal(ready.status, 200, `Readiness failed: ${ready.status}`)
  assert.equal(ready.body?.status, 'UP')
  assert.equal(ready.body?.database, 'UP')
  assert.match(ready.headers.get('x-request-id') || '', /^[A-Za-z0-9._-]{6,64}$/)

  // 2. Create & confirm disposable smoke-test student account
  const email = `smoke-docback-${Date.now()}@example.edu`
  const password = `Smoke!${Math.random().toString(36).slice(2, 10)}9A`
  const createdUser = await reqJson(`${SUPABASE_URL}/auth/v1/admin/users`, {
    method: 'POST',
    headers: {
      apikey: SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: 'Smoke Test Student' },
    }),
  })
  assert.equal(createdUser.status, 200, 'Failed creating disposable smoke-test user')
  disposableUserId = createdUser.body.id

  // 3. Sign in + verify refresh-token rotation
  const signIn = await reqJson(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  assert.equal(signIn.status, 200, 'Failed Supabase password sign-in')

  const refreshed = await reqJson(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
    method: 'POST',
    headers: { apikey: ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: signIn.body.refresh_token }),
  })
  assert.equal(refreshed.status, 200, 'Failed Supabase refresh-token rotation')
  const authHeaders = { Authorization: `Bearer ${refreshed.body.access_token}` }

  // 4. Create custom category, create tag, upload PDF with tag
  const customCat = await reqJson(`${API_BASE}/api/categories`, {
    method: 'POST',
    headers: { ...authHeaders, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Smoke Custom Cat' }),
  })
  assert.equal(customCat.status, 201, `Create category failed: ${JSON.stringify(customCat.body)}`)

  const tag = await reqJson(`${API_BASE}/api/tags`, {
    method: 'POST',
    headers: { ...authHeaders, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Smoke Tag', color: 'blue' }),
  })
  assert.equal(tag.status, 201, `Create tag failed: ${JSON.stringify(tag.body)}`)

  const pdf = Buffer.from('%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n', 'ascii')
  const form = new FormData()
  form.append('file', new Blob([pdf], { type: 'application/pdf' }), 'smoke-check.pdf')
  form.append('title', 'Smoke Check Document')
  form.append('categoryId', customCat.body.id)
  form.append('tagIds', tag.body.id)

  const doc = await reqJson(`${API_BASE}/api/documents`, {
    method: 'POST',
    headers: authHeaders,
    body: form,
  })
  assert.equal(doc.status, 201, `Upload doc failed: ${JSON.stringify(doc.body)}`)

  // 5. Generate signed document download URL
  const dl = await reqJson(`${API_BASE}/api/documents/${doc.body.id}/download`, {
    method: 'POST',
    headers: authHeaders,
  })
  assert.equal(dl.status, 200, `Download URL failed: ${JSON.stringify(dl.body)}`)
  assert(dl.body?.signedUrl, 'Missing signed download URL')

  // 6. Create backup snapshot, delete document, and restore (SKIP)
  const backup = await reqJson(`${API_BASE}/api/backups`, {
    method: 'POST',
    headers: { ...authHeaders, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Smoke Snapshot' }),
  })
  assert.equal(backup.status, 201, `Create backup failed: ${JSON.stringify(backup.body)}`)

  const delDoc = await reqJson(`${API_BASE}/api/documents/${doc.body.id}`, {
    method: 'DELETE',
    headers: authHeaders,
  })
  assert.equal(delDoc.status, 204, `Delete doc failed: ${JSON.stringify(delDoc.body)}`)

  const restore = await reqJson(`${API_BASE}/api/backups/${backup.body.id}/restore`, {
    method: 'POST',
    headers: { ...authHeaders, 'Content-Type': 'application/json' },
    body: JSON.stringify({ onConflict: 'SKIP' }),
  })
  assert.equal(restore.status, 200, `Restore failed: ${JSON.stringify(restore.body)}`)
  assert.equal(restore.body?.documentsRestored, 1)

  // 7. Delete custom category -> verify restored doc moves cleanly to "Others"
  const delCat = await reqJson(`${API_BASE}/api/categories/${customCat.body.id}`, {
    method: 'DELETE',
    headers: authHeaders,
  })
  assert.equal(delCat.status, 204)

  const delBackup = await reqJson(`${API_BASE}/api/backups/${backup.body.id}`, {
    method: 'DELETE',
    headers: authHeaders,
  })
  assert.equal(delBackup.status, 204, `Delete backup failed: ${JSON.stringify(delBackup.body)}`)

  const docsAfter = await reqJson(`${API_BASE}/api/documents?tagId=${tag.body.id}`, {
    headers: authHeaders,
  })
  assert.equal(docsAfter.status, 200)
  assert.equal(docsAfter.body?.items?.length, 1)
  assert.equal(docsAfter.body.items[0].categoryName, 'Others')

  // 8. Verify free-tier upload limits: >10 MB document & >45 MB backup ZIP rejected cleanly
  const overDocBuf = Buffer.alloc(10 * 1024 * 1024 + 4096, 0x20)
  overDocBuf.write('%PDF-1.7\n', 0, 'ascii')
  const overDocForm = new FormData()
  overDocForm.append('file', new Blob([overDocBuf], { type: 'application/pdf' }), 'over-10mb.pdf')
  overDocForm.append('title', 'Too Large Document')
  overDocForm.append('categoryId', docsAfter.body.items[0].categoryId)
  const overDocRes = await reqJson(`${API_BASE}/api/documents`, {
    method: 'POST',
    headers: authHeaders,
    body: overDocForm,
  })
  assert(
    overDocRes.status === 400 || overDocRes.status === 413,
    `Expected 400/413 for >10 MB PDF upload, got ${overDocRes.status}: ${JSON.stringify(overDocRes.body)}`,
  )

  const overZipBuf = Buffer.alloc(46 * 1024 * 1024, 0x50)
  overZipBuf.writeUInt32LE(0x04034b50, 0)
  const overZipForm = new FormData()
  overZipForm.append('file', new Blob([overZipBuf], { type: 'application/zip' }), 'over-45mb.zip')
  const overZipRes = await reqJson(`${API_BASE}/api/backups/restore?onConflict=SKIP`, {
    method: 'POST',
    headers: authHeaders,
    body: overZipForm,
  })
  assert(
    overZipRes.status === 400 || overZipRes.status === 413,
    `Expected 400/413 for >45 MB backup upload, got ${overZipRes.status}: ${JSON.stringify(overZipRes.body)}`,
  )

  console.log(
    JSON.stringify(
      {
        status: 'SMOKE_TEST_PASS',
        apiBase: API_BASE,
        checked: [
          '/api/health',
          '/api/health/ready (database UP)',
          'password sign-in + refresh-token rotation',
          'custom category + tag + PDF upload + signed download URL',
          'backup snapshot + document deletion + SKIP restore + backup deletion',
          'custom category deletion reassigning document to Others',
          'free-tier >10 MB PDF and >45 MB backup ZIP rejection',
        ],
      },
      null,
      2,
    ),
  )
} finally {
  if (disposableUserId) {
    await cleanupStorageBucket(disposableUserId, 'documents')
    await cleanupStorageBucket(disposableUserId, 'backups')
    await reqJson(`${SUPABASE_URL}/auth/v1/admin/users/${disposableUserId}`, {
      method: 'DELETE',
      headers: {
        apikey: SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
      },
    })
  }
}
