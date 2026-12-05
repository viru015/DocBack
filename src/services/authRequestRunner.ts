import { ApiError } from './apiClient.ts'
import { SessionExpiredError, type SupabaseAuthSession } from './supabaseAuthClient.ts'

export class StaleAuthOperationError extends Error {
  constructor(message = 'Authentication session changed while request was in flight.') {
    super(message)
    this.name = 'StaleAuthOperationError'
  }
}

export function isStaleAuthOperationError(error: unknown): boolean {
  return error instanceof StaleAuthOperationError
}

/**
 * Maps an error caught by a UI action into a displayable message, suppressing
 * `StaleAuthOperationError` so post-logout in-flight cancellations never show
 * misleading error banners.
 */
export function getUserFacingActionError(error: unknown, fallbackMessage: string): string | null {
  if (isStaleAuthOperationError(error)) {
    return null
  }
  return error instanceof Error ? error.message : fallbackMessage
}

/**
 * Handles a rejected promise for a UI action whose genuine error toast or
 * validation alert has already been surfaced by `AppStateContext`.
 * Suppresses `StaleAuthOperationError` and prevents unhandled rejections
 * without emitting duplicate error toasts.
 */
export function ignoreAlreadyReportedActionError(error: unknown): void {
  if (isStaleAuthOperationError(error)) {
    return
  }
  void getUserFacingActionError(error, 'Operation failed.')
}

export interface AuthRequestRunnerDeps {
  ensureFreshSession: () => Promise<SupabaseAuthSession>
  refreshSession: (failedAccessToken?: string) => Promise<SupabaseAuthSession>
  getGeneration: () => number
}

/**
 * Executes an authenticated API operation with a fresh Supabase access token.
 * On 401 Unauthorized, refreshes the session once (using single-flight coordination)
 * and retries the operation at most once. Guards against stale responses or retries
 * resolving after a user logs out or switches accounts.
 */
export function createAuthRequestRunner(deps: AuthRequestRunnerDeps) {
  return async function runWithAuth<T>(operation: (token: string) => Promise<T>): Promise<T> {
    const startedGeneration = deps.getGeneration()
    const isStaleError = (err: unknown): boolean => {
      if (err instanceof SessionExpiredError) {
        return err.superseded
      }
      return deps.getGeneration() !== startedGeneration
    }

    let session: SupabaseAuthSession
    try {
      session = await deps.ensureFreshSession()
    } catch (err) {
      if (isStaleError(err)) {
        throw new StaleAuthOperationError()
      }
      throw err
    }
    if (deps.getGeneration() !== startedGeneration) {
      throw new StaleAuthOperationError()
    }

    try {
      const result = await operation(session.accessToken)
      if (deps.getGeneration() !== startedGeneration) {
        throw new StaleAuthOperationError()
      }
      return result
    } catch (err) {
      if (deps.getGeneration() !== startedGeneration) {
        throw new StaleAuthOperationError()
      }
      if (err instanceof ApiError && err.status === 401) {
        let refreshed: SupabaseAuthSession
        try {
          refreshed = await deps.refreshSession(session.accessToken)
        } catch (refreshErr) {
          if (isStaleError(refreshErr)) {
            throw new StaleAuthOperationError()
          }
          throw refreshErr
        }
        if (deps.getGeneration() !== startedGeneration) {
          throw new StaleAuthOperationError()
        }
        if (!refreshed.accessToken) {
          throw new SessionExpiredError()
        }
        if (refreshed.accessToken === session.accessToken) {
          throw new Error('Authentication refresh did not yield a new access token.')
        }
        const retryResult = await operation(refreshed.accessToken)
        if (deps.getGeneration() !== startedGeneration) {
          throw new StaleAuthOperationError()
        }
        return retryResult
      }
      throw err
    }
  }
}
