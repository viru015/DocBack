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
