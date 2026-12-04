import assert from 'node:assert/strict'
import test from 'node:test'
import {
  SESSION_KEY,
  SessionExpiredError,
  createSupabaseAuthClient,
  type StorageLike,
} from './supabaseAuthClient.ts'

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>()
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value)
    },
    removeItem: (key) => {
      map.delete(key)
    },
  }
}

test('ensureFreshSession rotates refresh token once when expiring and deduplicates concurrent callers', async () => {
  const storage = createMemoryStorage()
  let now = 1_700_000_000_000
  let refreshCalls = 0

  storage.setItem(
    SESSION_KEY,
    JSON.stringify({
      accessToken: 'expired-jwt',
      refreshToken: 'rt-initial',
      expiresAt: Math.floor(now / 1000) + 15, // within 60s refresh leeway
      user: { id: '11111111-1111-1111-1111-111111111111', email: 'student@example.edu' },
    }),
  )

  const client = createSupabaseAuthClient({
    getConfig: () => ({ supabaseUrl: 'https://proj.supabase.co', supabaseAnonKey: 'anon-key' }),
    getStorage: () => storage,
    nowMs: () => now,
    getOrigin: () => 'https://docback.example.com',
    fetchImpl: (async (url, init) => {
      refreshCalls++
      assert.equal(url, 'https://proj.supabase.co/auth/v1/token?grant_type=refresh_token')
      assert.equal(init?.method, 'POST')
      const body = JSON.parse(String(init?.body))
      assert.equal(body.refresh_token, 'rt-initial')

      await new Promise((r) => setTimeout(r, 20))
      return new Response(
        JSON.stringify({
          access_token: 'rotated-jwt',
          refresh_token: 'rt-rotated-2',
          expires_in: 3600,
          user: { id: '11111111-1111-1111-1111-111111111111', email: 'student@example.edu' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }) as typeof fetch,
  })

  assert.equal(client.hasValidOrRefreshableSession(), true)

  // Concurrent requests must share a single in-flight refresh so single-use rotated token is not double-spent
  const [s1, s2, s3] = await Promise.all([
    client.ensureFreshSession(),
    client.ensureFreshSession(),
    client.ensureFreshSession(),
  ])

  assert.equal(refreshCalls, 1)
  assert.equal(s1.accessToken, 'rotated-jwt')
  assert.equal(s1.refreshToken, 'rt-rotated-2')
  assert.equal(s2.accessToken, 'rotated-jwt')
  assert.equal(s3.accessToken, 'rotated-jwt')

  // Subsequent call while token is fresh does not re-hit Auth server
  now += 1000
  const s4 = await client.ensureFreshSession()
  assert.equal(s4.accessToken, 'rotated-jwt')
  assert.equal(refreshCalls, 1)
})

test('refreshSession clears persisted session on invalid or expired refresh token (400/401)', async () => {
  const storage = createMemoryStorage()
  const now = 1_700_000_000_000

  storage.setItem(
    SESSION_KEY,
    JSON.stringify({
      accessToken: 'old-jwt',
      refreshToken: 'rt-revoked',
      expiresAt: Math.floor(now / 1000) - 60, // already expired access token
      user: { id: '11111111-1111-1111-1111-111111111111', email: 'student@example.edu' },
    }),
  )

  const client = createSupabaseAuthClient({
    getConfig: () => ({ supabaseUrl: 'https://proj.supabase.co', supabaseAnonKey: 'anon-key' }),
    getStorage: () => storage,
    nowMs: () => now,
    getOrigin: () => null,
    fetchImpl: (async () =>
      new Response(
        JSON.stringify({ error: 'invalid_grant', error_description: 'Invalid Refresh Token: Already Used' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } },
      )) as typeof fetch,
  })

  await assert.rejects(() => client.ensureFreshSession(), SessionExpiredError)
  assert.equal(storage.getItem(SESSION_KEY), null)
  assert.equal(client.hasValidOrRefreshableSession(), false)
})
