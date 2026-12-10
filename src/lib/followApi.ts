
const normKey = (v: any): string =>
  String(v ?? '')
    .trim()
    .replace(/^@+/, '')
    .toLowerCase();

const recentLocalFollowWriteAt = new Map<string, number>();
const LOCAL_FOLLOW_GRACE_MS = 45000;

export const markRecentLocalFollowPairs = (followerKeys: string[], followeeKeys: string[]) => {
  const fList = Array.from(new Set((followerKeys ?? []).map(normKey).filter(Boolean)));
  const tList = Array.from(new Set((followeeKeys ?? []).map(normKey).filter(Boolean)));
  if (fList.length === 0 || tList.length === 0) return;
  const now = Date.now();
  for (const fk of fList) {
    for (const tk of tList) {
      recentLocalFollowWriteAt.set(`${fk}__${tk}`, now);
    }
  }
};

export const markRecentLocalFollow = (followerKey: string, followeeKey: string) => {
  markRecentLocalFollowPairs([followerKey], [followeeKey]);
};

const isRecordInRecentLocalGrace = (fKeys: string[], tKeys: string[], id?: string): boolean => {
  const now = Date.now();
  if (id) {
    const ts = recentLocalFollowWriteAt.get(normKey(id));
    if (ts && now - ts < LOCAL_FOLLOW_GRACE_MS) return true;
  }
  for (const fk of fKeys) {
    for (const tk of tKeys) {
      const ts = recentLocalFollowWriteAt.get(`${fk}__${tk}`);
      if (ts && now - ts < LOCAL_FOLLOW_GRACE_MS) return true;
    }
  }
  return false;
};

const isHardFollowKey = (k: string): boolean => {
  const s = normKey(k);
  if (!s) return false;
  if (s.startsWith('usr_') && s !== 'usr_anonymous') return true;
  if (
    s.includes('@') &&
    !s.endsWith('@masti.in') &&
    !s.endsWith('@mastiapp.io') &&
    !s.endsWith('@phone.firebase.masti.in')
  ) {
    return true;
  }
  return false;
};

const doActorKeySetsMatch = (keysA: string[], keysB: string[]): boolean => {
  const hardA = keysA.filter(isHardFollowKey);
  const hardB = keysB.filter(isHardFollowKey);
  if (hardA.length > 0 && hardB.length > 0) {
    return hardA.some((k) => hardB.includes(k));
  }
  return keysA.some((k) => keysB.includes(k));
};

export async function sanitizeLocalFollowsCollection(_db: any, _ownerIdentities: string[]) {
  return [];
}

export interface FollowTombstonePair {
  followerAliases: string[];
  followeeAliases: string[];
  unfollowedAt?: number;
}

export async function fetchServerFollows(_identities: string[]) {
  return null;
}

export async function syncServerFollow(_payload: any): Promise<boolean> {
  return true;
}

export async function migrateLocalFollowsToServer(_records: any[]): Promise<boolean> {
  return true;
}

const isGenericKey = (k: string) =>
  !k ||
  k === 'usr_anonymous' ||
  k === 'anonymous' ||
  k === 'guest' ||
  k === 'user' ||
  k === 'creator' ||
  k === 'someone' ||
  k === 'unknown' ||
  k === 'masti user' ||
  k === 'masti creator' ||
  k === 'new user' ||
  k === 'newuser' ||
  /^fol_[a-z0-9]+$/i.test(k);

export const matchesTombstonePair = (
  fKeys: string[],
  tKeys: string[],
  unfollowedPairs?: FollowTombstonePair[],
  recordCreatedAt?: string | number,
): boolean => {
  if (!Array.isArray(unfollowedPairs) || unfollowedPairs.length === 0) return false;
  const recordTs =
    typeof recordCreatedAt === 'number'
      ? recordCreatedAt
      : Date.parse(String(recordCreatedAt || '')) || 0;
  return unfollowedPairs.some((pair) => {
    const matched =
      Array.isArray(pair?.followerAliases) &&
      Array.isArray(pair?.followeeAliases) &&
      doActorKeySetsMatch(fKeys, pair.followerAliases.map(normKey).filter(Boolean)) &&
      doActorKeySetsMatch(tKeys, pair.followeeAliases.map(normKey).filter(Boolean));
    if (!matched) return false;
    if (recordTs > 0 && typeof pair.unfollowedAt === 'number' && pair.unfollowedAt > 0) {
      return pair.unfollowedAt >= recordTs - 2000;
    }
    return true;
  });
};

export async function hydrateFollowsIntoLocalStore(
  _db: any,
  _records: any[],
  _ownerIdentities?: string[],
) {
  return;
}

export async function reconcileMastiBaseFollowsInLocalStore(
  _db: any,
  _ownerIdentities: string[],
  _mastiProfile: {
    followers?: any[];
    following?: any[];
    hasFollowLists?: boolean;
    followersCount?: number;
    followingCount?: number;
  } | null | undefined,
  _excludedFolloweeKeys?: Set<string>,
  _unfollowedPairs?: FollowTombstonePair[],
) {
  return;
}

export async function reconcileServerFollowsInLocalStore(
  _db: any,
  _ownerIdentities: string[],
  _serverData: { followers: any[]; following: any[]; unfollows?: FollowTombstonePair[] },
  _excludedFolloweeKeys?: Set<string>,
) {
  return;
}

export async function migrateFollowOwnerIdentity(_db: any, _params: any) {
  return;
}

export function deriveFollowerRecordsFromNotifications(
  notifications: any[],
  ownerIdentities: string[],
  options?: {
    ownerHandle?: string;
    ownerName?: string;
    ownerAvatar?: string;
    ownerEmail?: string;
    ownerBackendId?: string;
    unfollowedPairs?: FollowTombstonePair[];
  },
): any[] {
  if (!Array.isArray(notifications) || notifications.length === 0) return [];
  const ownerSet = new Set(
    (ownerIdentities ?? []).map(normKey).filter((k) => Boolean(k) && !isGenericKey(k)),
  );
  const ownerArr = Array.from(ownerSet);
  if (ownerArr.length === 0) return [];

  const deduped: Array<{ rec: any; fKeys: string[] }> = [];
  const sorted = [...notifications].sort((a, b) => {
    const aActor = String(a?.actorId || a?.senderId || '').trim();
    const bActor = String(b?.actorId || b?.senderId || '').trim();
    const aHard = isHardFollowKey(aActor) ? 1 : 0;
    const bHard = isHardFollowKey(bActor) ? 1 : 0;
    if (bHard !== aHard) return bHard - aHard;
    return (Date.parse(String(b?.createdAt || '')) || 0) - (Date.parse(String(a?.createdAt || '')) || 0);
  });

  for (const n of sorted) {
    if (!n || typeof n !== 'object') continue;
    const rawType = String(n.type || n.notificationType || '').trim().toLowerCase();
    if (rawType !== 'follow' && rawType !== 'follower' && rawType !== 'follows' && rawType !== 'followed') {
      continue;
    }

    const recTokens = Array.from(
      new Set(
        [
          n.recipientId,
          n.videoOwnerId,
          ...(Array.isArray(n.recipientAliases) ? n.recipientAliases : []),
        ]
          .map(normKey)
          .filter((k) => Boolean(k) && k !== 'all' && !isGenericKey(k)),
      ),
    );
    if (recTokens.length > 0 && !recTokens.some((tok) => ownerSet.has(tok))) {
      continue;
    }

    const rawHandle = String(n.fromUserId || n.actorUsername || n.senderUsername || '').trim();
    const rawId = String(n.actorId || n.senderId || rawHandle || '').trim();
    const rawEmail = String(n.actorEmail || n.senderEmail || '').trim().toLowerCase();
    const rawName = String(n.actorName || n.senderName || n.fromUserName || '').trim();
    const rawAvatar = String(n.senderAvatar || n.actorAvatar || n.fromProfilePic || n.avatar || n.profilePic || '').trim();

    const fKeys = Array.from(
      new Set(
        [
          rawId,
          rawHandle,
          rawEmail,
          ...(Array.isArray(n.senderAliases) ? n.senderAliases : []),
          !isGenericKey(normKey(rawName)) && !/\s/.test(rawName) ? rawName : '',
        ]
          .map(normKey)
          .filter((k) => Boolean(k) && !isGenericKey(k)),
      ),
    );
    if (fKeys.length === 0) continue;
    if (doActorKeySetsMatch(fKeys, ownerArr)) continue;
    if (matchesTombstonePair(fKeys, ownerArr, options?.unfollowedPairs, n.createdAt)) {
      continue;
    }
    if (deduped.some((entry) => doActorKeySetsMatch(entry.fKeys, fKeys))) {
      continue;
    }

    const cleanHandleSrc =
      (rawHandle && !isGenericKey(normKey(rawHandle)) ? rawHandle : '') ||
      (rawId && !isGenericKey(normKey(rawId)) && !rawId.startsWith('usr_') ? rawId : '') ||
      (!isGenericKey(normKey(rawName)) ? rawName.replace(/\s+/g, '') : '') ||
      fKeys[0];
    const followerId =
      cleanHandleSrc.includes('@') && cleanHandleSrc.includes('.')
        ? cleanHandleSrc
        : (cleanHandleSrc.startsWith('@') ? cleanHandleSrc : `@${cleanHandleSrc.replace(/^@+/, '')}`);

    const rec = {
      id: `${normKey(followerId)}__${ownerArr[0]}`,
      followerId,
      followerUserId: followerId,
      followerName: !isGenericKey(normKey(rawName)) ? rawName : followerId,
      followerPic: rawAvatar,
      followerEmail: rawEmail || undefined,
      followerUid: isHardFollowKey(rawId) || rawId.length >= 20 ? rawId : undefined,
      followerAliases: fKeys,
      followeeId: options?.ownerHandle || `@${ownerArr[0]}`,
      followeeBackendId: options?.ownerBackendId,
      followeeEmail: options?.ownerEmail,
      followeeName: options?.ownerName || options?.ownerHandle || `@${ownerArr[0]}`,
      followeePic: options?.ownerAvatar || '',
      followeeAliases: ownerArr,
      createdAt: String(n.createdAt || new Date().toISOString()),
      updatedAt: String(n.updatedAt || n.createdAt || new Date().toISOString()),
      source: 'notification',
    };
    deduped.push({ rec, fKeys });
  }

  return deduped.map((e) => e.rec);
}

