export const AUTH_SYNC_CHANNEL_NAME = 'docback_auth_sync_v1'

export interface AuthSignedOutEvent {
  type: 'auth:signed-out'
  userId: string
  authOrigin: string
  senderTabId: string
}

export interface BroadcastChannelLike {
  postMessage(message: unknown): void
  close(): void
  addEventListener(type: 'message', listener: (event: MessageEvent<unknown>) => void): void
  removeEventListener(type: 'message', listener: (event: MessageEvent<unknown>) => void): void
}

export interface CrossTabAuthSyncDeps {
  createChannel?: (name: string) => BroadcastChannelLike | null
  tabId?: string
  getCurrentSession: () => { user: { id: string }; authOrigin?: string } | null
  getConfiguredAuthOrigin: () => string
  onRemoteSignedOut: () => void
}

function createDefaultTabId(): string {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID()
  }
  return `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function defaultCreateChannel(name: string): BroadcastChannelLike | null {
  if (typeof globalThis === 'undefined' || typeof globalThis.BroadcastChannel !== 'function') {
    return null
  }
  try {
    return new globalThis.BroadcastChannel(name)
  } catch {
    return null
  }
}

export function normalizeAuthOrigin(origin?: string | null): string {
  return (origin || '').trim().replace(/\/+$/, '')
}

/**
 * Validates that an incoming cross-tab event is strictly a non-token sign-out notice
 * matching the same authenticated user and Supabase authOrigin in another tab.
 */
export function isMatchingSignedOutEvent(
  payload: unknown,
  currentSession: { user: { id: string }; authOrigin?: string } | null,
  configuredAuthOrigin: string,
  currentTabId: string,
): payload is AuthSignedOutEvent {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return false
  }
  const record = payload as Record<string, unknown>
  if (
    'accessToken' in record ||
    'refreshToken' in record ||
    'access_token' in record ||
    'refresh_token' in record
  ) {
    return false
  }
  if (record.type !== 'auth:signed-out') {
    return false
  }
  if (typeof record.userId !== 'string' || !record.userId.trim()) {
    return false
  }
  if (typeof record.senderTabId !== 'string' || !record.senderTabId.trim()) {
    return false
  }
  if (record.senderTabId === currentTabId) {
    return false
  }
  if (typeof record.authOrigin !== 'string') {
    return false
  }
  if (!currentSession?.user?.id) {
    return false
  }
  if (currentSession.user.id !== record.userId) {
    return false
  }

  const expectedOrigin = normalizeAuthOrigin(currentSession.authOrigin || configuredAuthOrigin)
  const eventOrigin = normalizeAuthOrigin(record.authOrigin)
  if (expectedOrigin && eventOrigin !== expectedOrigin) {
    return false
  }
  return true
}

export function createCrossTabAuthSync(deps: CrossTabAuthSyncDeps) {
  const tabId = deps.tabId || createDefaultTabId()
  const channelFactory = deps.createChannel ?? defaultCreateChannel
  const channel = channelFactory(AUTH_SYNC_CHANNEL_NAME)
  let closed = false

  const handleMessage = (event: MessageEvent<unknown>) => {
    if (closed) return
    const current = deps.getCurrentSession()
    if (
      isMatchingSignedOutEvent(
        event.data,
        current,
        deps.getConfiguredAuthOrigin(),
        tabId,
      )
    ) {
      deps.onRemoteSignedOut()
    }
  }

  if (channel) {
    channel.addEventListener('message', handleMessage)
  }

  function broadcastSignedOut(userId: string, authOrigin?: string | null): void {
    if (closed || !channel || !userId.trim()) return
    const safeOrigin = normalizeAuthOrigin(authOrigin || deps.getConfiguredAuthOrigin())
    const event: AuthSignedOutEvent = {
      type: 'auth:signed-out',
      userId: userId.trim(),
      authOrigin: safeOrigin,
      senderTabId: tabId,
    }
    try {
      channel.postMessage(event)
    } catch {
      // Ignore closed or browser-restricted channel failures safely
    }
  }

  function close(): void {
    if (closed) return
    closed = true
    if (channel) {
      try {
        channel.removeEventListener('message', handleMessage)
        channel.close()
      } catch {
        // Ignore cleanup errors
      }
    }
  }

  return {
    broadcastSignedOut,
    close,
  }
}
