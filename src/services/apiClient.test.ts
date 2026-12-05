import assert from 'node:assert/strict'
import test from 'node:test'
import { ApiError, MAX_COLD_START_WAIT_MS, createApiClient } from './apiClient.ts'

test('GET requests retry with exponential backoff through slow >60s wake-up within 195s window', async () => {
  let now = 0
  const delays: number[] = []
  const wakingEvents: boolean[] = []
  let calls = 0

  const client = createApiClient({
    getApiBaseUrl: () => 'https://api.example.com',
    nowMs: () => now,
    sleepImpl: async (ms) => {
      delays.push(ms)
      now += ms
    },
    fetchImpl: (async () => {
      calls++
      if (calls === 1) return new Response('Waking up', { status: 502 })
      if (calls === 2) throw new TypeError('Failed to fetch')
      if (calls <= 9) return new Response('Still starting', { status: 503 })
      return new Response(JSON.stringify({ status: 'UP' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }) as typeof fetch,
  })

  const unsub = client.subscribeWakingState((waking) => wakingEvents.push(waking))
  const res = await client.wakeBackendHealth()
  unsub()

  assert.equal(res.status, 'UP')
  assert.equal(calls, 10)
  assert.deepEqual(delays, [2000, 4000, 8000, 12000, 15000, 20000, 20000, 20000, 25000])
  assert.equal(now, 126_000)
  assert.deepEqual(wakingEvents, [false, true, false])
})

test('GET retries stop cleanly once 195s max wait budget is exhausted and allow manual retry', async () => {
  let now = 0
  const delays: number[] = []
  const wakingEvents: boolean[] = []
  let calls = 0
  let backendReady = false

  const client = createApiClient({
    getApiBaseUrl: () => 'https://api.example.com',
    nowMs: () => now,
    sleepImpl: async (ms) => {
      delays.push(ms)
      now += ms
    },
    fetchImpl: (async () => {
      calls++
      if (backendReady) {
        return new Response(JSON.stringify({ status: 'UP' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      return new Response('Still booting', { status: 503 })
    }) as typeof fetch,
  })

  const unsub = client.subscribeWakingState((waking) => wakingEvents.push(waking))

  await assert.rejects(
    () => client.apiRequest('/api/health'),
    (err: unknown) => err instanceof ApiError && err.status === 503,
  )

  const totalSlept = delays.reduce((a, b) => a + b, 0)
  assert.equal(MAX_COLD_START_WAIT_MS, 195_000)
  assert.equal(totalSlept, MAX_COLD_START_WAIT_MS)
  assert.equal(calls, 13)
  assert.deepEqual(wakingEvents, [false, true, false])

  // Subsequent manual retry succeeds immediately once backend is up
  backendReady = true
  const manualRetry = await client.wakeBackendHealth()
  unsub()
  assert.equal(manualRetry.status, 'UP')
})

test('GET retries abort cleanly on caller AbortSignal timeout without lingering waking state', async () => {
  const controller = new AbortController()
  const wakingEvents: boolean[] = []
  let calls = 0

  const client = createApiClient({
    getApiBaseUrl: () => 'https://api.example.com',
    nowMs: () => 0,
    sleepImpl: async (_ms, signal) => {
      controller.abort()
      if (signal?.aborted) {
        throw new DOMException('The operation was aborted.', 'AbortError')
      }
    },
    fetchImpl: (async () => {
      calls++
      return new Response('Booting', { status: 503 })
    }) as typeof fetch,
  })

  const unsub = client.subscribeWakingState((waking) => wakingEvents.push(waking))
  await assert.rejects(
    () => client.wakeBackendHealth(controller.signal),
    (err: unknown) => err instanceof DOMException && err.name === 'AbortError',
  )
  unsub()

  assert.equal(calls, 1)
  assert.deepEqual(wakingEvents, [false, true, false])
})

test('mutating POST, PUT, PATCH, DELETE, and multipart upload requests never auto-retry on 502, 503, or network error', async () => {
  let calls = 0
  let failWithNetwork = false

  const client = createApiClient({
    getApiBaseUrl: () => 'https://api.example.com',
    nowMs: () => 0,
    sleepImpl: async () => {
      throw new Error('Should never sleep or retry mutating requests')
    },
    fetchImpl: (async () => {
      calls++
      if (failWithNetwork) {
        throw new TypeError('Network failure')
      }
      return new Response(JSON.stringify({ message: 'Bad Gateway' }), {
        status: 502,
        headers: { 'Content-Type': 'application/json' },
      })
    }) as typeof fetch,
  })

  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE'] as const) {
    calls = 0
    await assert.rejects(
      () => client.apiRequest('/api/backups', { method, body: { name: 'test' } }),
      (err: unknown) => err instanceof ApiError && err.status === 502,
    )
    assert.equal(calls, 1)
  }

  failWithNetwork = true
  calls = 0
  const uploadForm = new FormData()
  uploadForm.append('file', new Blob(['pdf'], { type: 'application/pdf' }), 'test.pdf')
  await assert.rejects(
    () =>
      client.apiRequest('/api/documents', {
        method: 'POST',
        body: uploadForm,
        isMultipart: true,
      }),
    (err: unknown) => err instanceof TypeError,
  )
  assert.equal(calls, 1)
})

test('apiRequest invokes fetch with globalThis receiver (no browser Illegal invocation)', async () => {
  const strictWindowFetch = (async function (this: unknown, input: RequestInfo | URL) {
    if (this !== globalThis) {
      throw new TypeError("Failed to execute 'fetch' on 'Window': Illegal invocation")
    }
    assert.equal(String(input), 'https://api.example.com/api/health')
    return new Response(JSON.stringify({ status: 'UP' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  }) as typeof fetch

  const client = createApiClient({
    getApiBaseUrl: () => 'https://api.example.com',
    nowMs: () => 0,
    sleepImpl: async () => {},
    fetchImpl: strictWindowFetch,
  })

  const health = await client.wakeBackendHealth()
  assert.equal(health.status, 'UP')
})

test('apiRequest attaches X-Request-Id, fails closed on timeout for mutations without retrying, and calls DELETE /api/backups/:id', async () => {
  const seenRequestIds: string[] = []
  let deleteCalls = 0

  const timeoutClient = createApiClient({
    getApiBaseUrl: () => 'https://api.example.com',
    nowMs: () => 0,
    defaultTimeoutMs: 15,
    sleepImpl: async () => {
      throw new Error('Must not retry POST on timeout')
    },
    fetchImpl: (async (_url, init) => {
      const headers = new Headers(init?.headers)
      seenRequestIds.push(headers.get('X-Request-Id') || '')
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('The operation was aborted.', 'AbortError'))
        })
      })
    }) as typeof fetch,
  })

  await assert.rejects(
    () => timeoutClient.apiRequest('/api/backups', { method: 'POST', body: { name: 'Slow' } }),
    (err: unknown) => err instanceof ApiError && err.status === 504 && /timed out/i.test(err.message),
  )
  assert.equal(seenRequestIds.length, 1)
  assert.match(seenRequestIds[0], /^[A-Za-z0-9._-]{6,64}$/)

  const okClient = createApiClient({
    getApiBaseUrl: () => 'https://api.example.com',
    nowMs: () => 0,
    sleepImpl: async () => {},
    fetchImpl: (async (url, init) => {
      assert.equal(String(url), 'https://api.example.com/api/backups/bkp-123')
      assert.equal(init?.method, 'DELETE')
      const headers = new Headers(init?.headers)
      assert.equal(headers.get('Authorization'), 'Bearer jwt-token')
      deleteCalls++
      return new Response(null, { status: 204 })
    }) as typeof fetch,
  })

  const { createDocbackApi } = await import('./docbackApi.ts')
  const api = createDocbackApi(okClient.apiRequest)
  await api.deleteBackup('jwt-token', 'bkp-123')
  assert.equal(deleteCalls, 1)
})

test('apiRequest retries transient GET timeouts once and returns parsed JSON on recovery', async () => {
  let getAttempts = 0
  const retryGetClient = createApiClient({
    getApiBaseUrl: () => 'https://api.example.com',
    nowMs: () => 0,
    defaultTimeoutMs: 15,
    sleepImpl: async () => {},
    fetchImpl: (async (_url, init) => {
      getAttempts++
      if (getAttempts === 1) {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('The operation was aborted.', 'AbortError'))
          })
        })
      }
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }) as typeof fetch,
  })

  const data = await retryGetClient.apiRequest<{ ok: boolean }>('/api/documents', {
    method: 'GET',
  })
  assert.equal(data.ok, true)
  assert.equal(getAttempts, 2)
})

test('backup endpoints use 120s timeout while normal mutations retain 25s default, and body-read stalls fail as 504 without retrying', async () => {
  const { DEFAULT_BACKUP_OPERATION_TIMEOUT_MS, DEFAULT_REQUEST_TIMEOUT_MS } = await import('./apiClient.ts')
  const { createDocbackApi } = await import('./docbackApi.ts')

  const recorded: Array<{ path: string; method?: string; timeoutMs?: number }> = []
  const capturingRequest = (async <T>(
    path: string,
    opts?: { method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; timeoutMs?: number },
  ) => {
    recorded.push({ path, method: opts?.method, timeoutMs: opts?.timeoutMs })
    return {} as T
  }) as typeof import('./apiClient.ts').apiRequest

  const api = createDocbackApi(capturingRequest)
  await api.createBackup('jwt', 'Exam Snapshot')
  await api.validateBackupRestore('jwt', 'bkp-1')
  await api.restoreBackup('jwt', 'bkp-1', 'SKIP')
  await api.createFolder('jwt', { name: 'Term 1' })

  assert.equal(DEFAULT_REQUEST_TIMEOUT_MS, 25_000)
  assert.equal(DEFAULT_BACKUP_OPERATION_TIMEOUT_MS, 120_000)
  assert.deepEqual(recorded, [
    { path: '/api/backups', method: 'POST', timeoutMs: 120_000 },
    { path: '/api/backups/bkp-1/validate-restore', method: 'POST', timeoutMs: 120_000 },
    { path: '/api/backups/bkp-1/restore', method: 'POST', timeoutMs: 120_000 },
    { path: '/api/folders', method: 'POST', timeoutMs: undefined },
  ])

  let bodyTimeoutCalls = 0
  const bodyStallClient = createApiClient({
    getApiBaseUrl: () => 'https://api.example.com',
    nowMs: () => 0,
    defaultTimeoutMs: 20,
    sleepImpl: async () => {
      throw new Error('Must never retry timed-out POST body read')
    },
    fetchImpl: (async (_url, init) => {
      bodyTimeoutCalls++
      // Headers arrive immediately, but body consumption hangs until signal aborts
      return {
        ok: true,
        status: 201,
        text: () =>
          new Promise<string>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              reject(new DOMException('Body read timed out.', 'AbortError'))
            })
          }),
      } as unknown as Response
    }) as typeof fetch,
  })

  await assert.rejects(
    () => bodyStallClient.apiRequest('/api/backups', { method: 'POST', body: { name: 'Slow Body' } }),
    (err: unknown) => err instanceof ApiError && err.status === 504 && /timed out/i.test(err.message),
  )
  assert.equal(bodyTimeoutCalls, 1)
})
