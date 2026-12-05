import assert from 'node:assert/strict'
import test from 'node:test'
import { createAccountDeletionController } from './accountDeletionFlow.ts'
import { createApiClient } from './apiClient.ts'
import { createAuthRequestRunner } from './authRequestRunner.ts'
import { createDocbackApi } from './docbackApi.ts'
import {
  DEFAULT_REAUTH_WINDOW_MS,
  OAuthCallbackError,
  PKCE_VERIFIER_KEY,
  SESSION_KEY,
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

test('account deletion requires explicit uppercase DELETE confirmation before any auth or API call', async () => {
  const storage = createMemoryStorage()
  const now = 1_700_000_000_000
  let fetchCalls = 0
  let workspaceCleared = false
  let authState = true

  storage.setItem(
    SESSION_KEY,
    JSON.stringify({
      accessToken: 'initial-jwt',
      refreshToken: 'rt-1',
      expiresAt: Math.floor(now / 1000) + 3600,
      authOrigin: 'https://proj.supabase.co',
      authProvider: 'password',
      user: { id: '11111111-1111-1111-1111-111111111111', email: 'student@example.edu' },
    }),
  )

  const auth = createSupabaseAuthClient({
    getConfig: () => ({ supabaseUrl: 'https://proj.supabase.co', supabaseAnonKey: 'anon' }),
    getStorage: () => storage,
    nowMs: () => now,
    getOrigin: () => 'http://localhost:5173',
    fetchImpl: (async () => {
      fetchCalls++
      return new Response(null, { status: 204 })
    }) as typeof fetch,
  })

  const apiClient = createApiClient({
    getApiBaseUrl: () => 'https://api.example.com',
    nowMs: () => now,
    sleepImpl: async () => {},
    fetchImpl: (async () => {
      fetchCalls++
      return new Response(null, { status: 204 })
    }) as typeof fetch,
  })
  const docbackApi = createDocbackApi(apiClient.apiRequest)
  const runWithAuth = createAuthRequestRunner({
    ensureFreshSession: () => auth.ensureFreshSession(),
    refreshSession: (failed) => auth.refreshSession(failed),
    getGeneration: () => auth.getSessionGeneration(),
  })

  const controller = createAccountDeletionController({
    getAuthProvider: () => auth.getAuthProvider(),
    hasRecentReauthentication: () => auth.hasRecentReauthentication(),
    reauthenticateWithPassword: (pwd) => auth.reauthenticateWithPassword(pwd),
    deleteProfileWithAuth: () => runWithAuth((token) => docbackApi.deleteProfile(token)),
    clearLocalAuthState: () => auth.clearLocalAuthState(),
    onWorkspaceCleared: () => {
      workspaceCleared = true
    },
    onAuthenticatedChange: (val) => {
      authState = val
    },
  })

  for (const invalidText of ['', 'delete', 'Delete', 'DELETE ', 'YES']) {
    await assert.rejects(
      () => controller.executeAccountDeletion({ confirmationText: invalidText, password: 'Password!123' }),
      /type DELETE to confirm/,
    )
  }

  assert.equal(fetchCalls, 0)
  assert.equal(workspaceCleared, false)
  assert.equal(authState, true)
  assert.ok(auth.getStoredSession())
})

test('password reauthentication succeeds before DELETE /api/profile, clears session cleanly, and prevents duplicate submits', async () => {
  const storage = createMemoryStorage()
  const now = 1_700_000_000_000
  const calls: string[] = []
  let deleteAuthHeader = ''
  let resolveDeleteRequest!: (response: Response) => void
  let workspaceCleared = false
  let authState = true

  storage.setItem(
    SESSION_KEY,
    JSON.stringify({
      accessToken: 'stale-old-jwt',
      refreshToken: 'rt-1',
      expiresAt: Math.floor(now / 1000) + 3600,
      authOrigin: 'https://proj.supabase.co',
      authProvider: 'password',
      user: { id: '11111111-1111-1111-1111-111111111111', email: 'student@example.edu' },
    }),
  )
  storage.setItem(
    PKCE_VERIFIER_KEY,
    JSON.stringify({
      codeVerifier: 'leftover',
      authOrigin: 'https://proj.supabase.co',
      redirectTo: 'http://localhost:5173/auth/callback',
      createdAt: now,
    }),
  )

  const auth = createSupabaseAuthClient({
    getConfig: () => ({ supabaseUrl: 'https://proj.supabase.co', supabaseAnonKey: 'anon' }),
    getStorage: () => storage,
    nowMs: () => now,
    getOrigin: () => 'http://localhost:5173',
    fetchImpl: (async (url, init) => {
      calls.push(`auth:${String(url)}`)
      const parsed = JSON.parse(String(init?.body))
      assert.equal(parsed.email, 'student@example.edu')
      assert.equal(parsed.password, 'CorrectPassword!1')
      return new Response(
        JSON.stringify({
          access_token: 'reauth-fresh-jwt',
          refresh_token: 'rt-reauth',
          expires_in: 3600,
          user: {
            id: '11111111-1111-1111-1111-111111111111',
            email: 'student@example.edu',
            app_metadata: { provider: 'email' },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }) as typeof fetch,
  })

  const apiClient = createApiClient({
    getApiBaseUrl: () => 'https://api.example.com',
    nowMs: () => now,
    sleepImpl: async () => {},
    fetchImpl: (async (url, init) => {
      calls.push(`api:${init?.method}:${String(url)}`)
      deleteAuthHeader =
        init?.headers instanceof Headers ? init.headers.get('Authorization') || '' : ''
      return new Promise<Response>((resolve) => {
        resolveDeleteRequest = resolve
      })
    }) as typeof fetch,
  })

  const docbackApi = createDocbackApi(apiClient.apiRequest)
  const runWithAuth = createAuthRequestRunner({
    ensureFreshSession: () => auth.ensureFreshSession(),
    refreshSession: (failed) => auth.refreshSession(failed),
    getGeneration: () => auth.getSessionGeneration(),
  })

  const controller = createAccountDeletionController({
    getAuthProvider: () => auth.getAuthProvider(),
    hasRecentReauthentication: () => auth.hasRecentReauthentication(),
    reauthenticateWithPassword: (pwd) => auth.reauthenticateWithPassword(pwd),
    deleteProfileWithAuth: () => runWithAuth((token) => docbackApi.deleteProfile(token)),
    clearLocalAuthState: () => auth.clearLocalAuthState(),
    onWorkspaceCleared: () => {
      workspaceCleared = true
    },
    onAuthenticatedChange: (val) => {
      authState = val
    },
  })

  const firstAttempt = controller.executeAccountDeletion({
    confirmationText: 'DELETE',
    password: 'CorrectPassword!1',
  })

  // Duplicate submit while deletion is in flight is rejected immediately without second request
  await new Promise((r) => setTimeout(r, 10))
  assert.equal(controller.isDeleting(), true)
  await assert.rejects(
    () =>
      controller.executeAccountDeletion({
        confirmationText: 'DELETE',
        password: 'CorrectPassword!1',
      }),
    /already in progress/,
  )

  resolveDeleteRequest(new Response(null, { status: 204 }))
  await firstAttempt

  assert.equal(controller.isDeleting(), false)
  assert.deepEqual(calls, [
    'auth:https://proj.supabase.co/auth/v1/token?grant_type=password',
    'api:DELETE:https://api.example.com/api/profile',
  ])
  assert.equal(deleteAuthHeader, 'Bearer reauth-fresh-jwt')
  assert.equal(storage.getItem(SESSION_KEY), null)
  assert.equal(storage.getItem(PKCE_VERIFIER_KEY), null)
  assert.equal(auth.hasValidOrRefreshableSession(), false)
  assert.equal(workspaceCleared, true)
  assert.equal(authState, false)
})

test('wrong password failure and backend deletion failure keep session intact without reporting false success', async () => {
  const storage = createMemoryStorage()
  const now = 1_700_000_000_000
  let authStatus = 400
  let deleteStatus = 502
  let workspaceCleared = false
  let authState = true

  storage.setItem(
    SESSION_KEY,
    JSON.stringify({
      accessToken: 'active-jwt',
      refreshToken: 'rt-1',
      expiresAt: Math.floor(now / 1000) + 3600,
      authOrigin: 'https://proj.supabase.co',
      authProvider: 'password',
      user: { id: '11111111-1111-1111-1111-111111111111', email: 'student@example.edu' },
    }),
  )

  const auth = createSupabaseAuthClient({
    getConfig: () => ({ supabaseUrl: 'https://proj.supabase.co', supabaseAnonKey: 'anon' }),
    getStorage: () => storage,
    nowMs: () => now,
    getOrigin: () => 'http://localhost:5173',
    fetchImpl: (async () => {
      if (authStatus === 400) {
        return new Response(
          JSON.stringify({ error_description: 'Invalid login credentials' }),
          { status: 400, headers: { 'Content-Type': 'application/json' } },
        )
      }
      return new Response(
        JSON.stringify({
          access_token: 'fresh-reauth-jwt',
          refresh_token: 'rt-2',
          expires_in: 3600,
          user: { id: '11111111-1111-1111-1111-111111111111', email: 'student@example.edu' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }) as typeof fetch,
  })

  const apiClient = createApiClient({
    getApiBaseUrl: () => 'https://api.example.com',
    nowMs: () => now,
    sleepImpl: async () => {},
    fetchImpl: (async () => {
      if (deleteStatus === 502) {
        return new Response(
          JSON.stringify({
            message: 'Failed to delete 1 file(s) from private storage. Your account was not deleted; please retry.',
          }),
          { status: 502, headers: { 'Content-Type': 'application/json' } },
        )
      }
      return new Response(null, { status: 204 })
    }) as typeof fetch,
  })

  const docbackApi = createDocbackApi(apiClient.apiRequest)
  const runWithAuth = createAuthRequestRunner({
    ensureFreshSession: () => auth.ensureFreshSession(),
    refreshSession: (failed) => auth.refreshSession(failed),
    getGeneration: () => auth.getSessionGeneration(),
  })

  const controller = createAccountDeletionController({
    getAuthProvider: () => auth.getAuthProvider(),
    hasRecentReauthentication: () => auth.hasRecentReauthentication(),
    reauthenticateWithPassword: (pwd) => auth.reauthenticateWithPassword(pwd),
    deleteProfileWithAuth: () => runWithAuth((token) => docbackApi.deleteProfile(token)),
    clearLocalAuthState: () => auth.clearLocalAuthState(),
    onWorkspaceCleared: () => {
      workspaceCleared = true
    },
    onAuthenticatedChange: (val) => {
      authState = val
    },
  })

  // 1. Wrong password keeps user authenticated and does not call DELETE /api/profile
  await assert.rejects(
    () => controller.executeAccountDeletion({ confirmationText: 'DELETE', password: 'WrongPassword' }),
    /Invalid login credentials/,
  )
  assert.equal(auth.getStoredSession()?.accessToken, 'active-jwt')
  assert.equal(workspaceCleared, false)
  assert.equal(authState, true)

  // 2. Correct password + backend 502 storage failure keeps local state clean so user can retry without false success
  authStatus = 200
  await assert.rejects(
    () => controller.executeAccountDeletion({ confirmationText: 'DELETE', password: 'CorrectPassword!1' }),
    (err: unknown) => {
      const msg = controller.formatErrorMessage(err)
      assert.match(msg ?? '', /private storage/)
      return true
    },
  )
  assert.equal(controller.isDeleting(), false)
  assert.equal(workspaceCleared, false)
  assert.equal(authState, true)
  assert.equal(auth.getStoredSession()?.accessToken, 'fresh-reauth-jwt')

  // 3. Retry succeeds cleanly once backend recovers
  deleteStatus = 204
  await controller.executeAccountDeletion({
    confirmationText: 'DELETE',
    password: 'CorrectPassword!1',
  })
  assert.equal(workspaceCleared, true)
  assert.equal(authState, false)
  assert.equal(storage.getItem(SESSION_KEY), null)
})

test('Google OAuth reauthentication enforces same account, expires after window, and enables deletion without password', async () => {
  const storage = createMemoryStorage()
  let now = 1_700_000_000_000
  let navigatedUrl = ''
  let returnedUserId = 'google-user-1'
  let deleteCalls = 0
  let workspaceCleared = false
  let authState = true

  storage.setItem(
    SESSION_KEY,
    JSON.stringify({
      accessToken: 'google-initial-jwt',
      refreshToken: 'google-rt-1',
      expiresAt: Math.floor(now / 1000) + 3600,
      authOrigin: 'https://proj.supabase.co',
      authProvider: 'google',
      user: { id: 'google-user-1', email: 'google.student@gmail.com' },
    }),
  )

  const auth = createSupabaseAuthClient({
    getConfig: () => ({ supabaseUrl: 'https://proj.supabase.co', supabaseAnonKey: 'anon' }),
    getStorage: () => storage,
    nowMs: () => now,
    getOrigin: () => 'http://localhost:5173',
    navigateTo: (url) => {
      navigatedUrl = url
    },
    fetchImpl: (async (url) => {
      if (String(url).includes('grant_type=pkce')) {
        return new Response(
          JSON.stringify({
            access_token: 'google-reauth-jwt',
            refresh_token: 'google-rt-2',
            expires_in: 3600,
            user: {
              id: returnedUserId,
              email: returnedUserId === 'google-user-1' ? 'google.student@gmail.com' : 'other@gmail.com',
              app_metadata: { provider: 'google' },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      return new Response(
        JSON.stringify({
          access_token: 'google-refreshed-jwt',
          refresh_token: 'google-rt-3',
          expires_in: 3600,
          user: { id: 'google-user-1', email: 'google.student@gmail.com', app_metadata: { provider: 'google' } },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }) as typeof fetch,
  })

  const apiClient = createApiClient({
    getApiBaseUrl: () => 'https://api.example.com',
    nowMs: () => now,
    sleepImpl: async () => {},
    fetchImpl: (async (_url, init) => {
      deleteCalls++
      const headers = new Headers(init?.headers)
      assert.equal(headers.get('Authorization'), 'Bearer google-reauth-jwt')
      return new Response(null, { status: 204 })
    }) as typeof fetch,
  })

  const docbackApi = createDocbackApi(apiClient.apiRequest)
  const runWithAuth = createAuthRequestRunner({
    ensureFreshSession: () => auth.ensureFreshSession(),
    refreshSession: (failed) => auth.refreshSession(failed),
    getGeneration: () => auth.getSessionGeneration(),
  })

  const controller = createAccountDeletionController({
    getAuthProvider: () => auth.getAuthProvider(),
    hasRecentReauthentication: () => auth.hasRecentReauthentication(),
    reauthenticateWithPassword: (pwd) => auth.reauthenticateWithPassword(pwd),
    deleteProfileWithAuth: () => runWithAuth((token) => docbackApi.deleteProfile(token)),
    clearLocalAuthState: () => auth.clearLocalAuthState(),
    onWorkspaceCleared: () => {
      workspaceCleared = true
    },
    onAuthenticatedChange: (val) => {
      authState = val
    },
  })

  // Google account is detected cleanly and blocked from deleting until reauthenticated
  assert.equal(auth.getAuthProvider(), 'google')
  assert.equal(auth.hasRecentReauthentication(), false)
  await assert.rejects(
    () => controller.executeAccountDeletion({ confirmationText: 'DELETE' }),
    /reauthenticate with Google/,
  )
  assert.equal(deleteCalls, 0)

  // Start Google reauthentication -> prompt=select_account
  await auth.startGoogleReauthentication('/settings?reauth=delete-account')
  assert.ok(navigatedUrl.includes('provider=google'))
  assert.ok(navigatedUrl.includes('prompt=select_account'))

  // Different Google account picked during reauth must reject without overwriting active session
  returnedUserId = 'different-google-user'
  await assert.rejects(
    () => auth.completeOAuthCallback('http://localhost:5173/auth/callback?code=wrong-google-code'),
    OAuthCallbackError,
  )
  assert.equal(auth.getStoredSession()?.user.id, 'google-user-1')
  assert.equal(auth.hasRecentReauthentication(), false)

  // Matching Google account completes reauthentication and redirects back to Settings Danger Zone
  await auth.startGoogleReauthentication('/settings?reauth=delete-account')
  returnedUserId = 'google-user-1'
  const reauthSession = await auth.completeOAuthCallback(
    'http://localhost:5173/auth/callback?code=valid-reauth-code',
  )
  assert.equal(reauthSession.accessToken, 'google-reauth-jwt')
  assert.equal(auth.getPostOAuthRedirect('http://localhost:5173/auth/callback?code=valid-reauth-code'), '/settings?reauth=delete-account')
  assert.equal(auth.hasRecentReauthentication(), true)

  // If reauth window expires, deletion is blocked again
  now += DEFAULT_REAUTH_WINDOW_MS + 1_000
  assert.equal(auth.hasRecentReauthentication(), false)
  await assert.rejects(
    () => controller.executeAccountDeletion({ confirmationText: 'DELETE' }),
    /reauthenticate with Google/,
  )

  // Within valid reauth window, deletion proceeds without asking for a password and clears session
  now -= DEFAULT_REAUTH_WINDOW_MS
  assert.equal(auth.hasRecentReauthentication(), true)
  await controller.executeAccountDeletion({ confirmationText: 'DELETE' })

  assert.equal(deleteCalls, 1)
  assert.equal(workspaceCleared, true)
  assert.equal(authState, false)
  assert.equal(storage.getItem(SESSION_KEY), null)
})

function buildFakeJwt(claims: Record<string, unknown>): string {
  const encode = (obj: Record<string, unknown>) =>
    Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url')
  return `${encode({ alg: 'ES256', typ: 'JWT' })}.${encode(claims)}.signature`
}

test('Google OAuth reauthentication fails closed on missing, empty, or mismatched user ID and preserves existing session', async () => {
  const storage = createMemoryStorage()
  const now = 1_700_000_000_000
  let returnedUserPayload: Record<string, unknown> | undefined

  storage.setItem(
    SESSION_KEY,
    JSON.stringify({
      accessToken: 'existing-valid-jwt',
      refreshToken: 'existing-rt',
      expiresAt: Math.floor(now / 1000) + 3600,
      authOrigin: 'https://proj.supabase.co',
      authProvider: 'google',
      user: { id: 'expected-user-uuid', email: 'student@gmail.com' },
    }),
  )

  const auth = createSupabaseAuthClient({
    getConfig: () => ({ supabaseUrl: 'https://proj.supabase.co', supabaseAnonKey: 'anon' }),
    getStorage: () => storage,
    nowMs: () => now,
    getOrigin: () => 'http://localhost:5173',
    navigateTo: () => {},
    fetchImpl: (async () =>
      new Response(
        JSON.stringify({
          access_token: 'new-oauth-jwt',
          refresh_token: 'new-oauth-rt',
          expires_in: 3600,
          user: returnedUserPayload,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )) as typeof fetch,
  })

  // 1. Missing returned user object
  await auth.startGoogleReauthentication('/settings?reauth=delete-account')
  returnedUserPayload = undefined
  await assert.rejects(
    () => auth.completeOAuthCallback('http://localhost:5173/auth/callback?code=missing-user'),
    OAuthCallbackError,
  )
  assert.equal(auth.getStoredSession()?.accessToken, 'existing-valid-jwt')
  assert.equal(auth.hasRecentReauthentication(), false)

  // 2. Empty/whitespace returned user.id
  await auth.startGoogleReauthentication('/settings?reauth=delete-account')
  returnedUserPayload = { id: '   ', email: 'student@gmail.com' }
  await assert.rejects(
    () => auth.completeOAuthCallback('http://localhost:5173/auth/callback?code=empty-user-id'),
    OAuthCallbackError,
  )
  assert.equal(auth.getStoredSession()?.accessToken, 'existing-valid-jwt')
  assert.equal(auth.hasRecentReauthentication(), false)

  // 3. Mismatched returned user.id
  await auth.startGoogleReauthentication('/settings?reauth=delete-account')
  returnedUserPayload = { id: 'other-user-uuid', email: 'other@gmail.com' }
  await assert.rejects(
    () => auth.completeOAuthCallback('http://localhost:5173/auth/callback?code=wrong-user-id'),
    OAuthCallbackError,
  )
  assert.equal(auth.getStoredSession()?.accessToken, 'existing-valid-jwt')
  assert.equal(auth.hasRecentReauthentication(), false)

  // 4. Missing expectedUserId in PKCE reauth state must fail closed
  storage.setItem(
    PKCE_VERIFIER_KEY,
    JSON.stringify({
      codeVerifier: 'verifier-without-expected-user',
      authOrigin: 'https://proj.supabase.co',
      redirectTo: 'http://localhost:5173/auth/callback',
      createdAt: now,
      purpose: 'reauth',
    }),
  )
  returnedUserPayload = { id: 'expected-user-uuid', email: 'student@gmail.com' }
  await assert.rejects(
    () => auth.completeOAuthCallback('http://localhost:5173/auth/callback?code=missing-expected-id'),
    OAuthCallbackError,
  )
  assert.equal(auth.getStoredSession()?.accessToken, 'existing-valid-jwt')
  assert.equal(auth.hasRecentReauthentication(), false)

  // 5. Matching returned user.id succeeds
  await auth.startGoogleReauthentication('/settings?reauth=delete-account')
  returnedUserPayload = { id: 'expected-user-uuid', email: 'student@gmail.com' }
  const verified = await auth.completeOAuthCallback(
    'http://localhost:5173/auth/callback?code=matched-user-id',
  )
  assert.equal(verified.user.id, 'expected-user-uuid')
  assert.equal(auth.hasRecentReauthentication(), true)
})

test('detectAuthProvider prefers active JWT amr authentication method over account-level provider metadata for linked identities', async () => {
  const storage = createMemoryStorage()
  const now = 1_700_000_000_000
  let authResponseBody!: () => Record<string, unknown>

  const auth = createSupabaseAuthClient({
    getConfig: () => ({ supabaseUrl: 'https://proj.supabase.co', supabaseAnonKey: 'anon' }),
    getStorage: () => storage,
    nowMs: () => now,
    getOrigin: () => 'http://localhost:5173',
    navigateTo: () => {},
    fetchImpl: (async () =>
      new Response(JSON.stringify(authResponseBody()), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch,
  })

  // Case A: Account originally signed up with email (app_metadata.provider = 'email'),
  // but user currently authenticated via linked Google OAuth (amr: oauth)
  const oauthJwt = buildFakeJwt({
    sub: 'linked-user-1',
    app_metadata: { provider: 'email', providers: ['email', 'google'] },
    amr: [{ method: 'oauth', timestamp: Math.floor(now / 1000) }],
  })
  authResponseBody = () => ({
    access_token: oauthJwt,
    refresh_token: 'rt-oauth',
    expires_in: 3600,
    user: {
      id: 'linked-user-1',
      email: 'linked@example.edu',
      app_metadata: { provider: 'email', providers: ['email', 'google'] },
    },
  })
  await auth.startGoogleOAuth()
  await auth.completeOAuthCallback('http://localhost:5173/auth/callback?code=linked-oauth-code')
  assert.equal(auth.getAuthProvider(), 'google')

  // Case B: Account with primary provider = 'google', but user currently signed in via password (amr: password)
  const passwordJwt = buildFakeJwt({
    sub: 'linked-user-1',
    app_metadata: { provider: 'google', providers: ['google', 'email'] },
    amr: [
      { method: 'oauth', timestamp: Math.floor(now / 1000) - 3600 },
      { method: 'password', timestamp: Math.floor(now / 1000) },
    ],
  })
  authResponseBody = () => ({
    access_token: passwordJwt,
    refresh_token: 'rt-pw',
    expires_in: 3600,
    user: {
      id: 'linked-user-1',
      email: 'linked@example.edu',
      app_metadata: { provider: 'google', providers: ['google', 'email'] },
    },
  })
  await auth.signInWithPassword('linked@example.edu', 'Password!123')
  assert.equal(auth.getAuthProvider(), 'password')
})
