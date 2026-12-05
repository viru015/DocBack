import assert from 'node:assert/strict'
import test from 'node:test'
import { ApiError, createApiClient } from './apiClient.ts'
import {
  StaleAuthOperationError,
  createAuthRequestRunner,
  getUserFacingActionError,
  ignoreAlreadyReportedActionError,
  isStaleAuthOperationError,
} from './authRequestRunner.ts'
import { createDocbackApi } from './docbackApi.ts'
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

test('runWithAuth refreshes session once and retries API request successfully after 401', async () => {
  const storage = createMemoryStorage()
  const now = 1_700_000_000_000
  let refreshCalls = 0
  const seenTokens: string[] = []

  storage.setItem(
    SESSION_KEY,
    JSON.stringify({
      accessToken: 'stale-jwt',
      refreshToken: 'rt-1',
      expiresAt: Math.floor(now / 1000) + 3600,
      authOrigin: 'https://proj.supabase.co',
      user: { id: '11111111-1111-1111-1111-111111111111', email: 'student@example.edu' },
    }),
  )

  const auth = createSupabaseAuthClient({
    getConfig: () => ({ supabaseUrl: 'https://proj.supabase.co', supabaseAnonKey: 'anon' }),
    getStorage: () => storage,
    nowMs: () => now,
    getOrigin: () => 'http://localhost:5173',
    fetchImpl: (async () => {
      refreshCalls++
      return new Response(
        JSON.stringify({
          access_token: 'fresh-jwt',
          refresh_token: 'rt-2',
          expires_in: 3600,
          user: { id: '11111111-1111-1111-1111-111111111111', email: 'student@example.edu' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }) as typeof fetch,
  })

  const runWithAuth = createAuthRequestRunner({
    ensureFreshSession: () => auth.ensureFreshSession(),
    refreshSession: (failed) => auth.refreshSession(failed),
    getGeneration: () => auth.getSessionGeneration(),
  })

  const result = await runWithAuth(async (token) => {
    seenTokens.push(token)
    if (token === 'stale-jwt') {
      throw new ApiError(401, 'Unauthorized')
    }
    return { ok: true, usedToken: token }
  })

  assert.equal(refreshCalls, 1)
  assert.deepEqual(seenTokens, ['stale-jwt', 'fresh-jwt'])
  assert.deepEqual(result, { ok: true, usedToken: 'fresh-jwt' })
})

test('runWithAuth propagates SessionExpiredError when refresh fails after 401 and makes no extra retry', async () => {
  const storage = createMemoryStorage()
  const now = 1_700_000_000_000
  let opCalls = 0

  storage.setItem(
    SESSION_KEY,
    JSON.stringify({
      accessToken: 'stale-jwt',
      refreshToken: 'rt-revoked',
      expiresAt: Math.floor(now / 1000) + 3600,
      authOrigin: 'https://proj.supabase.co',
      user: { id: '11111111-1111-1111-1111-111111111111', email: 'student@example.edu' },
    }),
  )

  const auth = createSupabaseAuthClient({
    getConfig: () => ({ supabaseUrl: 'https://proj.supabase.co', supabaseAnonKey: 'anon' }),
    getStorage: () => storage,
    nowMs: () => now,
    getOrigin: () => 'http://localhost:5173',
    fetchImpl: (async () =>
      new Response(JSON.stringify({ error: 'invalid_grant' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch,
  })

  const runWithAuth = createAuthRequestRunner({
    ensureFreshSession: () => auth.ensureFreshSession(),
    refreshSession: (failed) => auth.refreshSession(failed),
    getGeneration: () => auth.getSessionGeneration(),
  })

  await assert.rejects(
    () =>
      runWithAuth(async () => {
        opCalls++
        throw new ApiError(401, 'Unauthorized')
      }),
    SessionExpiredError,
  )
  assert.equal(opCalls, 1)
  assert.equal(storage.getItem(SESSION_KEY), null)
})

test('runWithAuth performs at most one retry even when retried request also returns 401', async () => {
  const storage = createMemoryStorage()
  const now = 1_700_000_000_000
  let refreshCalls = 0
  let opCalls = 0

  storage.setItem(
    SESSION_KEY,
    JSON.stringify({
      accessToken: 'jwt-1',
      refreshToken: 'rt-1',
      expiresAt: Math.floor(now / 1000) + 3600,
      authOrigin: 'https://proj.supabase.co',
      user: { id: '11111111-1111-1111-1111-111111111111', email: 'student@example.edu' },
    }),
  )

  const auth = createSupabaseAuthClient({
    getConfig: () => ({ supabaseUrl: 'https://proj.supabase.co', supabaseAnonKey: 'anon' }),
    getStorage: () => storage,
    nowMs: () => now,
    getOrigin: () => 'http://localhost:5173',
    fetchImpl: (async () => {
      refreshCalls++
      return new Response(
        JSON.stringify({
          access_token: `jwt-${refreshCalls + 1}`,
          refresh_token: `rt-${refreshCalls + 1}`,
          expires_in: 3600,
          user: { id: '11111111-1111-1111-1111-111111111111', email: 'student@example.edu' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }) as typeof fetch,
  })

  const runWithAuth = createAuthRequestRunner({
    ensureFreshSession: () => auth.ensureFreshSession(),
    refreshSession: (failed) => auth.refreshSession(failed),
    getGeneration: () => auth.getSessionGeneration(),
  })

  await assert.rejects(
    () =>
      runWithAuth(async () => {
        opCalls++
        throw new ApiError(401, 'Still unauthorized')
      }),
    (err: unknown) => err instanceof ApiError && err.status === 401,
  )

  assert.equal(refreshCalls, 1)
  assert.equal(opCalls, 2)
})

test('concurrent 401 API requests share a single token refresh and all succeed on retry', async () => {
  const storage = createMemoryStorage()
  const now = 1_700_000_000_000
  let refreshCalls = 0

  storage.setItem(
    SESSION_KEY,
    JSON.stringify({
      accessToken: 'expired-on-server-jwt',
      refreshToken: 'rt-initial',
      expiresAt: Math.floor(now / 1000) + 3600,
      authOrigin: 'https://proj.supabase.co',
      user: { id: '11111111-1111-1111-1111-111111111111', email: 'student@example.edu' },
    }),
  )

  const auth = createSupabaseAuthClient({
    getConfig: () => ({ supabaseUrl: 'https://proj.supabase.co', supabaseAnonKey: 'anon' }),
    getStorage: () => storage,
    nowMs: () => now,
    getOrigin: () => 'http://localhost:5173',
    fetchImpl: (async () => {
      refreshCalls++
      await new Promise((r) => setTimeout(r, 20))
      return new Response(
        JSON.stringify({
          access_token: 'rotated-fresh-jwt',
          refresh_token: 'rt-next',
          expires_in: 3600,
          user: { id: '11111111-1111-1111-1111-111111111111', email: 'student@example.edu' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }) as typeof fetch,
  })

  const runWithAuth = createAuthRequestRunner({
    ensureFreshSession: () => auth.ensureFreshSession(),
    refreshSession: (failed) => auth.refreshSession(failed),
    getGeneration: () => auth.getSessionGeneration(),
  })

  const makeOp = (name: string) =>
    runWithAuth(async (token) => {
      if (token === 'expired-on-server-jwt') {
        throw new ApiError(401, 'Expired')
      }
      return `${name}:${token}`
    })

  const results = await Promise.all([makeOp('docs'), makeOp('folders'), makeOp('tags')])
  assert.equal(refreshCalls, 1)
  assert.deepEqual(results, [
    'docs:rotated-fresh-jwt',
    'folders:rotated-fresh-jwt',
    'tags:rotated-fresh-jwt',
  ])
})

test('runWithAuth recreates fresh FormData for multipart uploads on 401 retry', async () => {
  const storage = createMemoryStorage()
  const now = 1_700_000_000_000
  const seenFormData: unknown[] = []
  const seenAuthHeaders: string[] = []

  storage.setItem(
    SESSION_KEY,
    JSON.stringify({
      accessToken: 'stale-upload-jwt',
      refreshToken: 'rt-1',
      expiresAt: Math.floor(now / 1000) + 3600,
      authOrigin: 'https://proj.supabase.co',
      user: { id: '11111111-1111-1111-1111-111111111111', email: 'student@example.edu' },
    }),
  )

  const auth = createSupabaseAuthClient({
    getConfig: () => ({ supabaseUrl: 'https://proj.supabase.co', supabaseAnonKey: 'anon' }),
    getStorage: () => storage,
    nowMs: () => now,
    getOrigin: () => 'http://localhost:5173',
    fetchImpl: (async () =>
      new Response(
        JSON.stringify({
          access_token: 'fresh-upload-jwt',
          refresh_token: 'rt-2',
          expires_in: 3600,
          user: { id: '11111111-1111-1111-1111-111111111111', email: 'student@example.edu' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )) as typeof fetch,
  })

  const apiClient = createApiClient({
    getApiBaseUrl: () => 'https://api.example.com',
    nowMs: () => now,
    sleepImpl: async () => {},
    fetchImpl: (async (url, init) => {
      seenFormData.push(init?.body)
      const authHeader =
        init?.headers instanceof Headers ? init.headers.get('Authorization') || '' : ''
      seenAuthHeaders.push(authHeader)

      if (authHeader === 'Bearer stale-upload-jwt') {
        return new Response(JSON.stringify({ message: 'Unauthorized' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      return new Response(
        JSON.stringify({ id: 'doc-1', title: 'Transcript' }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      )
    }) as typeof fetch,
  })

  const api = createDocbackApi(apiClient.apiRequest)
  const runWithAuth = createAuthRequestRunner({
    ensureFreshSession: () => auth.ensureFreshSession(),
    refreshSession: (failed) => auth.refreshSession(failed),
    getGeneration: () => auth.getSessionGeneration(),
  })

  const sampleFile = new File(['%PDF-1.4\ntest'], 'transcript.pdf', { type: 'application/pdf' })
  const uploaded = await runWithAuth((token) =>
    api.uploadDocument(token, {
      file: sampleFile,
      title: 'Transcript',
      categoryId: 'cat-1',
    }),
  )

  assert.equal(uploaded.id, 'doc-1')
  assert.equal(seenFormData.length, 2)
  assert.ok(seenFormData[0] instanceof FormData)
  assert.ok(seenFormData[1] instanceof FormData)
  assert.notEqual(seenFormData[0], seenFormData[1])
  assert.deepEqual(seenAuthHeaders, ['Bearer stale-upload-jwt', 'Bearer fresh-upload-jwt'])
})

test('runWithAuth preserves non-401 ApiError responses without refreshing or retrying', async () => {
  const storage = createMemoryStorage()
  const now = 1_700_000_000_000
  let refreshCalls = 0
  let opCalls = 0

  storage.setItem(
    SESSION_KEY,
    JSON.stringify({
      accessToken: 'valid-jwt',
      refreshToken: 'rt-1',
      expiresAt: Math.floor(now / 1000) + 3600,
      authOrigin: 'https://proj.supabase.co',
      user: { id: '11111111-1111-1111-1111-111111111111', email: 'student@example.edu' },
    }),
  )

  const auth = createSupabaseAuthClient({
    getConfig: () => ({ supabaseUrl: 'https://proj.supabase.co', supabaseAnonKey: 'anon' }),
    getStorage: () => storage,
    nowMs: () => now,
    getOrigin: () => 'http://localhost:5173',
    fetchImpl: (async () => {
      refreshCalls++
      throw new Error('Should not refresh on non-401 error')
    }) as typeof fetch,
  })

  const runWithAuth = createAuthRequestRunner({
    ensureFreshSession: () => auth.ensureFreshSession(),
    refreshSession: (failed) => auth.refreshSession(failed),
    getGeneration: () => auth.getSessionGeneration(),
  })

  await assert.rejects(
    () =>
      runWithAuth(async () => {
        opCalls++
        throw new ApiError(400, 'Quota exceeded')
      }),
    (err: unknown) => err instanceof ApiError && err.status === 400 && err.message === 'Quota exceeded',
  )
  assert.equal(refreshCalls, 0)
  assert.equal(opCalls, 1)
})

test('runWithAuth rejects with StaleAuthOperationError when user logs out while request is in flight', async () => {
  const storage = createMemoryStorage()
  const now = 1_700_000_000_000
  let resolveOp!: (value: string) => void

  storage.setItem(
    SESSION_KEY,
    JSON.stringify({
      accessToken: 'valid-jwt',
      refreshToken: 'rt-1',
      expiresAt: Math.floor(now / 1000) + 3600,
      authOrigin: 'https://proj.supabase.co',
      user: { id: '11111111-1111-1111-1111-111111111111', email: 'student@example.edu' },
    }),
  )

  const auth = createSupabaseAuthClient({
    getConfig: () => ({ supabaseUrl: 'https://proj.supabase.co', supabaseAnonKey: 'anon' }),
    getStorage: () => storage,
    nowMs: () => now,
    getOrigin: () => 'http://localhost:5173',
    fetchImpl: (async () => new Response(null, { status: 204 })) as typeof fetch,
  })

  const runWithAuth = createAuthRequestRunner({
    ensureFreshSession: () => auth.ensureFreshSession(),
    refreshSession: (failed) => auth.refreshSession(failed),
    getGeneration: () => auth.getSessionGeneration(),
  })

  const inflight = runWithAuth(
    () =>
      new Promise<string>((resolve) => {
        resolveOp = resolve
      }),
  )

  // Wait one microtask until operation starts
  await new Promise((r) => setTimeout(r, 5))
  await auth.signOut('valid-jwt')
  resolveOp('stale-workspace-data')

  await assert.rejects(() => inflight, StaleAuthOperationError)
  assert.equal(storage.getItem(SESSION_KEY), null)
})

test('runWithAuth never retries operation with rejected token when refresh hits a network error', async () => {
  const storage = createMemoryStorage()
  const now = 1_700_000_000_000
  const seenTokens: string[] = []
  let refreshCalls = 0

  storage.setItem(
    SESSION_KEY,
    JSON.stringify({
      accessToken: 'rejected-jwt',
      refreshToken: 'rt-1',
      expiresAt: Math.floor(now / 1000) + 3600,
      authOrigin: 'https://proj.supabase.co',
      user: { id: '11111111-1111-1111-1111-111111111111', email: 'student@example.edu' },
    }),
  )

  const auth = createSupabaseAuthClient({
    getConfig: () => ({ supabaseUrl: 'https://proj.supabase.co', supabaseAnonKey: 'anon' }),
    getStorage: () => storage,
    nowMs: () => now,
    getOrigin: () => 'http://localhost:5173',
    fetchImpl: (async () => {
      refreshCalls++
      throw new TypeError('Failed to fetch')
    }) as typeof fetch,
  })

  const runWithAuth = createAuthRequestRunner({
    ensureFreshSession: () => auth.ensureFreshSession(),
    refreshSession: (failed) => auth.refreshSession(failed),
    getGeneration: () => auth.getSessionGeneration(),
  })

  await assert.rejects(
    () =>
      runWithAuth(async (token) => {
        seenTokens.push(token)
        throw new ApiError(401, 'Unauthorized')
      }),
    /Unable to reach authentication server/,
  )

  assert.equal(refreshCalls, 1)
  assert.deepEqual(seenTokens, ['rejected-jwt'])
})

test('docbackApi.restoreUploadedBackup constructs a fresh FormData instance on 401 retry', async () => {
  const storage = createMemoryStorage()
  const now = 1_700_000_000_000
  const seenFormDatas: FormData[] = []
  const seenAuthHeaders: string[] = []

  storage.setItem(
    SESSION_KEY,
    JSON.stringify({
      accessToken: 'old-jwt',
      refreshToken: 'rt-1',
      expiresAt: Math.floor(now / 1000) + 3600,
      authOrigin: 'https://proj.supabase.co',
      user: { id: '11111111-1111-1111-1111-111111111111', email: 'student@example.edu' },
    }),
  )

  const auth = createSupabaseAuthClient({
    getConfig: () => ({ supabaseUrl: 'https://proj.supabase.co', supabaseAnonKey: 'anon' }),
    getStorage: () => storage,
    nowMs: () => now,
    getOrigin: () => 'http://localhost:5173',
    fetchImpl: (async () =>
      new Response(
        JSON.stringify({
          access_token: 'fresh-jwt',
          refresh_token: 'rt-2',
          expires_in: 3600,
          user: { id: '11111111-1111-1111-1111-111111111111', email: 'student@example.edu' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )) as typeof fetch,
  })

  const apiClient = createApiClient({
    getApiBaseUrl: () => 'https://api.example.com',
    nowMs: () => now,
    sleepImpl: async () => {},
    fetchImpl: (async (url, init) => {
      const headers = new Headers(init?.headers)
      const authHeader = headers.get('Authorization') ?? ''
      seenAuthHeaders.push(authHeader)
      assert.match(String(url), /\/api\/backups\/restore\?onConflict=SKIP$/)
      assert.ok(init?.body instanceof FormData)
      seenFormDatas.push(init.body)

      if (seenFormDatas.length === 1) {
        return new Response(JSON.stringify({ message: 'Expired' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        })
      }

      return new Response(
        JSON.stringify({
          documentsRestored: 2,
          foldersRestored: 1,
          documentsSkipped: 0,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }) as typeof fetch,
  })

  const docbackApi = createDocbackApi(apiClient.apiRequest)
  const runWithAuth = createAuthRequestRunner({
    ensureFreshSession: () => auth.ensureFreshSession(),
    refreshSession: (failed) => auth.refreshSession(failed),
    getGeneration: () => auth.getSessionGeneration(),
  })

  const archiveFile = new File(['zip-bytes'], 'backup.zip', { type: 'application/zip' })
  const result = await runWithAuth((token) =>
    docbackApi.restoreUploadedBackup(token, archiveFile, 'SKIP'),
  )

  assert.deepEqual(result, {
    documentsRestored: 2,
    foldersRestored: 1,
    documentsSkipped: 0,
  })
  assert.deepEqual(seenAuthHeaders, ['Bearer old-jwt', 'Bearer fresh-jwt'])
  assert.equal(seenFormDatas.length, 2)
  assert.notEqual(seenFormDatas[0], seenFormDatas[1])
  assert.ok(seenFormDatas[0].get('file') instanceof File)
  assert.ok(seenFormDatas[1].get('file') instanceof File)
})

test('getUserFacingActionError suppresses StaleAuthOperationError while preserving genuine errors', () => {
  const stale = new StaleAuthOperationError()
  assert.equal(isStaleAuthOperationError(stale), true)
  assert.equal(getUserFacingActionError(stale, 'Fallback failed'), null)

  assert.equal(isStaleAuthOperationError(new Error('Boom')), false)
  assert.equal(getUserFacingActionError(new Error('Disk full'), 'Fallback failed'), 'Disk full')
  assert.equal(getUserFacingActionError('unexpected string', 'Fallback failed'), 'Fallback failed')

  // Explicit background-action rejection handler accepts both stale and genuine errors cleanly without throwing
  assert.doesNotThrow(() => ignoreAlreadyReportedActionError(stale))
  assert.doesNotThrow(() => ignoreAlreadyReportedActionError(new Error('Handled by context')))
})

test('runWithAuth converts SessionExpiredError from ensureFreshSession after logout into StaleAuthOperationError while preserving genuine auth failures', async () => {
  const storage = createMemoryStorage()
  const now = 1_700_000_000_000
  let resolveRefreshFetch!: (response: Response) => void
  let operationCalls = 0

  storage.setItem(
    SESSION_KEY,
    JSON.stringify({
      accessToken: 'expiring-jwt',
      refreshToken: 'rt-1',
      expiresAt: Math.floor(now / 1000) + 10, // forces ensureFreshSession -> refreshSession
      authOrigin: 'https://proj.supabase.co',
      user: { id: '11111111-1111-1111-1111-111111111111', email: 'student@example.edu' },
    }),
  )

  const auth = createSupabaseAuthClient({
    getConfig: () => ({ supabaseUrl: 'https://proj.supabase.co', supabaseAnonKey: 'anon' }),
    getStorage: () => storage,
    nowMs: () => now,
    getOrigin: () => 'http://localhost:5173',
    fetchImpl: (async (url) => {
      if (String(url).includes('grant_type=refresh_token')) {
        return new Promise<Response>((resolve) => {
          resolveRefreshFetch = resolve
        })
      }
      return new Response(null, { status: 204 })
    }) as typeof fetch,
  })

  const runWithAuth = createAuthRequestRunner({
    ensureFreshSession: () => auth.ensureFreshSession(),
    refreshSession: (failed) => auth.refreshSession(failed),
    getGeneration: () => auth.getSessionGeneration(),
  })

  // Case A: Logout during ensureFreshSession() converts SessionExpiredError -> StaleAuthOperationError
  const staleCall = runWithAuth(async () => {
    operationCalls++
    return 'should-not-run'
  })
  await new Promise((r) => setTimeout(r, 5))

  await auth.signOut('expiring-jwt')
  resolveRefreshFetch(
    new Response(
      JSON.stringify({ error: 'invalid_grant' }),
      { status: 400, headers: { 'Content-Type': 'application/json' } },
    ),
  )

  await assert.rejects(() => staleCall, StaleAuthOperationError)
  assert.equal(operationCalls, 0)
  assert.equal(getUserFacingActionError(new StaleAuthOperationError(), 'Fallback'), null)

  // Case B: Genuine ensureFreshSession() failure when generation has NOT changed still propagates SessionExpiredError
  storage.setItem(
    SESSION_KEY,
    JSON.stringify({
      accessToken: 'expiring-jwt-2',
      refreshToken: 'rt-2',
      expiresAt: Math.floor(now / 1000) + 10,
      authOrigin: 'https://proj.supabase.co',
      user: { id: '11111111-1111-1111-1111-111111111111', email: 'student@example.edu' },
    }),
  )

  const genuineAuth = createSupabaseAuthClient({
    getConfig: () => ({ supabaseUrl: 'https://proj.supabase.co', supabaseAnonKey: 'anon' }),
    getStorage: () => storage,
    nowMs: () => now,
    getOrigin: () => 'http://localhost:5173',
    fetchImpl: (async () =>
      new Response(JSON.stringify({ error_description: 'Token revoked' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch,
  })

  const genuineRunner = createAuthRequestRunner({
    ensureFreshSession: () => genuineAuth.ensureFreshSession(),
    refreshSession: (failed) => genuineAuth.refreshSession(failed),
    getGeneration: () => genuineAuth.getSessionGeneration(),
  })

  await assert.rejects(() => genuineRunner(async () => 'nope'), (err: unknown) => {
    assert.ok(err instanceof SessionExpiredError)
    assert.equal(getUserFacingActionError(err, 'Fallback'), 'Token revoked')
    return true
  })
})

test('new login immediately after logout preserves newer session when pending old refresh fails', async () => {
  const storage = createMemoryStorage()
  const now = 1_700_000_000_000
  let resolveOldRefresh!: (response: Response) => void

  storage.setItem(
    SESSION_KEY,
    JSON.stringify({
      accessToken: 'user-a-jwt',
      refreshToken: 'user-a-rt',
      expiresAt: Math.floor(now / 1000) + 10,
      authOrigin: 'https://proj.supabase.co',
      user: { id: '11111111-1111-1111-1111-111111111111', email: 'usera@example.edu' },
    }),
  )

  const auth = createSupabaseAuthClient({
    getConfig: () => ({ supabaseUrl: 'https://proj.supabase.co', supabaseAnonKey: 'anon' }),
    getStorage: () => storage,
    nowMs: () => now,
    getOrigin: () => 'http://localhost:5173',
    fetchImpl: (async (url) => {
      if (String(url).includes('grant_type=refresh_token')) {
        return new Promise<Response>((resolve) => {
          resolveOldRefresh = resolve
        })
      }
      if (String(url).includes('grant_type=password')) {
        return new Response(
          JSON.stringify({
            access_token: 'user-b-jwt',
            refresh_token: 'user-b-rt',
            expires_in: 3600,
            user: { id: '22222222-2222-2222-2222-222222222222', email: 'userb@example.edu' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      return new Response(null, { status: 204 })
    }) as typeof fetch,
  })

  const runWithAuth = createAuthRequestRunner({
    ensureFreshSession: () => auth.ensureFreshSession(),
    refreshSession: (failed) => auth.refreshSession(failed),
    getGeneration: () => auth.getSessionGeneration(),
  })

  const oldRequest = runWithAuth(async (token) => token)
  await new Promise((r) => setTimeout(r, 5))

  await auth.signOut('user-a-jwt')
  const userBSession = await auth.signInWithPassword('userb@example.edu', 'Password!123')
  assert.equal(userBSession.accessToken, 'user-b-jwt')

  // Old refresh fails 400 after User B has logged in
  resolveOldRefresh(
    new Response(JSON.stringify({ error: 'invalid_grant' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    }),
  )

  await assert.rejects(() => oldRequest, StaleAuthOperationError)
  assert.equal(auth.getStoredSession()?.accessToken, 'user-b-jwt')

  const freshResult = await runWithAuth(async (token) => token)
  assert.equal(freshResult, 'user-b-jwt')
})
