
/**
 * Instagram-Style Notification System for Masti Video
 * 
 * Strict User Isolation:
 * - User A liking User B's video -> notification delivered ONLY to User B.
 * - User A following User B -> notification delivered ONLY to User B.
 * - Self-actions (User A liking own video or following self) -> NEVER generates a notification.
 * - Under no condition are notification counts mixed between users.
 * 
 * Notification Record Schema:
 * - notificationId: string (unique identifier)
 * - id: string (alias to notificationId)
 * - recipientId: string (target user ID / email / handle)
 * - recipientAliases: string[] (all known aliases of recipient)
 * - senderId: string (actor user ID / email / handle)
 * - senderName: string (actor display name)
 * - senderAvatar: string (actor avatar URI)
 * - type: 'like' | 'follow' | 'comment' | 'share' | 'save'
 * - videoId?: string
 * - createdAt: string (ISO 8601 string)
 * - isRead: boolean
 * - read: boolean (synced with isRead for backwards compatibility)
 * - title: string
 * - message: string
 * - comment?: string
 */

import {
  MASTER_CREATOR_ADMIN_DISPLAY_NAME,
  MASTER_CREATOR_ADMIN_EMAIL,
  MASTER_CREATOR_ADMIN_FIREBASE_UID,
  MASTER_CREATOR_ADMIN_HANDLE,
  MASTER_CREATOR_ADMIN_MASTIBASE_ID,
  createMastiBaseNotification,
  deleteMastiBaseNotifications,
  getCachedMastiBaseAliases,
  getLocalDismissedNotificationIds,
  getLocalDismissedNotificationSignatures,
  getLocalReadNotificationIds,
  getMastiBaseNotifications,
  isDefaultMasterAdminAvatar,
  isMastiBaseNotificationDismissed,
  isMasterCreatorAdminIdentity,
  markLocalDismissedNotificationIds,
  markLocalDismissedNotificationSignatures,
  markMastiBaseAllNotificationsRead,
  markMastiBaseNotificationRead,
  resolveMasterAdminAvatar,
  resolveNotificationActorMeta,
  markLocalReadNotificationIds,
  normalizeMastiAvatarUrl,
  preserveMastiBaseNotificationsLocally,
  resolveMastiBaseOwnerAliases,
} from './mastiBase';

export interface AppNotification {
  notificationId: string;
  id: string;
  recipientId: string;
  recipientAliases: string[];
  videoOwnerId?: string;
  senderId: string;
  senderAliases?: string[];
  senderName: string;
  senderAvatar: string;
  fromUserId: string;
  fromUserName: string;
  fromProfilePic: string;
  avatar: string;
  profilePic: string;
  type: 'like' | 'follow' | 'comment' | 'share' | 'save' | 'verification' | 'monetization' | string;
  videoId?: string;
  videoThumbnail?: string;
  createdAt: string;
  isRead: boolean;
  read: boolean;
  title: string;
  message: string;
  comment?: string;
}

export const normalizeId = (val: any): string => {
  return String(val ?? '')
    .trim()
    .toLowerCase()
    .replace(/^@+/, '');
};

const PLACEHOLDER_NOTIF_KEYS = new Set([
  'all',
  'local_user',
  'user',
  'newuser',
  'new user',
  'creator',
  'you',
  'usr_anonymous',
  'anonymous',
  'masti user',
  'masti_user',
  'mastiuser',
  'masti creator',
  'masticreator',
  'someone',
  'a fan',
  'afan',
  'guest',
  'unknown',
  'default',
  'user@masti.in',
]);

const SYSTEM_MESSAGE_TYPES = new Set([
  'system',
  'welcome',
  'admin_welcome',
  'verification',
  'verify',
  'verified',
  'monetization',
  'monetize',
  'challenge_active',
  'challenge_eligible',
  'challenge_credited',
  'payout',
  'payout_approved',
  'payout_rejected',
  'payout_success',
  'payout_failed',
  'payment_approved',
  'payment_rejected',
  'payment_success',
  'support_chat_message',
  'support_chat_reply',
  'support_reply',
  'support_message',
  'support_bug_report',
  'support_bug_report_sent',
  'support_ticket_created',
  'support_ticket_message',
  'support_ticket_reply',
  'support_ticket_replied',
  'support_admin_reply',
  'admin_message',
]);

export const isValidRealNotificationActor = (rawItem: any): boolean => {
  if (!rawItem || typeof rawItem !== 'object') return false;
  const rawType = String(rawItem.type || rawItem.notificationType || '').trim().toLowerCase();
  if (SYSTEM_MESSAGE_TYPES.has(rawType)) return true;

  const actorCandidates = [
    rawItem.actorId,
    rawItem.senderId,
    rawItem.fromUserId,
    rawItem.actorUsername,
    rawItem.senderUsername,
    rawItem.actorEmail,
    rawItem.senderEmail,
    rawItem.actor?.id,
    rawItem.actor?.username,
    rawItem.actor?.userName,
    rawItem.actor?.name,
    rawItem.sender?.id,
    rawItem.sender?.username,
    rawItem.sender?.userName,
    rawItem.sender?.name,
    rawItem.fromUser?.id,
    rawItem.fromUser?.username,
    rawItem.fromUser?.userName,
    rawItem.fromUser?.name,
    ...(Array.isArray(rawItem.senderAliases) ? rawItem.senderAliases : []),
    rawItem.username,
    rawItem.actorName,
    rawItem.senderName,
    rawItem.fromUserName,
    rawItem.userName,
  ]
    .map(normalizeId)
    .filter((k) => Boolean(k) && !PLACEHOLDER_NOTIF_KEYS.has(k) && !/^notification-/i.test(k));

  return actorCandidates.length > 0;
};

export const normalizeNotificationVideoId = (val: any): string =>
  String(val ?? '')
    .trim()
    .replace(/^db-/i, '')
    .toLowerCase();

export const normalizeNotificationCommentText = (item: any): string => {
  const direct = String(item?.comment ?? '').trim();
  let text = direct;
  if (!text) {
    const msg = String(item?.message ?? '').trim();
    const colonIdx = msg.indexOf(':');
    text = colonIdx !== -1 ? msg.slice(colonIdx + 1).trim() : msg;
  }
  return text
    .replace(/^["'“”]+|["'“”]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
};

export const extractNotificationActorTokens = (rawItem: any): string[] => {
  if (!rawItem || typeof rawItem !== 'object') return [];
  const meta = resolveNotificationActorMeta(rawItem);
  const rawTokens = [
    meta.actorId,
    meta.actorHandle,
    meta.actorName,
    ...meta.senderAliases,
  ]
    .map(normalizeId)
    .filter((k) => Boolean(k) && !PLACEHOLDER_NOTIF_KEYS.has(k) && !/^notification-/i.test(k));

  const expanded = new Set<string>(rawTokens);
  rawTokens.forEach((tok) => {
    if (tok.includes('@')) {
      const localPart = tok.split('@')[0]?.trim();
      if (localPart && !PLACEHOLDER_NOTIF_KEYS.has(localPart)) {
        expanded.add(localPart);
      }
    }
  });
  try {
    getCachedMastiBaseAliases(Array.from(expanded)).forEach((a) => {
      const norm = normalizeId(a);
      if (
        norm &&
        !PLACEHOLDER_NOTIF_KEYS.has(norm) &&
        (meta.isAdminActor || !isMasterCreatorAdminIdentity(norm))
      ) {
        expanded.add(norm);
      }
    });
  } catch {}
  return Array.from(expanded);
};

export const extractNotificationRecipientTokens = (rawItem: any): string[] => {
  if (!rawItem || typeof rawItem !== 'object') return [];
  const tokens = [
    rawItem.recipientId,
    rawItem.videoOwnerId,
    ...(Array.isArray(rawItem.recipientAliases) ? rawItem.recipientAliases : []),
  ]
    .map(normalizeId)
    .filter((k) => Boolean(k) && k !== 'all' && !PLACEHOLDER_NOTIF_KEYS.has(k));
  const expanded = new Set<string>(tokens);
  tokens.forEach((tok) => {
    if (tok.includes('@')) {
      const localPart = tok.split('@')[0]?.trim();
      if (localPart && !PLACEHOLDER_NOTIF_KEYS.has(localPart)) {
        expanded.add(localPart);
      }
    }
  });
  return Array.from(expanded);
};

const SOCIAL_SEMANTIC_TYPES = new Set(['like', 'comment', 'share', 'save', 'follow']);

export const getSemanticNotificationType = (rawItem: any): string => {
  const t = String(rawItem?.type || rawItem?.notificationType || '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  if (t === 'bookmark' || t === 'bookmarks' || t === 'saves' || t === 'saved') return 'save';
  if (t === 'comments' || t === 'commented') return 'comment';
  if (t === 'likes' || t === 'liked') return 'like';
  if (t === 'follows' || t === 'followed') return 'follow';
  if (t === 'shares' || t === 'shared') return 'share';
  return t || 'activity';
};

export const collectNotificationIds = (rawItem: any, extraId?: string): string[] => {
  if (!rawItem || typeof rawItem !== 'object') {
    const cleanExtra = String(extraId || '').trim().replace(/^fs_/, '');
    return cleanExtra && cleanExtra !== 'undefined' && cleanExtra !== 'null' ? [cleanExtra] : [];
  }
  return Array.from(
    new Set(
      [
        rawItem.notificationId,
        rawItem.id,
        rawItem._id,
        extraId,
        ...(Array.isArray(rawItem._mergedIds) ? rawItem._mergedIds : []),
      ]
        .map((v) => String(v || '').trim().replace(/^fs_/, ''))
        .filter((v) => Boolean(v) && v !== 'undefined' && v !== 'null'),
    ),
  );
};

export const notificationsMatchSemantically = (
  a: any,
  b: any,
  options: { matchRecipient?: boolean } = {},
): boolean => {
  const typeA = getSemanticNotificationType(a);
  const typeB = getSemanticNotificationType(b);
  if (typeA !== typeB) return false;
  if (
    SYSTEM_MESSAGE_TYPES.has(typeA) ||
    typeA === 'chat' ||
    typeA === 'direct_chat_message'
  ) {
    return false;
  }

  const videoA = normalizeNotificationVideoId(a?.videoId || a?.mediaId);
  const videoB = normalizeNotificationVideoId(b?.videoId || b?.mediaId);
  if (typeA !== 'follow' && videoA !== videoB) return false;

  if (typeA === 'comment') {
    const cA = normalizeNotificationCommentText(a);
    const cB = normalizeNotificationCommentText(b);
    if (!cA || !cB || cA !== cB) {
      return false;
    }
  }

  const actorsA = extractNotificationActorTokens(a);
  const actorsB = extractNotificationActorTokens(b);
  if (actorsA.length === 0 || actorsB.length === 0) return false;
  const actorOverlap = actorsA.some((tok) => actorsB.includes(tok));
  if (!actorOverlap) return false;

  if (options.matchRecipient) {
    const recA = extractNotificationRecipientTokens(a);
    const recB = extractNotificationRecipientTokens(b);
    if (recA.length > 0 && recB.length > 0 && !recA.some((r) => recB.includes(r))) {
      return false;
    }
  }

  return true;
};

export const notificationsMatchForDismissal = (a: any, b: any): boolean => {
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  const idsA = collectNotificationIds(a);
  const idsB = collectNotificationIds(b);
  if (idsA.length > 0 && idsB.some((id) => idsA.includes(id))) return true;
  if (notificationsMatchSemantically(a, b)) return true;

  const typeA = getSemanticNotificationType(a);
  const typeB = getSemanticNotificationType(b);
  if (typeA !== typeB || typeA === 'chat' || typeA === 'direct_chat_message') return false;
  if (SOCIAL_SEMANTIC_TYPES.has(typeA)) return false;

  const titleA = String(a.title || '').trim().toLowerCase();
  const titleB = String(b.title || '').trim().toLowerCase();
  const msgA = String(a.message || '').trim().toLowerCase();
  const msgB = String(b.message || '').trim().toLowerCase();
  if ((titleA || msgA || titleB || msgB) && titleA === titleB && msgA === msgB) {
    return true;
  }
  const commentA = normalizeNotificationCommentText(a);
  const commentB = normalizeNotificationCommentText(b);
  if (commentA && commentA === commentB) {
    const actorsA = extractNotificationActorTokens(a);
    const actorsB = extractNotificationActorTokens(b);
    if (actorsA.length === 0 && actorsB.length === 0) return true;
    return actorsA.some((tok) => actorsB.includes(tok));
  }
  return false;
};

export const isNotificationDismissed = (
  item: any,
  dismissedIds?: Set<string>,
  dismissedSigs?: ReturnType<typeof getLocalDismissedNotificationSignatures>,
): boolean => {
  if (!item || typeof item !== 'object') return false;
  return isMastiBaseNotificationDismissed(
    item,
    dismissedIds || getLocalDismissedNotificationIds(),
    dismissedSigs || getLocalDismissedNotificationSignatures(),
  );
};

export const dedupeNotificationsSemantic = <T extends Record<string, any>>(
  items: T[],
  options: { matchRecipient?: boolean } = {},
): T[] => {
  if (!Array.isArray(items) || items.length === 0) return [];

  const sorted = [...items].sort((a, b) => {
    const tA = Date.parse(String(a?.createdAt || '')) || 0;
    const tB = Date.parse(String(b?.createdAt || '')) || 0;
    return tB - tA;
  });

  const groups: Array<{
    item: T;
    semanticType: string;
    normVideoId: string;
    normComment: string;
    actorSet: Set<string>;
    recipientSet: Set<string>;
    mergedIds: Set<string>;
  }> = [];
  const passthrough: T[] = [];
  const passthroughIds = new Set<string>();
  const passthroughContentKeys = new Set<string>();

  for (const item of sorted) {
    if (!item || typeof item !== 'object') continue;
    const semanticType = getSemanticNotificationType(item);
    const itemId = String(item.notificationId || item.id || '').trim();

    if (
      SYSTEM_MESSAGE_TYPES.has(semanticType) ||
      semanticType === 'chat' ||
      semanticType === 'direct_chat_message'
    ) {
      if (itemId && passthroughIds.has(itemId)) continue;
      const ttl = String(item.title || '').trim().toLowerCase();
      const msg = String(item.message || '').trim().toLowerCase();
      const contentKey = (ttl || msg) ? `${semanticType}::${ttl}::${msg}` : '';
      if (contentKey && passthroughContentKeys.has(contentKey)) continue;
      if (itemId) passthroughIds.add(itemId);
      if (contentKey) passthroughContentKeys.add(contentKey);
      const passMeta = resolveNotificationActorMeta(item);
      if (passMeta.isAdminActor) {
        const unifiedAdminAvatar = resolveMasterAdminAvatar(
          item.senderAvatar,
          item.fromProfilePic,
          item.avatar,
          item.profilePic,
        );
        passthrough.push({
          ...item,
          senderAvatar: unifiedAdminAvatar,
          fromProfilePic: unifiedAdminAvatar,
          avatar: unifiedAdminAvatar,
          profilePic: unifiedAdminAvatar,
        });
      } else {
        passthrough.push(item);
      }
      continue;
    }

    const actors = extractNotificationActorTokens(item);
    if (actors.length === 0) continue;

    const normVideoId = semanticType === 'follow' ? '' : normalizeNotificationVideoId(item.videoId || item.mediaId);
    const normComment = semanticType === 'comment' ? normalizeNotificationCommentText(item) : '';
    const recipients = extractNotificationRecipientTokens(item);

    const existingGroup = groups.find((g) => {
      if (g.semanticType !== semanticType) return false;
      if (semanticType !== 'follow' && g.normVideoId !== normVideoId) return false;
      if (semanticType === 'comment' && (!g.normComment || !normComment || g.normComment !== normComment)) return false;
      if (!actors.some((tok) => g.actorSet.has(tok))) return false;
      if (options.matchRecipient && recipients.length > 0 && g.recipientSet.size > 0) {
        if (!recipients.some((r) => g.recipientSet.has(r))) return false;
      }
      return true;
    });

    if (!existingGroup) {
      const mergedIds = new Set<string>();
      if (itemId) mergedIds.add(itemId);
      if (Array.isArray(item._mergedIds)) {
        item._mergedIds.forEach((mid: any) => {
          const s = String(mid || '').trim();
          if (s) mergedIds.add(s);
        });
      }
      const firstMeta = resolveNotificationActorMeta(item);
      groups.push({
        item: {
          ...item,
          ...(firstMeta.isAdminActor
            ? (() => {
                const adminDp = resolveMasterAdminAvatar(
                  item.senderAvatar,
                  item.fromProfilePic,
                  item.avatar,
                  item.profilePic,
                );
                return {
                  senderAvatar: adminDp,
                  fromProfilePic: adminDp,
                  avatar: adminDp,
                  profilePic: adminDp,
                };
              })()
            : {}),
          ...(mergedIds.size > 0 ? { _mergedIds: Array.from(mergedIds) } : {}),
        },
        semanticType,
        normVideoId,
        normComment,
        actorSet: new Set(actors),
        recipientSet: new Set(recipients),
        mergedIds,
      });
    } else {
      actors.forEach((tok) => existingGroup.actorSet.add(tok));
      recipients.forEach((r) => existingGroup.recipientSet.add(r));
      if (itemId) existingGroup.mergedIds.add(itemId);
      if (Array.isArray(item._mergedIds)) {
        item._mergedIds.forEach((mid: any) => {
          const s = String(mid || '').trim();
          if (s) existingGroup.mergedIds.add(s);
        });
      }
      const prev = existingGroup.item as any;
      const mergedRead = Boolean(prev.read || prev.isRead || item.read || item.isRead);
      const prevMeta = resolveNotificationActorMeta(prev);
      const itemMeta = resolveNotificationActorMeta(item);
      const isMergedAdmin = prevMeta.isAdminActor || itemMeta.isAdminActor;
      const mergedSenderAliases = Array.from(
        new Set([
          ...prevMeta.senderAliases,
          ...itemMeta.senderAliases,
        ].filter((k) => Boolean(k) && (isMergedAdmin || !isMasterCreatorAdminIdentity(k)))),
      );
      const mergedRecAliases = Array.from(
        new Set([
          ...(Array.isArray(prev.recipientAliases) ? prev.recipientAliases : []),
          ...(Array.isArray(item.recipientAliases) ? item.recipientAliases : []),
        ]),
      );
      const pickNonAdminAvatar = (...urls: unknown[]) => {
        for (const u of urls) {
          const s = normalizeMastiAvatarUrl(u);
          if (!s) continue;
          if (!isMergedAdmin && isDefaultMasterAdminAvatar(s)) continue;
          return s;
        }
        return '';
      };
      const bestAvatar = isMergedAdmin
        ? resolveMasterAdminAvatar(
            prev.senderAvatar,
            prev.fromProfilePic,
            prev.avatar,
            prev.profilePic,
            item.senderAvatar,
            item.fromProfilePic,
            item.avatar,
            item.profilePic,
          )
        : pickNonAdminAvatar(
            prev.senderAvatar,
            prev.fromProfilePic,
            prev.avatar,
            prev.profilePic,
            item.senderAvatar,
            item.fromProfilePic,
            item.avatar,
            item.profilePic,
          );
      const chosenName = isMergedAdmin
        ? MASTER_CREATOR_ADMIN_DISPLAY_NAME
        : (prevMeta.actorName || itemMeta.actorName || prev.fromUserName || item.fromUserName || '');
      const chosenHandle = isMergedAdmin
        ? MASTER_CREATOR_ADMIN_HANDLE
        : (prevMeta.actorHandle || itemMeta.actorHandle || prev.fromUserId || item.fromUserId || '');
      const chosenActorId = isMergedAdmin
        ? MASTER_CREATOR_ADMIN_MASTIBASE_ID
        : (prevMeta.actorId || itemMeta.actorId || mergedSenderAliases[0] || '');
      existingGroup.item = {
        ...prev,
        isRead: mergedRead,
        read: mergedRead,
        actorId: chosenActorId,
        senderId: chosenActorId,
        fromUserId: chosenHandle,
        actorName: chosenName,
        senderName: chosenName,
        fromUserName: chosenName,
        videoThumbnail: prev.videoThumbnail || item.videoThumbnail || '',
        senderAvatar: bestAvatar,
        fromProfilePic: bestAvatar,
        avatar: bestAvatar,
        profilePic: bestAvatar,
        senderAliases: mergedSenderAliases,
        recipientAliases: mergedRecAliases,
        _mergedIds: Array.from(existingGroup.mergedIds),
      };
    }
  }

  return [...groups.map((g) => g.item), ...passthrough].sort((a, b) => {
    const tA = Date.parse(String(a?.createdAt || '')) || 0;
    const tB = Date.parse(String(b?.createdAt || '')) || 0;
    return tB - tA;
  });
};

const isCapacitorNativeRuntime = (): boolean => {
  if (typeof window === 'undefined') return false;
  const w = window as any;
  return Boolean(w.Capacitor?.isNativePlatform?.() || w.AndroidBridge);
};

const resolveNotificationApiBase = (): string => {
  try {
    const envUrl = (import.meta as any)?.env?.VITE_APP_API_URL;
    if (envUrl && typeof envUrl === 'string' && /^https?:\/\//i.test(envUrl.trim())) {
      return envUrl.trim().replace(/\/+$/, '');
    }
  } catch {}
  return '';
};

const isJsonResponse = (res: Response): boolean => {
  const ct = String(res.headers.get('content-type') || '').toLowerCase();
  return ct.includes('application/json');
};

export const isActorSelf = (senderAliases: string[], recipientAliases: string[]): boolean => {
  const normSenders = senderAliases.map(normalizeId).filter((s) => Boolean(s) && !PLACEHOLDER_NOTIF_KEYS.has(s));
  const normRecipients = recipientAliases.map(normalizeId).filter((r) => Boolean(r) && !PLACEHOLDER_NOTIF_KEYS.has(r));
  return normSenders.some(s => normRecipients.includes(s));
};

const NOTIFICATIONS_COLLECTION = 'notifications';

// Clean legacy global key once on module load so old shared notifications never leak
try {
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem('@masti_global_notifications');
  }
} catch {}

/**
 * Creates and stores an isolated notification (synced to shared server + local cache).
 * Returns the created notification, or null if skipped (e.g. self-action or duplicate).
 */
export const createIsolatedNotification = async (params: {
  recipientId: string;
  recipientAliases: string[];
  videoOwnerId?: string;
  senderId: string;
  senderAliases?: string[];
  senderName: string;
  senderAvatar?: string;
  type: 'like' | 'follow' | 'comment' | 'share' | 'save' | 'verification' | 'monetization' | string;
  videoId?: string;
  videoThumbnail?: string;
  comment?: string;
  title?: string;
  message?: string;
}): Promise<AppNotification | null> => {
  const {
    recipientId,
    recipientAliases,
    videoOwnerId,
    senderId,
    senderAliases = [senderId],
    senderName,
    senderAvatar = '',
    type,
    videoId = '',
    videoThumbnail = '',
    comment = '',
  } = params;

  const expandedRecipientAliases = Array.from(
    new Set(
      [recipientId, videoOwnerId, ...recipientAliases, ...getCachedMastiBaseAliases([recipientId, videoOwnerId, ...recipientAliases])]
        .map(normalizeId)
        .filter((k) => Boolean(k) && k !== 'all' && !PLACEHOLDER_NOTIF_KEYS.has(k)),
    ),
  );
  const cleanRecipient = normalizeId(recipientId || expandedRecipientAliases[0]);
  const allRecipientAliases = expandedRecipientAliases;

  const cleanSender = normalizeId(senderId || senderAliases[0]);
  const allSenderAliases = Array.from(
    new Set([senderId, ...senderAliases].map(normalizeId).filter((k) => Boolean(k) && !PLACEHOLDER_NOTIF_KEYS.has(k)))
  );
  const normNotifType = String(type).toLowerCase();
  const isSocialType = SOCIAL_SEMANTIC_TYPES.has(normNotifType) || !SYSTEM_MESSAGE_TYPES.has(normNotifType);

  // 1. Validate recipient/sender and NEVER allow self or fake/anonymous social notifications
  if (allRecipientAliases.length === 0 || allSenderAliases.length === 0) {
    return null;
  }
  if (isSocialType && isActorSelf(allSenderAliases, allRecipientAliases)) {
    return null;
  }

  // 2. Prevent duplicate notifications locally for non-follow actions (server enforces authoritative dedupe & re-follow)
  const candidateNotification = {
    type,
    recipientId: cleanRecipient || allRecipientAliases[0],
    recipientAliases: allRecipientAliases,
    videoOwnerId: videoOwnerId ? String(videoOwnerId) : (cleanRecipient || allRecipientAliases[0]),
    senderId: cleanSender || allSenderAliases[0],
    senderAliases: allSenderAliases,
    senderName,
    videoId: videoId ? String(videoId) : '',
    comment,
  };
  const isDuplicateEligible =
    normNotifType !== 'follow' &&
    (normNotifType !== 'comment' || Boolean(normalizeNotificationCommentText({ comment })));
    if (
      isNotificationDismissed(candidateNotification) ||
      (isDuplicateEligible &&
        (() => {
          try {
            if (typeof localStorage !== 'undefined') {
              for (const alias of allRecipientAliases) {
                const raw = localStorage.getItem(`@masti_notifs_${alias}`);
                if (!raw) continue;
                const cached = JSON.parse(raw);
                if (
                  Array.isArray(cached) &&
                  cached.some((item: any) =>
                    notificationsMatchSemantically(item, candidateNotification, { matchRecipient: true }),
                  )
                ) {
                  return true;
                }
              }
            }
          } catch (err) {
            console.warn('[Notification] Duplicate check error, proceeding safely:', err);
          }
          return false;
        })())
    ) {
      return null;
    }

  // 3. Compose notification
  const notificationId = `notif_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
  const displaySender = senderName || `@${cleanSender}`;

  const defaultTitle =
    type === 'like' ? `${displaySender} liked your video` :
    type === 'follow' ? `${displaySender} started following you` :
    type === 'comment' ? `${displaySender} commented: "${comment.slice(0, 30)}"` :
    type === 'save' ? `${displaySender} saved your video` :
    type === 'share' ? `${displaySender} shared your video` :
    (type === 'welcome' || type === 'admin_welcome') ? 'Welcome to Masti Video! 🎉' :
    (type === 'verification' || type === 'verify') ? 'Account Verified (Blue Tick)' :
    (type === 'monetization' || type === 'monetize') ? 'Monetization Enabled (Earning Active)' :
    `${displaySender} sent you a notification`;

  const defaultMessage =
    type === 'like' ? 'liked your video' :
    type === 'follow' ? 'started following you' :
    type === 'comment' ? (comment || 'commented on your video') :
    type === 'save' ? 'saved your video' :
    type === 'share' ? 'shared your video' :
    (type === 'welcome' || type === 'admin_welcome') ? `Welcome to Masti Video! Aapka account ${MASTER_CREATOR_ADMIN_DISPLAY_NAME} par successfully ban gaya hai. Reels dekhein, videos upload karein aur apna creator safar shuru karein! 🎬✨` :
    (type === 'verification' || type === 'verify') ? 'Badhaai ho! Aapka account Masti Video Official dwara verify ho gaya hai aur aapko Blue Tick (Verified Badge) mil gaya hai. 🎉' :
    (type === 'monetization' || type === 'monetize') ? 'Badhaai ho! Aapka account Masti Video Official dwara successfully monetize ho gaya hai. Ab aap views aur creator rewards se paise kama sakte hain! 💰🎉' :
    'new activity';

  let notification: AppNotification = {
    notificationId,
    id: notificationId,
    recipientId: cleanRecipient || allRecipientAliases[0],
    recipientAliases: allRecipientAliases,
    videoOwnerId: videoOwnerId ? String(videoOwnerId) : (cleanRecipient || allRecipientAliases[0]),
    senderId: cleanSender || allSenderAliases[0],
    senderAliases: allSenderAliases,
    senderName: displaySender,
    senderAvatar,
    fromUserId: `@${cleanSender || allSenderAliases[0]}`,
    fromUserName: displaySender,
    fromProfilePic: senderAvatar,
    avatar: senderAvatar,
    profilePic: senderAvatar,
    type,
    videoId: videoId ? String(videoId) : '',
    videoThumbnail: videoThumbnail ? String(videoThumbnail) : '',
    createdAt: new Date().toISOString(),
    isRead: false,
    read: false,
    title: params.title || defaultTitle,
    message: params.message || defaultMessage,
    comment,
  };

  // 4. Persist to MastiBase (syncs system/welcome/monetization/verification/payout notices to server & writes recipient-scoped local cache)
  try {
    const mbResult = await createMastiBaseNotification({
      ...notification,
      recipientAliases: allRecipientAliases,
    });
    if (mbResult?.notification?.id) {
      notification = {
        ...notification,
        id: String(mbResult.notification.id),
        notificationId: String(mbResult.notification.notificationId || mbResult.notification.id),
      };
    }
  } catch (err) {
    console.warn('[Notification] MastiBase sync fallback:', err);
    try {
      allRecipientAliases.forEach(alias => {
        const userKey = `@masti_notifs_${alias}`;
        const raw = localStorage.getItem(userKey);
        const userList = raw ? JSON.parse(raw) : [];
        if (!userList.some((n: any) => n.id === notification.id || n.notificationId === notification.notificationId)) {
          userList.unshift(notification);
          localStorage.setItem(userKey, JSON.stringify(userList.slice(0, 100)));
        }
      });
    } catch {}
  }

  // 5. Broadcast event within current window/tabs for live real-time response
  try {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('masti-new-notification', { detail: notification })
      );
    }
  } catch {}

  return notification;
};

/**
 * Synchronously reads cached notifications for the active account aliases
 * from localStorage so Inbox & unread badges render on frame 1 without loading.
 */
export const doesNotificationTargetAliases = (
  item: any,
  normTargetSet: Set<string>,
): boolean => {
  if (!item || typeof item !== 'object' || normTargetSet.size === 0) return false;
  const rawType = String(item.type || item.notificationType || '').trim().toLowerCase();
  if (rawType === 'chat' || rawType === 'direct_chat_message') return false;
  if (!isValidRealNotificationActor(item)) return false;

  const recTokens = extractNotificationRecipientTokens(item);
  // Fail-closed: items without explicit target recipient metadata must NOT bleed into any user's inbox
  if (recTokens.length === 0) return false;
  if (!recTokens.some((r) => normTargetSet.has(r))) return false;

  // Suppress self-actions ONLY for social types (system/welcome/verification/monetization notices from admin are allowed)
  const semanticType = getSemanticNotificationType(item);
  if (SOCIAL_SEMANTIC_TYPES.has(semanticType)) {
    const actorMeta = resolveNotificationActorMeta(item);
    if (actorMeta.senderAliases.some((s) => normTargetSet.has(s))) return false;
  }
  return true;
};

/**
 * Synchronously reads cached notifications for the active account aliases
 * from localStorage so Inbox & unread badges render on frame 1 without loading.
 */
export const getCachedUserNotificationsSync = (
  currentUserAliases: string[],
): AppNotification[] => {
  if (typeof localStorage === 'undefined' || !Array.isArray(currentUserAliases) || currentUserAliases.length === 0) {
    return [];
  }
  const cachedExpanded = getCachedMastiBaseAliases(currentUserAliases);
  const normSet = new Set<string>();
  [...currentUserAliases, ...cachedExpanded].forEach((raw) => {
    const cleaned = normalizeId(raw);
    if (!cleaned || PLACEHOLDER_NOTIF_KEYS.has(cleaned)) return;
    normSet.add(cleaned);
    if (cleaned.includes('@')) {
      const local = cleaned.split('@')[0]?.trim();
      if (local && !PLACEHOLDER_NOTIF_KEYS.has(local)) {
        normSet.add(local);
      }
    }
  });
  if (normSet.size === 0) return [];

  const localReadIds = getLocalReadNotificationIds();
  const localDismissedIds = getLocalDismissedNotificationIds();
  const localDismissedSigs = getLocalDismissedNotificationSignatures();
  const byId = new Map<string, AppNotification>();

  for (const alias of normSet) {
    try {
      const key = `@masti_notifs_${alias}`;
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) continue;
      const validForAlias: any[] = [];
      parsed.forEach((item: any) => {
        if (!item || typeof item !== 'object') return;
        const rawType = String(item.type || item.notificationType || '').trim().toLowerCase();
        if (rawType === 'chat' || rawType === 'direct_chat_message') return;
        const notifId = String(item.notificationId || item.id || item._id || '').replace(/^fs_/, '');
        if (
          !notifId ||
          notifId === 'undefined' ||
          notifId === 'null' ||
          localDismissedIds.has(notifId) ||
          isNotificationDismissed({ ...item, id: notifId, notificationId: notifId }, localDismissedIds, localDismissedSigs)
        ) {
          return;
        }
        if (!doesNotificationTargetAliases(item, normSet)) return;
        validForAlias.push(item);

        const actorMeta = resolveNotificationActorMeta(item);
        const senderKeys = actorMeta.senderAliases;
        const normalizedType = (rawType === 'bookmark' ? 'save' : (rawType || 'activity')) as AppNotification['type'];
        const existing = byId.get(notifId);
        const mergedRead = Boolean(
          existing?.isRead || existing?.read || item.isRead || item.read || localReadIds.has(notifId),
        );
        const isSenderAdmin = actorMeta.isAdminActor;
        byId.set(notifId, {
          ...existing,
          ...item,
          ...(isSenderAdmin
            ? (() => {
                const adminPic = resolveMasterAdminAvatar(
                  item.senderAvatar,
                  item.fromProfilePic,
                  item.avatar,
                  item.profilePic,
                );
                return {
                  actorId: MASTER_CREATOR_ADMIN_MASTIBASE_ID,
                  senderId: MASTER_CREATOR_ADMIN_MASTIBASE_ID,
                  senderName: MASTER_CREATOR_ADMIN_DISPLAY_NAME,
                  fromUserName: MASTER_CREATOR_ADMIN_DISPLAY_NAME,
                  actorName: MASTER_CREATOR_ADMIN_DISPLAY_NAME,
                  fromUserId: MASTER_CREATOR_ADMIN_HANDLE,
                  senderAliases: actorMeta.senderAliases,
                  senderAvatar: adminPic,
                  fromProfilePic: adminPic,
                  avatar: adminPic,
                  profilePic: adminPic,
                };
              })()
            : {
                actorId: actorMeta.actorId || senderKeys[0] || '',
                senderId: actorMeta.actorId || senderKeys[0] || '',
                senderAliases: senderKeys,
                senderName: actorMeta.actorName,
                fromUserName: actorMeta.actorName,
                actorName: actorMeta.actorName,
                fromUserId: actorMeta.actorHandle,
                senderAvatar: actorMeta.actorAvatar,
                fromProfilePic: actorMeta.actorAvatar,
                avatar: actorMeta.actorAvatar,
                profilePic: actorMeta.actorAvatar,
              }),
          recipientId: item.recipientId || alias,
          recipientAliases:
            Array.isArray(item.recipientAliases) && item.recipientAliases.length > 0
              ? item.recipientAliases
              : [alias],
          type: normalizedType,
          notificationId: notifId,
          id: notifId,
          isRead: mergedRead,
          read: mergedRead,
        });
      });
      if (validForAlias.length !== parsed.length) {
        localStorage.setItem(key, JSON.stringify(validForAlias));
      }
    } catch {}
  }

  return dedupeNotificationsSemantic(Array.from(byId.values()));
};

const compactNotificationForStorage = (item: any) => {
  if (!item || typeof item !== 'object') return item;
  const trimDataUrl = (val: unknown) => {
    const s = String(val ?? '');
    return s.startsWith('data:') && s.length > 2048 ? '' : s;
  };
  return {
    ...item,
    senderAvatar: trimDataUrl(item.senderAvatar),
    fromProfilePic: trimDataUrl(item.fromProfilePic),
    avatar: trimDataUrl(item.avatar),
    profilePic: trimDataUrl(item.profilePic),
    videoThumbnail: trimDataUrl(item.videoThumbnail),
  };
};

/**
 * Synchronously persists the active account's non-dismissed notifications
 * across its @masti_notifs_<alias> keys with graceful QuotaExceeded handling.
 */
export const saveUserNotificationsCacheSync = (
  currentUserAliases: string[],
  notifications: any[],
): void => {
  if (typeof localStorage === 'undefined' || !Array.isArray(currentUserAliases) || !Array.isArray(notifications)) {
    return;
  }
  const cachedExpanded = getCachedMastiBaseAliases(currentUserAliases);
  const normAliasSet = new Set<string>();
  [...currentUserAliases, ...cachedExpanded].forEach((raw) => {
    const k = normalizeId(raw);
    if (!k || PLACEHOLDER_NOTIF_KEYS.has(k)) return;
    normAliasSet.add(k);
    if (k.includes('@')) {
      const local = k.split('@')[0]?.trim();
      if (local && !PLACEHOLDER_NOTIF_KEYS.has(local)) normAliasSet.add(local);
    }
  });
  const normAliases = Array.from(normAliasSet);
  if (normAliases.length === 0) return;

  const dismissedIds = getLocalDismissedNotificationIds();
  const dismissedSigs = getLocalDismissedNotificationSignatures();
  const safeList = dedupeNotificationsSemantic(
    notifications.filter(
      (n) =>
        n &&
        !isNotificationDismissed(n, dismissedIds, dismissedSigs) &&
        doesNotificationTargetAliases(n, normAliasSet),
    ),
  )
    .slice(0, 250)
    .map(compactNotificationForStorage);

  const caps = [250, 120, 50];
  for (const alias of normAliases) {
    const key = `@masti_notifs_${alias}`;
    for (const cap of caps) {
      try {
        localStorage.setItem(key, JSON.stringify(safeList.slice(0, cap)));
        break;
      } catch {}
    }
  }
};

/**
 * Fetches notifications strictly addressed to the given user aliases.
 * Merges shared server notifications + local offline store, suppressing self-actions.
 */
export const fetchUserNotifications = async (
  currentUserAliases: string[],
  options?: { onPartial?: (partial: AppNotification[]) => void },
): Promise<AppNotification[]> => {
  const cachedExpanded = getCachedMastiBaseAliases(currentUserAliases);
  const hasCachedUsrId = cachedExpanded.some((a) => a.startsWith('usr_') && a !== 'usr_anonymous');

  const buildAliases = (extra: string[] = []) => {
    const rawList: string[] = [];
    const seen = new Set<string>();
    [...currentUserAliases, ...cachedExpanded, ...extra].forEach((raw) => {
      const cleaned = String(raw ?? '').trim().replace(/^@+/, '');
      const norm = cleaned.toLowerCase();
      if (!norm || PLACEHOLDER_NOTIF_KEYS.has(norm) || seen.has(norm)) return;
      seen.add(norm);
      rawList.push(cleaned);
    });
    return { rawList, normList: Array.from(seen) };
  };

  const initialAliases = buildAliases();
  if (initialAliases.normList.length === 0) return [];

  let normUserAliases = initialAliases.normList;
  let normUserSet = new Set(normUserAliases);
  const localReadIds = getLocalReadNotificationIds();
  const localDismissedIds = getLocalDismissedNotificationIds();
  const localDismissedSigs = getLocalDismissedNotificationSignatures();
  const byId = new Map<string, AppNotification>();

  const upsertIfForMe = (rawItem: any, fallbackId?: string) => {
    if (!rawItem || typeof rawItem !== 'object') return;
    const rawType = String(rawItem.type || rawItem.notificationType || '').trim().toLowerCase();
    if (rawType === 'chat' || rawType === 'direct_chat_message') return;
    const normalizedType = (rawType === 'bookmark' ? 'save' : (rawType || 'activity')) as AppNotification['type'];

    const notifId = String(rawItem.notificationId || rawItem.id || rawItem._id || fallbackId || '').replace(/^fs_/, '');
    if (
      !notifId ||
      notifId === 'undefined' ||
      notifId === 'null' ||
      localDismissedIds.has(notifId) ||
      isNotificationDismissed({ ...rawItem, id: notifId, notificationId: notifId }, localDismissedIds, localDismissedSigs)
    ) {
      return;
    }

    if (!doesNotificationTargetAliases(rawItem, normUserSet)) return;

    const actorMeta = resolveNotificationActorMeta(rawItem);
    const senderKeys = actorMeta.senderAliases;

    const existing = byId.get(notifId);
    const mergedRead = Boolean(
      existing?.isRead ||
      existing?.read ||
      rawItem.isRead ||
      rawItem.read ||
      localReadIds.has(notifId),
    );
    const isSenderAdmin = actorMeta.isAdminActor;
    byId.set(notifId, {
      ...existing,
      ...rawItem,
      ...(isSenderAdmin
        ? (() => {
            const adminPic = resolveMasterAdminAvatar(
              rawItem.senderAvatar,
              rawItem.fromProfilePic,
              rawItem.avatar,
              rawItem.profilePic,
            );
            return {
              actorId: MASTER_CREATOR_ADMIN_MASTIBASE_ID,
              senderId: MASTER_CREATOR_ADMIN_MASTIBASE_ID,
              senderName: MASTER_CREATOR_ADMIN_DISPLAY_NAME,
              fromUserName: MASTER_CREATOR_ADMIN_DISPLAY_NAME,
              actorName: MASTER_CREATOR_ADMIN_DISPLAY_NAME,
              fromUserId: MASTER_CREATOR_ADMIN_HANDLE,
              senderAliases: actorMeta.senderAliases,
              senderAvatar: adminPic,
              fromProfilePic: adminPic,
              avatar: adminPic,
              profilePic: adminPic,
            };
          })()
        : {
            actorId: actorMeta.actorId || senderKeys[0] || '',
            senderId: actorMeta.actorId || senderKeys[0] || '',
            senderAliases: senderKeys,
            senderName: actorMeta.actorName,
            fromUserName: actorMeta.actorName,
            actorName: actorMeta.actorName,
            fromUserId: actorMeta.actorHandle,
            senderAvatar: actorMeta.actorAvatar,
            fromProfilePic: actorMeta.actorAvatar,
            avatar: actorMeta.actorAvatar,
            profilePic: actorMeta.actorAvatar,
          }),
      type: normalizedType,
      notificationId: notifId,
      id: notifId,
      isRead: mergedRead,
      read: mergedRead,
    });
  };

  const emitPartial = () => {
    if (!options?.onPartial || byId.size === 0) return;
    try {
      options.onPartial(dedupeNotificationsSemantic(Array.from(byId.values())));
    } catch {}
  };

  // Seed immediately from synchronous localStorage cache before any network wait (fail-closed recipient check)
  try {
    for (const alias of normUserAliases) {
      const raw = localStorage.getItem(`@masti_notifs_${alias}`);
      if (!raw) continue;
      const cached = JSON.parse(raw);
      if (Array.isArray(cached)) {
        cached.forEach((item: any) => upsertIfForMe(item));
      }
    }
    emitPartial();
  } catch {}

  const hasCachedRealEmail = cachedExpanded.some(
    (a) => a.includes('@') && !/@(masti\.in|mastiapp\.io|phone\.firebase\.masti\.in)$/i.test(a),
  );
  const mastiBasePromise = (async () => {
    const resolvedExpanded =
      hasCachedUsrId && hasCachedRealEmail
        ? cachedExpanded
        : await resolveMastiBaseOwnerAliases([
            ...currentUserAliases,
            ...cachedExpanded,
          ]).catch(() => cachedExpanded);
    const updated = buildAliases(resolvedExpanded);
    normUserAliases = updated.normList;
    normUserSet = new Set(normUserAliases);

    const remoteCandidates = updated.rawList
      .filter((a) => !/^user_[a-z0-9]{6,}$/i.test(a) || a.startsWith('usr_'))
      .sort((a, b) => {
        const rank = (v: string) =>
          v.startsWith('usr_') ? 0 : v.includes('@') ? 1 : v.length >= 20 ? 2 : 3;
        return rank(a) - rank(b);
      })
      .slice(0, 3);

    await Promise.allSettled(
      remoteCandidates.map(async (alias) => {
        try {
          const remoteNotifs = await getMastiBaseNotifications(alias);
          if (Array.isArray(remoteNotifs) && remoteNotifs.length > 0) {
            remoteNotifs.forEach((n: any) => upsertIfForMe(n));
            emitPartial();
          }
        } catch {}
      }),
    );
  })();

  await Promise.allSettled([mastiBasePromise]);

  // 4. Re-merge recipient-specific offline cache for any newly discovered aliases (strict recipient check)
  try {
    for (const alias of normUserAliases) {
      const userKey = `@masti_notifs_${alias}`;
      const raw = localStorage.getItem(userKey);
      if (raw) {
        const cached = JSON.parse(raw);
        if (Array.isArray(cached)) {
          cached.forEach((item: any) => upsertIfForMe(item));
        }
      }
    }
  } catch {}

  const list = dedupeNotificationsSemantic(Array.from(byId.values()));
  if (list.length > 0) {
    preserveMastiBaseNotificationsLocally(normUserAliases, list);
  }
  return list;
};

/**
 * Subscribes to real-time notification push via Server-Sent Events.
 */
export const subscribeToNotificationStream = (
  _currentUserAliases: string[],
  _onNotification: (notification: AppNotification) => void,
): (() => void) => {
  return () => {};
};

/**
 * Computes unread notification counts for the given user.
 * Counts ONLY unread notifications.
 */
export const countUserUnreadNotifications = async (
  currentUserAliases: string[]
): Promise<{ total: number; likes: number; follows: number; comments: number }> => {
  const notifs = await fetchUserNotifications(currentUserAliases);
  const counts = { total: 0, likes: 0, follows: 0, comments: 0 };

  notifs.forEach(n => {
    if (n.isRead || n.read || !isValidRealNotificationActor(n)) return;
    counts.total += 1;
    if (n.type === 'like') counts.likes += 1;
    else if (n.type === 'follow') counts.follows += 1;
    else if (n.type === 'comment') counts.comments += 1;
  });

  return counts;
};

/**
 * Marks notifications for the given user as read on server, database, and local storage immediately.
 */
export const markUserNotificationsAsRead = async (
  currentUserAliases: string[],
  notificationIds?: string[]
): Promise<void> => {
  const expandedAliases = [...currentUserAliases, ...getCachedMastiBaseAliases(currentUserAliases)];
  const normUserAliases = Array.from(
    new Set(expandedAliases.map(normalizeId).filter((k) => Boolean(k) && !PLACEHOLDER_NOTIF_KEYS.has(k))),
  );
  if (normUserAliases.length === 0) return;

  if (Array.isArray(notificationIds) && notificationIds.length > 0) {
    markLocalReadNotificationIds(notificationIds);
  }

  const targetIds =
    notificationIds && notificationIds.length > 0
      ? new Set(notificationIds.map((id) => String(id || '').trim().replace(/^fs_/, '')).filter(Boolean))
      : null;

  // 1. Update on MastiBase Cloud + shared server
  const primaryOwnerAlias =
    normUserAliases.find((a) => a.includes('@')) || normUserAliases[0] || '';
  try {
    if (notificationIds && notificationIds.length > 0) {
      await Promise.all(
        notificationIds
          .map((id) => String(id || '').trim().replace(/^fs_/, ''))
          .filter(Boolean)
          .slice(0, 20)
          .map((cleanId) => markMastiBaseNotificationRead(cleanId, primaryOwnerAlias).catch(() => null)),
      );
    } else if (primaryOwnerAlias) {
      await markMastiBaseAllNotificationsRead(primaryOwnerAlias).catch(() => null);
    }
  } catch (err) {
    console.warn('[Notification] MastiBase read status sync warning:', err);
  }
  // 2. Update user localStorage cache
  try {
    for (const alias of normUserAliases) {
      const userKey = `@masti_notifs_${alias}`;
      const raw = localStorage.getItem(userKey);
      if (raw) {
        const cached = JSON.parse(raw);
        if (Array.isArray(cached)) {
          const updated = cached.map((item: any) => {
            const itemIds = collectNotificationIds(item);
            if (!targetIds || itemIds.some((id) => targetIds.has(id))) {
              return { ...item, isRead: true, read: true };
            }
            return item;
          });
          localStorage.setItem(userKey, JSON.stringify(updated));
        }
      }
    }
  } catch {}
};

/**
 * Permanently dismisses/removes selected notifications from server, database, local storage caches, and MastiBase Cloud.
 */
export const dismissUserNotifications = async (
  currentUserAliases: string[],
  notificationIds: string[],
  options?: {
    dismissedItems?: any[];
    remainingNotifications?: any[];
  },
): Promise<void> => {
  const dismissedItems = Array.isArray(options?.dismissedItems) ? options!.dismissedItems : [];
  const cleanIds = Array.from(
    new Set(
      [
        ...(notificationIds || []),
        ...dismissedItems.flatMap((it) => collectNotificationIds(it)),
      ]
        .map((id) => String(id || '').trim().replace(/^fs_/, ''))
        .filter((id) => Boolean(id) && id !== 'undefined' && id !== 'null'),
    ),
  );
  if (cleanIds.length === 0 && dismissedItems.length === 0) return;

  if (cleanIds.length > 0) {
    markLocalDismissedNotificationIds(cleanIds);
  }
  const immediateExpanded = Array.from(
    new Set(
      [...currentUserAliases, ...getCachedMastiBaseAliases(currentUserAliases)]
        .map(normalizeId)
        .filter((k) => Boolean(k) && !PLACEHOLDER_NOTIF_KEYS.has(k)),
    ),
  );
  if (dismissedItems.length > 0) {
    markLocalDismissedNotificationSignatures(dismissedItems, immediateExpanded);
  }

  const expandedAliases = [...currentUserAliases, ...getCachedMastiBaseAliases(currentUserAliases)];
  const resolvedExpanded = await resolveMastiBaseOwnerAliases(expandedAliases).catch(() => expandedAliases);
  const normUserAliases = Array.from(
    new Set(
      [...expandedAliases, ...resolvedExpanded]
        .map(normalizeId)
        .filter((k) => Boolean(k) && !PLACEHOLDER_NOTIF_KEYS.has(k)),
    ),
  );
  if (dismissedItems.length > 0 && normUserAliases.length > immediateExpanded.length) {
    markLocalDismissedNotificationSignatures(dismissedItems, normUserAliases);
  }
  const idSet = new Set(cleanIds);
  const dismissedIdsNow = getLocalDismissedNotificationIds();
  const dismissedSigsNow = getLocalDismissedNotificationSignatures();

  const matchesDismissed = (item: any, docId?: string): boolean => {
    if (!item || typeof item !== 'object') return false;
    const itemIds = collectNotificationIds(item, docId);
    if (itemIds.some((nid) => idSet.has(nid))) return true;
    if (isNotificationDismissed(item, dismissedIdsNow, dismissedSigsNow)) return true;
    return dismissedItems.some((d) => notificationsMatchForDismissal(item, d));
  };

  const remainingSafe = Array.isArray(options?.remainingNotifications)
    ? options!.remainingNotifications
        .filter((item) => item && !matchesDismissed(item))
        .map((item) => {
          const cleanId = collectNotificationIds(item)[0] || '';
          return cleanId ? { ...item, id: cleanId, notificationId: cleanId } : item;
        })
    : [];

  // Preserve remaining non-dismissed notifications before clearing MastiBase remote user inbox
  if (remainingSafe.length > 0 && normUserAliases.length > 0) {
    preserveMastiBaseNotificationsLocally(normUserAliases, remainingSafe);
  }

  // Remove dismissed items from every @masti_notifs_* AND @masti_inbox_notifications_* localStorage cache
  try {
    if (typeof localStorage !== 'undefined') {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (
          !key ||
          (!key.startsWith('@masti_notifs_') && !key.startsWith('@masti_inbox_notifications_'))
        ) {
          continue;
        }
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        try {
          const cached = JSON.parse(raw);
          if (Array.isArray(cached)) {
            const filtered = cached.filter((item: any) => !matchesDismissed(item));
            if (filtered.length !== cached.length) {
              localStorage.setItem(key, JSON.stringify(filtered));
            }
          }
        } catch {}
      }
    }
  } catch {}

  // Delete permanently on MastiBase Cloud API
  try {
    await deleteMastiBaseNotifications(
      [...currentUserAliases, ...normUserAliases],
      cleanIds,
      dismissedItems,
      remainingSafe,
    );
  } catch (err) {
    console.warn('[Notification] Could not delete on MastiBase:', err);
  }
};

/**
 * Delivers an official congratulations notification + direct chat message
 * from Masti Video Official when a user is granted a Blue Tick (Verified Badge).
 */
export const deliverVerificationAwardNotice = async (params: {
  recipientId: string;
  recipientAliases: string[];
  recipientName?: string;
  recipientAvatar?: string;
}): Promise<void> => {
  const { recipientId, recipientAliases, recipientName, recipientAvatar } = params;
  const adminId = MASTER_CREATOR_ADMIN_MASTIBASE_ID;
  const adminHandle = MASTER_CREATOR_ADMIN_HANDLE.replace(/^@+/, '');
  const adminEmail = MASTER_CREATOR_ADMIN_EMAIL;
  const adminDisplayName = MASTER_CREATOR_ADMIN_DISPLAY_NAME;
  const adminAvatar = resolveMasterAdminAvatar();

  const title = 'Account Verified (Blue Tick)';
  const messageText =
    `Badhaai ho! Aapka account ${adminDisplayName} dwara verify ho gaya hai aur aapko Blue Tick (Verified Badge) mil gaya hai. 🎉`;
  const chatText =
    `Badhaai ho! 🎉 Aapka account ${adminDisplayName} dwara verify ho gaya hai aur aapko Blue Tick (Verified Badge) de diya gaya hai. Ab aap ek verified Masti creator hain! 🇮🇳✨`;

  // 1. Create official Activity Notification
  try {
    await createIsolatedNotification({
      recipientId,
      recipientAliases,
      senderId: adminId,
      senderAliases: [adminId, adminHandle, adminEmail, MASTER_CREATOR_ADMIN_FIREBASE_UID],
      senderName: adminDisplayName,
      senderAvatar: adminAvatar,
      type: 'verification',
      title,
      message: messageText,
    });
  } catch (err) {
    console.warn('[Notification] deliverVerificationAwardNotice activity failed:', err);
  }

  // 2. Send official Direct Chat Message
  try {
    const { sendDirectChatMessage, chatConversationId } = await import('./chatApi');
    const convId = chatConversationId(adminId, recipientId);
    await sendDirectChatMessage({
      conversationId: convId,
      senderId: adminId,
      senderMessagingId: adminId,
      senderAliases: [adminId, adminHandle, adminEmail, MASTER_CREATOR_ADMIN_FIREBASE_UID],
      senderName: adminDisplayName,
      senderAvatar: adminAvatar,
      recipientId,
      recipientMessagingId: recipientAliases[0] || recipientId,
      recipientAliases,
      recipientName: recipientName || recipientId,
      recipientAvatar: recipientAvatar || '',
      text: chatText,
      clientId: `verified_award_${normalizeId(recipientId)}`,
    });
  } catch (err) {
    console.warn('[Notification] deliverVerificationAwardNotice chat failed:', err);
  }
};

export const deliverMonetizationAwardNotice = async (params: {
  recipientId: string;
  recipientAliases: string[];
  recipientName?: string;
  recipientAvatar?: string;
}): Promise<void> => {
  const { recipientId, recipientAliases, recipientName, recipientAvatar } = params;
  const adminId = MASTER_CREATOR_ADMIN_MASTIBASE_ID;
  const adminHandle = MASTER_CREATOR_ADMIN_HANDLE.replace(/^@+/, '');
  const adminEmail = MASTER_CREATOR_ADMIN_EMAIL;
  const adminDisplayName = MASTER_CREATOR_ADMIN_DISPLAY_NAME;
  const adminAvatar = resolveMasterAdminAvatar();

  const title = 'Monetization Enabled (Earning Active)';
  const messageText =
    `Badhaai ho! Aapka account ${adminDisplayName} dwara successfully monetize ho gaya hai. Ab aap views aur creator rewards se paise kama sakte hain! 💰🎉`;
  const chatText =
    `Badhaai ho! 🎉 Aapka account ${adminDisplayName} dwara monetize kar diya gaya hai. Ab aapke videos aur reels par earnings shuru ho chuki hain! 💰✨`;

  // 1. Create official Activity Notification
  try {
    await createIsolatedNotification({
      recipientId,
      recipientAliases,
      senderId: adminId,
      senderAliases: [adminId, adminHandle, adminEmail, MASTER_CREATOR_ADMIN_FIREBASE_UID],
      senderName: adminDisplayName,
      senderAvatar: adminAvatar,
      type: 'monetization',
      title,
      message: messageText,
    });
  } catch (err) {
    console.warn('[Notification] deliverMonetizationAwardNotice activity failed:', err);
  }

  // 2. Send official Direct Chat Message
  try {
    const { sendDirectChatMessage, chatConversationId } = await import('./chatApi');
    const convId = chatConversationId(adminId, recipientId);
    await sendDirectChatMessage({
      conversationId: convId,
      senderId: adminId,
      senderMessagingId: adminId,
      senderAliases: [adminId, adminHandle, adminEmail, MASTER_CREATOR_ADMIN_FIREBASE_UID],
      senderName: adminDisplayName,
      senderAvatar: adminAvatar,
      recipientId,
      recipientMessagingId: recipientAliases[0] || recipientId,
      recipientAliases,
      recipientName: recipientName || recipientId,
      recipientAvatar: recipientAvatar || '',
      text: chatText,
      clientId: `monetize_award_${normalizeId(recipientId)}`,
    });
  } catch (err) {
    console.warn('[Notification] deliverMonetizationAwardNotice chat failed:', err);
  }
};

export const deliverPayoutStatusNotice = async (params: {
  recipientId: string;
  recipientAliases: string[];
  recipientName?: string;
  recipientAvatar?: string;
  status: 'approved' | 'rejected';
  amount: number;
  currency?: string;
  reason?: string;
  payoutKey: string;
}): Promise<void> => {
  const {
    recipientId,
    recipientAliases,
    recipientName,
    recipientAvatar,
    status,
    amount,
    currency = 'INR',
    reason = '',
    payoutKey,
  } = params;

  const cleanRecipient = normalizeId(recipientId || recipientAliases[0]);
  if (!cleanRecipient || !payoutKey) return;

  const dedupeStorageKey = `@masti_payout_notif_sent_${cleanRecipient}_${payoutKey}`;
  try {
    if (typeof localStorage !== 'undefined' && localStorage.getItem(dedupeStorageKey)) {
      return;
    }
  } catch {}

  const adminId = MASTER_CREATOR_ADMIN_MASTIBASE_ID;
  const adminHandle = MASTER_CREATOR_ADMIN_HANDLE.replace(/^@+/, '');
  const adminEmail = MASTER_CREATOR_ADMIN_EMAIL;
  const adminDisplayName = MASTER_CREATOR_ADMIN_DISPLAY_NAME;
  const adminAvatar = resolveMasterAdminAvatar();

  const amountLabel =
    amount > 0
      ? currency.toUpperCase() === 'INR'
        ? `₹${amount.toFixed(2)}`
        : `${currency.toUpperCase()} ${amount.toFixed(2)}`
      : 'payout';
  const cleanReason = String(reason || '').trim();

  const isApproved = status === 'approved';
  const notifType = isApproved ? 'payout_approved' : 'payout_rejected';
  const title = isApproved ? 'Payment Successful' : 'Payout Rejected';
  const messageText = isApproved
    ? cleanReason
      ? `Badhaai ho! Aapka ${amountLabel} ka payment ${adminDisplayName} Admin dwara approve aur process ho gaya hai. (${cleanReason}) 🎉`
      : `Badhaai ho! Aapka ${amountLabel} ka payment ${adminDisplayName} Admin dwara approve aur successfully process ho gaya hai. 💰🎉`
    : `Aapka ${amountLabel} ka payout request ${adminDisplayName} Admin dwara reject kar diya gaya hai. Reason: ${cleanReason || 'Payment details verify nahi ho sake.'}`;

  const chatText = isApproved
    ? cleanReason
      ? `🎉 Payment Successful! Aapka ${amountLabel} ka payout ${adminDisplayName} Admin dwara approve kar diya gaya hai. Note: ${cleanReason}`
      : `🎉 Payment Successful! Aapka ${amountLabel} ka payout ${adminDisplayName} Admin dwara approve aur process kar diya gaya hai.`
    : `❌ Payout Rejected: Aapka ${amountLabel} ka payout request ${adminDisplayName} Admin dwara reject kar diya gaya hai.\nReason: ${cleanReason || 'Payment details verify nahi ho sake.'}`;

  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(dedupeStorageKey, new Date().toISOString());
    }
  } catch {}

  try {
    await createIsolatedNotification({
      recipientId,
      recipientAliases,
      senderId: adminId,
      senderAliases: [adminId, adminHandle, adminEmail, MASTER_CREATOR_ADMIN_FIREBASE_UID],
      senderName: adminDisplayName,
      senderAvatar: adminAvatar,
      type: notifType,
      title,
      message: messageText,
    });
  } catch (err) {
    console.warn('[Notification] deliverPayoutStatusNotice activity failed:', err);
  }

  try {
    const { sendDirectChatMessage, chatConversationId } = await import('./chatApi');
    const convId = chatConversationId(adminId, recipientId);
    await sendDirectChatMessage({
      conversationId: convId,
      senderId: adminId,
      senderMessagingId: adminId,
      senderAliases: [adminId, adminHandle, adminEmail, MASTER_CREATOR_ADMIN_FIREBASE_UID],
      senderName: adminDisplayName,
      senderAvatar: adminAvatar,
      recipientId,
      recipientMessagingId: recipientAliases[0] || recipientId,
      recipientAliases,
      recipientName: recipientName || recipientId,
      recipientAvatar: recipientAvatar || '',
      text: chatText,
      clientId: `payout_${status}_${normalizeId(recipientId)}_${payoutKey}`,
    });
  } catch (err) {
    console.warn('[Notification] deliverPayoutStatusNotice chat failed:', err);
  }
};

export const deliverChallengeNotice = async (params: {
  recipientId: string;
  recipientAliases: string[];
  challengeId: string;
  challengeName: string;
  bonusAmount: number;
  currency?: string;
  phase: 'active' | 'eligible' | 'credited';
}): Promise<void> => {
  const {
    recipientId,
    recipientAliases,
    challengeId,
    challengeName,
    bonusAmount,
    currency = 'INR',
    phase,
  } = params;

  const cleanRecipient = normalizeId(recipientId || recipientAliases[0]);
  const cleanChallengeId = String(challengeId || '').trim();
  if (!cleanRecipient || !cleanChallengeId) return;

  const dedupeStorageKey = `@masti_challenge_notif_${cleanRecipient}_${cleanChallengeId}_${phase}`;
  try {
    if (typeof localStorage !== 'undefined' && localStorage.getItem(dedupeStorageKey)) {
      return;
    }
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(dedupeStorageKey, new Date().toISOString());
    }
  } catch {}

  const adminId = MASTER_CREATOR_ADMIN_MASTIBASE_ID;
  const adminHandle = MASTER_CREATOR_ADMIN_HANDLE.replace(/^@+/, '');
  const adminEmail = MASTER_CREATOR_ADMIN_EMAIL;
  const adminDisplayName = MASTER_CREATOR_ADMIN_DISPLAY_NAME;
  const adminAvatar = resolveMasterAdminAvatar();

  const amountLabel =
    bonusAmount > 0
      ? currency.toUpperCase() === 'INR'
        ? `₹${bonusAmount.toFixed(2)}`
        : `${currency.toUpperCase()} ${bonusAmount.toFixed(2)}`
      : 'Bonus';

  const title =
    phase === 'credited'
      ? 'Creator Challenge Bonus Credited'
      : phase === 'eligible'
        ? 'Challenge Target Completed!'
        : 'New Creator Challenge Active';
  const messageText =
    phase === 'credited'
      ? `Badhaai ho! "${challengeName}" challenge complete karne par ${amountLabel} bonus aapke wallet mein credit ho gaya hai.`
      : phase === 'eligible'
        ? `Aapne "${challengeName}" challenge target poora kar liya hai! Monetization > Bonus mein jaakar ${amountLabel} claim karein.`
        : `Naya challenge "${challengeName}" live hai! Target poora karein aur ${amountLabel} extra bonus paayein.`;

  try {
    await createIsolatedNotification({
      recipientId,
      recipientAliases,
      senderId: adminId,
      senderAliases: [adminId, adminHandle, adminEmail, MASTER_CREATOR_ADMIN_FIREBASE_UID],
      senderName: adminDisplayName,
      senderAvatar: adminAvatar,
      type: `challenge_${phase}`,
      title,
      message: messageText,
    });
  } catch (err) {
    console.warn('[Notification] deliverChallengeNotice failed:', err);
  }
};

export const WELCOME_NOTIF_SENT_PREFIX = '@masti_welcome_notif_sent_';

export const hasReceivedFirstTimeWelcomeNotice = (identities: Array<string | null | undefined>): boolean => {
  if (typeof localStorage === 'undefined') return false;
  const normKeys = Array.from(
    new Set(
      identities
        .map(normalizeId)
        .filter((k) => Boolean(k) && !PLACEHOLDER_NOTIF_KEYS.has(k)),
    ),
  );
  for (const key of normKeys) {
    try {
      if (localStorage.getItem(`${WELCOME_NOTIF_SENT_PREFIX}${key}`)) {
        return true;
      }
    } catch {}
  }
  return false;
};

export const markFirstTimeWelcomeNoticeSent = (identities: Array<string | null | undefined>): void => {
  if (typeof localStorage === 'undefined') return;
  const normKeys = Array.from(
    new Set(
      identities
        .map(normalizeId)
        .filter((k) => Boolean(k) && !PLACEHOLDER_NOTIF_KEYS.has(k)),
    ),
  );
  const ts = new Date().toISOString();
  for (const key of normKeys) {
    try {
      localStorage.setItem(`${WELCOME_NOTIF_SENT_PREFIX}${key}`, ts);
    } catch {}
  }
};

/**
 * Delivers an official Welcome to Masti Video notification from Admin (Masti Video Official)
 * once when a user creates a new account for the first time.
 */
export const deliverFirstTimeWelcomeNotice = async (params: {
  recipientId: string;
  recipientAliases: string[];
  recipientName?: string;
}): Promise<AppNotification | null> => {
  const { recipientId, recipientAliases } = params;
  const rawRecipientList = Array.from(
    new Set([recipientId, ...(Array.isArray(recipientAliases) ? recipientAliases : [])].map((v) => String(v ?? '').trim()).filter(Boolean)),
  );
  if (rawRecipientList.length === 0) return null;

  if (isMasterCreatorAdminIdentity(...rawRecipientList)) {
    return null;
  }

  const persistentMarkerKeys = rawRecipientList.filter((val) => {
    const clean = normalizeId(val);
    if (!clean || PLACEHOLDER_NOTIF_KEYS.has(clean)) return false;
    return val.includes('@') || clean.startsWith('usr_') || clean.length >= 16 || val === recipientId;
  });

  if (hasReceivedFirstTimeWelcomeNotice(persistentMarkerKeys)) {
    markFirstTimeWelcomeNoticeSent(persistentMarkerKeys);
    return null;
  }

  const adminId = MASTER_CREATOR_ADMIN_MASTIBASE_ID;
  const adminHandle = MASTER_CREATOR_ADMIN_HANDLE.replace(/^@+/, '');
  const adminEmail = MASTER_CREATOR_ADMIN_EMAIL;
  const adminDisplayName = MASTER_CREATOR_ADMIN_DISPLAY_NAME;
  const adminAvatar = resolveMasterAdminAvatar();

  const title = 'Welcome to Masti Video! 🎉';
  const messageText =
    `Welcome to Masti Video! Aapka account ${adminDisplayName} par successfully ban gaya hai. Reels dekhein, apna talent share karein aur naye creators se judein! 🎬✨`;

  markFirstTimeWelcomeNoticeSent(persistentMarkerKeys);

  try {
    const created = await createIsolatedNotification({
      recipientId: recipientId || rawRecipientList[0],
      recipientAliases: rawRecipientList,
      senderId: adminId,
      senderAliases: [adminId, adminHandle, adminEmail, MASTER_CREATOR_ADMIN_FIREBASE_UID],
      senderName: adminDisplayName,
      senderAvatar: adminAvatar,
      type: 'welcome',
      title,
      message: messageText,
    });
    return created;
  } catch (err) {
    console.warn('[Notification] deliverFirstTimeWelcomeNotice failed:', err);
    return null;
  }
};
