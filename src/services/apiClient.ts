import { appEnv } from '../config/env.ts'

export const MAX_COLD_START_WAIT_MS = 195_000
const RETRY_DELAYS_MS = [
  2_000, 4_000, 8_000, 12_000, 15_000, 20_000, 20_000, 20_000, 25_000, 25_000, 25_000, 25_000,
]

export interface ApiErrorPayload {
  timestamp?: string
  status?: number
  error?: string
  message?: string
  path?: string
  fieldErrors?: Record<string, string>
}

export class ApiError extends Error {
  readonly status: number
  readonly fieldErrors: Record<string, string>

  constructor(status: number, message: string, fieldErrors: Record<string, string> = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.fieldErrors = fieldErrors
  }
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  token?: string | null
  body?: unknown
  isMultipart?: boolean
  signal?: AbortSignal
}

export interface ApiClientDeps {
  getApiBaseUrl: () => string
  fetchImpl: typeof fetch
  sleepImpl: (ms: number, signal?: AbortSignal) => Promise<void>
  nowMs: () => number
  maxColdStartWaitMs?: number
}

function defaultSleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(new DOMException('The operation was aborted.', 'AbortError'))
  }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(timer)
      reject(new DOMException('The operation was aborted.', 'AbortError'))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

function isColdStartStatus(status: number): boolean {
  return status === 502 || status === 503
}

function isTransientNetworkError(err: unknown): boolean {
  if (err instanceof DOMException && err.name === 'AbortError') return false
  if (err instanceof Error && err.name === 'AbortError') return false
  return err instanceof TypeError || (err instanceof Error && /network|fetch|ECONN|socket/i.test(err.message))
}

export function createApiClient(deps: ApiClientDeps) {
  const listeners = new Set<(waking: boolean) => void>()
  let wakingCount = 0
  // Preserve global receiver binding so native Window.fetch never throws "Illegal invocation".
  const invokeFetch: typeof fetch = (input, init) => deps.fetchImpl.call(globalThis, input, init)

  function setWakingDelta(delta: number) {
    const prev = wakingCount > 0
    wakingCount = Math.max(0, wakingCount + delta)
    const next = wakingCount > 0
    if (prev !== next) {
      listeners.forEach((cb) => cb(next))
    }
  }

  function subscribeWakingState(listener: (waking: boolean) => void): () => void {
    listeners.add(listener)
    listener(wakingCount > 0)
    return () => {
      listeners.delete(listener)
    }
  }

  async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const { method = 'GET', token, body, isMultipart = false, signal } = options
    const headers = new Headers()
    headers.set('Accept', 'application/json')

    if (token) {
      headers.set('Authorization', `Bearer ${token}`)
    }

    let resolvedBody: BodyInit | undefined
    if (body !== undefined) {
      if (isMultipart && body instanceof FormData) {
        resolvedBody = body
      } else {
        headers.set('Content-Type', 'application/json')
        resolvedBody = JSON.stringify(body)
      }
    }

    const url = `${deps.getApiBaseUrl().replace(/\/+$/, '')}${path}`
    const allowRetry = method === 'GET'
    const startMs = deps.nowMs()
    const maxWaitMs = deps.maxColdStartWaitMs ?? MAX_COLD_START_WAIT_MS
    let markedWaking = false
    let attempt = 0

    try {
      while (true) {
        let response: Response
        try {
          response = await invokeFetch(url, {
            method,
            headers,
            body: resolvedBody,
            signal,
          })
        } catch (err) {
          if (allowRetry && isTransientNetworkError(err)) {
            const elapsed = deps.nowMs() - startMs
            const remaining = maxWaitMs - elapsed
            if (remaining > 0 && attempt < RETRY_DELAYS_MS.length) {
              if (!markedWaking) {
                markedWaking = true
                setWakingDelta(1)
              }
              const waitMs = Math.min(RETRY_DELAYS_MS[attempt], remaining)
              attempt++
              await deps.sleepImpl(waitMs, signal)
              continue
            }
          }
          if (markedWaking) {
            throw new ApiError(
              503,
              'Backend server did not finish waking up in time (~3 minutes). Click Retry Connection to try again.',
            )
          }
          throw err
        }

        if (allowRetry && isColdStartStatus(response.status)) {
          const elapsed = deps.nowMs() - startMs
          const remaining = maxWaitMs - elapsed
          if (remaining > 0 && attempt < RETRY_DELAYS_MS.length) {
            if (!markedWaking) {
              markedWaking = true
              setWakingDelta(1)
            }
            const waitMs = Math.min(RETRY_DELAYS_MS[attempt], remaining)
            attempt++
            await deps.sleepImpl(waitMs, signal)
            continue
          }
        }

        if (response.status === 204) {
          return undefined as T
        }

        const text = await response.text()
        let parsed: unknown = null
        try {
          parsed = text ? JSON.parse(text) : null
        } catch {
          parsed = null
        }

        if (!response.ok) {
          const errPayload = (parsed || {}) as ApiErrorPayload
          const fallbackMsg = isColdStartStatus(response.status)
            ? 'Backend server is still waking up from sleep. Click Retry Connection in a few seconds.'
            : `Request failed with status ${response.status}`
          throw new ApiError(
            response.status,
            errPayload.message || fallbackMsg,
            errPayload.fieldErrors || {},
          )
        }

        return parsed as T
      }
    } finally {
      if (markedWaking) {
        setWakingDelta(-1)
      }
    }
  }

  async function wakeBackendHealth(signal?: AbortSignal): Promise<{ status: string }> {
    return apiRequest<{ status: string }>('/api/health', { method: 'GET', signal })
  }

  return {
    apiRequest,
    subscribeWakingState,
    wakeBackendHealth,
  }
}

const defaultClient = createApiClient({
  getApiBaseUrl: () => appEnv.apiBaseUrl,
  fetchImpl: (input, init) => globalThis.fetch(input, init),
  sleepImpl: defaultSleep,
  nowMs: () => Date.now(),
})

export const apiRequest = defaultClient.apiRequest
export const subscribeWakingState = defaultClient.subscribeWakingState
export const wakeBackendHealth = defaultClient.wakeBackendHealth
