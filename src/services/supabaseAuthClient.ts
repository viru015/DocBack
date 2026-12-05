import { appEnv } from '../config/env.ts'

export const SESSION_KEY = 'docback_supabase_session_v1'
export const PKCE_VERIFIER_KEY = 'docback_supabase_pkce_v1'
export const OAUTH_CALLBACK_PATH = '/auth/callback'
export const DEFAULT_REAUTH_WINDOW_MS = 5 * 60 * 1000
const REFRESH_LEEWAY_MS = 60_000
const PKCE_TTL_MS = 15 * 60 * 1000

export type AuthProviderKind = 'password' | 'google'

export interface SupabaseAuthSession {
  accessToken: string
  refreshToken: string
  expiresAt: number
  authOrigin?: string
  authProvider?: AuthProviderKind
  reauthenticatedAt?: number
  user: {
    id: string
    email: string
  }
}

export class SessionExpiredError extends Error {
  readonly superseded: boolean

  constructor(
    message = 'Your session has expired. Please sign in again.',
    options?: { superseded?: boolean },
  ) {
    super(message)
    this.name = 'SessionExpiredError'
    this.superseded = Boolean(options?.superseded)
  }
}

export class OAuthCallbackError extends Error {
  readonly isCancelled: boolean
  readonly code?: string

  constructor(message: string, options?: { isCancelled?: boolean; code?: string }) {
    super(message)
    this.name = 'OAuthCallbackError'
    this.isCancelled = Boolean(options?.isCancelled)
    this.code = options?.code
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
  navigateTo?: (url: string) => void
  cryptoImpl?: Crypto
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

function defaultNavigateTo(url: string): void {
  if (typeof window !== 'undefined' && window.location) {
    window.location.assign(url)
  }
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

interface StoredPkceState {
  codeVerifier: string
  authOrigin: string
  redirectTo: string
  createdAt: number
  purpose?: 'signin' | 'reauth'
  expectedUserId?: string
  returnTo?: string
}

function decodeJwtPayload(accessToken: string): Record<string, unknown> | null {
  try {
    const parts = accessToken.split('.')
    if (parts.length !== 3 || !parts[1]) return null
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4)
    const parsed: unknown = JSON.parse(atob(padded))
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null
  } catch {
    return null
  }
}

function detectInteractiveProviderFromAmr(amr: unknown): AuthProviderKind | null {
  if (!Array.isArray(amr)) return null
  let latestProvider: AuthProviderKind | null = null
  let latestTimestamp = -1

  for (const entry of amr) {
    if (!entry || typeof entry !== 'object') continue
    const method = (entry as { method?: unknown }).method
    const candidate: AuthProviderKind | null =
      method === 'oauth' ? 'google' : method === 'password' ? 'password' : null
    if (!candidate) continue

    const rawTimestamp = (entry as { timestamp?: unknown }).timestamp
    const timestamp =
      typeof rawTimestamp === 'number' && Number.isFinite(rawTimestamp) ? rawTimestamp : 0
    if (timestamp >= latestTimestamp) {
      latestTimestamp = timestamp
      latestProvider = candidate
    }
  }
  return latestProvider
}

function detectAuthProvider(
  accessToken: string | undefined,
  userPayload: { app_metadata?: { provider?: string; providers?: string[] } } | undefined,
  fallback: AuthProviderKind,
): AuthProviderKind {
  // Prefer the active authentication method from JWT `amr` claims before account-level provider
  // metadata so users with linked email+Google identities get the provider used in this session.
  const claims = accessToken ? decodeJwtPayload(accessToken) : null
  if (claims) {
    const amrProvider = detectInteractiveProviderFromAmr(claims.amr)
    if (amrProvider) {
      return amrProvider
    }
  }

  const metaProvider = userPayload?.app_metadata?.provider
  if (metaProvider === 'google') return 'google'
  if (metaProvider === 'email') return 'password'

  if (claims) {
    const appMeta = claims.app_metadata
    if (appMeta && typeof appMeta === 'object') {
      const provider = (appMeta as { provider?: unknown }).provider
      if (provider === 'google') return 'google'
      if (provider === 'email') return 'password'
    }
  }

  return fallback
}

function buildSessionFromAuthPayload(
  data: {
    access_token?: string
    refresh_token?: string
    expires_at?: number
    expires_in?: number
    user?: {
      id?: string
      email?: string
      app_metadata?: { provider?: string; providers?: string[] }
    }
  },
  fallbackUser: { id: string; email: string },
  fallbackRefreshToken: string,
  nowMs: number,
  authOrigin?: string,
  fallbackProvider: AuthProviderKind = 'password',
  reauthenticatedAt?: number,
): SupabaseAuthSession {
  if (!data.access_token) {
    throw new SessionExpiredError('Supabase Auth did not return an access token.')
  }
  const expiresAt =
    typeof data.expires_at === 'number' && Number.isFinite(data.expires_at)
      ? data.expires_at
      : Math.floor(nowMs / 1000) + (typeof data.expires_in === 'number' ? data.expires_in : 3600)

  const authProvider = detectAuthProvider(data.access_token, data.user, fallbackProvider)

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || fallbackRefreshToken,
    expiresAt,
    ...(authOrigin ? { authOrigin } : {}),
    authProvider,
    ...(typeof reauthenticatedAt === 'number' ? { reauthenticatedAt } : {}),
    user: {
      id: data.user?.id || fallbackUser.id,
      email: data.user?.email || fallbackUser.email,
    },
  }
}

export function createSupabaseAuthClient(deps: SupabaseAuthClientDeps) {
  let sessionGeneration = 0
  let inFlightRefresh: Promise<SupabaseAuthSession> | null = null
  const inFlightOAuthExchanges = new Map<string, Promise<SupabaseAuthSession>>()
  const completedOAuthCodes = new Map<string, SupabaseAuthSession>()
  const oauthReturnToByCode = new Map<string, string>()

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
      const resolvedProvider: AuthProviderKind | undefined =
        parsed.authProvider === 'google' || parsed.authProvider === 'password'
          ? parsed.authProvider
          : detectAuthProvider(parsed.accessToken, undefined, 'password')

      return {
        accessToken: parsed.accessToken,
        refreshToken: parsed.refreshToken || '',
        expiresAt: parsed.expiresAt,
        ...(parsed.authOrigin ? { authOrigin: parsed.authOrigin } : {}),
        authProvider: resolvedProvider,
        ...(typeof parsed.reauthenticatedAt === 'number' && Number.isFinite(parsed.reauthenticatedAt)
          ? { reauthenticatedAt: parsed.reauthenticatedAt }
          : {}),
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

  function getSessionGeneration(): number {
    return sessionGeneration
  }

  function clearSession(): void {
    sessionGeneration++
    inFlightRefresh = null
    completedOAuthCodes.clear()
    oauthReturnToByCode.clear()
    const storage = deps.getStorage()
    if (!storage) return
    try {
      storage.removeItem(SESSION_KEY)
    } catch {
      // ignore
    }
  }

  function clearLocalAuthState(): void {
    clearPkceState()
    clearSession()
  }

  function getAuthProvider(): AuthProviderKind {
    const session = getStoredSession()
    if (!session) return 'password'
    return session.authProvider ?? detectAuthProvider(session.accessToken, undefined, 'password')
  }

  function hasRecentReauthentication(maxAgeMs = DEFAULT_REAUTH_WINDOW_MS): boolean {
    const session = getStoredSession()
    if (!session || typeof session.reauthenticatedAt !== 'number') {
      return false
    }
    const elapsed = deps.nowMs() - session.reauthenticatedAt
    return elapsed >= 0 && elapsed <= maxAgeMs
  }

  function clearPkceState(): void {
    const storage = deps.getStorage()
    if (!storage) return
    try {
      storage.removeItem(PKCE_VERIFIER_KEY)
    } catch {
      // ignore
    }
  }

  function getStoredPkceState(): StoredPkceState | null {
    const storage = deps.getStorage()
    if (!storage) return null
    try {
      const raw = storage.getItem(PKCE_VERIFIER_KEY)
      if (!raw) return null
      const parsed = JSON.parse(raw) as Partial<StoredPkceState>
      if (
        !parsed.codeVerifier ||
        !parsed.authOrigin ||
        typeof parsed.createdAt !== 'number'
      ) {
        storage.removeItem(PKCE_VERIFIER_KEY)
        return null
      }
      return {
        codeVerifier: parsed.codeVerifier,
        authOrigin: parsed.authOrigin,
        redirectTo: parsed.redirectTo || '',
        createdAt: parsed.createdAt,
        ...(parsed.purpose === 'reauth' ? { purpose: 'reauth' as const } : { purpose: 'signin' as const }),
        ...(typeof parsed.expectedUserId === 'string' && parsed.expectedUserId
          ? { expectedUserId: parsed.expectedUserId }
          : {}),
        ...(typeof parsed.returnTo === 'string' && parsed.returnTo ? { returnTo: parsed.returnTo } : {}),
      }
    } catch {
      storage.removeItem(PKCE_VERIFIER_KEY)
      return null
    }
  }

  async function generatePkcePair(): Promise<{ codeVerifier: string; codeChallenge: string }> {
    const cryptoApi =
      deps.cryptoImpl ?? (typeof globalThis !== 'undefined' ? globalThis.crypto : undefined)
    if (!cryptoApi?.getRandomValues || !cryptoApi?.subtle) {
      throw new Error('Browser Web Crypto API is unavailable for secure PKCE authentication.')
    }
    const randomBytes = new Uint8Array(32)
    cryptoApi.getRandomValues(randomBytes)
    const codeVerifier = toBase64Url(randomBytes)
    const encoded = new TextEncoder().encode(codeVerifier)
    const digest = await cryptoApi.subtle.digest('SHA-256', encoded)
    const codeChallenge = toBase64Url(new Uint8Array(digest))
    return { codeVerifier, codeChallenge }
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
    if (!inFlightRefresh) {
      const targetGeneration = sessionGeneration
      const executeRefresh = async (): Promise<SupabaseAuthSession> => {
        const current = getStoredSession()
        if (!current?.refreshToken) {
          if (sessionGeneration !== targetGeneration) {
            throw new SessionExpiredError('Your session was signed out.', { superseded: true })
          }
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
          if (sessionGeneration !== targetGeneration) {
            throw new SessionExpiredError('Your session was signed out.', { superseded: true })
          }
          // For preemptive refreshes before expiry, allow falling back to the unrejected access token.
          // If the caller supplied a rejected failedAccessToken matching current.accessToken, never treat it as usable.
          if (
            current.expiresAt * 1000 <= deps.nowMs() ||
            (failedAccessToken && current.accessToken === failedAccessToken)
          ) {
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

        if (sessionGeneration !== targetGeneration) {
          throw new SessionExpiredError('Your session was signed out.', { superseded: true })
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
          current.authProvider ?? 'password',
          current.reauthenticatedAt,
        )
        if (sessionGeneration !== targetGeneration) {
          throw new SessionExpiredError('Your session was signed out.', { superseded: true })
        }
        saveSession(rotated)
        return rotated
      }

      const refreshPromise = executeRefresh().finally(() => {
        if (inFlightRefresh === refreshPromise) {
          inFlightRefresh = null
        }
      })
      inFlightRefresh = refreshPromise
    }

    const resolved = await inFlightRefresh
    // Even if joined to an earlier preemptive in-flight refresh that fell back offline, never return a token already rejected with 401.
    if (failedAccessToken && resolved.accessToken === failedAccessToken) {
      throw new Error('Unable to reach authentication server to refresh your rejected session.')
    }
    return resolved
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

  interface AuthPayloadShape {
    access_token?: string
    refresh_token?: string
    expires_at?: number
    expires_in?: number
    user?: { id?: string; email?: string }
    error_description?: string
    msg?: string
  }

  async function parseAuthJsonPayload(
    res: Response,
  ): Promise<{ data: AuthPayloadShape | null; isMalformed: boolean }> {
    const rawText = await res.text().catch(() => '')
    if (!rawText.trim()) {
      return { data: null, isMalformed: true }
    }
    try {
      const parsed: unknown = JSON.parse(rawText)
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { data: null, isMalformed: true }
      }
      return { data: parsed as AuthPayloadShape, isMalformed: false }
    } catch {
      return { data: null, isMalformed: true }
    }
  }

  async function requestPasswordGrantSession(
    email: string,
    password: string,
    options?: {
      startGeneration: number
      cancelMessage: string
      invalidMessage: string
      reauthenticatedAt?: number
    },
  ): Promise<SupabaseAuthSession> {
    const startGeneration = options?.startGeneration ?? sessionGeneration
    const { supabaseUrl, supabaseAnonKey } = ensureAuthConfigured()
    const res = await invokeFetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        apikey: supabaseAnonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, password }),
    })
    const { data, isMalformed } = await parseAuthJsonPayload(res)
    if (sessionGeneration !== startGeneration) {
      throw new SessionExpiredError(
        options?.cancelMessage ?? 'Sign-in was cancelled because the session changed.',
        { superseded: true },
      )
    }
    if (!res.ok) {
      throw new Error(
        data?.error_description ||
          data?.msg ||
          (isMalformed
            ? 'Authentication service returned an unexpected response. Please try again.'
            : (options?.invalidMessage ?? 'Authentication failed.')),
      )
    }
    if (isMalformed || !data) {
      throw new Error('Authentication service returned an unexpected response. Please try again.')
    }
    return buildSessionFromAuthPayload(
      data,
      { id: data.user?.id || '', email: data.user?.email || email },
      '',
      deps.nowMs(),
      supabaseUrl,
      'password',
      options?.reauthenticatedAt,
    )
  }

  async function signInWithPassword(email: string, password: string): Promise<SupabaseAuthSession> {
    const startGeneration = sessionGeneration
    const session = await requestPasswordGrantSession(email, password, {
      startGeneration,
      cancelMessage: 'Sign-in was cancelled because the session changed.',
      invalidMessage: 'Authentication failed.',
    })
    if (sessionGeneration !== startGeneration) {
      throw new SessionExpiredError('Sign-in was cancelled because the session changed.', {
        superseded: true,
      })
    }
    sessionGeneration++
    inFlightRefresh = null
    saveSession(session)
    return session
  }

  async function reauthenticateWithPassword(password: string): Promise<SupabaseAuthSession> {
    const current = getStoredSession()
    if (!current || !current.user.email) {
      throw new SessionExpiredError('Authentication session required.')
    }
    if (!password) {
      throw new Error('Please enter your current password.')
    }
    const startGeneration = sessionGeneration
    const session = await requestPasswordGrantSession(current.user.email, password, {
      startGeneration,
      cancelMessage: 'Reauthentication was cancelled because the session changed.',
      invalidMessage: 'Current password verification failed.',
      reauthenticatedAt: deps.nowMs(),
    })
    if (current.user.id && session.user.id && session.user.id !== current.user.id) {
      throw new Error('Authenticated user identity mismatch during reauthentication.')
    }
    if (sessionGeneration !== startGeneration) {
      throw new SessionExpiredError('Reauthentication was cancelled because the session changed.', {
        superseded: true,
      })
    }
    sessionGeneration++
    inFlightRefresh = null
    saveSession(session)
    return session
  }

  async function signUp(
    fullName: string,
    email: string,
    password: string,
  ): Promise<SupabaseAuthSession | null> {
    const startGeneration = sessionGeneration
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
    const { data, isMalformed } = await parseAuthJsonPayload(res)
    if (sessionGeneration !== startGeneration) {
      throw new SessionExpiredError('Sign-up was cancelled because the session changed.')
    }
    if (!res.ok) {
      throw new Error(
        data?.msg ||
          data?.error_description ||
          (isMalformed
            ? 'Registration service returned an unexpected response. Please try again.'
            : 'Registration failed.'),
      )
    }
    if (isMalformed || !data) {
      throw new Error('Registration service returned an unexpected response. Please try again.')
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
    if (sessionGeneration !== startGeneration) {
      throw new SessionExpiredError('Sign-up was cancelled because the session changed.')
    }
    sessionGeneration++
    inFlightRefresh = null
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

  async function beginGoogleOAuthFlow(options: {
    redirectPath: string
    purpose: 'signin' | 'reauth'
    expectedUserId?: string
    returnTo?: string
    prompt?: string
  }): Promise<string> {
    const { supabaseUrl } = ensureAuthConfigured()
    const origin = deps.getOrigin()
    if (!origin) {
      throw new Error('Browser origin is unavailable to construct the OAuth callback URL.')
    }
    const storage = deps.getStorage()
    if (!storage) {
      throw new Error('Browser storage is unavailable to persist PKCE verification state.')
    }

    const redirectTo = new URL(options.redirectPath, origin).toString()
    const { codeVerifier, codeChallenge } = await generatePkcePair()

    const pkceState: StoredPkceState = {
      codeVerifier,
      authOrigin: supabaseUrl,
      redirectTo,
      createdAt: deps.nowMs(),
      purpose: options.purpose,
      ...(options.expectedUserId ? { expectedUserId: options.expectedUserId } : {}),
      ...(options.returnTo ? { returnTo: options.returnTo } : {}),
    }
    storage.setItem(PKCE_VERIFIER_KEY, JSON.stringify(pkceState))

    const authorizeUrl = new URL(`${supabaseUrl}/auth/v1/authorize`)
    authorizeUrl.searchParams.set('provider', 'google')
    authorizeUrl.searchParams.set('redirect_to', redirectTo)
    authorizeUrl.searchParams.set('code_challenge', codeChallenge)
    authorizeUrl.searchParams.set('code_challenge_method', 's256')
    if (options.prompt) {
      authorizeUrl.searchParams.set('prompt', options.prompt)
    }

    const finalUrl = authorizeUrl.toString()
    const navigate = deps.navigateTo ?? defaultNavigateTo
    navigate(finalUrl)
    return finalUrl
  }

  async function startGoogleOAuth(redirectPath = OAUTH_CALLBACK_PATH): Promise<string> {
    return beginGoogleOAuthFlow({
      redirectPath,
      purpose: 'signin',
    })
  }

  async function startGoogleReauthentication(
    returnToPath = '/settings?reauth=delete-account',
  ): Promise<string> {
    const current = getStoredSession()
    if (!current?.user.id) {
      throw new SessionExpiredError('Authentication session required.')
    }
    return beginGoogleOAuthFlow({
      redirectPath: OAUTH_CALLBACK_PATH,
      purpose: 'reauth',
      expectedUserId: current.user.id,
      returnTo: returnToPath,
      prompt: 'select_account',
    })
  }

  function getPostOAuthRedirect(callbackUrl: string): string {
    try {
      const parsedUrl = new URL(callbackUrl)
      const authCode = parsedUrl.searchParams.get('code')?.trim()
      if (!authCode) return '/dashboard'
      const { supabaseUrl } = ensureAuthConfigured()
      return oauthReturnToByCode.get(`${supabaseUrl}:${authCode}`) ?? '/dashboard'
    } catch {
      return '/dashboard'
    }
  }

  async function completeOAuthCallback(callbackUrl: string): Promise<SupabaseAuthSession> {
    let parsedUrl: URL
    try {
      parsedUrl = new URL(callbackUrl)
    } catch {
      throw new OAuthCallbackError('Invalid OAuth callback URL.')
    }

    const queryParams = parsedUrl.searchParams
    const rawHash = parsedUrl.hash.startsWith('#') ? parsedUrl.hash.slice(1) : parsedUrl.hash
    const hashParams = new URLSearchParams(rawHash)

    const errorParam = queryParams.get('error') || hashParams.get('error')
    const errorCode = queryParams.get('error_code') || hashParams.get('error_code') || undefined
    const errorDescription =
      queryParams.get('error_description') || hashParams.get('error_description')

    if (errorParam || errorCode || errorDescription) {
      clearPkceState()
      if (errorParam === 'access_denied') {
        throw new OAuthCallbackError(
          'Google sign-in was cancelled. You can try again or sign in with email and password.',
          { isCancelled: true, code: errorCode || errorParam },
        )
      }
      throw new OAuthCallbackError(
        errorDescription || 'Google authentication failed. Please try signing in again.',
        { isCancelled: false, code: errorCode || errorParam || undefined },
      )
    }

    const authCode = queryParams.get('code')?.trim()
    if (!authCode) {
      throw new OAuthCallbackError(
        'Missing authorization code in OAuth callback. Please start Google sign-in again.',
      )
    }

    const { supabaseUrl, supabaseAnonKey } = ensureAuthConfigured()
    const cacheKey = `${supabaseUrl}:${authCode}`

    const completed = completedOAuthCodes.get(cacheKey)
    if (completed) {
      return completed
    }
    const existingExchange = inFlightOAuthExchanges.get(cacheKey)
    if (existingExchange) {
      return existingExchange
    }

    const startGeneration = sessionGeneration
    const executeExchange = async (): Promise<SupabaseAuthSession> => {
      const pkce = getStoredPkceState()
      if (!pkce) {
        throw new OAuthCallbackError(
          'Google sign-in verification state is missing or expired. Please start sign-in again.',
        )
      }
      if (pkce.authOrigin !== supabaseUrl) {
        clearPkceState()
        throw new OAuthCallbackError(
          'The Supabase authentication origin changed during Google sign-in. Please try again.',
        )
      }
      if (deps.nowMs() - pkce.createdAt > PKCE_TTL_MS) {
        clearPkceState()
        throw new OAuthCallbackError('Your Google sign-in attempt expired. Please try again.')
      }

      let res: Response
      try {
        res = await invokeFetch(`${supabaseUrl}/auth/v1/token?grant_type=pkce`, {
          method: 'POST',
          headers: {
            apikey: supabaseAnonKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            auth_code: authCode,
            code_verifier: pkce.codeVerifier,
          }),
        })
      } catch {
        if (sessionGeneration !== startGeneration) {
          throw new OAuthCallbackError('Google authentication was cancelled because the session changed.', {
            isCancelled: true,
          })
        }
        throw new OAuthCallbackError(
          'Unable to reach the authentication server to complete Google sign-in.',
        )
      }

      const data = (await res.json().catch(() => ({}))) as {
        access_token?: string
        refresh_token?: string
        expires_at?: number
        expires_in?: number
        user?: { id?: string; email?: string }
        error?: string
        error_description?: string
        msg?: string
      }

      if (sessionGeneration !== startGeneration) {
        throw new OAuthCallbackError('Google authentication was cancelled because the session changed.', {
          isCancelled: true,
        })
      }

      if (!res.ok) {
        if (res.status >= 400 && res.status < 500) {
          clearPkceState()
        }
        throw new OAuthCallbackError(
          data.error_description ||
            data.msg ||
            'Unable to complete Google authentication. Please try again.',
          { code: data.error },
        )
      }

      const isReauth = pkce.purpose === 'reauth'
      const session = buildSessionFromAuthPayload(
        data,
        { id: data.user?.id || '', email: data.user?.email || '' },
        '',
        deps.nowMs(),
        supabaseUrl,
        'google',
        isReauth ? deps.nowMs() : undefined,
      )
      if (isReauth) {
        const expectedUserId = typeof pkce.expectedUserId === 'string' ? pkce.expectedUserId.trim() : ''
        const returnedUserId = typeof data.user?.id === 'string' ? data.user.id.trim() : ''
        if (!expectedUserId || !returnedUserId || returnedUserId !== expectedUserId) {
          clearPkceState()
          throw new OAuthCallbackError(
            'Unable to verify your Google account identity for reauthentication. Please sign in with your current account to confirm deletion.',
          )
        }
      }
      if (sessionGeneration !== startGeneration) {
        throw new OAuthCallbackError('Google authentication was cancelled because the session changed.', {
          isCancelled: true,
        })
      }
      sessionGeneration++
      inFlightRefresh = null
      clearPkceState()
      saveSession(session)
      if (completedOAuthCodes.size > 10) {
        completedOAuthCodes.clear()
        oauthReturnToByCode.clear()
      }
      completedOAuthCodes.set(cacheKey, session)
      oauthReturnToByCode.set(cacheKey, isReauth ? (pkce.returnTo || '/settings?reauth=delete-account') : '/dashboard')
      return session
    }

    const promise = executeExchange().finally(() => {
      inFlightOAuthExchanges.delete(cacheKey)
    })
    inFlightOAuthExchanges.set(cacheKey, promise)
    return promise
  }

  async function signOut(accessToken?: string): Promise<void> {
    const tokenToRevoke = accessToken || getStoredSession()?.accessToken
    // Clear PKCE and local session synchronously before any remote request so reloads or in-flight refreshes cannot restore it.
    clearPkceState()
    clearSession()

    const { supabaseUrl, supabaseAnonKey } = deps.getConfig()
    if (supabaseUrl && supabaseAnonKey && tokenToRevoke) {
      try {
        await invokeFetch(`${supabaseUrl.replace(/\/+$/, '')}/auth/v1/logout`, {
          method: 'POST',
          headers: {
            apikey: supabaseAnonKey,
            Authorization: `Bearer ${tokenToRevoke}`,
          },
        })
      } catch {
        // Always keep local session cleared even if remote logout fails
      }
    }
  }

  return {
    getSessionGeneration,
    getAuthProvider,
    hasRecentReauthentication,
    getStoredSession,
    hasValidOrRefreshableSession,
    saveSession,
    clearSession,
    clearLocalAuthState,
    refreshSession,
    ensureFreshSession,
    signInWithPassword,
    reauthenticateWithPassword,
    signUp,
    recoverPassword,
    startGoogleOAuth,
    startGoogleReauthentication,
    completeOAuthCallback,
    getPostOAuthRedirect,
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
