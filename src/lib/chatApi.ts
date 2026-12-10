
import {
  MASTER_CREATOR_ADMIN_DISPLAY_NAME,
  MASTER_CREATOR_ADMIN_EMAIL,
  MASTER_CREATOR_ADMIN_HANDLE,
  clearMastiBaseChat,
  deleteMastiBaseNotifications,
  getCachedMastiBaseAliases,
  getMastiBaseChatConversation,
  getMastiBaseChatNotifications,
  getMastiBaseChatThreads,
  getMastiBaseCreators,
  isMasterCreatorAdminIdentity,
  isPlaceholderActorValue,
  lookupMastiBaseUser,
  markMastiBaseChatMessageRead,
  normalizeMastiAvatarUrl,
  resolveMasterAdminAvatar,
  saveMastiBaseUidMapping,
  sendMastiBaseChatMessage,
} from './mastiBase';

export interface PeerActivity {
  id?: string;
  peerId: string;
  unreadMessage: boolean;
  unreadCall: boolean;
  lastMessageAt?: string;
}

export interface RemoteChatMessage {
  id: string;
  clientId?: string;
  conversationId: string;
  senderId: string;
  senderAliases?: string[];
  senderName?: string;
  senderAvatar?: string;
  recipientId: string;
  recipientAliases?: string[];
  recipientName?: string;
  recipientAvatar?: string;
  text: string;
  createdAt: string;
  read?: boolean;
  sent?: boolean;
  pending?: boolean;
  isMine?: boolean;
}

export interface ChatConversationSummary {
  id: string;
  conversationId: string;
  conversationIds?: string[];
  notificationIds?: string[];
  peerId: string;
  peerName: string;
  peerAvatar: string;
  peerUserId?: string;
  peerEmail?: string;
  peerAuthId?: string;
  peerAliases?: string[];
  isOnline?: boolean;
  lastMessage: string;
  lastMessageAt: string;
  lastSenderIsMine?: boolean;
  hasUnreadIncoming?: boolean;
  participants?: string[];
  unreadCount?: number;
}

export interface DirectoryUser {
  primaryId: string;
  userId: string;
  name: string;
  avatar: string;
  email?: string;
  authUid?: string;
  mastiBaseUserId?: string;
  aliases: string[];
  isVerified?: boolean;
  isOnline?: boolean;
  lastSeenAt?: string;
}

const normalizeHandle = (id: unknown): string =>
  String(id ?? '')
    .trim()
    .replace(/^@+/, '')
    .toLowerCase();

export const chatConversationId = (id1: string, id2: string): string =>
  [normalizeHandle(id1), normalizeHandle(id2)].sort().join('__');

const isCapacitorNativeRuntime = (): boolean => {
  if (typeof window === 'undefined') return false;
  const w = window as any;
  return Boolean(w.Capacitor?.isNativePlatform?.() || w.AndroidBridge);
};

const PLACEHOLDER_CHAT_PEERS = new Set([
  '',
  'guest',
  'usr_anonymous',
  'anonymous',
  'local_user',
  'creator',
  'newuser',
  'user',
  'masti user',
  'masti creator',
  'someone',
  'user@masti.in',
]);

const isValidPeerId = (rawPeer: unknown, myOwnerSet?: Set<string>): boolean => {
  const peer = normalizeHandle(rawPeer);
  if (!peer || PLACEHOLDER_CHAT_PEERS.has(peer) || isPlaceholderActorValue(peer)) {
    return false;
  }
  if (myOwnerSet && myOwnerSet.has(peer)) return false;
  return true;
};

const expandOwnerAliases = (ownerIds: string[], primaryId?: string): string[] => {
  const seeds = [primaryId, ...(Array.isArray(ownerIds) ? ownerIds : [])]
    .map((v) => String(v ?? '').trim())
    .filter(Boolean);
  const cached = getCachedMastiBaseAliases(seeds);
  const out = new Set<string>();
  [...seeds, ...cached].forEach((val) => {
    const k = normalizeHandle(val);
    if (!k || PLACEHOLDER_CHAT_PEERS.has(k) || isPlaceholderActorValue(k)) return;
    out.add(k);
    if (k.includes('@')) {
      const local = k.split('@')[0]?.trim();
      if (local && !PLACEHOLDER_CHAT_PEERS.has(local) && !isPlaceholderActorValue(local)) {
        out.add(local);
      }
    }
  });
  return Array.from(out);
};

const MAX_LOCAL_CHAT_MESSAGES = 1000;
const CHAT_OUTBOX_STORAGE_KEY = '@masti_chat_outbox_v1';

const isBrowserOffline = (): boolean =>
  typeof navigator !== 'undefined' && navigator.onLine === false;

export const isLowBandwidthNetwork = (): boolean => {
  if (typeof navigator === 'undefined') return false;
  if (navigator.onLine === false) return true;
  const conn = (navigator as any).connection || (navigator as any).mozConnection || (navigator as any).webkitConnection;
  if (!conn) return false;
  if (conn.saveData) return true;
  const effective = String(conn.effectiveType || '').toLowerCase();
  return effective === 'slow-2g' || effective === '2g' || effective === '3g';
};

export const getChatAdaptivePollingInterval = (
  isActiveView: boolean,
  isWsConnected: boolean,
): number | false => {
  if (!isActiveView) {
    return isLowBandwidthNetwork() ? 60_000 : 35_000;
  }
  if (isBrowserOffline()) {
    return 10_000;
  }
  const conn =
    typeof navigator !== 'undefined'
      ? (navigator as any).connection || (navigator as any).mozConnection || (navigator as any).webkitConnection
      : null;
  const effective = String(conn?.effectiveType || '').toLowerCase();
  const saveData = Boolean(conn?.saveData);
  if (isWsConnected) {
    return saveData || effective === 'slow-2g' || effective === '2g' || effective === '3g'
      ? 20_000
      : 10_000;
  }
  if (effective === 'slow-2g' || effective === '2g') return 5_500;
  if (effective === '3g' || saveData) return 3_500;
  return 1_800;
};

const compactAvatarForPayload = (url: unknown): string => {
  const s = String(url ?? '').trim();
  if (!s) return '';
  if (s.startsWith('data:') && s.length > 1024) return '';
  return s;
};

const fetchLocalApiWithTimeout = async (
  url: string,
  init: RequestInit = {},
  timeoutMs = 7500,
): Promise<Response> => {
  if (isBrowserOffline()) {
    throw new Error('offline');
  }
  if (typeof AbortController === 'undefined') {
    return fetch(url, init);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => {
    try {
      controller.abort();
    } catch {}
  }, timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
};

export interface QueuedChatOutboxItem {
  clientId: string;
  conversationId: string;
  senderId: string;
  senderMessagingId?: string;
  senderNotificationOwnerId?: string;
  senderAliases?: string[];
  senderName?: string;
  senderAvatar?: string;
  recipientId: string;
  recipientMessagingId?: string;
  recipientNotificationOwnerId?: string;
  recipientAliases?: string[];
  recipientName?: string;
  recipientAvatar?: string;
  text: string;
  createdAt: string;
  queuedAt: number;
}

const readChatOutbox = (): QueuedChatOutboxItem[] => {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(CHAT_OUTBOX_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const writeChatOutbox = (items: QueuedChatOutboxItem[]) => {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(CHAT_OUTBOX_STORAGE_KEY, JSON.stringify(items.slice(-300)));
    }
  } catch {}
};

const enqueueChatOutboxItem = (item: QueuedChatOutboxItem) => {
  const list = readChatOutbox().filter((x) => x && x.clientId !== item.clientId);
  list.push(item);
  writeChatOutbox(list);
};

const removeChatOutboxItem = (clientId: string) => {
  if (!clientId) return;
  const list = readChatOutbox();
  const next = list.filter((x) => x && x.clientId !== clientId);
  if (next.length !== list.length) {
    writeChatOutbox(next);
  }
};

const readLocalConversations = (normMyId: string): ChatConversationSummary[] => {
  if (!normMyId) return [];
  try {
    const raw = localStorage.getItem(`@masti_conversations_${normMyId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const writeLocalConversations = (normMyId: string, list: ChatConversationSummary[]) => {
  if (!normMyId) return;
  try {
    const compacted = list.slice(0, 120).map((c) => ({
      ...c,
      peerAvatar: compactAvatarForPayload(c.peerAvatar) || c.peerAvatar,
    }));
    localStorage.setItem(`@masti_conversations_${normMyId}`, JSON.stringify(compacted));
  } catch {}
};

const persistMessageToLocalCache = (conversationId: string, msg: RemoteChatMessage) => {
  if (!conversationId) return;
  try {
    if (typeof localStorage === 'undefined') return;
    const key = `@masti_chat_msgs_${conversationId}`;
    const raw = localStorage.getItem(key);
    const list: any[] = raw ? JSON.parse(raw) : [];
    const filtered = Array.isArray(list)
      ? list.filter((m) => {
          if (!m) return false;
          if (msg.clientId && (m.clientId === msg.clientId || m.id === msg.clientId)) return false;
          if (msg.id && !msg.id.startsWith('local_') && m.id === msg.id) return false;
          return true;
        })
      : [];
    filtered.push({
      ...msg,
      senderAvatar: compactAvatarForPayload(msg.senderAvatar),
      recipientAvatar: compactAvatarForPayload(msg.recipientAvatar),
    });
    filtered.sort((a, b) => (Date.parse(a?.createdAt || '') || 0) - (Date.parse(b?.createdAt || '') || 0));
    localStorage.setItem(key, JSON.stringify(filtered.slice(-MAX_LOCAL_CHAT_MESSAGES)));
  } catch {}
};

const upsertLocalConversation = (
  normMyId: string,
  entry: Partial<ChatConversationSummary> & { peerId: string },
) => {
  const normPeer = normalizeHandle(entry.peerId);
  if (!normMyId || !normPeer || normPeer === normMyId || PLACEHOLDER_CHAT_PEERS.has(normPeer)) return;
  const existing = readLocalConversations(normMyId);
  const convId = entry.conversationId || chatConversationId(normMyId, normPeer);
  const idx = existing.findIndex(
    (c) => normalizeHandle(c.peerId || c.id) === normPeer || c.conversationId === convId,
  );
  const prev = idx >= 0 ? existing[idx] : undefined;
  const next: ChatConversationSummary = {
    id: normPeer,
    conversationId: convId,
    peerId: normPeer,
    peerName:
      entry.peerName && !isPlaceholderActorValue(entry.peerName)
        ? entry.peerName
        : prev?.peerName || normPeer,
    peerAvatar: normalizeMastiAvatarUrl(entry.peerAvatar || prev?.peerAvatar || ''),
    peerUserId: entry.peerUserId || prev?.peerUserId || normPeer,
    peerEmail: entry.peerEmail || prev?.peerEmail,
    peerAuthId: entry.peerAuthId || prev?.peerAuthId,
    peerAliases: entry.peerAliases || prev?.peerAliases,
    lastMessage: entry.lastMessage ?? prev?.lastMessage ?? '',
    lastMessageAt: entry.lastMessageAt || prev?.lastMessageAt || new Date().toISOString(),
    lastSenderIsMine: entry.lastSenderIsMine ?? prev?.lastSenderIsMine,
    unreadCount: entry.unreadCount ?? prev?.unreadCount,
  };
  const updated =
    idx >= 0
      ? [next, ...existing.filter((_, i) => i !== idx)]
      : [next, ...existing];
  updated.sort((a, b) => (Date.parse(b.lastMessageAt) || 0) - (Date.parse(a.lastMessageAt) || 0));
  writeLocalConversations(normMyId, updated);
};

// Lightweight in-memory peer lookup cache so Inbox/Friends stays fast & rich
const peerLookupCache = new Map<
  string,
  { name?: string; avatar?: string; userId?: string; email?: string; mastiBaseUserId?: string; ts: number }
>();

const enrichPeerDetails = async (peerId: string) => {
  const key = normalizeHandle(peerId);
  if (!key) return null;
  const cached = peerLookupCache.get(key);
  if (cached && Date.now() - cached.ts < 25_000) {
    return cached;
  }
  try {
    const profile = await lookupMastiBaseUser(peerId);
    if (profile) {
      const value = {
        name: profile.name || profile.username || profile.userId,
        avatar: normalizeMastiAvatarUrl(profile.avatarUrl || ''),
        userId: profile.username || profile.userId,
        email: profile.email,
        mastiBaseUserId: profile.mastiBaseUserId,
        ts: Date.now(),
      };
      peerLookupCache.set(key, value);
      return value;
    }
  } catch {}
  peerLookupCache.set(key, { ts: Date.now() });
  return null;
};

const readMapKey = '@masti_chat_peer_read_at';
export const getPeerReadTimestamps = (): Record<string, number> => {
  try {
    const raw = localStorage.getItem(readMapKey);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

export const getFriendActivity = async (params?: { peerIds?: string[] }): Promise<{ activities: PeerActivity[] }> => {
  const peerIds = Array.isArray(params?.peerIds) ? params!.peerIds : [];
  if (peerIds.length === 0) return { activities: [] };
  const readMap = getPeerReadTimestamps();
  const cachedAliases = getCachedMastiBaseAliases([]);
  const cloudThreads = await getMastiBaseChatNotifications(cachedAliases).catch(() => []);
  const byPeer = new Map<string, PeerActivity>();

  peerIds.forEach((p) => {
    const norm = normalizeHandle(p);
    if (!norm) return;
    const thread = cloudThreads.find(
      (t) =>
        normalizeHandle(t.peerId) === norm ||
        (Array.isArray(t.peerAliases) && t.peerAliases.some((a) => normalizeHandle(a) === norm)),
    );
    const msgTs = thread ? Date.parse(thread.lastMessageAt) || 0 : 0;
    const allThreadKeys = thread
      ? [norm, normalizeHandle(thread.peerId), ...(thread.peerAliases || []).map(normalizeHandle)]
      : [norm];
    const readTs = allThreadKeys.reduce((max, k) => Math.max(max, Number(readMap[k] || 0)), 0);
    const unreadMessage = Boolean(thread && !thread.isRead && msgTs > readTs);
    byPeer.set(norm, {
      id: norm,
      peerId: norm,
      unreadMessage,
      unreadCall: false,
      lastMessageAt: thread?.lastMessageAt,
    });
  });

  return { activities: Array.from(byPeer.values()) };
};

export const markFriendActivityRead = async (
  params: string | { peerId: string; peerAliases?: string[]; scope?: string },
) => {
  const peerId = normalizeHandle(typeof params === 'string' ? params : params?.peerId);
  const aliases =
    typeof params === 'object' && Array.isArray(params?.peerAliases) ? params.peerAliases : [];
  const allKeys = Array.from(
    new Set([peerId, ...aliases, ...getCachedMastiBaseAliases([peerId, ...aliases])].map(normalizeHandle).filter(Boolean)),
  );
  if (allKeys.length > 0) {
    try {
      const existing = getPeerReadTimestamps();
      const now = Date.now();
      allKeys.forEach((k) => {
        existing[k] = now;
      });
      localStorage.setItem(readMapKey, JSON.stringify(existing));
    } catch {}
  }
  return { success: true };
};

const DELETED_CHAT_PEERS_KEY = '@masti_deleted_chat_peers_v1';
const DELETED_CHAT_MSGS_KEY = '@masti_deleted_chat_msgs_v1';

interface LocalDeletedConversationTombstone {
  ownerAliases: string[];
  peerAliases: string[];
  conversationIds: string[];
  deletedAt: number;
}

interface LocalDeletedMessageTombstone {
  id?: string;
  clientId?: string;
  text?: string;
  createdAtMs?: number;
  senderAliases?: string[];
  conversationIds?: string[];
  deletedAt: number;
}

const readDeletedConversationsLocal = (): LocalDeletedConversationTombstone[] => {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(DELETED_CHAT_PEERS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const writeDeletedConversationsLocal = (list: LocalDeletedConversationTombstone[]) => {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(DELETED_CHAT_PEERS_KEY, JSON.stringify(list.slice(-300)));
    }
  } catch {}
};

const readDeletedMessagesLocal = (): LocalDeletedMessageTombstone[] => {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(DELETED_CHAT_MSGS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const writeDeletedMessagesLocal = (list: LocalDeletedMessageTombstone[]) => {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(DELETED_CHAT_MSGS_KEY, JSON.stringify(list.slice(-1000)));
    }
  } catch {}
};

const getDeletedConversationCutoffLocal = (
  ownerAliases: string[],
  peerAliases: string[],
  conversationIds: string[] = [],
): number => {
  const list = readDeletedConversationsLocal();
  if (list.length === 0) return 0;
  const ownerSet = new Set(ownerAliases.map(normalizeHandle).filter(Boolean));
  const peerSet = new Set(peerAliases.map(normalizeHandle).filter(Boolean));
  const convSet = new Set(conversationIds.map((c) => String(c || '').trim()).filter(Boolean));
  let maxCutoff = 0;
  for (const t of list) {
    if (!t || !t.deletedAt) continue;
    const ownerHit =
      t.ownerAliases.length === 0 ||
      t.ownerAliases.some((a) => ownerSet.has(normalizeHandle(a)));
    if (!ownerHit) continue;
    const peerHit =
      t.peerAliases.some((a) => peerSet.has(normalizeHandle(a))) ||
      t.conversationIds.some((c) => convSet.has(String(c || '').trim()));
    if (peerHit && t.deletedAt > maxCutoff) {
      maxCutoff = t.deletedAt;
    }
  }
  return maxCutoff;
};

const isMessageDeletedLocal = (
  msg: { id?: string; clientId?: string; text?: string; createdAt?: string; senderId?: string; senderAliases?: string[] },
  ownerAliases: string[],
  peerAliases: string[],
  conversationIds: string[],
): boolean => {
  const msgTs = Date.parse(msg.createdAt || '') || 0;
  const cutoff = getDeletedConversationCutoffLocal(ownerAliases, peerAliases, conversationIds);
  if (cutoff > 0 && msgTs > 0 && msgTs <= cutoff) {
    return true;
  }
  const tombstones = readDeletedMessagesLocal();
  if (tombstones.length === 0) return false;
  const msgId = String(msg.id || '').trim();
  const msgClientId = String(msg.clientId || '').trim();
  const msgText = String(msg.text || '').trim();
  const msgSenderKeys = [msg.senderId, ...(msg.senderAliases || [])]
    .map(normalizeHandle)
    .filter(Boolean);
  return tombstones.some((t) => {
    if (t.id && msgId && t.id === msgId) return true;
    if (t.clientId && msgClientId && t.clientId === msgClientId) return true;
    if (t.text && msgText && t.text === msgText && t.createdAtMs && msgTs) {
      const closeTime = Math.abs(msgTs - t.createdAtMs) <= 10_000;
      const sameSender =
        !t.senderAliases ||
        t.senderAliases.length === 0 ||
        t.senderAliases.some((a) => msgSenderKeys.includes(normalizeHandle(a)));
      if (closeTime && sameSender) return true;
    }
    return false;
  });
};

const collectConversationPeerTokens = (c: {
  id?: string;
  peerId?: string;
  peerUserId?: string;
  peerEmail?: string;
  peerAuthId?: string;
  peerAliases?: string[];
}): string[] => {
  const rawSeeds = [
    c.peerId,
    c.id,
    c.peerUserId,
    c.peerEmail,
    c.peerAuthId,
    ...(Array.isArray(c.peerAliases) ? c.peerAliases : []),
  ]
    .map(normalizeHandle)
    .filter((k) => Boolean(k) && !PLACEHOLDER_CHAT_PEERS.has(k) && !isPlaceholderActorValue(k));
  const cached = getCachedMastiBaseAliases(rawSeeds);
  return Array.from(
    new Set(
      [...rawSeeds, ...cached]
        .map(normalizeHandle)
        .filter((k) => Boolean(k) && !PLACEHOLDER_CHAT_PEERS.has(k) && !isPlaceholderActorValue(k)),
    ),
  );
};

const dedupeConversationSummaries = (
  items: ChatConversationSummary[],
  myOwnerSet: Set<string>,
): ChatConversationSummary[] => {
  const merged: ChatConversationSummary[] = [];

  for (const item of items) {
    const normPeer = normalizeHandle(item.peerId || item.id);
    if (!isValidPeerId(normPeer, myOwnerSet)) continue;
    const itemTokens = collectConversationPeerTokens(item);
    if (itemTokens.some((t) => myOwnerSet.has(t))) continue;

    const itemTokenSet = new Set(itemTokens);
    const existingIdx = merged.findIndex((prev) => {
      const prevTokens = collectConversationPeerTokens(prev);
      if (prevTokens.some((t) => itemTokenSet.has(t))) return true;
      // Fallback: match when one carries full email and other carries exact local handle + same non-generic name
      const prevEmailLocal = prev.peerEmail?.includes('@')
        ? normalizeHandle(prev.peerEmail.split('@')[0])
        : '';
      const itemEmailLocal = item.peerEmail?.includes('@')
        ? normalizeHandle(item.peerEmail.split('@')[0])
        : '';
      const prevNameNorm = normalizeHandle(prev.peerName);
      const itemNameNorm = normalizeHandle(item.peerName);
      const sameRealName =
        Boolean(prevNameNorm) &&
        prevNameNorm === itemNameNorm &&
        !PLACEHOLDER_CHAT_PEERS.has(prevNameNorm);
      if (
        sameRealName &&
        ((prevEmailLocal && itemTokens.includes(prevEmailLocal)) ||
          (itemEmailLocal && prevTokens.includes(itemEmailLocal)))
      ) {
        return true;
      }
      return false;
    });

    if (existingIdx === -1) {
      merged.push({
        ...item,
        id: normPeer,
        peerId: normPeer,
        peerAliases: itemTokens,
        conversationIds: Array.from(
          new Set([item.conversationId, ...(item.conversationIds || [])].filter(Boolean)),
        ),
        notificationIds: Array.from(new Set((item.notificationIds || []).filter(Boolean))),
      });
    } else {
      const prev = merged[existingIdx];
      const nextTs = Date.parse(item.lastMessageAt || '') || 0;
      const prevTs = Date.parse(prev.lastMessageAt || '') || 0;
      const keepIncoming = nextTs >= prevTs;
      const cleanInName =
        item.peerName && !isPlaceholderActorValue(item.peerName) ? String(item.peerName).trim() : '';
      const cleanPrevName =
        prev.peerName && !isPlaceholderActorValue(prev.peerName) ? String(prev.peerName).trim() : '';
      const bestName =
        (cleanInName && cleanInName.toLowerCase() !== normPeer ? cleanInName : '') ||
        (cleanPrevName && cleanPrevName.toLowerCase() !== prev.peerId.toLowerCase() ? cleanPrevName : '') ||
        cleanInName ||
        cleanPrevName ||
        prev.peerId;
      const unionAliases = Array.from(
        new Set([...collectConversationPeerTokens(prev), ...itemTokens]),
      );
      const unionConvIds = Array.from(
        new Set(
          [prev.conversationId, ...(prev.conversationIds || []), item.conversationId, ...(item.conversationIds || [])].filter(Boolean),
        ),
      );
      const unionNotifIds = Array.from(
        new Set([...(prev.notificationIds || []), ...(item.notificationIds || [])].filter(Boolean)),
      );
      const useIncomingMsg = nextTs >= prevTs && Boolean(item.lastMessage);
      const nextLastSenderIsMine =
        nextTs > prevTs
          ? item.lastSenderIsMine
          : nextTs === prevTs
            ? (item.lastSenderIsMine ?? prev.lastSenderIsMine)
            : prev.lastSenderIsMine;
      const mergedUnread = nextLastSenderIsMine
        ? 0
        : Math.max(Number(prev.unreadCount || 0), Number(item.unreadCount || 0));
      const mergedLastMessage = useIncomingMsg
        ? String(item.lastMessage || '')
        : prev.lastMessage || String(item.lastMessage || '');
      merged[existingIdx] = {
        ...prev,
        id: prev.id || normPeer,
        conversationId: keepIncoming ? (item.conversationId || prev.conversationId) : prev.conversationId,
        conversationIds: unionConvIds,
        notificationIds: unionNotifIds,
        peerId: prev.peerId || normPeer,
        peerName: bestName,
        peerAvatar: keepIncoming
          ? (normalizeMastiAvatarUrl(item.peerAvatar || '') || normalizeMastiAvatarUrl(prev.peerAvatar || ''))
          : (normalizeMastiAvatarUrl(prev.peerAvatar || '') || normalizeMastiAvatarUrl(item.peerAvatar || '')),
        peerUserId:
          (prev.peerUserId && !prev.peerUserId.includes('@') ? prev.peerUserId : '') ||
          (item.peerUserId && !item.peerUserId.includes('@') ? item.peerUserId : '') ||
          prev.peerUserId ||
          item.peerUserId ||
          prev.peerId,
        peerEmail: prev.peerEmail || item.peerEmail,
        peerAuthId: prev.peerAuthId || item.peerAuthId,
        peerAliases: unionAliases,
        isOnline: Boolean(prev.isOnline || item.isOnline),
        lastSenderIsMine: nextLastSenderIsMine,
        unreadCount: mergedUnread,
        hasUnreadIncoming: Boolean(!nextLastSenderIsMine && mergedUnread > 0 && mergedLastMessage),
        lastMessage: mergedLastMessage,
        lastMessageAt: keepIncoming
          ? item.lastMessageAt || prev.lastMessageAt
          : prev.lastMessageAt || item.lastMessageAt,
        participants: prev.participants || item.participants,
      };
    }
  }

  return merged
    .map((conv) => {
      const isAdminPeer = isMasterCreatorAdminIdentity(
        conv.peerId,
        conv.peerName,
        conv.peerUserId,
        conv.peerEmail,
        conv.peerAuthId,
        ...(conv.peerAliases || []),
      );
      if (!isAdminPeer) return conv;
      return {
        ...conv,
        peerName: MASTER_CREATOR_ADMIN_DISPLAY_NAME,
        peerUserId: MASTER_CREATOR_ADMIN_HANDLE,
        peerEmail: MASTER_CREATOR_ADMIN_EMAIL,
        peerAvatar: resolveMasterAdminAvatar(conv.peerAvatar),
      };
    })
    .sort(
      (a, b) => (Date.parse(b.lastMessageAt || '') || 0) - (Date.parse(a.lastMessageAt || '') || 0),
    );
};

export const getCachedDirectChatConversationsSync = (
  ownerIds: string[],
  myId: string,
): ChatConversationSummary[] => {
  const normMyId = normalizeHandle(myId);
  const ownerAliases = expandOwnerAliases(ownerIds, myId);
  const myOwnerSet = new Set(ownerAliases);
  if ((!normMyId || normMyId === 'guest') && ownerAliases.length === 0) return [];
  const readMap = getPeerReadTimestamps();

  const cachedConversations: ChatConversationSummary[] = [];
  const ownerKeysToRead = Array.from(new Set([normMyId, ...ownerAliases].filter(Boolean)));
  ownerKeysToRead.forEach((ok) => {
    cachedConversations.push(...readLocalConversations(ok));
  });

  // Also include pending outbox items so newly started offline chats appear immediately
  const outboxItems = readChatOutbox();
  outboxItems.forEach((item) => {
    if (!item) return;
    const sKeys = [item.senderId, item.senderMessagingId, ...(item.senderAliases || [])]
      .map(normalizeHandle)
      .filter(Boolean);
    if (!sKeys.some((k) => myOwnerSet.has(k))) return;
    const normPeer = normalizeHandle(item.recipientMessagingId || item.recipientId);
    if (!isValidPeerId(normPeer, myOwnerSet)) return;
    cachedConversations.push({
      id: normPeer,
      conversationId: item.conversationId || chatConversationId(normMyId || ownerAliases[0], normPeer),
      peerId: normPeer,
      peerName: item.recipientName || normPeer,
      peerAvatar: normalizeMastiAvatarUrl(item.recipientAvatar || ''),
      peerAliases: item.recipientAliases,
      lastMessage: item.text,
      lastMessageAt: item.createdAt,
      lastSenderIsMine: true,
      unreadCount: 0,
      hasUnreadIncoming: false,
    });
  });

  const normalized = cachedConversations
    .filter((c) => isValidPeerId(c.peerId || c.id, myOwnerSet))
    .map((c) => {
      const normPeer = normalizeHandle(c.peerId || c.id);
      const msgTs = Date.parse(c.lastMessageAt || '') || 0;
      const readTs = collectConversationPeerTokens(c).reduce(
        (max, k) => Math.max(max, Number(readMap[k] || 0)),
        0,
      );
      const isMine = Boolean(c.lastSenderIsMine);
      const effectiveUnread = !isMine && msgTs > readTs ? Number(c.unreadCount || 0) : 0;
      return {
        ...c,
        id: normPeer,
        peerId: normPeer,
        peerAvatar: normalizeMastiAvatarUrl(c.peerAvatar || ''),
        lastSenderIsMine: isMine,
        unreadCount: effectiveUnread,
        hasUnreadIncoming: effectiveUnread > 0 && Boolean(c.lastMessage),
      };
    });

  return dedupeConversationSummaries(normalized, myOwnerSet).filter((c) => {
    const peerTokens = collectConversationPeerTokens(c);
    const convIds = Array.from(new Set([c.conversationId, ...(c.conversationIds || [])].filter(Boolean)));
    const cutoff = getDeletedConversationCutoffLocal(ownerAliases, peerTokens, convIds);
    if (cutoff > 0) {
      const msgTs = Date.parse(c.lastMessageAt || '') || 0;
      if (msgTs <= cutoff) return false;
    }
    return true;
  });
};

export const getDirectChatConversations = async (
  ownerIds: string[],
  myId: string,
): Promise<ChatConversationSummary[]> => {
  const normMyId = normalizeHandle(myId);
  const ownerAliases = expandOwnerAliases(ownerIds, myId);
  const myOwnerSet = new Set(ownerAliases);
  if ((!normMyId || normMyId === 'guest') && ownerAliases.length === 0) return [];

  if (isBrowserOffline()) {
    return getCachedDirectChatConversationsSync(ownerIds, myId);
  }

  void flushPendingChatOutbox();

  const cloudPromise = getMastiBaseChatNotifications(
    Array.from(new Set([...(ownerIds || []), myId, ...ownerAliases].filter(Boolean))),
  ).catch(() => []);

  const threadLookupId =
    ownerAliases.find((a) => a.includes('@')) ||
    (ownerIds || []).find((a) => String(a || '').includes('@')) ||
    normMyId ||
    ownerAliases[0] ||
    '';
  const mbThreadsPromise = threadLookupId
    ? getMastiBaseChatThreads(threadLookupId).catch(() => [])
    : Promise.resolve([]);

  const localServerPromise = Promise.resolve([] as any[]);

  const [cloudNotifs, mbThreads, serverConversations] = await Promise.all([
    cloudPromise,
    mbThreadsPromise,
    localServerPromise,
  ]);
  const cachedConversations = getCachedDirectChatConversationsSync(ownerIds, myId);
  const readMap = getPeerReadTimestamps();

  const rawItems: ChatConversationSummary[] = [];

  // Push local cache FIRST so live server/MastiBase results always win on equal timestamps
  cachedConversations.forEach((c) => {
    const normPeer = normalizeHandle(c.peerId || c.id);
    if (!isValidPeerId(normPeer, myOwnerSet)) return;
    const msgTs = Date.parse(c.lastMessageAt || '') || 0;
    const readTs = collectConversationPeerTokens(c).reduce(
      (max, k) => Math.max(max, Number(readMap[k] || 0)),
      0,
    );
    const isMine = Boolean(c.lastSenderIsMine);
    const effectiveUnread = !isMine && msgTs > readTs ? Number(c.unreadCount || 0) : 0;
    rawItems.push({
      ...c,
      id: normPeer,
      peerId: normPeer,
      peerAvatar: normalizeMastiAvatarUrl(c.peerAvatar || ''),
      lastSenderIsMine: isMine,
      unreadCount: effectiveUnread,
      hasUnreadIncoming: effectiveUnread > 0 && Boolean(c.lastMessage),
    });
  });

  cloudNotifs.forEach((t) => {
    const normPeer = normalizeHandle(t.peerId);
    if (!isValidPeerId(normPeer, myOwnerSet)) return;
    const msgTs = Date.parse(t.lastMessageAt || '') || 0;
    const threadKeys = [normPeer, ...(t.peerAliases || []).map(normalizeHandle), ...getCachedMastiBaseAliases([normPeer])];
    const readTs = threadKeys.reduce((max, k) => Math.max(max, Number(readMap[k] || 0)), 0);
    const cloudUnread = !t.isRead && msgTs > readTs && Boolean(t.lastMessage);
    rawItems.push({
      id: normPeer,
      conversationId: chatConversationId(normMyId || ownerAliases[0], normPeer),
      notificationIds: t.notificationIds || (t.notificationId ? [t.notificationId] : []),
      peerId: normPeer,
      peerName: t.peerName && !isPlaceholderActorValue(t.peerName) ? t.peerName : normPeer,
      peerAvatar: normalizeMastiAvatarUrl(t.peerAvatar || ''),
      peerUserId: t.peerUserId || (t.peerId.includes('@') ? undefined : t.peerId),
      peerEmail: t.peerEmail || (t.peerId.includes('@') ? t.peerId : undefined),
      peerAliases: t.peerAliases,
      lastMessage: t.lastMessage,
      lastMessageAt: t.lastMessageAt,
      lastSenderIsMine: false,
      unreadCount: cloudUnread ? 1 : 0,
      hasUnreadIncoming: cloudUnread,
    });
  });

  (Array.isArray(mbThreads) ? mbThreads : []).forEach((t: any) => {
    const normPeer = normalizeHandle(t?.peerId || t?.peerEmail || t?.peerUserId);
    if (!isValidPeerId(normPeer, myOwnerSet)) return;
    const msgTs = Date.parse(t?.lastMessageAt || '') || 0;
    const peerKeys = [normPeer, normalizeHandle(t?.peerEmail), normalizeHandle(t?.peerUserId), ...getCachedMastiBaseAliases([normPeer])].filter(Boolean);
    const readTs = peerKeys.reduce((max, k) => Math.max(max, Number(readMap[k] || 0)), 0);
    const isMine = Boolean(t?.lastMessageIsMine);
    const rawUnread = Number(t?.unreadCount ?? 0) || 0;
    const effectiveUnread = !isMine && msgTs > readTs ? rawUnread : 0;
    rawItems.push({
      id: normPeer,
      conversationId: chatConversationId(normMyId || ownerAliases[0], normPeer),
      peerId: normPeer,
      peerName: t?.peerName && !isPlaceholderActorValue(t.peerName) ? t.peerName : normPeer,
      peerAvatar: normalizeMastiAvatarUrl(t?.peerAvatar || ''),
      peerUserId: t?.peerUserId,
      peerEmail: t?.peerEmail,
      isOnline: Boolean(t?.isOnline),
      unreadCount: effectiveUnread,
      lastSenderIsMine: isMine,
      hasUnreadIncoming: effectiveUnread > 0 && Boolean(t?.lastMessage),
      lastMessage: t?.lastMessage || '',
      lastMessageAt: t?.lastMessageAt || '',
    });
  });

  serverConversations.forEach((c: any) => {
    const normPeer = normalizeHandle(c.peerId || c.id);
    if (!isValidPeerId(normPeer, myOwnerSet)) return;
    const msgTs = Date.parse(c.lastMessageAt || '') || 0;
    const peerKeys = [normPeer, ...(Array.isArray(c.peerAliases) ? c.peerAliases.map(normalizeHandle) : []), ...getCachedMastiBaseAliases([normPeer])];
    const readTs = peerKeys.reduce((max, k) => Math.max(max, Number(readMap[k] || 0)), 0);
    const isMine = Boolean(c.lastMessageIsMine);
    const rawUnread = typeof c.unreadCount === 'number' ? c.unreadCount : 0;
    const effectiveUnread = !isMine && msgTs > readTs ? rawUnread : 0;
    rawItems.push({
      id: normPeer,
      conversationId: c.conversationId || chatConversationId(normMyId || ownerAliases[0], normPeer),
      conversationIds: Array.isArray(c.conversationIds) ? c.conversationIds : undefined,
      peerId: normPeer,
      peerName: c.peerName && !isPlaceholderActorValue(c.peerName) ? c.peerName : normPeer,
      peerAvatar: normalizeMastiAvatarUrl(c.peerAvatar || ''),
      peerUserId: c.peerUserId,
      peerEmail: c.peerEmail,
      peerAuthId: c.peerAuthId,
      peerAliases: Array.isArray(c.peerAliases) ? c.peerAliases : undefined,
      isOnline: Boolean(c.isOnline),
      unreadCount: effectiveUnread,
      lastSenderIsMine: isMine,
      hasUnreadIncoming: effectiveUnread > 0 && Boolean(c.lastMessage),
      lastMessage: c.lastMessage || '',
      lastMessageAt: c.lastMessageAt || '',
      participants: c.participants,
    });
  });

  let list = dedupeConversationSummaries(rawItems, myOwnerSet);

  // Filter out conversations deleted by user (unless a brand-new message arrived after deletion)
  list = list.filter((c) => {
    const peerTokens = collectConversationPeerTokens(c);
    const convIds = Array.from(new Set([c.conversationId, ...(c.conversationIds || [])].filter(Boolean)));
    const cutoff = getDeletedConversationCutoffLocal(ownerAliases, peerTokens, convIds);
    if (cutoff > 0) {
      const msgTs = Date.parse(c.lastMessageAt || '') || 0;
      if (msgTs <= cutoff) return false;
    }
    return true;
  });

  // Enrich peer avatars/names — cap at 2 on slow 2G/3G networks so we save user MB
  const enrichCap = isLowBandwidthNetwork() ? 2 : 8;
  const toEnrich = (isLowBandwidthNetwork()
    ? list.filter(
        (c) =>
          !c.peerAvatar ||
          !c.peerEmail ||
          c.peerName.toLowerCase() === c.peerId.toLowerCase(),
      )
    : list
  ).slice(0, enrichCap);
  if (toEnrich.length > 0 && !isBrowserOffline()) {
    const profiles = await Promise.all(toEnrich.map((c) => enrichPeerDetails(c.peerUserId || c.peerId)));
    toEnrich.forEach((item, idx) => {
      const p = profiles[idx];
      if (!p) return;
      if (p.name && item.peerName.toLowerCase() === item.peerId.toLowerCase()) {
        item.peerName = p.name;
      }
      if (p.avatar) {
        item.peerAvatar = p.avatar;
      }
      if (p.userId) item.peerUserId = p.userId;
      if (p.email) item.peerEmail = p.email;
      const newAliases = Array.from(
        new Set(
          [
            ...(item.peerAliases || []),
            item.peerId,
            p.userId,
            p.email,
            p.mastiBaseUserId,
          ]
            .map(normalizeHandle)
            .filter(Boolean),
        ),
      );
      item.peerAliases = newAliases;
      if (p.mastiBaseUserId || p.email || p.userId) {
        saveMastiBaseUidMapping(
          [item.peerId, p.userId, p.email, p.mastiBaseUserId].filter(Boolean) as string[],
          {
            id: p.mastiBaseUserId,
            mastiBaseUserId: p.mastiBaseUserId,
            email: p.email,
            username: p.userId,
            userId: p.userId,
          },
        );
      }
    });
    // Re-dedupe now that enriched aliases (e.g. mastiBaseUserId + email + @username) are populated
    list = dedupeConversationSummaries(list, myOwnerSet).filter((c) => {
      const peerTokens = collectConversationPeerTokens(c);
      const convIds = Array.from(new Set([c.conversationId, ...(c.conversationIds || [])].filter(Boolean)));
      const cutoff = getDeletedConversationCutoffLocal(ownerAliases, peerTokens, convIds);
      if (cutoff > 0) {
        const msgTs = Date.parse(c.lastMessageAt || '') || 0;
        if (msgTs <= cutoff) return false;
      }
      return true;
    });
  }

  writeLocalConversations(normMyId || ownerAliases[0] || '', list);
  return list;
};

const pickUniqueCandidates = (values: unknown[], limit = 4): string[] => {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const val of values) {
    const raw = String(val ?? '').trim().replace(/^@+/, '');
    const lower = raw.toLowerCase();
    if (!raw || PLACEHOLDER_CHAT_PEERS.has(lower) || isPlaceholderActorValue(raw)) continue;
    if (seen.has(lower)) continue;
    seen.add(lower);
    out.push(raw);
    if (out.length >= limit) break;
  }
  return out;
};

const workingChatPairCache = new Map<string, [string, string]>();

const readCachedAndOutboxMessages = (params: {
  ownerIds: string[];
  conversationId: string;
  myId: string;
  peerId?: string;
  peerAliases?: string[];
  alternateConvIds: string[];
}) => {
  const expandedOwnerAliases = expandOwnerAliases(params.ownerIds, params.myId);
  const expandedPeerAliases = expandOwnerAliases(params.peerAliases || [], params.peerId);
  const myOwnerSet = new Set(expandedOwnerAliases);
  const peerSet = new Set(expandedPeerAliases);
  const convIdSet = new Set(params.alternateConvIds.filter(Boolean));

  const cachedMessages: any[] = [];
  const scannedKeys = new Set<string>();

  for (const cid of convIdSet) {
    const key = `@masti_chat_msgs_${cid}`;
    scannedKeys.add(key);
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) cachedMessages.push(...parsed);
      }
    } catch {}
  }

  // Also scan any alternate alias conversation caches in localStorage so older chat history
  // stored under @handle vs email vs uid is always visible in chat.
  try {
    if (typeof localStorage !== 'undefined' && myOwnerSet.size > 0 && peerSet.size > 0) {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || !k.startsWith('@masti_chat_msgs_') || scannedKeys.has(k)) continue;
        const cid = k.slice('@masti_chat_msgs_'.length);
        const parts = cid.split('__').map(normalizeHandle).filter(Boolean);
        if (parts.length !== 2) continue;
        const matchPair =
          (myOwnerSet.has(parts[0]) && peerSet.has(parts[1])) ||
          (myOwnerSet.has(parts[1]) && peerSet.has(parts[0]));
        if (!matchPair) continue;
        scannedKeys.add(k);
        const raw = localStorage.getItem(k);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) cachedMessages.push(...parsed);
        }
      }
    }
  } catch {}

  // Include matching queued offline/outbox messages so sent messages never vanish
  const outboxMessages: any[] = [];
  const outboxClientIdSet = new Set<string>();
  readChatOutbox().forEach((q) => {
    if (!q || !q.text) return;
    const qSenderKeys = [q.senderId, q.senderMessagingId, ...(q.senderAliases || [])]
      .map(normalizeHandle)
      .filter(Boolean);
    const qRecipKeys = [q.recipientId, q.recipientMessagingId, ...(q.recipientAliases || [])]
      .map(normalizeHandle)
      .filter(Boolean);
    const matchesConv =
      convIdSet.has(q.conversationId) ||
      (qSenderKeys.some((k) => myOwnerSet.has(k)) && qRecipKeys.some((k) => peerSet.has(k)));
    if (!matchesConv) return;
    outboxClientIdSet.add(q.clientId);
    outboxMessages.push({
      id: q.clientId,
      clientId: q.clientId,
      conversationId: params.conversationId,
      senderId: q.senderMessagingId || q.senderId,
      senderAliases: q.senderAliases,
      senderName: q.senderName,
      senderAvatar: q.senderAvatar,
      recipientId: q.recipientMessagingId || q.recipientId,
      recipientAliases: q.recipientAliases,
      recipientName: q.recipientName,
      recipientAvatar: q.recipientAvatar,
      text: q.text,
      createdAt: q.createdAt,
      read: false,
      sent: true,
      pending: true,
      isMine: true,
    });
  });

  return {
    expandedOwnerAliases,
    expandedPeerAliases,
    myOwnerSet,
    cachedMessages,
    outboxMessages,
    outboxClientIdSet,
  };
};

const mergeAndDedupeMessages = (params: {
  conversationId: string;
  myId: string;
  expandedOwnerAliases: string[];
  expandedPeerAliases: string[];
  alternateConvIds: string[];
  myOwnerSet: Set<string>;
  outboxClientIdSet: Set<string>;
  serverMessages?: any[];
  cloudMessages?: any[];
  outboxMessages?: any[];
  cachedMessages?: any[];
}): RemoteChatMessage[] => {
  const normMyId = normalizeHandle(params.myId);
  const taggedRaw: Array<{ msg: any; source: 'server' | 'cloud' | 'outbox' | 'local' }> = [
    ...(params.serverMessages || []).map((msg) => ({ msg, source: 'server' as const })),
    ...(params.cloudMessages || []).map((msg) => ({ msg, source: 'cloud' as const })),
    ...(params.outboxMessages || []).map((msg) => ({ msg, source: 'outbox' as const })),
    ...(params.cachedMessages || []).map((msg) => ({ msg, source: 'local' as const })),
  ];

  const deduped: RemoteChatMessage[] = [];
  const seenIds = new Set<string>();
  const seenClientIds = new Set<string>();
  const seenSemanticMap = new Map<string, Array<{ source: string; clientId?: string }>>();

  for (const { msg: m, source } of taggedRaw) {
    if (!m || typeof m !== 'object') continue;
    const text = String(m.text ?? m.message ?? '').trim();
    if (!text) continue;
    const senderRaw = String(m.senderId || m.userId || '').trim();
    const normSender = normalizeHandle(senderRaw);
    const normRecipient = normalizeHandle(m.recipientId || m.receiverId || '');
    const createdAt = String(m.createdAt || m.timestamp || new Date().toISOString());
    const tsBucket = Math.round((Date.parse(createdAt) || Date.now()) / 3000);
    const id = String(m.id || m.messageId || `msg_${normSender}_${tsBucket}_${text.slice(0, 12)}`);
    const clientId = m.clientId ? String(m.clientId) : undefined;
    const isMine =
      params.myOwnerSet.has(normSender) || (Boolean(normMyId) && normSender === normMyId);

    if (
      isMessageDeletedLocal(
        {
          id,
          clientId,
          text,
          createdAt,
          senderId: normSender,
          senderAliases: Array.isArray(m.senderAliases) ? m.senderAliases : undefined,
        },
        params.expandedOwnerAliases,
        params.expandedPeerAliases,
        params.alternateConvIds,
      )
    ) {
      continue;
    }

    if (id && !id.startsWith('local_') && seenIds.has(id)) continue;
    if (clientId && seenClientIds.has(clientId)) continue;

    // Only collapse across DIFFERENT sources when at least one copy lacks a conflicting clientId,
    // so rapid identical messages sent by the user (e.g. "Hi", "Hi") are never merged away!
    const semanticBase = `${isMine ? 'me' : normSender}::${text}`;
    const candidateKeys = [
      `${semanticBase}::${tsBucket}`,
      `${semanticBase}::${tsBucket - 1}`,
      `${semanticBase}::${tsBucket + 1}`,
    ];
    let isCrossSourceDuplicate = false;
    for (const sk of candidateKeys) {
      const prevEntries = seenSemanticMap.get(sk);
      if (!prevEntries) continue;
      if (
        prevEntries.some(
          (entry) =>
            entry.source !== source &&
            (!entry.clientId || !clientId || entry.clientId === clientId),
        )
      ) {
        isCrossSourceDuplicate = true;
        break;
      }
    }
    if (isCrossSourceDuplicate) continue;

    if (id) seenIds.add(id);
    if (clientId) seenClientIds.add(clientId);
    const currentSk = `${semanticBase}::${tsBucket}`;
    const bucketEntries = seenSemanticMap.get(currentSk) || [];
    bucketEntries.push({ source, clientId });
    seenSemanticMap.set(currentSk, bucketEntries);

    const isAdminSender = isMasterCreatorAdminIdentity(
      normSender,
      senderRaw,
      m.senderName,
      ...(Array.isArray(m.senderAliases) ? m.senderAliases : []),
    );
    const isAdminRecipient = isMasterCreatorAdminIdentity(
      normRecipient,
      m.recipientName,
      ...(Array.isArray(m.recipientAliases) ? m.recipientAliases : []),
    );
    const isConfirmedRemote = source === 'server' || source === 'cloud';
    const isPending =
      !isConfirmedRemote &&
      (Boolean(m.pending) ||
        source === 'outbox' ||
        (Boolean(clientId) && params.outboxClientIdSet.has(clientId)) ||
        params.outboxClientIdSet.has(id));

    deduped.push({
      id,
      clientId,
      conversationId: params.conversationId,
      senderId: normSender || senderRaw,
      senderAliases: Array.isArray(m.senderAliases) ? m.senderAliases : undefined,
      senderName: isAdminSender
        ? MASTER_CREATOR_ADMIN_DISPLAY_NAME
        : m.senderName && !isPlaceholderActorValue(m.senderName)
          ? String(m.senderName)
          : normSender || senderRaw,
      senderAvatar: isAdminSender
        ? resolveMasterAdminAvatar(m.senderAvatar)
        : normalizeMastiAvatarUrl(m.senderAvatar || ''),
      recipientId: normRecipient,
      recipientAliases: Array.isArray(m.recipientAliases) ? m.recipientAliases : undefined,
      recipientName: isAdminRecipient
        ? MASTER_CREATOR_ADMIN_DISPLAY_NAME
        : m.recipientName
          ? String(m.recipientName)
          : undefined,
      recipientAvatar: isAdminRecipient
        ? resolveMasterAdminAvatar(m.recipientAvatar)
        : normalizeMastiAvatarUrl(m.recipientAvatar || ''),
      text,
      createdAt,
      read: Boolean(m.read),
      sent: true,
      pending: isPending,
      isMine,
    });
  }

  deduped.sort((a, b) => (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0));
  return deduped;
};

export const getCachedDirectChatMessagesSync = (
  ownerIds: string[],
  conversationId: string,
  myId: string,
  user2?: string,
  peerAliases?: string[],
): RemoteChatMessage[] => {
  if (!conversationId) return [];
  const myCandidates = pickUniqueCandidates(
    [myId, ...(Array.isArray(ownerIds) ? ownerIds : [])],
    5,
  );
  const peerCandidates = pickUniqueCandidates(
    [user2, ...(Array.isArray(peerAliases) ? peerAliases : [])],
    5,
  );
  const alternateConvIds = new Set<string>([conversationId]);
  myCandidates.forEach((m) => {
    peerCandidates.forEach((p) => {
      if (normalizeHandle(m) !== normalizeHandle(p)) {
        alternateConvIds.add(chatConversationId(m, p));
      }
    });
  });

  const localBundle = readCachedAndOutboxMessages({
    ownerIds,
    conversationId,
    myId,
    peerId: user2,
    peerAliases,
    alternateConvIds: Array.from(alternateConvIds),
  });

  return mergeAndDedupeMessages({
    conversationId,
    myId,
    expandedOwnerAliases: localBundle.expandedOwnerAliases,
    expandedPeerAliases: localBundle.expandedPeerAliases,
    alternateConvIds: Array.from(alternateConvIds),
    myOwnerSet: localBundle.myOwnerSet,
    outboxClientIdSet: localBundle.outboxClientIdSet,
    outboxMessages: localBundle.outboxMessages,
    cachedMessages: localBundle.cachedMessages,
  });
};

export const getDirectChatMessages = async (
  ownerIds: string[],
  conversationId: string,
  myId: string,
  user1?: string,
  user2?: string,
  peerAliases?: string[],
): Promise<RemoteChatMessage[]> => {
  if (!conversationId) return [];
  const normMyId = normalizeHandle(myId);
  const expandedOwnerAliases = expandOwnerAliases(ownerIds, myId);
  const myOwnerSet = new Set(expandedOwnerAliases);

  const myCandidates = pickUniqueCandidates(
    [user1, myId, ...(Array.isArray(ownerIds) ? ownerIds : [])],
    3,
  );
  const peerCandidates = pickUniqueCandidates(
    [user2, ...(Array.isArray(peerAliases) ? peerAliases : [])],
    3,
  );

  // Build bounded distinct (myId, peerId) pairs so email vs usr_... vs handle all resolve
  const queryPairs: Array<[string, string]> = [];
  const pairSeen = new Set<string>();
  for (const m of myCandidates) {
    for (const p of peerCandidates) {
      if (normalizeHandle(m) === normalizeHandle(p)) continue;
      const key = `${normalizeHandle(m)}::${normalizeHandle(p)}`;
      if (pairSeen.has(key)) continue;
      pairSeen.add(key);
      queryPairs.push([m, p]);
      if (queryPairs.length >= 4) break;
    }
    if (queryPairs.length >= 4) break;
  }

  const alternateConvIds = Array.from(
    new Set([
      conversationId,
      ...queryPairs.map(([a, b]) => chatConversationId(a, b)),
    ]),
  );

  if (isBrowserOffline()) {
    return getCachedDirectChatMessagesSync(ownerIds, conversationId, myId, user2, peerAliases);
  }

  void flushPendingChatOutbox();

  const cloudMessagesPromise = (async () => {
    if (queryPairs.length === 0) return [];
    const cachedPair = workingChatPairCache.get(conversationId);
    if (cachedPair) {
      return await getMastiBaseChatConversation(cachedPair[0], cachedPair[1]);
    }
    // Try primary pair first (1 HTTP call instead of saturating all 6 browser sockets)
    const primaryPair = queryPairs[0];
    const primaryMsgs = await getMastiBaseChatConversation(primaryPair[0], primaryPair[1]);
    if (primaryMsgs.length > 0) {
      workingChatPairCache.set(conversationId, primaryPair);
      return primaryMsgs;
    }
    if (queryPairs.length <= 1) return [];
    const fallbackPairs = queryPairs.slice(1, isLowBandwidthNetwork() ? 2 : 3);
    const fallbackGroups = await Promise.all(
      fallbackPairs.map(([a, b]) => getMastiBaseChatConversation(a, b)),
    );
    const hitIdx = fallbackGroups.findIndex((g) => g.length > 0);
    if (hitIdx >= 0) {
      workingChatPairCache.set(conversationId, fallbackPairs[hitIdx]);
    }
    return fallbackGroups.flat();
  })();

  const localServerMessagesPromise = Promise.resolve([] as any[]);

  const [cloudMessages, serverMessages] = await Promise.all([
    cloudMessagesPromise,
    localServerMessagesPromise,
  ]);

  const localBundle = readCachedAndOutboxMessages({
    ownerIds,
    conversationId,
    myId,
    peerId: user2,
    peerAliases,
    alternateConvIds,
  });

  // Remove any outbox item that has now been confirmed on server or cloud
  const confirmedClientIds = new Set<string>();
  [...serverMessages, ...cloudMessages].forEach((m: any) => {
    if (m?.clientId) confirmedClientIds.add(String(m.clientId));
  });
  confirmedClientIds.forEach((cid) => {
    if (localBundle.outboxClientIdSet.has(cid)) {
      removeChatOutboxItem(cid);
      localBundle.outboxClientIdSet.delete(cid);
    }
  });

  const deduped = mergeAndDedupeMessages({
    conversationId,
    myId,
    expandedOwnerAliases,
    expandedPeerAliases: localBundle.expandedPeerAliases,
    alternateConvIds,
    myOwnerSet,
    outboxClientIdSet: localBundle.outboxClientIdSet,
    serverMessages,
    cloudMessages,
    outboxMessages: localBundle.outboxMessages,
    cachedMessages: localBundle.cachedMessages,
  });

  try {
    if (deduped.length > 0) {
      const compactedForStorage = deduped.slice(-MAX_LOCAL_CHAT_MESSAGES).map((m) => ({
        ...m,
        senderAvatar: compactAvatarForPayload(m.senderAvatar),
        recipientAvatar: compactAvatarForPayload(m.recipientAvatar),
      }));
      localStorage.setItem(`@masti_chat_msgs_${conversationId}`, JSON.stringify(compactedForStorage));
    }
  } catch {}

  const latest = deduped[deduped.length - 1];
  const primaryPeer = user2 || peerCandidates[0];
  if (latest && (normMyId || expandedOwnerAliases[0]) && primaryPeer) {
    upsertLocalConversation(normMyId || expandedOwnerAliases[0], {
      peerId: primaryPeer,
      conversationId,
      lastMessage: latest.text,
      lastMessageAt: latest.createdAt,
      lastSenderIsMine: Boolean(latest.isMine),
      unreadCount: 0,
    });
  }

  return deduped;
};

export const deleteDirectChatConversation = async (params: {
  ownerIds: string[];
  myId: string;
  peerId: string;
  peerAliases?: string[];
  conversationIds?: string[];
  notificationIds?: string[];
}): Promise<{ success: boolean }> => {
  const normMyId = normalizeHandle(params.myId);
  const ownerAliases = expandOwnerAliases(params.ownerIds, params.myId);
  const peerAliases = expandOwnerAliases(params.peerAliases || [], params.peerId);
  const convIds = Array.from(
    new Set(
      [
        ...(params.conversationIds || []),
        ...(normMyId && peerAliases[0] ? [chatConversationId(normMyId, peerAliases[0])] : []),
      ].filter(Boolean),
    ),
  );
  const deletedAt = Date.now();

  // 1. Record local deleted-conversation cutoff tombstone
  const tombstones = readDeletedConversationsLocal();
  tombstones.push({
    ownerAliases,
    peerAliases,
    conversationIds: convIds,
    deletedAt,
  });
  writeDeletedConversationsLocal(tombstones);

  // 2. Purge matching conversations & messages from localStorage caches across owner keys
  const ownerSet = new Set(ownerAliases.map(normalizeHandle));
  const peerSet = new Set(peerAliases.map(normalizeHandle));
  const convIdSet = new Set(convIds);

  try {
    if (typeof localStorage !== 'undefined') {
      const keysToCheck: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k) keysToCheck.push(k);
      }
      keysToCheck.forEach((key) => {
        if (key.startsWith('@masti_conversations_')) {
          try {
            const raw = localStorage.getItem(key);
            const arr = raw ? JSON.parse(raw) : [];
            if (Array.isArray(arr)) {
              const filtered = arr.filter((c) => {
                const cTokens = collectConversationPeerTokens(c || {});
                const cConvs = [c?.conversationId, ...(c?.conversationIds || [])].filter(Boolean);
                return (
                  !cTokens.some((t) => peerSet.has(t)) &&
                  !cConvs.some((cid) => convIdSet.has(cid))
                );
              });
              localStorage.setItem(key, JSON.stringify(filtered));
            }
          } catch {}
        } else if (key.startsWith('@masti_chat_msgs_')) {
          const cid = key.slice('@masti_chat_msgs_'.length);
          if (convIdSet.has(cid)) {
            localStorage.removeItem(key);
          } else if (peerSet.size > 0) {
            const parts = cid.split('__').map(normalizeHandle);
            if (
              parts.some((p) => peerSet.has(p)) &&
              (ownerSet.size === 0 || parts.some((p) => ownerSet.has(p)))
            ) {
              localStorage.removeItem(key);
            }
          }
        }
      });
    }
  } catch {}

  // Purge any queued outbox messages for this deleted conversation
  try {
    const remainingOutbox = readChatOutbox().filter((q) => {
      if (!q) return false;
      if (convIdSet.has(q.conversationId)) return false;
      const rKeys = [q.recipientId, q.recipientMessagingId, ...(q.recipientAliases || [])]
        .map(normalizeHandle)
        .filter(Boolean);
      return !rKeys.some((k) => peerSet.has(k));
    });
    writeChatOutbox(remainingOutbox);
  } catch {}

  // 3. Dismiss any MastiBase cloud chat notifications & clear server chat thread
  const notifIds = Array.from(new Set((params.notificationIds || []).filter(Boolean)));
  if (notifIds.length > 0) {
    void deleteMastiBaseNotifications(ownerAliases, notifIds).catch(() => {});
  }
  void clearMastiBaseChat({
    ownerId: params.myId,
    peerId: params.peerId,
    conversationId: convIds[0],
  }).catch(() => {});

  return { success: true };
};

export const deleteDirectChatMessage = async (params: {
  ownerIds: string[];
  myId: string;
  conversationId: string;
  conversationIds?: string[];
  peerId?: string;
  peerAliases?: string[];
  messageId: string;
  clientId?: string;
  text?: string;
  createdAt?: string;
  senderId?: string;
  senderAliases?: string[];
}): Promise<{ success: boolean }> => {
  const normMyId = normalizeHandle(params.myId);
  const ownerAliases = expandOwnerAliases(params.ownerIds, params.myId);
  const peerAliases = expandOwnerAliases(params.peerAliases || [], params.peerId);
  const convIds = Array.from(
    new Set([params.conversationId, ...(params.conversationIds || [])].filter(Boolean)),
  );
  const senderAliases = expandOwnerAliases(params.senderAliases || [], params.senderId);
  const createdAtMs = params.createdAt ? Date.parse(params.createdAt) || 0 : 0;

  // 1. Record local deleted-message tombstone so MastiBase cloud copies never resurrect it
  const tombstones = readDeletedMessagesLocal();
  tombstones.push({
    id: params.messageId || undefined,
    clientId: params.clientId || undefined,
    text: params.text ? String(params.text).trim() : undefined,
    createdAtMs: createdAtMs || undefined,
    senderAliases,
    conversationIds: convIds,
    deletedAt: Date.now(),
  });
  writeDeletedMessagesLocal(tombstones);

  // 2. Remove from all matching @masti_chat_msgs_* caches & update local conversation preview
  const targetId = String(params.messageId || '').trim();
  const targetClientId = String(params.clientId || '').trim();
  const targetText = String(params.text || '').trim();
  let nextLatestMsg: { text: string; createdAt: string } | null = null;

  try {
    if (typeof localStorage !== 'undefined') {
      const convIdSet = new Set(convIds);
      const keysToCheck: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k) keysToCheck.push(k);
      }
      keysToCheck.forEach((key) => {
        if (!key.startsWith('@masti_chat_msgs_')) return;
        const cid = key.slice('@masti_chat_msgs_'.length);
        if (!convIdSet.has(cid)) return;
        try {
          const raw = localStorage.getItem(key);
          const arr = raw ? JSON.parse(raw) : [];
          if (!Array.isArray(arr)) return;
          const remaining = arr.filter((m) => {
            if (!m) return false;
            const mId = String(m.id || '').trim();
            const mClientId = String(m.clientId || '').trim();
            if (targetId && mId === targetId) return false;
            if (targetClientId && (mClientId === targetClientId || mId === targetClientId)) return false;
            if (targetText && String(m.text || '').trim() === targetText && createdAtMs > 0) {
              const mTs = Date.parse(m.createdAt || '') || 0;
              if (mTs > 0 && Math.abs(mTs - createdAtMs) <= 10_000) return false;
            }
            return true;
          });
          localStorage.setItem(key, JSON.stringify(remaining));
          const latest = remaining[remaining.length - 1];
          if (latest) {
            nextLatestMsg = { text: String(latest.text || ''), createdAt: String(latest.createdAt || '') };
          }
        } catch {}
      });

      const localOwnerKeys = Array.from(new Set([normMyId, ...ownerAliases].filter(Boolean)));
      localOwnerKeys.forEach((ok) => {
        const existingConvs = readLocalConversations(ok);
        if (existingConvs.length === 0) return;
        let touched = false;
        const updatedConvs = existingConvs.map((c) => {
          const cConvs = [c.conversationId, ...(c.conversationIds || [])].filter(Boolean);
          const matchesConv = cConvs.some((cid) => convIds.includes(cid));
          const matchesPeer =
            peerAliases.length > 0 &&
            collectConversationPeerTokens(c).some((t) => peerAliases.includes(t));
          if (!matchesConv && !matchesPeer) return c;
          touched = true;
          return {
            ...c,
            lastMessage: nextLatestMsg ? nextLatestMsg.text : '',
            lastMessageAt: nextLatestMsg ? nextLatestMsg.createdAt : c.lastMessageAt,
          };
        });
        if (touched) {
          writeLocalConversations(ok, updatedConvs);
        }
      });
      // Remove from pending outbox if user deleted an unsent message
      try {
        const remainingOutbox = readChatOutbox().filter((q) => {
          if (!q) return false;
          if (targetId && q.clientId === targetId) return false;
          if (targetClientId && q.clientId === targetClientId) return false;
          return true;
        });
        writeChatOutbox(remainingOutbox);
      } catch {}
    }
  } catch {}

  return { success: true };
};

type DirectSendPayload = {
  conversationId: string;
  senderId: string;
  senderMessagingId?: string;
  senderNotificationOwnerId?: string;
  senderAliases?: string[];
  senderName?: string;
  senderAvatar?: string;
  recipientId: string;
  recipientMessagingId?: string;
  recipientNotificationOwnerId?: string;
  recipientAliases?: string[];
  recipientName?: string;
  recipientAvatar?: string;
  text: string;
  clientId?: string;
  createdAt?: string;
};

const attemptDirectChatNetworkSend = async (params: DirectSendPayload): Promise<{
  delivered: boolean;
  explicitRejection?: string;
  message?: RemoteChatMessage;
}> => {
  const rawSender = String(params.senderId || params.senderMessagingId || '').trim();
  const rawRecipient = String(params.recipientId || params.recipientMessagingId || '').trim();
  const normSender = normalizeHandle(params.senderMessagingId || rawSender);
  const normRecipient = normalizeHandle(params.recipientMessagingId || rawRecipient);
  const clientId = params.clientId || `client_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const nowIso = params.createdAt || new Date().toISOString();

  if (isBrowserOffline()) {
    return { delivered: false };
  }

  const compactSenderAvatar = compactAvatarForPayload(params.senderAvatar);
  const compactRecipientAvatar = compactAvatarForPayload(params.recipientAvatar);

  // Send directly to MastiBase Cloud API (cross-device Web <-> Android APK delivery)
  const cloudRes: any = await sendMastiBaseChatMessage({
    userId: rawSender,
    userName: params.senderName || rawSender,
    senderId: rawSender,
    senderName: params.senderName || rawSender,
    senderAvatar: compactSenderAvatar,
    receiverId: rawRecipient,
    receiverName: params.recipientName || rawRecipient,
    receiverAvatar: compactRecipientAvatar,
    message: params.text,
    clientId,
  }).catch(() => null);

  const delivered = Boolean(cloudRes && cloudRes.success !== false);
  if (!delivered) {
    const isHardClientRejection =
      cloudRes &&
      cloudRes.success === false &&
      cloudRes.networkError === false &&
      typeof cloudRes.status === 'number' &&
      cloudRes.status >= 400 &&
      cloudRes.status < 500 &&
      cloudRes.status !== 408 &&
      cloudRes.status !== 429;
    return {
      delivered: false,
      explicitRejection: isHardClientRejection ? String(cloudRes.error || 'Message rejected') : undefined,
    };
  }

  const cloudMsg = (cloudRes as any)?.message || (cloudRes as any)?.data;
  const confirmedMsg: RemoteChatMessage = {
    id: String(cloudMsg?.id || `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`),
    clientId,
    conversationId: params.conversationId,
    senderId: normSender || rawSender,
    senderName: params.senderName || normSender,
    senderAvatar: normalizeMastiAvatarUrl(params.senderAvatar || ''),
    recipientId: normRecipient || rawRecipient,
    recipientName: params.recipientName,
    recipientAvatar: normalizeMastiAvatarUrl(params.recipientAvatar || ''),
    text: params.text,
    createdAt: String(cloudMsg?.createdAt || nowIso),
    read: false,
    sent: true,
    pending: false,
    isMine: true,
  };

  return { delivered: true, message: confirmedMsg };
};

let outboxFlushPromise: Promise<void> | null = null;
let outboxAutoRetryInitialized = false;

export const flushPendingChatOutbox = async (): Promise<void> => {
  if (isBrowserOffline()) return;
  if (outboxFlushPromise) return outboxFlushPromise;
  outboxFlushPromise = (async () => {
    const pending = readChatOutbox();
    if (pending.length === 0) return;

    for (const item of pending) {
      if (isBrowserOffline()) break;
      if (!item || !item.clientId || !item.text) {
        if (item?.clientId) removeChatOutboxItem(item.clientId);
        continue;
      }
      try {
        const res = await attemptDirectChatNetworkSend(item);
        if (res.delivered && res.message) {
          removeChatOutboxItem(item.clientId);
          persistMessageToLocalCache(item.conversationId, res.message);
          emitRealtimeEvent({
            type: 'chat:outbox_flushed',
            conversationId: item.conversationId,
            clientId: item.clientId,
            message: res.message,
          });
        } else if (res.explicitRejection) {
          removeChatOutboxItem(item.clientId);
        } else {
          // Still offline or 2G stalled — keep queued and stop flushing this batch
          break;
        }
      } catch {
        break;
      }
    }
  })().finally(() => {
    outboxFlushPromise = null;
  });
  return outboxFlushPromise;
};

const ensureOutboxAutoRetry = () => {
  if (outboxAutoRetryInitialized || typeof window === 'undefined') return;
  outboxAutoRetryInitialized = true;
  window.addEventListener('online', () => {
    void flushPendingChatOutbox();
  });
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && !isBrowserOffline()) {
        void flushPendingChatOutbox();
      }
    });
  }
  setInterval(() => {
    if (!isBrowserOffline() && readChatOutbox().length > 0) {
      void flushPendingChatOutbox();
    }
  }, 8000);
};

export const sendDirectChatMessage = async (
  params: DirectSendPayload,
): Promise<RemoteChatMessage> => {
  ensureOutboxAutoRetry();
  const rawSender = String(params.senderId || params.senderMessagingId || '').trim();
  const rawRecipient = String(params.recipientId || params.recipientMessagingId || '').trim();
  const normSender = normalizeHandle(params.senderMessagingId || rawSender);
  const normRecipient = normalizeHandle(params.recipientMessagingId || rawRecipient);
  const clientId = params.clientId || `local_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const nowIso = params.createdAt || new Date().toISOString();

  // Persist conversation preview and optimistic message locally RIGHT AWAY so it never vanishes on 2G/3G/0-MB
  if (normSender && normRecipient) {
    upsertLocalConversation(normSender, {
      peerId: normRecipient,
      peerName: params.recipientName || rawRecipient,
      peerAvatar: params.recipientAvatar || '',
      peerEmail: rawRecipient.includes('@') ? rawRecipient : undefined,
      conversationId: params.conversationId,
      lastMessage: params.text,
      lastMessageAt: nowIso,
      lastSenderIsMine: true,
      unreadCount: 0,
    });
  }

  const queuedMsg: RemoteChatMessage = {
    id: clientId,
    clientId,
    conversationId: params.conversationId,
    senderId: normSender || rawSender,
    senderAliases: params.senderAliases,
    senderName: params.senderName || normSender,
    senderAvatar: normalizeMastiAvatarUrl(params.senderAvatar || ''),
    recipientId: normRecipient || rawRecipient,
    recipientAliases: params.recipientAliases,
    recipientName: params.recipientName,
    recipientAvatar: normalizeMastiAvatarUrl(params.recipientAvatar || ''),
    text: params.text,
    createdAt: nowIso,
    read: false,
    sent: true,
    pending: true,
    isMine: true,
  };

  persistMessageToLocalCache(params.conversationId, queuedMsg);

  const attempt = await attemptDirectChatNetworkSend({
    ...params,
    clientId,
    createdAt: nowIso,
  });

  if (attempt.delivered && attempt.message) {
    removeChatOutboxItem(clientId);
    persistMessageToLocalCache(params.conversationId, attempt.message);
    return attempt.message;
  }

  if (attempt.explicitRejection) {
    throw new Error(attempt.explicitRejection);
  }

  // Offline / 0-MB / 2G-3G timeout: keep message in chat AND queue in persistent outbox for auto-delivery
  enqueueChatOutboxItem({
    ...params,
    clientId,
    senderAvatar: compactAvatarForPayload(params.senderAvatar),
    recipientAvatar: compactAvatarForPayload(params.recipientAvatar),
    createdAt: nowIso,
    queuedAt: Date.now(),
  });
  return queuedMsg;
};

// ── Live User Directory API (MastiBase Creators) ─────────────────────────
export const registerChatDirectoryUser = async (_profile: {
  primaryId?: string;
  userId?: string;
  name?: string;
  avatar?: string;
  email?: string;
  authUid?: string;
  mastiBaseUserId?: string;
  aliases?: string[];
  isVerified?: boolean;
}) => {
  return { success: true };
};

export const searchDirectoryUsers = async (
  query = '',
  excludeAliases: string[] = [],
): Promise<DirectoryUser[]> => {
  if (isBrowserOffline()) return [];
  try {
    const excludeSet = new Set((excludeAliases || []).map(normalizeHandle).filter(Boolean));
    const creators = await getMastiBaseCreators(query.trim(), 40);
    if (!Array.isArray(creators)) return [];
    const results: DirectoryUser[] = [];
    for (const c of creators) {
      if (!c || typeof c !== 'object') continue;
      const username = String(c.username || '').trim().replace(/^@+/, '');
      const email = String(c.email || '').trim().toLowerCase();
      const mbId = String(c.id || c.mastiBaseUserId || '').trim();
      const primaryId = username ? `@${username}` : (mbId || email);
      if (!primaryId) continue;
      const candidateAliases = [primaryId, username, email, mbId, c.firebaseUid]
        .map(normalizeHandle)
        .filter(Boolean);
      if (candidateAliases.some((a) => excludeSet.has(a))) continue;
      results.push({
        primaryId,
        userId: username ? `@${username}` : primaryId,
        name: String(c.name || c.userName || username || primaryId),
        avatar: normalizeMastiAvatarUrl(c.avatarUrl || c.userAvatar || c.profileImage || ''),
        email: email || undefined,
        authUid: c.firebaseUid ? String(c.firebaseUid) : undefined,
        mastiBaseUserId: mbId || undefined,
        aliases: candidateAliases,
        isVerified: Boolean(c.isVerified),
      });
    }
    return results;
  } catch {
    return [];
  }
};

export const markDirectChatRead = async (params: {
  conversationId: string;
  readerAliases: string[];
  peerAliases: string[];
  messageId?: string;
}) => {
  void markMastiBaseChatMessageRead(params.messageId || params.conversationId, {
    readerId: params.readerAliases?.[0],
    peerId: params.peerAliases?.[0],
    conversationId: params.conversationId,
  }).catch(() => {});
};

// ── Real-Time WebSocket + SSE Chat Client ────────────────────────────────
export type RealtimeChatEvent =
  | { type: 'chat:message'; message: RemoteChatMessage }
  | { type: 'chat:outbox_flushed'; conversationId: string; clientId: string; message: RemoteChatMessage }
  | { type: 'chat:message_deleted'; id?: string; clientId?: string; conversationId?: string; conversationIds?: string[] }
  | { type: 'chat:conversation_deleted'; peerAliases?: string[]; conversationIds?: string[] }
  | { type: 'chat:typing'; conversationId: string; senderId: string; senderAliases: string[]; isTyping: boolean }
  | { type: 'chat:read'; conversationId: string; readerAliases: string[] }
  | { type: 'presence:snapshot'; onlineAliases: string[] }
  | { type: 'presence:update'; aliases: string[]; isOnline: boolean }
  | { type: 'follow:updated'; isFollowing?: boolean; followerAliases?: string[]; followeeAliases?: string[] }
  | { type: 'reconnected' };

let wsSocket: WebSocket | null = null;
let wsReconnectTimer: ReturnType<typeof setTimeout> | null = null;
let wsPingTimer: ReturnType<typeof setInterval> | null = null;
let wsBackoffMs = 800;
let wsHasConnectedOnce = false;
let wsCurrentIdentity: {
  primaryId: string;
  userId?: string;
  name?: string;
  avatar?: string;
  email?: string;
  authUid?: string;
  mastiBaseUserId?: string;
  aliases: string[];
  isVerified?: boolean;
} | null = null;
const wsEventSubscribers = new Set<(event: RealtimeChatEvent) => void>();

const emitRealtimeEvent = (event: RealtimeChatEvent) => {
  wsEventSubscribers.forEach((cb) => {
    try {
      cb(event);
    } catch {}
  });
};

const sendWsIdentify = () => {
  if (!wsSocket || wsSocket.readyState !== WebSocket.OPEN || !wsCurrentIdentity) return;
  try {
    wsSocket.send(JSON.stringify({
      type: 'auth:identify',
      ...wsCurrentIdentity,
    }));
  } catch {}
};

const ensureWebSocketConnected = () => {
  return;
};

export const identifyChatWebSocket = (identity: {
  primaryId: string;
  userId?: string;
  name?: string;
  avatar?: string;
  email?: string;
  authUid?: string;
  mastiBaseUserId?: string;
  aliases: string[];
  isVerified?: boolean;
}) => {
  const cleanAliases = Array.from(
    new Set(
      [identity.primaryId, ...(identity.aliases || [])]
        .map(normalizeHandle)
        .filter((a) => Boolean(a) && !PLACEHOLDER_CHAT_PEERS.has(a)),
    ),
  );
  if (cleanAliases.length === 0) return;
  wsCurrentIdentity = {
    ...identity,
    primaryId: normalizeHandle(identity.primaryId) || cleanAliases[0],
    aliases: cleanAliases,
  };
};

export const sendWsChatTyping = (_params: {
  conversationId: string;
  senderId: string;
  senderAliases: string[];
  recipientId: string;
  recipientAliases: string[];
  isTyping: boolean;
}) => {
  return;
};

export const isChatWebSocketConnected = (): boolean => false;

export const subscribeToChatEvents = (onEvent: (event: RealtimeChatEvent) => void) => {
  wsEventSubscribers.add(onEvent);
  return () => {
    wsEventSubscribers.delete(onEvent);
  };
};

export const subscribeToChatStream = (
  _userIds: string | string[],
  _onMessage: (msg: RemoteChatMessage) => void,
) => {
  return () => {};
};
