import assert from 'node:assert/strict'
import test from 'node:test'
import { getEnvConfigMismatchWarning } from '../config/env.ts'
import {
  OAuthCallbackError,
  PKCE_VERIFIER_KEY,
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

test('signUp and auth requests invoke fetch with globalThis receiver (no Illegal invocation)', async () => {
  const storage = createMemoryStorage()
  const now = 1_700_000_000_000
  const calls: string[] = []

  // Simulates browser Window.fetch WebIDL receiver check
  const strictWindowFetch = (async function (
    this: unknown,
    input: RequestInfo | URL,
    init?: RequestInit,
  ) {
    if (this !== globalThis) {
      throw new TypeError("Failed to execute 'fetch' on 'Window': Illegal invocation")
    }
    const url = String(input)
    calls.push(url)
    assert.equal(init?.method, 'POST')

    if (url.includes('/auth/v1/signup')) {
      const payload = JSON.parse(String(init?.body))
      assert.equal(payload.email, 'newstudent@university.edu')
      assert.equal(payload.data?.full_name, 'Aarav Mehta')
      return new Response(
        JSON.stringify({
          user: { id: '22222222-2222-2222-2222-222222222222', email: 'newstudent@university.edu' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }

    return new Response(
      JSON.stringify({
        access_token: 'login-jwt',
        refresh_token: 'login-rt',
        expires_in: 3600,
        user: { id: '22222222-2222-2222-2222-222222222222', email: 'newstudent@university.edu' },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )
  }) as typeof fetch

  const client = createSupabaseAuthClient({
    getConfig: () => ({ supabaseUrl: 'https://proj.supabase.co', supabaseAnonKey: 'anon-key' }),
    getStorage: () => storage,
    nowMs: () => now,
    getOrigin: () => 'http://localhost:5173',
    fetchImpl: strictWindowFetch,
  })

  const signupSession = await client.signUp('Aarav Mehta', 'newstudent@university.edu', 'Password!123')
  assert.equal(signupSession, null)
  assert.equal(
    calls[0],
    'https://proj.supabase.co/auth/v1/signup?redirect_to=http%3A%2F%2Flocalhost%3A5173%2Flogin',
  )

  const loginSession = await client.signInWithPassword('newstudent@university.edu', 'Password!123')
  assert.equal(loginSession.accessToken, 'login-jwt')
  assert.equal(calls[1], 'https://proj.supabase.co/auth/v1/token?grant_type=password')
})

test('getStoredSession purges tokens issued by a different Supabase authOrigin', () => {
  const storage = createMemoryStorage()
  const now = 1_700_000_000_000

  storage.setItem(
    SESSION_KEY,
    JSON.stringify({
      accessToken: 'local-jwt',
      refreshToken: 'local-rt',
      expiresAt: Math.floor(now / 1000) + 3600,
      authOrigin: 'http://127.0.0.1:54321',
      user: { id: '11111111-1111-1111-1111-111111111111', email: 'student@example.edu' },
    }),
  )

  const client = createSupabaseAuthClient({
    getConfig: () => ({
      supabaseUrl: 'https://xwudgdxctxfvudxilwrg.supabase.co',
      supabaseAnonKey: 'hosted-anon',
    }),
    getStorage: () => storage,
    nowMs: () => now,
    getOrigin: () => 'http://localhost:5173',
    fetchImpl: globalThis.fetch,
  })

  assert.equal(client.getStoredSession(), null)
  assert.equal(storage.getItem(SESSION_KEY), null)
})

test('refreshSession(failedAccessToken) skips redundant rotation if token was already refreshed', async () => {
  const storage = createMemoryStorage()
  const now = 1_700_000_000_000
  let refreshNetworkCalls = 0

  storage.setItem(
    SESSION_KEY,
    JSON.stringify({
      accessToken: 'fresh-rotated-jwt',
      refreshToken: 'rt-new',
      expiresAt: Math.floor(now / 1000) + 3600,
      authOrigin: 'https://proj.supabase.co',
      user: { id: '11111111-1111-1111-1111-111111111111', email: 'student@example.edu' },
    }),
  )

  const client = createSupabaseAuthClient({
    getConfig: () => ({ supabaseUrl: 'https://proj.supabase.co', supabaseAnonKey: 'anon-key' }),
    getStorage: () => storage,
    nowMs: () => now,
    getOrigin: () => null,
    fetchImpl: (async () => {
      refreshNetworkCalls++
      throw new Error('Should not perform duplicate refresh rotation')
    }) as typeof fetch,
  })

  const session = await client.refreshSession('stale-previous-jwt')
  assert.equal(session.accessToken, 'fresh-rotated-jwt')
  assert.equal(refreshNetworkCalls, 0)
})

test('getEnvConfigMismatchWarning flags remote backend paired with local Supabase', () => {
  const mismatch = getEnvConfigMismatchWarning({
    dataMode: 'api',
    apiBaseUrl: 'https://docback-backend.onrender.com',
    supabaseUrl: 'http://127.0.0.1:54321',
    supabaseAnonKey: 'anon',
  })
  assert.notEqual(mismatch, null)

  const validHosted = getEnvConfigMismatchWarning({
    dataMode: 'api',
    apiBaseUrl: 'https://docback-backend.onrender.com',
    supabaseUrl: 'https://xwudgdxctxfvudxilwrg.supabase.co',
    supabaseAnonKey: 'anon',
  })
  assert.equal(validHosted, null)

  const validLocal = getEnvConfigMismatchWarning({
    dataMode: 'api',
    apiBaseUrl: 'http://localhost:8080',
    supabaseUrl: 'http://127.0.0.1:54321',
    supabaseAnonKey: 'anon',
  })
  assert.equal(validLocal, null)
})

test('startGoogleOAuth initiates PKCE Google authorize URL for localhost and production origins', async () => {
  const storage = createMemoryStorage()
  let currentOrigin = 'http://localhost:5173'
  const navigatedUrls: string[] = []
  const now = 1_700_000_000_000

  const client = createSupabaseAuthClient({
    getConfig: () => ({
      supabaseUrl: 'https://xwudgdxctxfvudxilwrg.supabase.co',
      supabaseAnonKey: 'anon-key',
    }),
    getStorage: () => storage,
    nowMs: () => now,
    getOrigin: () => currentOrigin,
    fetchImpl: globalThis.fetch,
    navigateTo: (url) => navigatedUrls.push(url),
  })

  const localAuthorize = await client.startGoogleOAuth()
  const localUrl = new URL(localAuthorize)
  assert.equal(localUrl.origin, 'https://xwudgdxctxfvudxilwrg.supabase.co')
  assert.equal(localUrl.pathname, '/auth/v1/authorize')
  assert.equal(localUrl.searchParams.get('provider'), 'google')
  assert.equal(localUrl.searchParams.get('redirect_to'), 'http://localhost:5173/auth/callback')
  assert.equal(localUrl.searchParams.get('code_challenge_method'), 's256')

  const challenge = localUrl.searchParams.get('code_challenge')
  assert.ok(challenge && challenge.length >= 43)

  const pkceRaw = storage.getItem(PKCE_VERIFIER_KEY)
  assert.ok(pkceRaw)
  const pkce = JSON.parse(pkceRaw) as { codeVerifier: string; authOrigin: string; redirectTo: string }
  assert.equal(pkce.authOrigin, 'https://xwudgdxctxfvudxilwrg.supabase.co')
  assert.equal(pkce.redirectTo, 'http://localhost:5173/auth/callback')

  // Verify challenge matches BASE64URL(SHA256(codeVerifier))
  const digest = await globalThis.crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(pkce.codeVerifier),
  )
  const expectedChallenge = Buffer.from(digest)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '')
  assert.equal(challenge, expectedChallenge)
  assert.equal(navigatedUrls[0], localAuthorize)

  // Verify dynamic Vercel production origin without hardcoding
  currentOrigin = 'https://docback.vercel.app'
  const prodAuthorize = await client.startGoogleOAuth()
  const prodUrl = new URL(prodAuthorize)
  assert.equal(prodUrl.searchParams.get('redirect_to'), 'https://docback.vercel.app/auth/callback')
})

test('completeOAuthCallback exchanges PKCE code once, binds session origin, and supports StrictMode dedup', async () => {
  const storage = createMemoryStorage()
  const now = 1_700_000_000_000
  let pkceCalls = 0
  let capturedBody: { auth_code?: string; code_verifier?: string } = {}

  const strictWindowFetch = (async function (
    this: unknown,
    input: RequestInfo | URL,
    init?: RequestInit,
  ) {
    if (this !== globalThis) {
      throw new TypeError("Failed to execute 'fetch' on 'Window': Illegal invocation")
    }
    const url = String(input)
    assert.equal(url, 'https://xwudgdxctxfvudxilwrg.supabase.co/auth/v1/token?grant_type=pkce')
    assert.equal(init?.method, 'POST')
    pkceCalls++
    capturedBody = JSON.parse(String(init?.body))
    await new Promise((r) => setTimeout(r, 15))
    return new Response(
      JSON.stringify({
        access_token: 'google-access-jwt',
        refresh_token: 'google-refresh-token',
        expires_in: 3600,
        user: {
          id: '33333333-3333-3333-3333-333333333333',
          email: 'oauth.student@gmail.com',
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )
  }) as typeof fetch

  const client = createSupabaseAuthClient({
    getConfig: () => ({
      supabaseUrl: 'https://xwudgdxctxfvudxilwrg.supabase.co',
      supabaseAnonKey: 'hosted-anon-key',
    }),
    getStorage: () => storage,
    nowMs: () => now,
    getOrigin: () => 'http://localhost:5173',
    fetchImpl: strictWindowFetch,
    navigateTo: () => {},
  })

  await client.startGoogleOAuth()
  const storedPkce = JSON.parse(storage.getItem(PKCE_VERIFIER_KEY)!) as { codeVerifier: string }

  // Simulate React StrictMode / double callback mount invoking exchange concurrently & sequentially
  const [s1, s2] = await Promise.all([
    client.completeOAuthCallback('http://localhost:5173/auth/callback?code=oauth-auth-code-123'),
    client.completeOAuthCallback('http://localhost:5173/auth/callback?code=oauth-auth-code-123'),
  ])
  const s3 = await client.completeOAuthCallback(
    'http://localhost:5173/auth/callback?code=oauth-auth-code-123',
  )

  assert.equal(pkceCalls, 1)
  assert.equal(capturedBody.auth_code, 'oauth-auth-code-123')
  assert.equal(capturedBody.code_verifier, storedPkce.codeVerifier)
  assert.equal(s1.accessToken, 'google-access-jwt')
  assert.equal(s1.refreshToken, 'google-refresh-token')
  assert.equal(s1.authOrigin, 'https://xwudgdxctxfvudxilwrg.supabase.co')
  assert.equal(s2.accessToken, 'google-access-jwt')
  assert.equal(s3.accessToken, 'google-access-jwt')
  assert.equal(storage.getItem(PKCE_VERIFIER_KEY), null)

  const persisted = client.getStoredSession()
  assert.equal(persisted?.accessToken, 'google-access-jwt')
  assert.equal(persisted?.authOrigin, 'https://xwudgdxctxfvudxilwrg.supabase.co')
})

test('completeOAuthCallback handles cancellation, OAuth errors, missing/expired PKCE, and origin mismatch', async () => {
  const storage = createMemoryStorage()
  let now = 1_700_000_000_000
  let configuredUrl = 'https://xwudgdxctxfvudxilwrg.supabase.co'

  const client = createSupabaseAuthClient({
    getConfig: () => ({
      supabaseUrl: configuredUrl,
      supabaseAnonKey: 'hosted-anon-key',
    }),
    getStorage: () => storage,
    nowMs: () => now,
    getOrigin: () => 'http://localhost:5173',
    fetchImpl: (async () =>
      new Response(
        JSON.stringify({
          error: 'invalid_grant',
          error_description: 'Authorization code expired',
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } },
      )) as typeof fetch,
    navigateTo: () => {},
  })

  // 1. User cancelled consent
  await client.startGoogleOAuth()
  await assert.rejects(
    () =>
      client.completeOAuthCallback(
        'http://localhost:5173/auth/callback?error=access_denied&error_description=User+denied+access',
      ),
    (err: unknown) => err instanceof OAuthCallbackError && err.isCancelled === true,
  )
  assert.equal(storage.getItem(PKCE_VERIFIER_KEY), null)

  // 2. Hash fragment provider error
  await assert.rejects(
    () =>
      client.completeOAuthCallback(
        'http://localhost:5173/auth/callback#error=server_error&error_description=OAuth+provider+unavailable',
      ),
    (err: unknown) =>
      err instanceof OAuthCallbackError &&
      err.isCancelled === false &&
      err.message.includes('OAuth provider unavailable'),
  )

  // 3. Missing code
  await assert.rejects(
    () => client.completeOAuthCallback('http://localhost:5173/auth/callback'),
    (err: unknown) => err instanceof OAuthCallbackError && err.message.includes('Missing authorization code'),
  )

  // 4. Missing PKCE verifier
  await assert.rejects(
    () => client.completeOAuthCallback('http://localhost:5173/auth/callback?code=abc'),
    (err: unknown) => err instanceof OAuthCallbackError && err.message.includes('missing or expired'),
  )

  // 5. Expired PKCE verifier (>15 minutes)
  await client.startGoogleOAuth()
  now += 16 * 60 * 1000
  await assert.rejects(
    () => client.completeOAuthCallback('http://localhost:5173/auth/callback?code=expired-pkce'),
    (err: unknown) => err instanceof OAuthCallbackError && err.message.includes('expired'),
  )
  assert.equal(storage.getItem(PKCE_VERIFIER_KEY), null)

  // 6. Origin mismatch during OAuth flow
  await client.startGoogleOAuth()
  configuredUrl = 'http://127.0.0.1:54321'
  await assert.rejects(
    () => client.completeOAuthCallback('http://localhost:5173/auth/callback?code=mismatch-code'),
    (err: unknown) => err instanceof OAuthCallbackError && err.message.includes('origin changed'),
  )
  configuredUrl = 'https://xwudgdxctxfvudxilwrg.supabase.co'

  // 7. Server-side code exchange rejection clears verifier
  await client.startGoogleOAuth()
  await assert.rejects(
    () => client.completeOAuthCallback('http://localhost:5173/auth/callback?code=used-code'),
    (err: unknown) =>
      err instanceof OAuthCallbackError && err.message.includes('Authorization code expired'),
  )
  assert.equal(storage.getItem(PKCE_VERIFIER_KEY), null)
})
