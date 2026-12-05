import assert from 'node:assert/strict'
import test from 'node:test'
import {
  AUTH_SYNC_CHANNEL_NAME,
  createCrossTabAuthSync,
  type BroadcastChannelLike,
} from './crossTabAuthSync.ts'

class MockBroadcastBus {
  private readonly peers = new Map<string, Set<MockChannel>>()

  connect(name: string): MockChannel {
    const channel = new MockChannel(this, name)
    let group = this.peers.get(name)
    if (!group) {
      group = new Set()
      this.peers.set(name, group)
    }
    group.add(channel)
    return channel
  }

  dispatch(name: string, sender: MockChannel, message: unknown): void {
    const group = this.peers.get(name)
    if (!group) return
    for (const peer of group) {
      if (peer !== sender && !peer.closed) {
        peer.deliver(message)
      }
    }
  }

  disconnect(name: string, channel: MockChannel): void {
    this.peers.get(name)?.delete(channel)
  }
}

class MockChannel implements BroadcastChannelLike {
  readonly sent: unknown[] = []
  closed = false
  private readonly listeners = new Set<(event: MessageEvent<unknown>) => void>()
  private readonly bus: MockBroadcastBus
  private readonly name: string

  constructor(bus: MockBroadcastBus, name: string) {
    this.bus = bus
    this.name = name
  }

  postMessage(message: unknown): void {
    this.sent.push(message)
    this.bus.dispatch(this.name, this, message)
  }

  deliver(data: unknown): void {
    const event = { data } as MessageEvent<unknown>
    for (const cb of this.listeners) {
      cb(event)
    }
  }

  close(): void {
    this.closed = true
    this.bus.disconnect(this.name, this)
  }

  addEventListener(_type: 'message', listener: (event: MessageEvent<unknown>) => void): void {
    this.listeners.add(listener)
  }

  removeEventListener(_type: 'message', listener: (event: MessageEvent<unknown>) => void): void {
    this.listeners.delete(listener)
  }
}

test('broadcastSignedOut emits only non-token metadata and signs out matching user/origin tab', () => {
  const bus = new MockBroadcastBus()
  let tabBSignedOut = 0
  let senderChannel: MockChannel | null = null
  let receiverChannel: MockChannel | null = null

  const syncA = createCrossTabAuthSync({
    tabId: 'tab-a',
    createChannel: (name) => {
      assert.equal(name, AUTH_SYNC_CHANNEL_NAME)
      senderChannel = bus.connect(name)
      return senderChannel
    },
    getCurrentSession: () => ({ user: { id: 'user-1' }, authOrigin: 'https://proj.supabase.co' }),
    getConfiguredAuthOrigin: () => 'https://proj.supabase.co',
    onRemoteSignedOut: () => {
      throw new Error('Sender tab must not trigger remote sign-out on itself')
    },
  })

  const syncB = createCrossTabAuthSync({
    tabId: 'tab-b',
    createChannel: (name) => {
      receiverChannel = bus.connect(name)
      return receiverChannel
    },
    getCurrentSession: () => ({ user: { id: 'user-1' }, authOrigin: 'https://proj.supabase.co' }),
    getConfiguredAuthOrigin: () => 'https://proj.supabase.co',
    onRemoteSignedOut: () => {
      tabBSignedOut++
    },
  })

  syncA.broadcastSignedOut('user-1', 'https://proj.supabase.co')

  assert.equal(senderChannel!.sent.length, 1)
  const sentPayload = senderChannel!.sent[0] as Record<string, unknown>
  assert.deepEqual(sentPayload, {
    type: 'auth:signed-out',
    userId: 'user-1',
    authOrigin: 'https://proj.supabase.co',
    senderTabId: 'tab-a',
  })
  assert.equal('accessToken' in sentPayload, false)
  assert.equal('refreshToken' in sentPayload, false)
  assert.equal(tabBSignedOut, 1)

  syncB.close()
  assert.equal(receiverChannel!.closed, true)

  // Messages after close() must be ignored cleanly
  syncA.broadcastSignedOut('user-1', 'https://proj.supabase.co')
  assert.equal(tabBSignedOut, 1)
  syncA.close()
})

test('ignores sign-out broadcasts for different user, different authOrigin, same tab, or malformed token payloads', () => {
  const bus = new MockBroadcastBus()
  let otherUserSignOuts = 0
  let otherOriginSignOuts = 0

  const sender = bus.connect(AUTH_SYNC_CHANNEL_NAME)

  const differentUserSync = createCrossTabAuthSync({
    tabId: 'tab-user-2',
    createChannel: (name) => bus.connect(name),
    getCurrentSession: () => ({ user: { id: 'user-2' }, authOrigin: 'https://proj.supabase.co' }),
    getConfiguredAuthOrigin: () => 'https://proj.supabase.co',
    onRemoteSignedOut: () => {
      otherUserSignOuts++
    },
  })

  const differentOriginSync = createCrossTabAuthSync({
    tabId: 'tab-local-supabase',
    createChannel: (name) => bus.connect(name),
    getCurrentSession: () => ({ user: { id: 'user-1' }, authOrigin: 'http://127.0.0.1:54321' }),
    getConfiguredAuthOrigin: () => 'http://127.0.0.1:54321',
    onRemoteSignedOut: () => {
      otherOriginSignOuts++
    },
  })

  // Broadcast for user-1 on remote Supabase -> neither tab should sign out
  sender.postMessage({
    type: 'auth:signed-out',
    userId: 'user-1',
    authOrigin: 'https://proj.supabase.co',
    senderTabId: 'tab-origin',
  })

  // Self-originating senderTabId -> ignored
  sender.postMessage({
    type: 'auth:signed-out',
    userId: 'user-2',
    authOrigin: 'https://proj.supabase.co',
    senderTabId: 'tab-user-2',
  })

  // Malformed payload carrying token-like keys -> rejected safely
  sender.postMessage({
    type: 'auth:signed-out',
    userId: 'user-2',
    authOrigin: 'https://proj.supabase.co',
    senderTabId: 'tab-evil',
    accessToken: 'secret',
  })

  assert.equal(otherUserSignOuts, 0)
  assert.equal(otherOriginSignOuts, 0)

  differentUserSync.close()
  differentOriginSync.close()
  sender.close()
})

test('gracefully operates as a no-op when BroadcastChannel is unavailable', () => {
  const sync = createCrossTabAuthSync({
    createChannel: () => null,
    getCurrentSession: () => ({ user: { id: 'user-1' }, authOrigin: 'https://proj.supabase.co' }),
    getConfiguredAuthOrigin: () => 'https://proj.supabase.co',
    onRemoteSignedOut: () => {},
  })

  sync.broadcastSignedOut('user-1', 'https://proj.supabase.co')
  sync.close()
})
