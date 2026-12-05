import { appEnv } from '../config/env.ts'

export const SESSION_KEY = 'docback_supabase_session_v1'
const REFRESH_LEEWAY_MS = 60_000

export interface SupabaseAuthSession {
  accessToken: string
  refreshToken: string
  expiresAt: number
  authOrigin?: string
  user: {
    id: string
    email: string
  }
}

export class SessionExpiredError extends Error {
  constructor(message = 'Your session has expired. Please sign in again.') {
    super(message)
    this.name = 'SessionExpiredError'
  }
}

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export interface SupabaseAuthClientDeps {
  getConfig: () => { supabaseUrl: string; supabaseAnonKey: string }
  getStorage: () => StorageLike | null
  fetchImpl: typeof fetch
  nowMs: () => number
  getOrigin: () => string | null
}

function resolveBrowserStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null
  } catch {
    return null
  }
}

function resolveBrowserOrigin(): string | null {
  try {
    return typeof window !== 'undefined' && window.location?.origin ? window.location.origin : null
  } catch {
    return null
  }
}

function buildSessionFromAuthPayload(
  data: {
    access_token?: string
    refresh_token?: string
    expires_at?: number
    expires_in?: number
    user?: { id?: string; email?: string }
  },
  fallbackUser: { id: string; email: string },
  fallbackRefreshToken: string,
  nowMs: number,
  authOrigin?: string,
): SupabaseAuthSession {
  if (!data.access_token) {
    throw new SessionExpiredError('Supabase Auth did not return an access token.')
  }
  const expiresAt =
    typeof data.expires_at === 'number' && Number.isFinite(data.expires_at)
      ? data.expires_at
      : Math.floor(nowMs / 1000) + (typeof data.expires_in === 'number' ? data.expires_in : 3600)

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || fallbackRefreshToken,
    expiresAt,
    ...(authOrigin ? { authOrigin } : {}),
    user: {
      id: data.user?.id || fallbackUser.id,
      email: data.user?.email || fallbackUser.email,
    },
  }
}

export function createSupabaseAuthClient(deps: SupabaseAuthClientDeps) {
  let inFlightRefresh: Promise<SupabaseAuthSession> | null = null

  // Native browser Window.fetch throws "Illegal invocation" when invoked as a property of `deps`.
  const invokeFetch: typeof fetch = (input, init) => deps.fetchImpl.call(globalThis, input, init)

  function ensureAuthConfigured(): { supabaseUrl: string; supabaseAnonKey: string } {
    const { supabaseUrl, supabaseAnonKey } = deps.getConfig()
    if (!supabaseUrl || !supabaseAnonKey) {
      throw new Error(
        'Supabase Auth is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.',
      )
    }
    return {
      supabaseUrl: supabaseUrl.replace(/\/+$/, ''),
      supabaseAnonKey,
    }
  }

  function currentAuthOrigin(): string {
    return (deps.getConfig().supabaseUrl || '').replace(/\/+$/, '')
  }

  function getStoredSession(): SupabaseAuthSession | null {
    const storage = deps.getStorage()
    if (!storage) return null
    try {
      const raw = storage.getItem(SESSION_KEY)
      if (!raw) return null
      const parsed = JSON.parse(raw) as Partial<SupabaseAuthSession>
      if (!parsed.accessToken || typeof parsed.expiresAt !== 'number' || !parsed.user?.id) {
        storage.removeItem(SESSION_KEY)
        return null
      }
      const activeOrigin = currentAuthOrigin()
      if (parsed.authOrigin && activeOrigin && parsed.authOrigin !== activeOrigin) {
        storage.removeItem(SESSION_KEY)
        return null
      }
      // If access token is already expired and there is no refresh token, purge stale session
      if (parsed.expiresAt * 1000 <= deps.nowMs() && !parsed.refreshToken) {
        storage.removeItem(SESSION_KEY)
        return null
      }
      return {
        accessToken: parsed.accessToken,
        refreshToken: parsed.refreshToken || '',
        expiresAt: parsed.expiresAt,
        ...(parsed.authOrigin ? { authOrigin: parsed.authOrigin } : {}),
        user: {
          id: parsed.user.id,
          email: parsed.user.email || '',
        },
      }
    } catch {
      storage.removeItem(SESSION_KEY)
      return null
    }
  }

  function saveSession(session: SupabaseAuthSession): void {
    const storage = deps.getStorage()
    if (!storage) return
    try {
      storage.setItem(SESSION_KEY, JSON.stringify(session))
    } catch {
      // Ignore storage quota or private mode errors gracefully
    }
  }

  function clearSession(): void {
    const storage = deps.getStorage()
    if (!storage) return
    try {
      storage.removeItem(SESSION_KEY)
    } catch {
      // ignore
    }
  }

  function hasValidOrRefreshableSession(): boolean {
    const session = getStoredSession()
    if (!session) return false
    return session.expiresAt * 1000 > deps.nowMs() || Boolean(session.refreshToken)
  }

  async function refreshSession(failedAccessToken?: string): Promise<SupabaseAuthSession> {
    const existing = getStoredSession()
    if (
      failedAccessToken &&
      existing &&
      existing.accessToken !== failedAccessToken &&
      existing.expiresAt * 1000 - deps.nowMs() > REFRESH_LEEWAY_MS
    ) {
      return existing
    }
    if (inFlightRefresh) {
      return inFlightRefresh
    }

    const executeRefresh = async (): Promise<SupabaseAuthSession> => {
      const current = getStoredSession()
      if (!current?.refreshToken) {
        clearSession()
        throw new SessionExpiredError('No refresh token available. Please sign in again.')
      }

      const { supabaseUrl, supabaseAnonKey } = ensureAuthConfigured()
      let res: Response
      try {
        res = await invokeFetch(`${supabaseUrl}/auth/v1/token?grant_type=refresh_token`, {
          method: 'POST',
          headers: {
            apikey: supabaseAnonKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ refresh_token: current.refreshToken }),
        })
      } catch {
        // Network error should not permanently wipe an otherwise valid refresh token if access token still works,
        // unless access token is already expired.
        if (current.expiresAt * 1000 <= deps.nowMs()) {
          throw new Error('Unable to reach authentication server to refresh your session.')
        }
        return current
      }

      const data = (await res.json().catch(() => ({}))) as {
        access_token?: string
        refresh_token?: string
        expires_at?: number
        expires_in?: number
        user?: { id?: string; email?: string }
        error_description?: string
        msg?: string
      }

      if (!res.ok) {
        if (res.status === 400 || res.status === 401 || res.status === 403) {
          clearSession()
          throw new SessionExpiredError(
            data.error_description || data.msg || 'Your session has expired. Please sign in again.',
          )
        }
        throw new Error(
          data.error_description || data.msg || 'Temporary authentication refresh failure.',
        )
      }

      const rotated = buildSessionFromAuthPayload(
        data,
        current.user,
        current.refreshToken,
        deps.nowMs(),
        supabaseUrl,
      )
      saveSession(rotated)
      return rotated
    }

    inFlightRefresh = executeRefresh().finally(() => {
      inFlightRefresh = null
    })
    return inFlightRefresh
  }

  async function ensureFreshSession(): Promise<SupabaseAuthSession> {
    const current = getStoredSession()
    if (!current) {
      throw new SessionExpiredError('Authentication session required.')
    }
    const expiresAtMs = current.expiresAt * 1000
    if (expiresAtMs - deps.nowMs() > REFRESH_LEEWAY_MS) {
      return current
    }
    return refreshSession()
  }

  async function signInWithPassword(email: string, password: string): Promise<SupabaseAuthSession> {
    const { supabaseUrl, supabaseAnonKey } = ensureAuthConfigured()
    const res = await invokeFetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        apikey: supabaseAnonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, password }),
    })
    const data = await res.json()
    if (!res.ok) {
      throw new Error(data.error_description || data.msg || 'Authentication failed.')
    }
    const session = buildSessionFromAuthPayload(
      data,
      { id: data.user?.id || '', email: data.user?.email || email },
      '',
      deps.nowMs(),
      supabaseUrl,
    )
    saveSession(session)
    return session
  }

  async function signUp(
    fullName: string,
    email: string,
    password: string,
  ): Promise<SupabaseAuthSession | null> {
    const { supabaseUrl, supabaseAnonKey } = ensureAuthConfigured()
    const origin = deps.getOrigin()
    const redirectParam = origin ? `?redirect_to=${encodeURIComponent(`${origin}/login`)}` : ''
    const res = await invokeFetch(`${supabaseUrl}/auth/v1/signup${redirectParam}`, {
      method: 'POST',
      headers: {
        apikey: supabaseAnonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email,
        password,
        data: { full_name: fullName },
      }),
    })
    const data = await res.json()
    if (!res.ok) {
      throw new Error(data.msg || data.error_description || 'Registration failed.')
    }
    if (!data.access_token) {
      return null
    }
    const session = buildSessionFromAuthPayload(
      data,
      { id: data.user?.id || '', email: data.user?.email || email },
      '',
      deps.nowMs(),
      supabaseUrl,
    )
    saveSession(session)
    return session
  }

  async function recoverPassword(email: string): Promise<void> {
    const { supabaseUrl, supabaseAnonKey } = ensureAuthConfigured()
    const origin = deps.getOrigin()
    const redirectParam = origin ? `?redirect_to=${encodeURIComponent(`${origin}/login`)}` : ''
    const res = await invokeFetch(`${supabaseUrl}/auth/v1/recover${redirectParam}`, {
      method: 'POST',
      headers: {
        apikey: supabaseAnonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email }),
    })
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      throw new Error(data.msg || data.error_description || 'Password recovery request failed.')
    }
  }

  async function signOut(accessToken?: string): Promise<void> {
    const { supabaseUrl, supabaseAnonKey } = deps.getConfig()
    if (supabaseUrl && supabaseAnonKey && accessToken) {
      try {
        await invokeFetch(`${supabaseUrl.replace(/\/+$/, '')}/auth/v1/logout`, {
          method: 'POST',
          headers: {
            apikey: supabaseAnonKey,
            Authorization: `Bearer ${accessToken}`,
          },
        })
      } catch {
        // Always clear local session even if remote logout fails
      }
    }
    clearSession()
  }

  return {
    getStoredSession,
    hasValidOrRefreshableSession,
    saveSession,
    clearSession,
    refreshSession,
    ensureFreshSession,
    signInWithPassword,
    signUp,
    recoverPassword,
    signOut,
  }
}

export const supabaseAuthClient = createSupabaseAuthClient({
  getConfig: () => ({
    supabaseUrl: appEnv.supabaseUrl,
    supabaseAnonKey: appEnv.supabaseAnonKey,
  }),
  getStorage: resolveBrowserStorage,
  fetchImpl: (input, init) => globalThis.fetch(input, init),
  nowMs: () => Date.now(),
  getOrigin: resolveBrowserOrigin,
})
