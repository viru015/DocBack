import { appEnv } from '../config/env.ts'

export const MAX_COLD_START_WAIT_MS = 195_000
export const DEFAULT_REQUEST_TIMEOUT_MS = 25_000
export const DEFAULT_GET_ATTEMPT_TIMEOUT_MS = 65_000
export const DEFAULT_MULTIPART_TIMEOUT_MS = 120_000
export const DEFAULT_BACKUP_OPERATION_TIMEOUT_MS = 120_000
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
  timeoutMs?: number
}

export interface ApiClientDeps {
  getApiBaseUrl: () => string
  fetchImpl: typeof fetch
  sleepImpl: (ms: number, signal?: AbortSignal) => Promise<void>
  nowMs: () => number
  maxColdStartWaitMs?: number
  defaultTimeoutMs?: number
}

function createCorrelationId(): string {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 12)
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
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
    const { method = 'GET', token, body, isMultipart = false, signal, timeoutMs } = options
    const headers = new Headers()
    headers.set('Accept', 'application/json')
    headers.set('X-Request-Id', createCorrelationId())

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
    const attemptTimeoutMs =
      timeoutMs ??
      deps.defaultTimeoutMs ??
      (isMultipart
        ? DEFAULT_MULTIPART_TIMEOUT_MS
        : method === 'GET'
          ? DEFAULT_GET_ATTEMPT_TIMEOUT_MS
          : DEFAULT_REQUEST_TIMEOUT_MS)
    let markedWaking = false
    let attempt = 0

    try {
      while (true) {
        const timeoutController = new AbortController()
        let timedOut = false
        let attemptSignal: AbortSignal = timeoutController.signal
        const onCallerAbort = () => timeoutController.abort()

        if (signal) {
          if (signal.aborted) {
            throw new DOMException('The operation was aborted.', 'AbortError')
          }
          signal.addEventListener('abort', onCallerAbort, { once: true })
        }

        const attemptTimer =
          attemptTimeoutMs > 0
            ? setTimeout(() => {
                timedOut = true
                timeoutController.abort()
              }, attemptTimeoutMs)
            : undefined

        type AttemptOutcome =
          | { kind: 'retry'; waitMs: number }
          | { kind: 'no-content' }
          | { kind: 'response'; status: number; ok: boolean; text: string }

        let outcome: AttemptOutcome
        try {
          const response = await invokeFetch(url, {
            method,
            headers,
            body: resolvedBody,
            signal: attemptSignal,
          })

          if (allowRetry && isColdStartStatus(response.status)) {
            const elapsed = deps.nowMs() - startMs
            const remaining = maxWaitMs - elapsed
            if (remaining > 0 && attempt < RETRY_DELAYS_MS.length) {
              if (!markedWaking) {
                markedWaking = true
                setWakingDelta(1)
              }
              void response.body?.cancel?.().catch(() => {})
              outcome = { kind: 'retry', waitMs: Math.min(RETRY_DELAYS_MS[attempt], remaining) }
            } else {
              const text = await response.text()
              outcome = { kind: 'response', status: response.status, ok: response.ok, text }
            }
          } else if (response.status === 204) {
            outcome = { kind: 'no-content' }
          } else {
            const text = await response.text()
            outcome = { kind: 'response', status: response.status, ok: response.ok, text }
          }
        } catch (err) {
          const normalizedErr = timedOut
            ? new ApiError(504, 'Request timed out. Please check your connection and try again.')
            : err
          const retryableTimeout = timedOut && allowRetry
          if (allowRetry && (retryableTimeout || isTransientNetworkError(normalizedErr))) {
            const elapsed = deps.nowMs() - startMs
            const remaining = maxWaitMs - elapsed
            if (remaining > 0 && attempt < RETRY_DELAYS_MS.length) {
              if (!markedWaking) {
                markedWaking = true
                setWakingDelta(1)
              }
              outcome = { kind: 'retry', waitMs: Math.min(RETRY_DELAYS_MS[attempt], remaining) }
            } else if (markedWaking) {
              throw new ApiError(
                503,
                'Backend server did not finish waking up in time (~3 minutes). Click Retry Connection to try again.',
              )
            } else {
              throw normalizedErr
            }
          } else if (markedWaking) {
            throw new ApiError(
              503,
              'Backend server did not finish waking up in time (~3 minutes). Click Retry Connection to try again.',
            )
          } else {
            throw normalizedErr
          }
        } finally {
          if (attemptTimer !== undefined) {
            clearTimeout(attemptTimer)
          }
          signal?.removeEventListener('abort', onCallerAbort)
        }

        if (outcome.kind === 'retry') {
          attempt++
          await deps.sleepImpl(outcome.waitMs, signal)
          continue
        }

        if (outcome.kind === 'no-content') {
          return undefined as T
        }

        let parsed: unknown = null
        try {
          parsed = outcome.text ? JSON.parse(outcome.text) : null
        } catch {
          parsed = null
        }

        if (!outcome.ok) {
          const errPayload = (parsed || {}) as ApiErrorPayload
          const fallbackMsg = isColdStartStatus(outcome.status)
            ? 'Backend server is still waking up from sleep. Click Retry Connection in a few seconds.'
            : `Request failed with status ${outcome.status}`
          throw new ApiError(
            outcome.status,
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
