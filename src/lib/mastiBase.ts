import { getStoredMastiVideoQualitySync } from './videoDelivery';
import {
  buildMastiHeaders,
  MASTI_API_KEY,
  MASTI_BASE_URL,
  mastiEndpoints,
  mastiFetch,
  persistMastiAuthStorage,
  readMastiAuthStorage,
  setMastiApiAuthContext,
  unwrapMastiResponse,
} from '../services/mastiApi';

export interface MastiBaseRemoteTheme {
  iconStyle?: string;
  fontFamily?: string;
  isDarkMode?: boolean;
  layoutType?: string;
  borderRadius?: number;
  cameraEngine?: string;
  primaryColor?: string;
  secondaryColor?: string;
}

export interface MastiBaseCustomAdUnit {
  id?: string;
  name?: string;
  adUnitId: string;
  type?: string;
  placement?: string;
  isEnabled?: boolean;
}

export interface MastiBaseAdsConfig {
  enabled: boolean;
  isEnabled: boolean;
  isAdMobEnabled: boolean;
  globalAdsEnabled: boolean;
  testAdsEnabled: boolean;
  testMode: boolean;
  rawTestMode?: boolean;
  appId: string;
  bannerAdUnitId: string;
  interstitialAdUnitId: string;
  rewardedAdUnitId: string;
  nativeAdUnitId: string;
  appOpenAdUnitId: string;
  customAdUnits: MastiBaseCustomAdUnit[];
  adFrequency: number;
  reelsAdFrequency: number;
  bannerFrequency: number;
  interstitialFrequency: number;
  isUploadAllowed: boolean;
  isMaintenanceMode: boolean;
  isVerificationEnabled: boolean;
  isMonetizationEnabled?: boolean;
  isVirtualGiftingEnabled?: boolean;
  isSubscriptionsEnabled?: boolean;
  isBadgesEnabled?: boolean;
  minWithdrawalAmount?: number;
  earningRatePer1000Views?: number;
  announcementText: string;
  theme?: MastiBaseRemoteTheme;
  updatedAt?: string;
}

export interface MastiBaseCreatorChallenge {
  id: string;
  challengeName: string;
  description: string;
  originalVideosTarget: number;
  viewsPerVideoTarget: number;
  totalViewsTarget: number;
  bonusAmount: number;
  startAt?: string;
  expiresAt?: string;
  status: string;
  validOriginalVideosCount: number;
  qualifyingVideosCount: number;
  totalValidViews: number;
  isEligible: boolean;
  bonusCredited: boolean;
  claimedAt?: string;
  currency?: string;
}

export interface MastiBaseWalletTransaction {
  id: string;
  type: string;
  title: string;
  reason: string;
  amount: number;
  currency: string;
  status: string;
  createdAt: number;
  challengeId?: string;
}

const API_BASE = MASTI_BASE_URL;
const API_KEY = MASTI_API_KEY;

export interface MastiBaseUserSession {
  token?: string;
  apiKey?: string;
  userId?: string;
  mastiBaseUserId?: string;
  email?: string;
  uid?: string;
  userName?: string;
  updatedAt?: number;
}

const MB_SESSION_PREFIX = '@masti_mb_session_';
const MB_ACTIVE_KEY_STORAGE = '@masti_mb_active_session_key';
const memorySessionsByKey = new Map<string, MastiBaseUserSession>();

const normalizeMbSessionKey = (raw: unknown): string =>
  String(raw ?? '').trim().toLowerCase().replace(/^@+/, '');

const buildMbSessionLookupKeys = (identity?: {
  uid?: string | null;
  email?: string | null;
  mastiBaseUserId?: string | null;
  userId?: string | null;
} | null): string[] => {
  if (!identity) return [];
  return Array.from(
    new Set(
      [
        identity.uid,
        identity.mastiBaseUserId,
        identity.email,
        identity.userId,
      ]
        .map(normalizeMbSessionKey)
        .filter(
          (k) =>
            Boolean(k) &&
            k !== 'usr_anonymous' &&
            k !== 'anonymous' &&
            k !== 'guest',
        ),
    ),
  );
};

export const getMastiBaseUserSession = (identity?: {
  uid?: string | null;
  email?: string | null;
  mastiBaseUserId?: string | null;
  userId?: string | null;
} | null): MastiBaseUserSession | null => {
  const keys = buildMbSessionLookupKeys(identity);
  for (const k of keys) {
    const mem = memorySessionsByKey.get(k);
    if (mem && (mem.token || mem.apiKey || mem.mastiBaseUserId)) return mem;
  }
  if (typeof localStorage !== 'undefined') {
    for (const k of keys) {
      try {
        const raw = localStorage.getItem(`${MB_SESSION_PREFIX}${k}`);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          memorySessionsByKey.set(k, parsed);
          return parsed;
        }
      } catch {}
    }
  }
  return null;
};

export const saveMastiBaseUserSession = (
  identity: {
    uid?: string | null;
    email?: string | null;
    mastiBaseUserId?: string | null;
    userId?: string | null;
  } | null,
  session: {
    token?: string | null;
    apiKey?: string | null;
    userId?: string | null;
    mastiBaseUserId?: string | null;
    email?: string | null;
    uid?: string | null;
    userName?: string | null;
  },
) => {
  const keys = buildMbSessionLookupKeys({
    uid: session.uid || identity?.uid,
    email: session.email || identity?.email,
    mastiBaseUserId: session.mastiBaseUserId || session.userId || identity?.mastiBaseUserId,
    userId: session.userId || identity?.userId,
  });
  if (keys.length === 0) return null;
  const existing = getMastiBaseUserSession({
    uid: session.uid || identity?.uid,
    email: session.email || identity?.email,
    mastiBaseUserId: session.mastiBaseUserId || identity?.mastiBaseUserId,
    userId: identity?.userId,
  });
  const nextToken = String(session.token || existing?.token || '').trim();
  const nextApiKey = String(session.apiKey || existing?.apiKey || '').trim();
  const nextMbId = String(
    session.mastiBaseUserId || session.userId || existing?.mastiBaseUserId || identity?.mastiBaseUserId || '',
  ).trim();
  const nextEmail = String(session.email || existing?.email || identity?.email || '')
    .trim()
    .toLowerCase();
  const nextUid = String(session.uid || existing?.uid || identity?.uid || '').trim();
  const nextUserName = String(session.userName || existing?.userName || '').trim();
  const record: MastiBaseUserSession = {
    ...(nextToken ? { token: nextToken } : {}),
    ...(nextApiKey ? { apiKey: nextApiKey } : {}),
    ...(nextMbId ? { userId: nextMbId, mastiBaseUserId: nextMbId } : {}),
    ...(nextEmail ? { email: nextEmail } : {}),
    ...(nextUid ? { uid: nextUid } : {}),
    ...(nextUserName ? { userName: nextUserName } : {}),
    updatedAt: Date.now(),
  };
  keys.forEach((k) => {
    memorySessionsByKey.set(k, record);
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(`${MB_SESSION_PREFIX}${k}`, JSON.stringify(record));
      } catch {}
    }
  });
  if (
    activeMastiUserContext &&
    buildMbSessionLookupKeys(activeMastiUserContext).some((ak) => keys.includes(ak))
  ) {
    activeMastiUserContext = {
      ...activeMastiUserContext,
      userId:
        nextMbId ||
        activeMastiUserContext.userId ||
        nextEmail ||
        nextUid,
      ...(nextMbId ? { mastiBaseUserId: nextMbId } : {}),
      ...(nextEmail ? { email: nextEmail } : {}),
      ...(nextUid ? { uid: nextUid } : {}),
      ...(nextUserName ? { userName: nextUserName } : {}),
      ...(nextToken ? { token: nextToken } : {}),
      ...(nextApiKey ? { apiKey: nextApiKey } : {}),
    };
  }
  return record;
};

export const clearMastiBaseUserSession = (identity?: {
  uid?: string | null;
  email?: string | null;
  mastiBaseUserId?: string | null;
  userId?: string | null;
} | null) => {
  const keys = buildMbSessionLookupKeys(identity);
  keys.forEach((k) => {
    memorySessionsByKey.delete(k);
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.removeItem(`${MB_SESSION_PREFIX}${k}`);
      } catch {}
    }
  });
  if (!identity) {
    activeMastiUserContext = { userId: '', userName: '', token: '', apiKey: '' };
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.removeItem(MB_ACTIVE_KEY_STORAGE);
      } catch {}
    }
  }
};

let activeMastiUserContext: {
  userId: string;
  userName: string;
  token?: string;
  apiKey?: string;
  uid?: string;
  email?: string;
  mastiBaseUserId?: string;
} | null = null;

export const setMastiBaseActiveUser = (
  user?: {
    userId?: string | null;
    email?: string | null;
    mastiBaseUserId?: string | null;
    uid?: string | null;
    userName?: string | null;
    name?: string | null;
    username?: string | null;
    token?: string | null;
    apiKey?: string | null;
  } | null,
) => {
  if (!user) {
    activeMastiUserContext = { userId: '', userName: '', token: '', apiKey: '' };
    setMastiApiAuthContext(null);
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.removeItem(MB_ACTIVE_KEY_STORAGE);
      } catch {}
    }
    return;
  }
  const rawEmail = String(user.email || '').trim().toLowerCase();
  const realEmail =
    rawEmail && !/@(masti\.in|mastiapp\.io|phone\.firebase\.masti\.in)$/i.test(rawEmail)
      ? rawEmail
      : '';
  const storedSession = getMastiBaseUserSession({
    uid: user.uid,
    email: rawEmail,
    mastiBaseUserId: user.mastiBaseUserId,
    userId: user.userId,
  });
  const resolvedMbId = String(user.mastiBaseUserId || storedSession?.mastiBaseUserId || '').trim();
  const resolvedId = String(
    resolvedMbId || realEmail || user.uid || rawEmail || user.userId || '',
  ).trim();
  const resolvedName = String(
    user.name || user.userName || user.username || user.userId || storedSession?.userName || '',
  ).trim();
  const resolvedToken = String(user.token || storedSession?.token || '').trim();
  const resolvedApiKey = String(user.apiKey || storedSession?.apiKey || '').trim();
  activeMastiUserContext = {
    userId: resolvedId,
    userName: resolvedName,
    ...(resolvedToken ? { token: resolvedToken } : {}),
    ...(resolvedApiKey ? { apiKey: resolvedApiKey } : {}),
    ...(user.uid ? { uid: String(user.uid).trim() } : {}),
    ...(rawEmail ? { email: rawEmail } : {}),
    ...(resolvedMbId ? { mastiBaseUserId: resolvedMbId } : {}),
  };
  setMastiApiAuthContext({
    userId: resolvedMbId || resolvedId,
    userName: resolvedName,
    ...(resolvedToken ? { token: resolvedToken } : {}),
    ...(resolvedApiKey ? { apiKey: resolvedApiKey } : {}),
  });
  if (user.token || user.apiKey) {
    saveMastiBaseUserSession(
      {
        uid: user.uid,
        email: rawEmail,
        mastiBaseUserId: resolvedMbId,
        userId: user.userId,
      },
      {
        token: user.token,
        apiKey: user.apiKey,
        mastiBaseUserId: resolvedMbId,
        email: rawEmail,
        uid: user.uid,
        userName: resolvedName,
      },
    );
  }
  const activeKey = normalizeMbSessionKey(user.uid || resolvedMbId || rawEmail || resolvedId);
  if (activeKey && typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(MB_ACTIVE_KEY_STORAGE, activeKey);
    } catch {}
  }
};

const getActiveMastiUserHeaders = (): Record<string, string> => {
  let userId = activeMastiUserContext?.mastiBaseUserId || activeMastiUserContext?.userId || '';
  let userName = activeMastiUserContext?.userName || '';
  let token = activeMastiUserContext?.token || '';
  let apiKey = activeMastiUserContext?.apiKey || '';
  if (activeMastiUserContext === null && typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem('@masti_current_user');
      if (raw) {
        const cur = JSON.parse(raw);
        if (cur && typeof cur === 'object') {
          const rawEmail = String(cur.email || '').trim().toLowerCase();
          const realEmail =
            rawEmail && !/@(masti\.in|mastiapp\.io|phone\.firebase\.masti\.in)$/i.test(rawEmail)
              ? rawEmail
              : '';
          const stored = getMastiBaseUserSession({
            uid: cur.uid,
            email: rawEmail,
            mastiBaseUserId: cur.mastiBaseUserId,
            userId: cur.userId,
          });
          userId = String(
            cur.mastiBaseUserId || stored?.mastiBaseUserId || realEmail || cur.uid || rawEmail || '',
          ).trim();
          userName = String(cur.name || cur.userName || cur.username || cur.userId || '').trim();
          token = String(stored?.token || '').trim();
          apiKey = String(stored?.apiKey || '').trim();
        }
      }
    } catch {}
  }
  const out: Record<string, string> = {};
  if (userId) out['x-user-id'] = userId;
  if (userName) out['x-user-name'] = userName;
  if (token) out['Authorization'] = `Bearer ${token}`;
  if (apiKey) out['x-api-key'] = apiKey;
  return out;
};

const apiHeaders = (extra: Record<string, string> = {}, includeContentType = true) => {
  const userHeaders = getActiveMastiUserHeaders();
  return buildMastiHeaders(
    {
      ...userHeaders,
      ...extra,
    },
    includeContentType,
  );
};

export const getMastiBaseAuthHeaders = (
  extra: Record<string, string> = {},
  includeContentType = true,
) => apiHeaders(extra, includeContentType);

const compactChatAvatarForWire = (url: unknown): string => {
  const s = String(url ?? '').trim();
  if (!s) return '';
  // Never resend large inline base64 data URLs inside every chat message — saves huge MB on 2G/3G
  if (s.startsWith('data:') && s.length > 1024) return '';
  return s;
};

const fetchWithChatTimeout = async (
  input: string,
  init: RequestInit = {},
  timeoutMs = 8000,
): Promise<Response> => {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('offline');
  }
  const hasExplicitContentType = Boolean(
    init.headers &&
      ('Content-Type' in (init.headers as Record<string, string>) ||
        'content-type' in (init.headers as Record<string, string>)),
  );
  return mastiFetch(input, {
    ...init,
    omitContentType: !hasExplicitContentType,
    timeoutMs,
  });
};

export const isAllowedAdminRemoteAvatar = (url: unknown): boolean => {
  const s = String(url ?? '').trim();
  if (!s) return false;
  return /mb_avatar_1795869512566_c4e089e5/i.test(s);
};

export const normalizeMastiAvatarUrl = (url: any, _allowAdminDicebear = false): string => {
  if (!url) return '';
  const trimmed = String(url).trim();
  if (
    !isAllowedAdminRemoteAvatar(trimmed) &&
    /dicebear|bottts|robohash|avatar\.iran\.liara\.run|images\.unsplash\.com\/photo-1534528741775|mb_avatar_1794937509074_6edfe27c/i.test(trimmed)
  ) {
    return '';
  }
  if (/20261117_155140_5c092eda|20261119_221650_1383c3ea/i.test(trimmed)) {
    return MASTER_CREATOR_ADMIN_DEFAULT_DP;
  }
  return trimmed;
};

export const normalizeMastiMediaUrl = (url: any): string => {
  if (!url) return '';
  return String(url).trim();
};

export const MASTER_CREATOR_ADMIN_EMAIL = 'rajkalikumar8789@gmail.com';
export const MASTER_CREATOR_ADMIN_MASTIBASE_ID = 'usr_78a10e06';
export const MASTER_CREATOR_ADMIN_FIREBASE_UID = '82AoTFpuyTcs9es3B7JRALbM2uz1';
export const MASTER_CREATOR_ADMIN_DISPLAY_NAME = 'Masti Video Official';
export const MASTER_CREATOR_ADMIN_HANDLE = '@mastivideoofficial';
export const MASTER_CREATOR_ADMIN_USERNAME = 'mastivideoofficial';
export const MASTER_CREATOR_ADMIN_BIO = 'Short video creator on Masti 🇮🇳';
export const MASTER_CREATOR_ADMIN_DEFAULT_DP = '/apple-touch-icon.png';
export const MASTER_CREATOR_ADMIN_LOCAL_LOGO = '/apple-touch-icon.png';
export const MASTER_CREATOR_ADMIN_LEGACY_ALIASES = [
  MASTER_CREATOR_ADMIN_MASTIBASE_ID,
  'usr_rajkali_owner',
  MASTER_CREATOR_ADMIN_EMAIL,
  MASTER_CREATOR_ADMIN_FIREBASE_UID,
  'EBihDXVKsUZ4WKHVrBi1ZGhPvCE2',
  'rajkalikumar8789',
  '@rajkalikumar8789',
  'rajkalikumar',
  '@rajkalikumar',
  'Raj Kali Kumar',
  'mastivideoofficial',
  '@mastivideoofficial',
  'Masti Video Official',
  MASTER_CREATOR_ADMIN_USERNAME,
  MASTER_CREATOR_ADMIN_HANDLE,
  MASTER_CREATOR_ADMIN_DISPLAY_NAME,
];
const MASTER_ADMIN_PERMANENT_PROFILE_KEY = '@masti_master_admin_permanent_profile_v3';
const MASTER_ADMIN_IDENTITY_SET = new Set([
  'rajkalikumar8789@gmail.com',
  'usr_78a10e06',
  'usr_rajkali_owner',
  '82aotfpuytcs9es3b7jralbm2uz1',
  'ebihdxvksuz4wkhvrbi1zghpvce2',
  'rajkalikumar8789',
  'rajkalikumar',
  'raj kali kumar',
  'mastivideoofficial',
  'masti video official',
]);

export const isMasterCreatorAdminIdentity = (...candidates: unknown[]): boolean => {
  for (const cand of candidates) {
    if (cand === null || cand === undefined) continue;
    const raw = String(cand).trim().replace(/^@+/, '').toLowerCase();
    if (!raw) continue;
    if (MASTER_ADMIN_IDENTITY_SET.has(raw)) return true;
  }
  return false;
};

export const isMasterCreatorAdminRecord = (record: any): boolean => {
  if (!record || typeof record !== 'object') {
    return isMasterCreatorAdminIdentity(record);
  }
  return isMasterCreatorAdminIdentity(
    record.email,
    record.userEmail,
    record.ownerEmail,
    record.peerEmail,
    record.id,
    record.mastiBaseUserId,
    record.backendUserId,
    record.firebaseUid,
    record.authUid,
    record.uid,
    record.accountId,
    record.userId,
    record.user,
    record.username,
    record.userName,
    record.name,
    record.displayName,
    record.actorId,
    record.actorName,
    record.senderId,
    record.senderName,
    record.peerId,
    record.peerUserId,
    record.peerName,
    record.profile?.id,
    record.profile?.mastiBaseUserId,
    record.profile?.firebaseUid,
    record.profile?.email,
    record.profile?.username,
    record.profile?.userName,
    record.profile?.userId,
    record.profile?.name,
    record.user?.id,
    record.user?.firebaseUid,
    record.user?.email,
    record.user?.username,
    record.user?.name,
  );
};

const MASTI_NON_ACTOR_ROW_ID_REGEX = /^(fol|med|not|notif|msg|conv|call)_[a-z0-9_-]+$/i;
const MASTI_INTERNAL_RECORD_ID_REGEX = /^(usr|fol|med|not|notif|msg|conv|call)_[a-z0-9_-]+$/i;
const MASTI_GENERIC_HANDLE_REGEX = /^(user|newuser|creator|someone|unknown|anonymous|guest|masti user|masti creator|new user|user_[a-z0-9]+)$/i;

export const isNonActorMastiRowId = (val: unknown): boolean => {
  const clean = String(val ?? '').trim().replace(/^@+/, '');
  return Boolean(clean && MASTI_NON_ACTOR_ROW_ID_REGEX.test(clean));
};

export const isInternalMastiRecordId = (val: unknown): boolean => {
  const clean = String(val ?? '').trim().replace(/^@+/, '');
  return Boolean(clean && MASTI_INTERNAL_RECORD_ID_REGEX.test(clean));
};

export const isPlaceholderMastiHandle = (val: unknown): boolean => {
  const clean = String(val ?? '').trim().replace(/^@+/, '');
  return !clean || MASTI_GENERIC_HANDLE_REGEX.test(clean);
};

export const resolveCanonicalMastiUserIdentity = (input: {
  isAdmin?: boolean;
  id?: unknown;
  mastiBaseUserId?: unknown;
  backendUserId?: unknown;
  email?: unknown;
  username?: unknown;
  userName?: unknown;
  userId?: unknown;
  user?: unknown;
  name?: unknown;
  displayName?: unknown;
  fallbackHandle?: unknown;
}) => {
  const isAdmin =
    Boolean(input.isAdmin) ||
    isMasterCreatorAdminIdentity(
      input.id,
      input.mastiBaseUserId,
      input.backendUserId,
      input.email,
      input.username,
      input.userName,
      input.userId,
      input.user,
      input.name,
      input.displayName,
    );

  if (isAdmin) {
    return {
      isAdmin: true,
      username: MASTER_CREATOR_ADMIN_USERNAME,
      handle: MASTER_CREATOR_ADMIN_HANDLE,
      displayName: MASTER_CREATOR_ADMIN_DISPLAY_NAME,
      email: MASTER_CREATOR_ADMIN_EMAIL,
      backendUserId: MASTER_CREATOR_ADMIN_MASTIBASE_ID,
    };
  }

  const emailStr = String(input.email ?? '').trim();
  const rawNameStr = String(input.name ?? input.displayName ?? '').trim();
  const nameAsAtHandle = rawNameStr.startsWith('@') ? rawNameStr.replace(/^@+/, '').trim() : '';

  const pickValidHandle = (val: unknown): string => {
    const s = String(val ?? '').trim();
    if (!s || s.includes(' ')) return '';
    if (s.includes('@') && !s.startsWith('@') && s.includes('.')) return '';
    const clean = s.replace(/^@+/, '').trim();
    if (!clean || isInternalMastiRecordId(clean) || isPlaceholderMastiHandle(clean)) return '';
    return clean;
  };

  const cleanUsername =
    pickValidHandle(input.username) ||
    pickValidHandle(input.userName) ||
    pickValidHandle(input.user) ||
    pickValidHandle(input.userId) ||
    pickValidHandle(nameAsAtHandle) ||
    pickValidHandle(input.fallbackHandle) ||
    (emailStr && emailStr.includes('@') ? pickValidHandle(emailStr.split('@')[0]) : '') ||
    'creator';

  const handle = `@${cleanUsername}`;

  const backendUserId = [input.mastiBaseUserId, input.backendUserId, input.id]
    .map((v) => String(v ?? '').trim())
    .find(
      (v) =>
        Boolean(v) &&
        !isNonActorMastiRowId(v) &&
        /^usr_/i.test(v) &&
        v.toLowerCase() !== 'usr_anonymous',
    );

  const cleanDisplayName = (() => {
    const stripped = rawNameStr.replace(/^@+/, '').trim();
    if (!stripped || isInternalMastiRecordId(stripped) || isPlaceholderMastiHandle(stripped)) {
      return cleanUsername || 'Masti Creator';
    }
    return stripped;
  })();

  return {
    isAdmin: false,
    username: cleanUsername,
    handle,
    displayName: cleanDisplayName,
    email: emailStr || undefined,
    backendUserId,
  };
};

export const isDefaultMasterAdminAvatar = (url: unknown): boolean => {
  const clean = normalizeMastiAvatarUrl(url, true);
  if (!clean) return true;
  if (
    clean === MASTER_CREATOR_ADMIN_DEFAULT_DP ||
    clean === MASTER_CREATOR_ADMIN_LOCAL_LOGO ||
    isAllowedAdminRemoteAvatar(clean) ||
    /20261119_221650_1383c3ea|20261117_155140_5c092eda|mb_avatar_1795869512566_c4e089e5/i.test(clean)
  ) {
    return true;
  }
  return false;
};

export const isCustomMasterAdminAvatar = (url: unknown): boolean => {
  const clean = normalizeMastiAvatarUrl(url, true);
  return Boolean(clean) && !isDefaultMasterAdminAvatar(clean);
};

export const readMasterAdminPermanentProfile = (): Record<string, any> => {
  let stored: Record<string, any> = {};
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(MASTER_ADMIN_PERMANENT_PROFILE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          stored = parsed;
        }
      }
    }
  } catch {}

  const storedDp = normalizeMastiAvatarUrl(stored.profileImage || stored.avatarUrl || stored.avatar || '', true);
  const hasCustomDp = Boolean(
    isCustomMasterAdminAvatar(storedDp) && stored.hasCustomDp !== false,
  );
  const dp = hasCustomDp ? storedDp : MASTER_CREATOR_ADMIN_DEFAULT_DP;
  const socialLinks = {
    website: String(stored.socialLinks?.website || ''),
    youtube: String(stored.youtube ?? stored.socialLinks?.youtube ?? ''),
    facebook: String(stored.facebook ?? stored.socialLinks?.facebook ?? ''),
    whatsapp: String(stored.socialLinks?.whatsapp || ''),
    instagram: String(stored.instagram ?? stored.socialLinks?.instagram ?? ''),
  };
  const rawStoredBio = String(stored.bio ?? '').trim();
  const bio = (!rawStoredBio || rawStoredBio === 'Masti Video Creator & Content Publisher')
    ? MASTER_CREATOR_ADMIN_BIO
    : rawStoredBio;

  return {
    ...stored,
    id: MASTER_CREATOR_ADMIN_MASTIBASE_ID,
    mastiBaseUserId: MASTER_CREATOR_ADMIN_MASTIBASE_ID,
    firebaseUid: MASTER_CREATOR_ADMIN_FIREBASE_UID,
    accountId: MASTER_CREATOR_ADMIN_FIREBASE_UID,
    email: MASTER_CREATOR_ADMIN_EMAIL,
    name: MASTER_CREATOR_ADMIN_DISPLAY_NAME,
    userId: MASTER_CREATOR_ADMIN_HANDLE,
    username: MASTER_CREATOR_ADMIN_USERNAME,
    userName: MASTER_CREATOR_ADMIN_HANDLE,
    bio,
    hasCustomDp,
    profileImage: dp,
    avatarUrl: dp,
    avatar: dp,
    isVerified: true,
    youtube: socialLinks.youtube,
    instagram: socialLinks.instagram,
    facebook: socialLinks.facebook,
    socialLinks,
    previousHandles: Array.from(
      new Set([
        MASTER_CREATOR_ADMIN_HANDLE,
        '@rajkalikumar8789',
        ...(Array.isArray(stored.previousHandles) ? stored.previousHandles : []),
      ]),
    ),
  };
};

let lastLocalAdminProfileWriteAt = 0;

export const resolveMasterAdminAvatar = (...candidates: unknown[]): string => {
  const permanent = readMasterAdminPermanentProfile();
  if (permanent.hasCustomDp && isCustomMasterAdminAvatar(permanent.profileImage)) {
    return permanent.profileImage;
  }
  for (const cand of candidates) {
    const clean = normalizeMastiAvatarUrl(cand);
    if (isCustomMasterAdminAvatar(clean)) {
      return clean;
    }
  }
  for (const cand of candidates) {
    const clean = normalizeMastiAvatarUrl(cand);
    if (isAllowedAdminRemoteAvatar(clean)) {
      return clean;
    }
  }
  return MASTER_CREATOR_ADMIN_DEFAULT_DP;
};

export const saveMasterAdminPermanentProfile = (patch: Record<string, any> = {}) => {
  if (!patch?._fromRemoteSync) {
    lastLocalAdminProfileWriteAt = Date.now();
  }
  const current = readMasterAdminPermanentProfile();
  const incomingDp = normalizeMastiAvatarUrl(
    patch.profileImage || patch.avatarUrl || patch.avatar || '',
  );
  const explicitResetToDefault = patch.hasCustomDp === false;
  let nextDp: string;
  let nextHasCustomDp: boolean;

  if (explicitResetToDefault) {
    nextDp = MASTER_CREATOR_ADMIN_DEFAULT_DP;
    nextHasCustomDp = false;
  } else if (isCustomMasterAdminAvatar(incomingDp)) {
    nextDp = incomingDp;
    nextHasCustomDp = true;
  } else if (current.hasCustomDp && isCustomMasterAdminAvatar(current.profileImage)) {
    nextDp = current.profileImage;
    nextHasCustomDp = true;
  } else {
    nextDp = incomingDp || current.profileImage || MASTER_CREATOR_ADMIN_DEFAULT_DP;
    nextHasCustomDp = isCustomMasterAdminAvatar(nextDp);
  }
  const nextBio =
    typeof patch.bio === 'string' && patch.bio.trim()
      ? patch.bio.trim()
      : current.bio || MASTER_CREATOR_ADMIN_BIO;
  const incomingSocial = patch.socialLinks && typeof patch.socialLinks === 'object' ? patch.socialLinks : {};
  const nextYoutube = String(patch.youtube ?? incomingSocial.youtube ?? current.youtube ?? '').trim();
  const nextInstagram = String(patch.instagram ?? incomingSocial.instagram ?? current.instagram ?? '').trim();
  const nextFacebook = String(patch.facebook ?? incomingSocial.facebook ?? current.facebook ?? '').trim();
  const nextWhatsapp = String(incomingSocial.whatsapp ?? current.socialLinks?.whatsapp ?? '').trim();
  const nextWebsite = String(incomingSocial.website ?? current.socialLinks?.website ?? '').trim();

  const merged = {
    ...current,
    ...patch,
    id: MASTER_CREATOR_ADMIN_MASTIBASE_ID,
    mastiBaseUserId: MASTER_CREATOR_ADMIN_MASTIBASE_ID,
    firebaseUid: MASTER_CREATOR_ADMIN_FIREBASE_UID,
    accountId: MASTER_CREATOR_ADMIN_FIREBASE_UID,
    email: MASTER_CREATOR_ADMIN_EMAIL,
    name: MASTER_CREATOR_ADMIN_DISPLAY_NAME,
    userId: MASTER_CREATOR_ADMIN_HANDLE,
    username: MASTER_CREATOR_ADMIN_USERNAME,
    userName: MASTER_CREATOR_ADMIN_HANDLE,
    bio: nextBio,
    hasCustomDp: nextHasCustomDp,
    profileImage: nextDp,
    avatarUrl: nextDp,
    avatar: nextDp,
    isVerified: true,
    youtube: nextYoutube,
    instagram: nextInstagram,
    facebook: nextFacebook,
    socialLinks: {
      website: nextWebsite,
      youtube: nextYoutube,
      facebook: nextFacebook,
      whatsapp: nextWhatsapp,
      instagram: nextInstagram,
    },
    previousHandles: Array.from(
      new Set([
        MASTER_CREATOR_ADMIN_HANDLE,
        '@rajkalikumar8789',
        ...(Array.isArray(current.previousHandles) ? current.previousHandles : []),
        ...(Array.isArray(patch.previousHandles) ? patch.previousHandles : []),
      ]),
    ),
    updatedAt: new Date().toISOString(),
  };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(MASTER_ADMIN_PERMANENT_PROFILE_KEY, JSON.stringify(merged));
      localStorage.setItem(`@masti_profile_dp_${MASTER_CREATOR_ADMIN_FIREBASE_UID}`, nextDp);
    }
  } catch {}
  return merged;
};

export const normalizeMastiBaseActionResponse = (res: any) => {
  if (!res || typeof res !== 'object') return { success: true };
  const nested = res.data && typeof res.data === 'object' ? res.data : {};
  const social = res.social && typeof res.social === 'object' ? res.social : {};
  const likesCount =
    res.likesCount ?? nested.likesCount ?? social.likes ?? res.likes ?? nested.likes ?? res.count ?? nested.count;
  const isLiked =
    typeof res.isLiked === 'boolean'
      ? res.isLiked
      : typeof nested.isLiked === 'boolean'
        ? nested.isLiked
        : typeof social.isLiked === 'boolean'
          ? social.isLiked
          : typeof res.liked === 'boolean'
            ? res.liked
            : typeof nested.liked === 'boolean'
              ? nested.liked
              : typeof social.liked === 'boolean'
                ? social.liked
                : undefined;
  const sharesCount =
    res.sharesCount ??
    res.totalShares ??
    nested.sharesCount ??
    nested.totalShares ??
    social.shares ??
    res.shares ??
    nested.shares;
  const savesCount =
    res.savesCount ??
    res.totalSaves ??
    res.bookmarksCount ??
    nested.savesCount ??
    nested.totalSaves ??
    nested.bookmarksCount ??
    social.saves ??
    res.saves ??
    nested.saves;
  const commentsCount =
    res.commentsCount ??
    res.totalComments ??
    nested.commentsCount ??
    nested.totalComments ??
    social.comments ??
    res.comments ??
    nested.comments;
  const isBookmarked =
    typeof res.isBookmarked === 'boolean'
      ? res.isBookmarked
      : typeof nested.isBookmarked === 'boolean'
        ? nested.isBookmarked
        : typeof res.isSaved === 'boolean'
          ? res.isSaved
          : typeof nested.isSaved === 'boolean'
            ? nested.isSaved
            : typeof social.isBookmarked === 'boolean'
              ? social.isBookmarked
              : typeof social.isSaved === 'boolean'
                ? social.isSaved
                : typeof res.bookmarked === 'boolean'
                  ? res.bookmarked
                  : typeof nested.bookmarked === 'boolean'
                    ? nested.bookmarked
                    : typeof res.saved === 'boolean'
                      ? res.saved
                      : undefined;
  const followersCount =
    res.followersCount ??
    res.totalFollowers ??
    nested.followersCount ??
    nested.totalFollowers ??
    res.followers ??
    nested.followers;
  const followingCount =
    res.followingCount ??
    res.totalFollowing ??
    nested.followingCount ??
    nested.totalFollowing ??
    res.following ??
    nested.following;
  const isFollowing =
    typeof res.isFollowing === 'boolean'
      ? res.isFollowing
      : typeof nested.isFollowing === 'boolean'
        ? nested.isFollowing
        : undefined;
  const viewsCount =
    res.viewsCount ??
    res.totalViews ??
    nested.viewsCount ??
    nested.totalViews ??
    social.views ??
    res.views ??
    nested.views;
  return {
    ...res,
    ...(likesCount !== undefined ? { likesCount } : {}),
    ...(typeof isLiked === 'boolean' ? { isLiked } : {}),
    ...(savesCount !== undefined ? { savesCount } : {}),
    ...(typeof isBookmarked === 'boolean' ? { isBookmarked } : {}),
    ...(commentsCount !== undefined ? { commentsCount } : {}),
    ...(sharesCount !== undefined ? { sharesCount } : {}),
    ...(viewsCount !== undefined ? { viewsCount } : {}),
    ...(followersCount !== undefined ? { followersCount } : {}),
    ...(followingCount !== undefined ? { followingCount } : {}),
    ...(typeof isFollowing === 'boolean' ? { isFollowing } : {}),
  };
};

export const parseMastiBaseVerifiedFlag = (value: unknown): boolean => {
  if (value === true || value === 1) return true;
  if (typeof value === 'string') {
    const clean = value.trim().toLowerCase();
    return clean === 'true' || clean === '1' || clean === 'yes' || clean === 'verified';
  }
  return false;
};

export const parseMastiBaseMonetizationFlag = (raw: any): boolean | undefined => {
  if (!raw || typeof raw !== 'object') return undefined;
  const nested = raw.data && typeof raw.data === 'object' && !Array.isArray(raw.data) ? raw.data : {};
  const monObj =
    (raw.monetization && typeof raw.monetization === 'object' ? raw.monetization : null) ||
    (nested.monetization && typeof nested.monetization === 'object' ? nested.monetization : null) ||
    {};

  const boolCandidates = [
    raw.isEnabled,
    raw.monetizationEnabled,
    raw.isMonetized,
    raw.monetized,
    raw.viewfundEnabled,
    raw.viewFundEnabled,
    nested.isEnabled,
    nested.monetizationEnabled,
    nested.isMonetized,
    nested.monetized,
    nested.viewfundEnabled,
    nested.viewFundEnabled,
    monObj.isEnabled,
    monObj.monetizationEnabled,
    monObj.isMonetized,
    monObj.enabled,
  ];
  for (const val of boolCandidates) {
    if (typeof val === 'boolean') return val;
    if (val === 1) return true;
    if (val === 0) return false;
    if (typeof val === 'string') {
      const clean = val.trim().toLowerCase();
      if (['true', '1', 'on', 'yes', 'active', 'enabled'].includes(clean)) return true;
      if (['false', '0', 'off', 'no', 'disabled', 'inactive', 'suspended', 'blocked'].includes(clean)) return false;
    }
  }

  const statusCandidates = [
    raw.monetizationStatus,
    raw.appSyncStatus,
    raw.status,
    nested.monetizationStatus,
    nested.appSyncStatus,
    nested.status,
    monObj.monetizationStatus,
    monObj.appSyncStatus,
    monObj.status,
  ];
  for (const rawStatus of statusCandidates) {
    const clean = String(rawStatus ?? '').trim().toLowerCase();
    if (!clean) continue;
    if (['active', 'enabled', 'on', 'monetized_active', 'monetized-active'].includes(clean)) return true;
    if (['disabled', 'off', 'inactive', 'suspended', 'blocked', 'monetized_disabled', 'monetized-disabled'].includes(clean)) return false;
  }

  return undefined;
};

// ── Live MastiBase Cloud API Integration ──

const VIDEO_SONG_META_STORAGE_KEY = '@masti_video_songs_v1';

export interface VideoSongMetadataEntry {
  song: any;
  musicVol?: number;
  originalSoundVol?: number;
  updatedAt?: string;
}

export const getLocalVideoSongMetadataMap = (): Record<string, VideoSongMetadataEntry> => {
  try {
    const raw = localStorage.getItem(VIDEO_SONG_META_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
};

export const saveLocalVideoSongMetadata = (
  keys: Array<string | undefined | null>,
  entry: VideoSongMetadataEntry,
) => {
  try {
    const current = getLocalVideoSongMetadataMap();
    const record: VideoSongMetadataEntry = {
      ...entry,
      updatedAt: entry.updatedAt || new Date().toISOString(),
    };
    for (const rawKey of keys) {
      const k = String(rawKey || '').trim();
      if (!k) continue;
      current[k] = record;
      const cleanId = k.replace(/^db-/, '');
      if (cleanId && cleanId !== k) {
        current[cleanId] = record;
      } else if (k && !k.startsWith('http') && !k.startsWith('db-')) {
        current[`db-${k}`] = record;
      }
      if (k.startsWith('http')) {
        current[k.split('?')[0]] = record;
      }
    }
    localStorage.setItem(VIDEO_SONG_META_STORAGE_KEY, JSON.stringify(current));
    return current;
  } catch {
    return getLocalVideoSongMetadataMap();
  }
};

let lastSongMetaFetchAt = 0;
const isNativeCapacitorApp = (): boolean =>
  typeof window !== 'undefined' &&
  Boolean((window as any).Capacitor?.isNativePlatform?.() || (window as any).AndroidBridge);

export const fetchServerVideoSongMetadata = async (): Promise<Record<string, VideoSongMetadataEntry>> => {
  const localMap = getLocalVideoSongMetadataMap();
  if (isNativeCapacitorApp()) return localMap;
  if (Date.now() - lastSongMetaFetchAt < 45_000) return localMap;
  lastSongMetaFetchAt = Date.now();
  try {
    const res = await fetch('/api/videos/song-metadata');
    if (!res.ok) return localMap;
    const data = await res.json();
    const map = data?.metadata;
    if (map && typeof map === 'object' && !Array.isArray(map)) {
      const merged = { ...map, ...localMap };
      try {
        localStorage.setItem(VIDEO_SONG_META_STORAGE_KEY, JSON.stringify(merged));
      } catch {}
      return merged;
    }
  } catch {}
  return localMap;
};

export const syncVideoSongMetadataToServer = async (params: {
  videoId?: string | null;
  videoUrl?: string | null;
  song: any;
  musicVol?: number;
  originalSoundVol?: number;
}) => {
  const { videoId, videoUrl, song, musicVol, originalSoundVol } = params;
  if (!song || typeof song !== 'object') return;
  saveLocalVideoSongMetadata([videoId, videoUrl], {
    song,
    musicVol,
    originalSoundVol,
  });
  try {
    await fetch('/api/videos/song-metadata', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        videoId,
        videoUrl,
        song,
        musicVol,
        originalSoundVol,
      }),
    });
  } catch {}
};

export const findSavedSongMetadataForItem = (
  item: any,
  songMetaMap: Record<string, VideoSongMetadataEntry>,
): VideoSongMetadataEntry | null => {
  if (!item || !songMetaMap) return null;
  const idStr = String(item.id || '').trim();
  const cleanId = idStr.replace(/^db-/, '');
  const urlStr = String(item.videoUrl || item.url || item.mediaUrl || '').trim();
  const candidates = [
    idStr,
    cleanId,
    cleanId ? `db-${cleanId}` : '',
    urlStr,
    urlStr ? urlStr.split('?')[0] : '',
  ].filter(Boolean);
  for (const key of candidates) {
    const found = songMetaMap[key];
    if (found?.song) return found;
  }
  return null;
};

const VIDEO_QUALITIES_STORAGE_KEY = '@masti_video_qualities_v1';

export interface VideoQualityItemEntry {
  id: string;
  quality: string;
  label: string;
  url: string;
  bytes?: number;
}

export interface VideoQualityMetadataEntry {
  videoId?: string;
  originalUrl?: string;
  hlsUrl?: string;
  qualityUrls: Record<string, string>;
  qualities: VideoQualityItemEntry[];
  updatedAt?: string;
}

export const getLocalVideoQualitiesMap = (): Record<string, VideoQualityMetadataEntry> => {
  try {
    const raw = localStorage.getItem(VIDEO_QUALITIES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
};

export const saveLocalVideoQualities = (
  keys: Array<string | undefined | null>,
  entry: VideoQualityMetadataEntry,
) => {
  try {
    const current = getLocalVideoQualitiesMap();
    const record: VideoQualityMetadataEntry = {
      ...entry,
      updatedAt: entry.updatedAt || new Date().toISOString(),
    };
    for (const rawKey of keys) {
      const k = String(rawKey || '').trim();
      if (!k) continue;
      current[k] = record;
      const cleanId = k.replace(/^db-/, '');
      if (cleanId && cleanId !== k) {
        current[cleanId] = record;
      } else if (k && !k.startsWith('http') && !k.startsWith('db-')) {
        current[`db-${k}`] = record;
      }
      if (k.startsWith('http')) {
        current[k.split('?')[0]] = record;
      }
    }
    localStorage.setItem(VIDEO_QUALITIES_STORAGE_KEY, JSON.stringify(current));
    return current;
  } catch {
    return getLocalVideoQualitiesMap();
  }
};

let lastServerQualitiesFetchAt = 0;

export const fetchServerVideoQualities = async (): Promise<Record<string, VideoQualityMetadataEntry>> => {
  const localMap = getLocalVideoQualitiesMap();
  if (isNativeCapacitorApp()) return localMap;
  if (Date.now() - lastServerQualitiesFetchAt < 45_000) return localMap;
  lastServerQualitiesFetchAt = Date.now();
  try {
    const res = await fetch('/api/videos/qualities');
    if (!res.ok) return localMap;
    const data = await res.json();
    const serverMap = data?.qualities;
    if (serverMap && typeof serverMap === 'object' && !Array.isArray(serverMap)) {
      const merged: Record<string, VideoQualityMetadataEntry> = { ...localMap };
      for (const [k, sEntry] of Object.entries(serverMap) as Array<[string, VideoQualityMetadataEntry]>) {
        const lEntry = localMap[k];
        if (!lEntry) {
          merged[k] = sEntry;
        } else {
          const mergedUrls = {
            ...(lEntry.qualityUrls || {}),
            ...(sEntry?.qualityUrls || {}),
          };
          const byQ = new Map<string, VideoQualityItemEntry>();
          (lEntry.qualities || []).forEach((q) => { if (q?.quality) byQ.set(q.quality, q); });
          (sEntry?.qualities || []).forEach((q) => { if (q?.quality) byQ.set(q.quality, q); });
          merged[k] = {
            ...lEntry,
            ...sEntry,
            qualityUrls: mergedUrls,
            qualities: Array.from(byQ.values()),
          };
        }
      }
      try {
        localStorage.setItem(VIDEO_QUALITIES_STORAGE_KEY, JSON.stringify(merged));
      } catch {}
      return merged;
    }
  } catch {}
  return localMap;
};

export const findSavedVideoQualitiesForItem = (
  item: any,
  qualitiesMap: Record<string, VideoQualityMetadataEntry>,
): VideoQualityMetadataEntry | null => {
  if (!item || !qualitiesMap) return null;
  const idStr = String(item.id || '').trim();
  const cleanId = idStr.replace(/^db-/, '');
  const urlStr = String(item.videoUrl || item.url || item.mediaUrl || '').trim();
  const candidates = [
    idStr,
    cleanId,
    cleanId ? `db-${cleanId}` : '',
    urlStr,
    urlStr ? urlStr.split('?')[0] : '',
  ].filter(Boolean);
  for (const key of candidates) {
    const found = qualitiesMap[key];
    if (found?.qualityUrls && Object.keys(found.qualityUrls).length > 0) return found;
  }
  return null;
};

const isOriginalPlaceholderTitle = (title?: string) => {
  const t = String(title || '').trim().toLowerCase();
  return !t || t === 'original audio' || t === 'original sound';
};

const isCustomOrAttachedSong = (song: any, videoId?: string) => {
  if (!song || typeof song !== 'object') return false;
  if (song.title && !isOriginalPlaceholderTitle(song.title)) return true;
  const audio = song.audioUrl || song.url;
  if (audio) {
    const cleanVid = String(videoId || '').replace(/^db-/, '');
    const sid = String(song.id || '');
    if (!sid || (sid !== `original-${cleanVid}` && sid !== `original_${cleanVid}` && sid !== `original-${videoId}`)) {
      return true;
    }
  }
  return false;
};

const DELETED_VIDEO_IDS_STORAGE_KEY = '@masti_deleted_video_ids_global';

export const getLocalDeletedVideoIdsMap = (): Record<string, boolean> => {
  try {
    const raw = localStorage.getItem(DELETED_VIDEO_IDS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
};

export const isDeletedVideoRecord = (
  item: any,
  deletedMap: Record<string, boolean>,
): boolean => {
  if (!item || !deletedMap) return false;
  const idCandidates = [item.id, item.mediaId, item.videoId]
    .map((v) => String(v || '').trim())
    .filter(Boolean);
  for (const rawId of idCandidates) {
    const cleanId = rawId.replace(/^db-/, '');
    if (
      deletedMap[rawId] ||
      (cleanId && deletedMap[cleanId]) ||
      (cleanId && deletedMap[`db-${cleanId}`])
    ) {
      return true;
    }
  }
  const urlCandidates = [item.videoUrl, item.url, item.mediaUrl]
    .map((v) => String(v || '').trim())
    .filter(Boolean);
  for (const rawUrl of urlCandidates) {
    const noQuery = rawUrl.split('?')[0];
    if (deletedMap[rawUrl] || (noQuery && deletedMap[noQuery])) {
      return true;
    }
  }
  return false;
};

export const saveLocalDeletedVideoIds = (keys: Array<string | undefined | null>) => {
  try {
    const current = getLocalDeletedVideoIdsMap();
    for (const rawKey of keys) {
      const k = String(rawKey || '').trim();
      if (!k) continue;
      current[k] = true;
      if (!k.startsWith('http')) {
        const cleanId = k.replace(/^db-/, '');
        if (cleanId) {
          current[cleanId] = true;
          current[`db-${cleanId}`] = true;
        }
      } else {
        current[k.split('?')[0]] = true;
      }
    }
    localStorage.setItem(DELETED_VIDEO_IDS_STORAGE_KEY, JSON.stringify(current));

    try {
      const cachedFeedRaw = localStorage.getItem('@masti_media_videos_v3');
      if (cachedFeedRaw) {
        const parsed = JSON.parse(cachedFeedRaw);
        if (Array.isArray(parsed)) {
          const filtered = parsed.filter((item: any) => !isDeletedVideoRecord(item, current));
          localStorage.setItem('@masti_media_videos_v3', JSON.stringify(filtered));
        }
      }
    } catch {}

    return current;
  } catch {
    return getLocalDeletedVideoIdsMap();
  }
};

export const fetchServerDeletedVideoIds = async (): Promise<Record<string, boolean>> => {
  return getLocalDeletedVideoIdsMap();
};

const isNonVideoAsset = (item: any) => {
  const title = String(item?.title || '').trim().toLowerCase();
  const caption = String(item?.caption || item?.description || item?.desc || '').trim().toLowerCase();
  const tags = Array.isArray(item?.hashtags) ? item.hashtags.map((t: any) => String(t).toLowerCase()) : [];
  const rawUrl = String(item?.videoUrl || item?.url || item?.mediaUrl || '').split('?')[0].toLowerCase();
  const isImageUrl = /\.(jpe?g|png|webp|gif|bmp|svg|heic|heif)$/.test(rawUrl);
  const isHelperTag =
    /#(thumbnail|avatar|dp|profile)\b/.test(caption) ||
    tags.includes('thumbnail') ||
    tags.includes('avatar') ||
    tags.includes('dp') ||
    title === 'video thumbnail' ||
    title.startsWith('avatar -');
  if (item?.mediaType === 'image') return true;
  if (isHelperTag && (isImageUrl || !/\.(mp4|mov|m4v|webm|m3u8)$/.test(rawUrl))) return true;
  if (isImageUrl && !/\.(mp4|mov|m4v|webm|m3u8)$/.test(String(item?.streamUrl || '').toLowerCase())) return true;
  return false;
};

const raceWithLocalFallback = <T>(promise: Promise<T>, fallback: () => T, timeoutMs = 450): Promise<T> =>
  new Promise<T>((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve(fallback());
    }, timeoutMs);
    promise
      .then((value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(value);
      })
      .catch(() => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(fallback());
      });
  });

const PUBLIC_SOCIAL_COUNTS_STORAGE_KEY = '@masti_public_social_counts_v1';

export interface PublicVideoSocialCountsEntry {
  likes?: number;
  saves?: number;
  shares?: number;
  comments?: number;
  likesUpdatedAt?: number;
  savesUpdatedAt?: number;
  sharesUpdatedAt?: number;
  commentsUpdatedAt?: number;
}

export const getPublicSocialCountsCache = (): Record<string, PublicVideoSocialCountsEntry> => {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(PUBLIC_SOCIAL_COUNTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
};

const fetchServerPublicSocialStatsMap = async (): Promise<Record<string, any>> => {
  return {};
};

export const patchCachedMastiBaseFeedSocial = (
  mediaId: string,
  counts: { likes?: number; saves?: number; shares?: number; comments?: number },
) => {
  const cleanId = String(mediaId || '').trim().replace(/^db-/, '');
  if (!cleanId || typeof localStorage === 'undefined') return;
  const now = Date.now();
  try {
    const publicCache = getPublicSocialCountsCache();
    const prev = publicCache[cleanId] || {};
    const nextEntry: PublicVideoSocialCountsEntry = { ...prev };
    if (typeof counts.likes === 'number' && Number.isFinite(counts.likes)) {
      nextEntry.likes = Math.max(0, Math.floor(counts.likes));
      nextEntry.likesUpdatedAt = now;
    }
    if (typeof counts.saves === 'number' && Number.isFinite(counts.saves)) {
      nextEntry.saves = Math.max(0, Math.floor(counts.saves));
      nextEntry.savesUpdatedAt = now;
    }
    if (typeof counts.shares === 'number' && Number.isFinite(counts.shares)) {
      nextEntry.shares = Math.max(0, Math.floor(counts.shares));
      nextEntry.sharesUpdatedAt = now;
    }
    if (typeof counts.comments === 'number' && Number.isFinite(counts.comments)) {
      nextEntry.comments = Math.max(0, Math.floor(counts.comments));
      nextEntry.commentsUpdatedAt = now;
    }
    publicCache[cleanId] = nextEntry;
    localStorage.setItem(PUBLIC_SOCIAL_COUNTS_STORAGE_KEY, JSON.stringify(publicCache));
  } catch {}

  try {
    const rawFeed = localStorage.getItem('@masti_media_videos_v3');
    if (!rawFeed) return;
    const parsed = JSON.parse(rawFeed);
    if (!Array.isArray(parsed) || parsed.length === 0) return;
    let changed = false;
    const updated = parsed.map((item: any) => {
      const itemClean = String(item?.id || '').trim().replace(/^db-/, '');
      if (itemClean !== cleanId) return item;
      changed = true;
      const nextLikes =
        typeof counts.likes === 'number' && Number.isFinite(counts.likes)
          ? Math.max(0, Math.floor(counts.likes))
          : Number(item?.social?.likes ?? item?.likesCount ?? item?.likes ?? 0);
      const nextSaves =
        typeof counts.saves === 'number' && Number.isFinite(counts.saves)
          ? Math.max(0, Math.floor(counts.saves))
          : Number(item?.social?.saves ?? item?.savesCount ?? item?.saves ?? 0);
      const nextShares =
        typeof counts.shares === 'number' && Number.isFinite(counts.shares)
          ? Math.max(0, Math.floor(counts.shares))
          : Number(item?.social?.shares ?? item?.sharesCount ?? item?.shares ?? 0);
      const nextComments =
        typeof counts.comments === 'number' && Number.isFinite(counts.comments)
          ? Math.max(0, Math.floor(counts.comments))
          : Number(item?.social?.comments ?? item?.commentsCount ?? item?.comments ?? 0);
      return {
        ...item,
        likes: nextLikes,
        likesCount: nextLikes,
        saves: nextSaves,
        savesCount: nextSaves,
        shares: nextShares,
        sharesCount: nextShares,
        comments: nextComments,
        commentsCount: nextComments,
        social: {
          ...(item?.social && typeof item.social === 'object' ? item.social : {}),
          likes: nextLikes,
          saves: nextSaves,
          shares: nextShares,
          comments: nextComments,
        },
      };
    });
    if (changed) {
      localStorage.setItem('@masti_media_videos_v3', JSON.stringify(updated));
    }
  } catch {}
};

export const getCachedMastiBaseFeedSync = (): any[] => {
  try {
    if (typeof localStorage === 'undefined') return [];
    const saved = localStorage.getItem('@masti_media_videos_v3');
    if (!saved) return [];
    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed) || parsed.length === 0) return [];
    const songMetaMap = getLocalVideoSongMetadataMap();
    const qualitiesMap = getLocalVideoQualitiesMap();
    const deletedMap = getLocalDeletedVideoIdsMap();
    const publicCountsMap = getPublicSocialCountsCache();
    const nowMs = Date.now();
    const cleaned = parsed
      .filter((item: any) => !isNonVideoAsset(item) && !isDeletedVideoRecord(item, deletedMap))
      .map((item: any) => {
        const isAdminItem = isMasterCreatorAdminRecord(item);
        const canon = resolveCanonicalMastiUserIdentity({
          isAdmin: isAdminItem,
          id: item?.profile?.id || item?.userId,
          mastiBaseUserId: item?.mastiBaseUserId || item?.profile?.mastiBaseUserId || item?.backendUserId || item?.profile?.id,
          backendUserId: item?.backendUserId || item?.profile?.id,
          email: item?.ownerEmail || item?.email || item?.profile?.email,
          username: item?.profile?.username || item?.username,
          userName: item?.userName || item?.profile?.userName,
          userId: item?.profile?.userId || item?.userId,
          user: item?.user,
          name: item?.profile?.name || item?.name,
        });
        const cleanAvatar = normalizeMastiAvatarUrl(
          /images\.unsplash\.com\/photo-1534528741775/i.test(String(item?.profileImage || item?.profile?.avatarUrl || ''))
            ? ''
            : (item?.profileImage || item?.profile?.avatarUrl || ''),
          isAdminItem,
        );
        const resolvedAvatar = isAdminItem
          ? resolveMasterAdminAvatar(cleanAvatar)
          : cleanAvatar;
        const savedMeta = findSavedSongMetadataForItem(item, songMetaMap);
        const savedQualityMeta = findSavedVideoQualitiesForItem(item, qualitiesMap);
        const resolvedSong =
          (savedMeta?.song && isCustomOrAttachedSong(savedMeta.song, item.id) ? savedMeta.song : null) ||
          item?.song;
        const hasSongCover = isCustomOrAttachedSong(resolvedSong, item.id) && resolvedSong?.cover;
        const cleanId = String(item?.id || '').trim().replace(/^db-/, '');
        const cachedPublic = cleanId ? publicCountsMap[cleanId] : undefined;
        const itemLikes = Number(item?.social?.likes ?? item?.likesCount ?? item?.likes ?? 0);
        const itemSaves = Number(item?.social?.saves ?? item?.savesCount ?? item?.saves ?? 0);
        const itemShares = Number(item?.social?.shares ?? item?.sharesCount ?? item?.shares ?? 0);
        const itemComments = Number(item?.social?.comments ?? item?.commentsCount ?? item?.comments ?? 0);
        const mergedLikes =
          cachedPublic && typeof cachedPublic.likes === 'number' && nowMs - (cachedPublic.likesUpdatedAt || 0) < 60_000
            ? cachedPublic.likes
            : itemLikes;
        const mergedSaves =
          cachedPublic && typeof cachedPublic.saves === 'number' && nowMs - (cachedPublic.savesUpdatedAt || 0) < 60_000
            ? cachedPublic.saves
            : Math.max(itemSaves, Number(cachedPublic?.saves ?? 0));
        const mergedShares = Math.max(itemShares, Number(cachedPublic?.shares ?? 0));
        const mergedComments = Math.max(itemComments, Number(cachedPublic?.comments ?? 0));
        return {
          ...item,
          ...(isAdminItem
            ? {
                name: MASTER_CREATOR_ADMIN_DISPLAY_NAME,
                user: MASTER_CREATOR_ADMIN_HANDLE,
                userId: MASTER_CREATOR_ADMIN_HANDLE,
                username: MASTER_CREATOR_ADMIN_USERNAME,
                userName: MASTER_CREATOR_ADMIN_HANDLE,
                backendUserId: MASTER_CREATOR_ADMIN_MASTIBASE_ID,
                mastiBaseUserId: MASTER_CREATOR_ADMIN_MASTIBASE_ID,
                firebaseUid: item.firebaseUid || MASTER_CREATOR_ADMIN_FIREBASE_UID,
                ownerEmail: MASTER_CREATOR_ADMIN_EMAIL,
                isVerified: true,
              }
            : {
                name: canon.displayName,
                user: canon.handle,
                userId: canon.handle,
                username: canon.username,
                userName: canon.handle,
                backendUserId: canon.backendUserId || item?.backendUserId || item?.profile?.id || undefined,
                mastiBaseUserId: canon.backendUserId || item?.mastiBaseUserId || item?.profile?.id || undefined,
              }),
          profileImage: resolvedAvatar,
          likes: mergedLikes,
          likesCount: mergedLikes,
          saves: mergedSaves,
          savesCount: mergedSaves,
          shares: mergedShares,
          sharesCount: mergedShares,
          comments: mergedComments,
          commentsCount: mergedComments,
          isLiked: false,
          isSaved: false,
          isBookmarked: false,
          isFollowing: false,
          isFollowingCreator: false,
          social: {
            ...(item?.social && typeof item.social === 'object' ? item.social : {}),
            likes: mergedLikes,
            saves: mergedSaves,
            shares: mergedShares,
            comments: mergedComments,
            isLiked: false,
            isSaved: false,
            isBookmarked: false,
            isFollowing: false,
            isFollowingCreator: false,
          },
          song: resolvedSong || item?.song,
          musicCover: hasSongCover ? resolvedSong.cover : (item?.musicCover || resolvedAvatar || ''),
          musicVol: savedMeta?.musicVol ?? item?.musicVol,
          originalSoundVol: savedMeta?.originalSoundVol ?? item?.originalSoundVol,
          ...(savedQualityMeta
            ? {
                qualities: savedQualityMeta.qualities,
                renditions: savedQualityMeta.qualities,
                qualityUrls: {
                  ...(item?.qualityUrls || {}),
                  ...savedQualityMeta.qualityUrls,
                },
              }
            : {}),
          profile: item?.profile
            ? {
                ...item.profile,
                ...(isAdminItem
                  ? {
                      id: MASTER_CREATOR_ADMIN_MASTIBASE_ID,
                      email: MASTER_CREATOR_ADMIN_EMAIL,
                      name: MASTER_CREATOR_ADMIN_DISPLAY_NAME,
                      username: MASTER_CREATOR_ADMIN_USERNAME,
                      userId: MASTER_CREATOR_ADMIN_HANDLE,
                      isVerified: true,
                    }
                  : {
                      name: canon.displayName,
                      username: canon.username,
                      userId: canon.handle,
                    }),
                avatarUrl: resolvedAvatar,
              }
            : item?.profile,
        };
      });
    return cleaned;
  } catch {
    return [];
  }
};

const fetchFeedWithTimeout = async (url: string, options: RequestInit = {}, timeoutMs = 15000): Promise<Response> => {
  return mastiFetch(url, {
    cache: 'no-store',
    omitContentType: true,
    ...options,
    timeoutMs,
  });
};

export const checkMastiBaseReachable = async (): Promise<boolean> => {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  let sawTimeout = false;
  try {
    const res = await fetchFeedWithTimeout(
      `${mastiEndpoints.feed({ page: 1, limit: 1 })}&_t=${Date.now()}`,
      { headers: apiHeaders({}, false) },
      2500,
    );
    if (res && res.ok) return true;
  } catch (err: any) {
    if (err?.name === 'AbortError') sawTimeout = true;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  if (sawTimeout) return true;

  try {
    await new Promise((resolve) => setTimeout(resolve, 200));
    const retryRes = await fetchFeedWithTimeout(
      `${mastiEndpoints.feed({ page: 1, limit: 1 })}&_t=${Date.now()}`,
      { headers: apiHeaders({}, false) },
      2200,
    );
    if (retryRes && retryRes.ok) return true;
  } catch (err: any) {
    if (err?.name === 'AbortError' && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
      return true;
    }
  }
  return false;
};

export const getMastiBaseFeed = async (
  page = 1,
  limit = 20,
  viewerId?: string,
  mode: 'for_you' | 'following' | 'latest' = 'for_you',
) => {
  const activeUserHeaders = getActiveMastiUserHeaders();
  const effectiveViewerId = String(viewerId || activeUserHeaders['x-user-id'] || '').trim();
  const feedHeaders = apiHeaders(
    effectiveViewerId ? { 'x-user-id': effectiveViewerId } : {},
    false,
  );
  const feedPath = mastiEndpoints.feed({
    userId: effectiveViewerId || undefined,
    mode,
    page,
    limit,
  });
  const serverMetaPromise = raceWithLocalFallback(
    fetchServerVideoSongMetadata().catch(() => getLocalVideoSongMetadataMap()),
    getLocalVideoSongMetadataMap,
  );
  const serverQualitiesPromise = raceWithLocalFallback(
    fetchServerVideoQualities().catch(() => getLocalVideoQualitiesMap()),
    getLocalVideoQualitiesMap,
  );
  const deletedMapPromise = Promise.resolve(getLocalDeletedVideoIdsMap());
  try {
    let res: Response | null = null;
    const remoteFeedUrl = `${feedPath}${effectiveViewerId ? `&viewerId=${encodeURIComponent(effectiveViewerId)}` : ''}&_t=${Date.now()}`;
    try {
      res = await fetchFeedWithTimeout(remoteFeedUrl, { headers: feedHeaders }, 5500);
    } catch {
      res = null;
    }

    if ((!res || !res.ok) && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
      res = await fetchFeedWithTimeout(
        `${feedPath}${effectiveViewerId ? `&viewerId=${encodeURIComponent(effectiveViewerId)}` : ''}&_t=${Date.now()}`,
        { headers: feedHeaders },
        4500,
      ).catch(() => null);
    }

    const [data, songMetaMap, qualitiesMap, deletedMap] = await Promise.all([
      res && res.ok ? res.json() : Promise.resolve(null),
      serverMetaPromise,
      serverQualitiesPromise,
      deletedMapPromise,
    ]);
    const publicCountsMap = getPublicSocialCountsCache();
    const nowFeedMs = Date.now();
    const unwrappedFeed = unwrapMastiResponse<any>(data);
    const rawList = Array.isArray(unwrappedFeed)
      ? unwrappedFeed
      : data?.data || data?.videos || data?.feed || data?.items || [];
    if (Array.isArray(rawList) && rawList.length > 0) {
      const mappedVideos = rawList
        .filter((item: any) => !isNonVideoAsset(item) && !isDeletedVideoRecord(item, deletedMap))
        .map((item: any) => {
          const videoUrl = item.videoUrl || item.url || item.mediaUrl || '';
          const thumbnailUrl = item.thumbnailUrl || item.thumbnail || videoUrl;
          const profile = item.profile || {};
          const social = item.social || {};
          const isAdminItem = isMasterCreatorAdminRecord(item);
          const cleanProfileAvatar = normalizeMastiAvatarUrl(
            /images\.unsplash\.com\/photo-1534528741775/i.test(String(profile.avatarUrl || ''))
              ? ''
              : profile.avatarUrl,
            isAdminItem,
          );
          const profileNameStr = String(profile.name || '').trim();
          const canonIdentity = resolveCanonicalMastiUserIdentity({
            isAdmin: isAdminItem,
            id: profile.id || item.userId,
            mastiBaseUserId: profile.mastiBaseUserId || profile.id || item.backendUserId,
            backendUserId: item.userId || profile.id,
            email: profile.email || item.ownerEmail || item.email,
            username: profile.username || item.username,
            userName: profile.userName || item.userName,
            userId: profile.userId || item.userId,
            user: item.user,
            name: profileNameStr || item.name,
          });
          const handleFromProfile = canonIdentity.handle;

          const savedMeta = findSavedSongMetadataForItem(item, songMetaMap);
          const musicAudioUrl = item.music?.audioUrl || item.music?.url || item.audioUrl || '';
          const hasRemoteMusicTrack =
            Boolean(musicAudioUrl) ||
            (Boolean(item.music?.title) && !isOriginalPlaceholderTitle(item.music?.title));
          const backendSong =
            isCustomOrAttachedSong(item.song, item.id)
              ? item.song
              : hasRemoteMusicTrack
                ? {
                    id: item.music?.id || item.songId || 'song_' + item.id,
                    title: !isOriginalPlaceholderTitle(item.music?.title)
                      ? item.music.title
                      : (item.songTitle || 'Music'),
                    artist: item.music?.artist || item.songArtist || canonIdentity.displayName || 'Masti Creator',
                    cover: item.music?.cover || item.songCover || cleanProfileAvatar,
                    audioUrl: musicAudioUrl || undefined,
                    trimStart: item.music?.trimStart,
                    trimEnd: item.music?.trimEnd,
                    audioMuxedInVideo: Boolean(item.music?.audioMuxedInVideo),
                  }
                : item.songTitle
                  ? {
                      id: item.songId || 'song_' + item.id,
                      title: item.songTitle,
                      artist: item.songArtist || canonIdentity.displayName || 'Masti Creator',
                      cover: item.songCover || cleanProfileAvatar,
                      audioUrl: item.audioUrl,
                    }
                  : null;
          const resolvedSong =
            (savedMeta?.song && isCustomOrAttachedSong(savedMeta.song, item.id) ? savedMeta.song : null) ||
            backendSong || {
              id: 'original_' + item.id,
              title: 'Original Audio',
              artist: canonIdentity.displayName || 'Masti Creator',
              cover: cleanProfileAvatar,
              isOriginal: true,
            };
          const resolvedMusicCover =
            isCustomOrAttachedSong(resolvedSong, item.id) && resolvedSong.cover
              ? resolvedSong.cover
              : (cleanProfileAvatar || resolvedSong.cover || '');

          const permanentAdmin = isAdminItem ? readMasterAdminPermanentProfile() : null;
          const resolvedAdminAvatar = isAdminItem
            ? (cleanProfileAvatar || resolveMasterAdminAvatar(permanentAdmin?.profileImage))
            : cleanProfileAvatar;
          const resolvedDisplayName = isAdminItem
            ? MASTER_CREATOR_ADMIN_DISPLAY_NAME
            : canonIdentity.displayName;
          const resolvedHandle = isAdminItem
            ? MASTER_CREATOR_ADMIN_HANDLE
            : canonIdentity.handle;
          const resolvedUsername = isAdminItem
            ? MASTER_CREATOR_ADMIN_USERNAME
            : canonIdentity.username;
          const resolvedVerified = isAdminItem
            ? true
            : parseMastiBaseVerifiedFlag(profile.isVerified ?? item.isVerified);
          const resolvedBio = isAdminItem
            ? (String(profile.bio || '').trim() || permanentAdmin?.bio || MASTER_CREATOR_ADMIN_BIO)
            : (profile.bio || '');
          const resolvedSocialLinks = isAdminItem
            ? { ...(permanentAdmin?.socialLinks || {}), ...(profile.socialLinks || {}) }
            : (profile.socialLinks || {});

            const hasPerUserViewer = Boolean(effectiveViewerId);
            const resolvedItemId = String(item.id || 'v_' + Math.random().toString(36).substring(2, 9));
            const cleanItemId = resolvedItemId.replace(/^db-/, '');
            const cachedPublicSocial = publicCountsMap?.[cleanItemId] || {};
            const upstreamLikes = Number(social.likes ?? item.likesCount ?? item.likes ?? 0);
            const upstreamComments = Number(social.comments ?? item.commentsCount ?? item.comments ?? 0);
            const upstreamShares = Number(social.shares ?? item.sharesCount ?? item.shares ?? 0);
            const upstreamSaves = Number(social.saves ?? item.savesCount ?? item.saves ?? 0);
            const upstreamViews = Number(social.views ?? item.viewsCount ?? item.views ?? 0);

            const hasRecentLikes =
              typeof cachedPublicSocial.likes === 'number' &&
              nowFeedMs - (cachedPublicSocial.likesUpdatedAt || 0) < 12_000;
            const resolvedLikes = hasRecentLikes
              ? Math.max(0, Number(cachedPublicSocial.likes))
              : upstreamLikes;

            const hasRecentSaves =
              typeof cachedPublicSocial.saves === 'number' &&
              nowFeedMs - (cachedPublicSocial.savesUpdatedAt || 0) < 12_000;
            const resolvedSaves = hasRecentSaves
              ? Math.max(0, Number(cachedPublicSocial.saves))
              : upstreamSaves;

            const resolvedShares = upstreamShares;

            const hasRecentComments =
              typeof cachedPublicSocial.comments === 'number' &&
              nowFeedMs - (cachedPublicSocial.commentsUpdatedAt || 0) < 12_000;
            const resolvedComments = hasRecentComments
              ? Math.max(0, Number(cachedPublicSocial.comments))
              : upstreamComments;

            return {
              ...item,
              id: resolvedItemId,
              url: videoUrl,
              videoUrl: videoUrl,
              thumbnailUrl: thumbnailUrl,
              title: item.title || item.caption || 'Masti Video',
              desc: item.caption || item.description || item.title || '',
              likes: resolvedLikes,
              likesCount: resolvedLikes,
              comments: resolvedComments,
              commentsCount: resolvedComments,
              shares: resolvedShares,
              sharesCount: resolvedShares,
              saves: resolvedSaves,
              savesCount: resolvedSaves,
              views: upstreamViews,
              viewsCount: upstreamViews,
              isLiked: hasPerUserViewer ? Boolean(social.isLiked || item.isLiked) : false,
              isSaved: hasPerUserViewer ? Boolean(social.isSaved || item.isSaved || social.isBookmarked || item.isBookmarked) : false,
              isBookmarked: hasPerUserViewer ? Boolean(social.isBookmarked || item.isBookmarked || social.isSaved || item.isSaved) : false,
              isFollowing: hasPerUserViewer ? Boolean(social.isFollowing || item.isFollowing || social.isFollowingCreator || item.isFollowingCreator) : false,
              isFollowingCreator: hasPerUserViewer ? Boolean(social.isFollowingCreator || item.isFollowingCreator || social.isFollowing || item.isFollowing) : false,
              user: resolvedHandle,
              userId: resolvedHandle,
              username: resolvedUsername,
              userName: resolvedHandle,
              backendUserId: isAdminItem
                ? MASTER_CREATOR_ADMIN_MASTIBASE_ID
                : (canonIdentity.backendUserId || item.userId || profile.id || undefined),
              mastiBaseUserId: isAdminItem
                ? MASTER_CREATOR_ADMIN_MASTIBASE_ID
                : (canonIdentity.backendUserId || profile.mastiBaseUserId || profile.id || undefined),
              firebaseUid: item.firebaseUid || profile.firebaseUid || (isAdminItem ? MASTER_CREATOR_ADMIN_FIREBASE_UID : undefined),
              ownerEmail: item.ownerEmail || profile.email || (isAdminItem ? MASTER_CREATOR_ADMIN_EMAIL : undefined),
              name: resolvedDisplayName,
              profileImage: resolvedAdminAvatar,
              bio: resolvedBio,
              isVerified: resolvedVerified,
              musicCover: isAdminItem && !isCustomOrAttachedSong(resolvedSong, item.id)
                ? resolvedAdminAvatar
                : resolvedMusicCover,
              musicVol: savedMeta?.musicVol ?? item.musicVol,
              originalSoundVol: savedMeta?.originalSoundVol ?? item.originalSoundVol,
              profile: {
                ...profile,
                id: isAdminItem ? MASTER_CREATOR_ADMIN_MASTIBASE_ID : (canonIdentity.backendUserId || profile.id),
                mastiBaseUserId: isAdminItem ? MASTER_CREATOR_ADMIN_MASTIBASE_ID : (canonIdentity.backendUserId || profile.mastiBaseUserId || profile.id),
                email: isAdminItem ? MASTER_CREATOR_ADMIN_EMAIL : profile.email,
                avatarUrl: resolvedAdminAvatar,
                name: resolvedDisplayName,
                username: resolvedUsername,
                userId: resolvedHandle,
                bio: resolvedBio,
                socialLinks: resolvedSocialLinks,
                followersCount: Number(profile.followersCount ?? 0),
                followingCount: Number(profile.followingCount ?? 0),
                isVerified: resolvedVerified,
              },
              social: {
                ...social,
                likes: resolvedLikes,
                comments: resolvedComments,
                shares: resolvedShares,
                saves: resolvedSaves,
                views: upstreamViews,
                isLiked: hasPerUserViewer ? Boolean(social.isLiked || item.isLiked) : false,
                isSaved: hasPerUserViewer ? Boolean(social.isSaved || item.isSaved || social.isBookmarked || item.isBookmarked) : false,
                isBookmarked: hasPerUserViewer ? Boolean(social.isBookmarked || item.isBookmarked || social.isSaved || item.isSaved) : false,
                isFollowing: hasPerUserViewer ? Boolean(social.isFollowing || item.isFollowing || social.isFollowingCreator || item.isFollowingCreator) : false,
                isFollowingCreator: hasPerUserViewer ? Boolean(social.isFollowingCreator || item.isFollowingCreator || social.isFollowing || item.isFollowing) : false,
              },
              song: resolvedSong,
            ...(() => {
              const savedQualityMeta = findSavedVideoQualitiesForItem(item, qualitiesMap);
              const serverQualityStatus = String(
                item.qualityStatus || item.media?.qualityStatus || '',
              ).trim().toLowerCase();
              const itemQualityUrlsObj =
                item.qualityUrls && typeof item.qualityUrls === 'object' ? item.qualityUrls : {};
              const savedUrls = savedQualityMeta?.qualityUrls || {};
              const explicitHlsMaster =
                typeof item.hlsMasterUrl === 'string' && item.hlsMasterUrl.trim()
                  ? item.hlsMasterUrl.trim()
                  : '';
              const hlsMasterExplicitlyNull = item.hlsMasterUrl === null;
              const hlsCandidate = String(
                explicitHlsMaster ||
                  item.hlsUrl ||
                  item.hls_url ||
                  (!hlsMasterExplicitlyNull ? savedQualityMeta?.hlsUrl : '') ||
                  (/\.m3u8(\?|$)/i.test(String(itemQualityUrlsObj.auto || '')) ? itemQualityUrlsObj.auto : '') ||
                  (!hlsMasterExplicitlyNull && /\.m3u8(\?|$)/i.test(String(savedUrls.auto || '')) ? savedUrls.auto : '') ||
                  '',
              ).trim();
              const mergedQualityUrls: Record<string, string> = {
                ...savedUrls,
                ...itemQualityUrlsObj,
                auto: String(hlsCandidate || itemQualityUrlsObj.auto || savedUrls.auto || videoUrl),
              };
              const byQuality = new Map<string, any>();
              (savedQualityMeta?.qualities || []).forEach((q: any) => {
                const qKey = typeof q === 'string' ? q.trim() : String(q?.quality || q?.id || '').trim();
                const qUrl = typeof q === 'string' ? mergedQualityUrls[qKey] : q?.url;
                if (qKey && qUrl && (qKey === 'auto' || qUrl !== videoUrl || serverQualityStatus === 'ready')) {
                  byQuality.set(qKey, typeof q === 'string' ? { id: qKey, quality: qKey, label: qKey, url: qUrl } : q);
                }
              });
              (Array.isArray(item.qualities) ? item.qualities : Array.isArray(item.renditions) ? item.renditions : []).forEach((q: any) => {
                const qKey = typeof q === 'string' ? q.trim() : String(q?.quality || q?.id || '').trim();
                const qUrl = typeof q === 'string' ? (mergedQualityUrls[qKey] || '') : String(q?.url || mergedQualityUrls[qKey] || '');
                if (qKey && qUrl) {
                  byQuality.set(
                    qKey,
                    typeof q === 'string'
                      ? { id: qKey, quality: qKey, label: qKey, url: qUrl }
                      : { ...q, url: qUrl },
                  );
                  if (!mergedQualityUrls[qKey]) mergedQualityUrls[qKey] = qUrl;
                }
              });
              (['240p', '260p', '360p', '460p', '480p', '720p', '1080p'] as const).forEach((qKey) => {
                const u = mergedQualityUrls[qKey];
                const isPlaceholderPendingCopy = serverQualityStatus === 'pending' && u === videoUrl && !byQuality.has(qKey);
                if (u && !isPlaceholderPendingCopy && !byQuality.has(qKey)) {
                  byQuality.set(qKey, { id: qKey, quality: qKey, label: qKey, url: u });
                }
              });
              const mergedList = Array.from(byQuality.values());
              const hasRealVariants = Boolean(hlsCandidate) || (['240p', '260p', '360p', '460p', '480p', '720p', '1080p'] as const).some(
                (qKey) => Boolean(mergedQualityUrls[qKey] && (mergedQualityUrls[qKey] !== videoUrl || byQuality.has(qKey))),
              );
              const resolvedQualityStatus =
                serverQualityStatus || (hasRealVariants ? 'ready' : 'pending');
              const dataSaverUrl =
                typeof item.dataSaverUrl === 'string' && item.dataSaverUrl.trim()
                  ? item.dataSaverUrl.trim()
                  : undefined;
              const adaptiveConfig =
                item.adaptiveConfig && typeof item.adaptiveConfig === 'object'
                  ? item.adaptiveConfig
                  : undefined;
              const preloadHints =
                item.preloadHints && typeof item.preloadHints === 'object'
                  ? item.preloadHints
                  : undefined;
              return {
                qualities: mergedList,
                renditions: mergedList,
                qualityUrls: mergedQualityUrls,
                qualityStatus: resolvedQualityStatus,
                hlsMasterUrl: hlsCandidate || undefined,
                hlsUrl: hlsCandidate || undefined,
                dataSaverUrl,
                adaptiveConfig,
                preloadHints,
                adaptiveStreamUrl: hlsCandidate || item.adaptiveStreamUrl || undefined,
                width: typeof item.width === 'number' ? item.width : undefined,
                height: typeof item.height === 'number' ? item.height : undefined,
                sourceShortSide: typeof item.sourceShortSide === 'number' ? item.sourceShortSide : undefined,
                recommendation:
                  item.recommendation && typeof item.recommendation === 'object'
                    ? {
                        reason: item.recommendation.reason ? String(item.recommendation.reason) : undefined,
                        matchedTags: Array.isArray(item.recommendation.matchedTags)
                          ? item.recommendation.matchedTags.map((t: any) => String(t)).filter(Boolean)
                          : [],
                        isDiscoverySlot: Boolean(item.recommendation.isDiscoverySlot),
                      }
                    : undefined,
              };
            })(),
            createdAt: item.createdAt || new Date().toISOString(),
          };
        });

      try {
        if (mode === 'for_you') {
          localStorage.setItem('@masti_media_videos_v3', JSON.stringify(mappedVideos));
        }
        const nextPublicCounts = { ...publicCountsMap };
        mappedVideos.forEach((mv: any) => {
          const cid = String(mv?.id || '').trim().replace(/^db-/, '');
          if (!cid) return;
          const prevEntry = nextPublicCounts[cid] || {};
          nextPublicCounts[cid] = {
            ...prevEntry,
            likes: Number(mv.likes ?? 0),
            saves: Number(mv.saves ?? 0),
            shares: Math.max(Number(mv.shares ?? 0), Number(prevEntry.shares ?? 0)),
            comments: Number(mv.comments ?? 0),
          };
        });
        localStorage.setItem(PUBLIC_SOCIAL_COUNTS_STORAGE_KEY, JSON.stringify(nextPublicCounts));
      } catch {}

      const result: any = mappedVideos;
      result.videos = mappedVideos;
      result.page = page;
      result.mode = mode;
      result.hasMore = mappedVideos.length >= limit;
      result.fromLiveNetwork = true;
      result.fromCache = false;
      return result;
    }
    if (res && res.ok) {
      if (page === 1 && mode === 'for_you') {
        try {
          localStorage.setItem('@masti_media_videos_v3', '[]');
        } catch {}
      }
      const emptyLive: any = [];
      emptyLive.videos = emptyLive;
      emptyLive.page = page;
      emptyLive.hasMore = false;
      emptyLive.fromLiveNetwork = true;
      emptyLive.fromCache = false;
      return emptyLive;
    }
  } catch (err) {
    console.warn('[MastiBase API] Could not fetch live feed, using cache:', err);
  }

  try {
    const saved = localStorage.getItem('@masti_media_videos_v3');
    if (saved) {
      const parsed = JSON.parse(saved);
      const songMetaMap = getLocalVideoSongMetadataMap();
      const qualitiesMap = getLocalVideoQualitiesMap();
      const deletedMap = getLocalDeletedVideoIdsMap();
      if (Array.isArray(parsed) && parsed.length > 0) {
        const publicCountsMap = getPublicSocialCountsCache();
        const nowCacheMs = Date.now();
        const cleaned = parsed
          .filter((item: any) => !isNonVideoAsset(item) && !isDeletedVideoRecord(item, deletedMap))
          .map((item: any) => {
            const cleanAvatar = normalizeMastiAvatarUrl(
              /images\.unsplash\.com\/photo-1534528741775/i.test(String(item?.profileImage || item?.profile?.avatarUrl || ''))
                ? ''
                : (item?.profileImage || item?.profile?.avatarUrl || ''),
            );
            const savedMeta = findSavedSongMetadataForItem(item, songMetaMap);
            const savedQualityMeta = findSavedVideoQualitiesForItem(item, qualitiesMap);
            const resolvedSong =
              (savedMeta?.song && isCustomOrAttachedSong(savedMeta.song, item.id) ? savedMeta.song : null) ||
              item?.song;
            const hasSongCover = isCustomOrAttachedSong(resolvedSong, item.id) && resolvedSong?.cover;
            const cleanId = String(item?.id || '').trim().replace(/^db-/, '');
            const cachedPublic = cleanId ? publicCountsMap[cleanId] : undefined;
            const itemLikes = Number(item?.social?.likes ?? item?.likesCount ?? item?.likes ?? 0);
            const itemSaves = Number(item?.social?.saves ?? item?.savesCount ?? item?.saves ?? 0);
            const itemShares = Number(item?.social?.shares ?? item?.sharesCount ?? item?.shares ?? 0);
            const itemComments = Number(item?.social?.comments ?? item?.commentsCount ?? item?.comments ?? 0);
            const mergedLikes =
              cachedPublic && typeof cachedPublic.likes === 'number' && nowCacheMs - (cachedPublic.likesUpdatedAt || 0) < 60_000
                ? cachedPublic.likes
                : itemLikes;
            const mergedSaves =
              cachedPublic && typeof cachedPublic.saves === 'number' && nowCacheMs - (cachedPublic.savesUpdatedAt || 0) < 60_000
                ? cachedPublic.saves
                : Math.max(itemSaves, Number(cachedPublic?.saves ?? 0));
            const mergedShares = Math.max(itemShares, Number(cachedPublic?.shares ?? 0));
            const mergedComments =
              cachedPublic && typeof cachedPublic.comments === 'number' && (cachedPublic.commentsUpdatedAt || getLocalAuthoritativeCommentVideosSet().has(cleanId))
                ? cachedPublic.comments
                : Math.max(0, itemComments - getLocalDeletedCommentsCount(cleanId));
            return {
              ...item,
              profileImage: cleanAvatar,
              likes: mergedLikes,
              likesCount: mergedLikes,
              saves: mergedSaves,
              savesCount: mergedSaves,
              shares: mergedShares,
              sharesCount: mergedShares,
              comments: mergedComments,
              commentsCount: mergedComments,
              isLiked: false,
              isSaved: false,
              isBookmarked: false,
              isFollowing: false,
              isFollowingCreator: false,
              social: {
                ...(item?.social && typeof item.social === 'object' ? item.social : {}),
                likes: mergedLikes,
                saves: mergedSaves,
                shares: mergedShares,
                comments: mergedComments,
                isLiked: false,
                isSaved: false,
                isBookmarked: false,
                isFollowing: false,
                isFollowingCreator: false,
              },
              song: resolvedSong || item?.song,
              musicCover: hasSongCover ? resolvedSong.cover : (item?.musicCover || cleanAvatar || ''),
              musicVol: savedMeta?.musicVol ?? item?.musicVol,
              originalSoundVol: savedMeta?.originalSoundVol ?? item?.originalSoundVol,
              ...(savedQualityMeta
                ? {
                    qualities: savedQualityMeta.qualities,
                    renditions: savedQualityMeta.qualities,
                    qualityUrls: {
                      ...(item?.qualityUrls || {}),
                      ...savedQualityMeta.qualityUrls,
                    },
                  }
                : {}),
              profile: item?.profile
                ? { ...item.profile, avatarUrl: cleanAvatar }
                : item?.profile,
            };
          });
        try {
          if (cleaned.length !== parsed.length) {
            localStorage.setItem('@masti_media_videos_v3', JSON.stringify(cleaned));
          }
        } catch {}
        if (cleaned.length > 0) {
          const result: any = cleaned;
          result.videos = cleaned;
          result.page = page;
          result.hasMore = false;
          result.fromLiveNetwork = false;
          result.fromCache = true;
          return result;
        }
      }
    }
  } catch {}

  const fallback: any = [];
  fallback.videos = fallback;
  fallback.page = page;
  fallback.hasMore = false;
  fallback.fromLiveNetwork = false;
  fallback.fromCache = true;
  return fallback;
};

export const formatCommentTime = (rawTime: any): string => {
  if (!rawTime) return 'now';
  const str = String(rawTime).trim();
  if (!str || str === 'Just now' || str === 'just now') return 'now';
  if (/^\d+[smhdw]$|^now$/i.test(str)) return str;
  const parsedMs = Date.parse(str);
  if (!Number.isFinite(parsedMs)) return str;
  const diffSec = Math.max(0, Math.floor((Date.now() - parsedMs) / 1000));
  if (diffSec < 60) return 'now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d`;
  const diffWeek = Math.floor(diffDay / 7);
  return `${diffWeek}w`;
};

const extractCommentAuthorKeys = (c: any): string[] => {
  const raw = [
    c?.userId,
    c?.email,
    c?.userEmail,
    c?.username,
    c?.userName,
    c?.name,
    c?.displayName,
    c?.user?.id,
    c?.user?.email,
    c?.user?.username,
    c?.profile?.id,
    c?.profile?.username,
  ];
  const keys: string[] = [];
  for (const val of raw) {
    if (!val) continue;
    const s = String(val).trim().replace(/^@+/, '').toLowerCase();
    if (!s) continue;
    keys.push(s);
    if (s.includes('@')) {
      const prefix = s.split('@')[0];
      if (prefix) keys.push(prefix);
    }
  }
  return Array.from(new Set(keys));
};

const COMMENT_META_STORAGE_KEY = '@masti_comment_meta_v1';
const COMMENT_LIKES_STORAGE_KEY = '@masti_comment_likes_v1';
const COMMENTS_AUTHORITATIVE_STORAGE_KEY = '@masti_comments_auth_v1';

interface LocalCommentMetaEntry {
  deletedIds: string[];
  deletedSigs: Array<{ authorKey: string; textKey: string; deletedAt: number }>;
  edits: Array<{ commentId: string; authorKey: string; oldTextKey: string; newText: string; editedAt: string }>;
  pin?: { commentId: string; authorKey?: string; textKey?: string; pinnedAt: number; pinnedBy?: string } | null;
}

interface LocalCommentLikeEntry {
  commentId: string;
  liked: boolean;
  likesCount?: number;
  authorKey?: string;
  textKey?: string;
  synced?: boolean;
  updatedAt: number;
}

const normCommentText = (v: unknown): string => String(v ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

const normalizeCommentLikeViewerKey = (raw: unknown): string => {
  const clean = String(raw ?? '').trim().replace(/^@+/, '').toLowerCase();
  if (!clean || clean === 'usr_anonymous' || clean === 'anonymous') return '';
  return clean;
};

const resolveActiveCommentViewerKeys = (explicitViewerId?: string): string[] => {
  const explicitKey = normalizeCommentLikeViewerKey(explicitViewerId);
  const activeKeys = new Set<string>();
  const addActive = (val: unknown) => {
    const k = normalizeCommentLikeViewerKey(val);
    if (k) activeKeys.add(k);
  };
  if (activeMastiUserContext) {
    addActive(activeMastiUserContext.mastiBaseUserId);
    addActive(activeMastiUserContext.userId);
    addActive(activeMastiUserContext.email);
    addActive(activeMastiUserContext.uid);
  }
  const activeHeaders = getActiveMastiUserHeaders();
  addActive(activeHeaders['x-user-id']);
  if (typeof localStorage !== 'undefined') {
    try {
      const rawCur = localStorage.getItem('@masti_current_user');
      if (rawCur) {
        const cur = JSON.parse(rawCur);
        if (cur && typeof cur === 'object') {
          addActive(cur.mastiBaseUserId);
          addActive(cur.email);
          addActive(cur.uid);
          addActive(cur.userId);
        }
      }
    } catch {}
  }
  if (explicitKey) {
    if (activeKeys.has(explicitKey)) {
      return Array.from(new Set([explicitKey, ...activeKeys]));
    }
    return [explicitKey];
  }
  return activeKeys.size > 0 ? Array.from(activeKeys) : ['guest'];
};

const readAllLocalCommentLikes = (): Record<string, Record<string, LocalCommentLikeEntry>> => {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(COMMENT_LIKES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

const writeAllLocalCommentLikes = (all: Record<string, Record<string, LocalCommentLikeEntry>>) => {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(COMMENT_LIKES_STORAGE_KEY, JSON.stringify(all));
  } catch {}
};

const buildCommentLikeSigKeys = (commentText?: string, authorKeys?: string[]): string[] => {
  const textKey = normCommentText(commentText);
  if (!textKey) return [];
  const cleanAuthors = Array.from(
    new Set(
      (authorKeys || [])
        .map((a) => String(a || '').trim().replace(/^@+/, '').toLowerCase())
        .filter(Boolean),
    ),
  );
  if (cleanAuthors.length === 0) return [`sig::${textKey}`];
  return cleanAuthors.map((ak) => `sig:${ak}::${textKey}`);
};

export const saveLocalCommentLikeState = (params: {
  mediaId: string;
  commentId: string;
  liked: boolean;
  likesCount?: number;
  viewerId?: string;
  commentText?: string;
  authorKeys?: string[];
  synced?: boolean;
  updatedAt?: number;
}) => {
  const cleanMediaId = String(params.mediaId || '').trim().replace(/^db-/, '');
  const cleanCommentId = String(params.commentId || '').trim();
  if (!cleanMediaId || (!cleanCommentId && !params.commentText)) return;
  const viewerKeys = resolveActiveCommentViewerKeys(params.viewerId);
  const all = readAllLocalCommentLikes();
  const textKey = normCommentText(params.commentText);
  const sigKeys = buildCommentLikeSigKeys(params.commentText, params.authorKeys);
  const entry: LocalCommentLikeEntry = {
    commentId: cleanCommentId,
    liked: Boolean(params.liked),
    ...(typeof params.likesCount === 'number' && Number.isFinite(params.likesCount)
      ? { likesCount: Math.max(0, Math.floor(params.likesCount)) }
      : {}),
    ...(params.authorKeys?.[0] ? { authorKey: String(params.authorKeys[0]).trim().replace(/^@+/, '').toLowerCase() } : {}),
    ...(textKey ? { textKey } : {}),
    synced: Boolean(params.synced),
    updatedAt: Number(params.updatedAt) || Date.now(),
  };
  for (const vk of viewerKeys) {
    const bucketKey = `${vk}::${cleanMediaId}`;
    const bucket = all[bucketKey] && typeof all[bucketKey] === 'object' ? { ...all[bucketKey] } : {};
    if (cleanCommentId) {
      bucket[`id:${cleanCommentId}`] = entry;
    }
    for (const sk of sigKeys) {
      bucket[sk] = entry;
    }
    all[bucketKey] = bucket;
  }
  writeAllLocalCommentLikes(all);
};

export const migrateLocalCommentLikeId = (params: {
  mediaId: string;
  oldCommentId: string;
  newCommentId: string;
  viewerId?: string;
  commentText?: string;
  authorKeys?: string[];
}) => {
  const cleanMediaId = String(params.mediaId || '').trim().replace(/^db-/, '');
  const oldId = String(params.oldCommentId || '').trim();
  const newId = String(params.newCommentId || '').trim();
  if (!cleanMediaId || !oldId || !newId || oldId === newId) return null;
  const viewerKeys = resolveActiveCommentViewerKeys(params.viewerId);
  const all = readAllLocalCommentLikes();
  const sigKeys = buildCommentLikeSigKeys(params.commentText, params.authorKeys);
  let migrated: LocalCommentLikeEntry | null = null;
  for (const vk of viewerKeys) {
    const bucketKey = `${vk}::${cleanMediaId}`;
    const bucket = all[bucketKey];
    if (!bucket || typeof bucket !== 'object') continue;
    const hit =
      bucket[`id:${oldId}`] ||
      sigKeys.map((sk) => bucket[sk]).find(Boolean) ||
      null;
    if (hit) {
      const updatedEntry: LocalCommentLikeEntry = {
        ...hit,
        commentId: newId,
        synced: false,
      };
      bucket[`id:${newId}`] = updatedEntry;
      for (const sk of sigKeys) {
        bucket[sk] = updatedEntry;
      }
      migrated = updatedEntry;
    }
  }
  if (migrated) {
    writeAllLocalCommentLikes(all);
  }
  return migrated;
};

const findLocalCommentLikeEntry = (
  allLikes: Record<string, Record<string, LocalCommentLikeEntry>>,
  viewerKeys: string[],
  cleanMediaId: string,
  commentId: string,
  commentText: string,
  authorKeys: string[],
): LocalCommentLikeEntry | null => {
  if (!cleanMediaId) return null;
  const sigKeys = buildCommentLikeSigKeys(commentText, authorKeys);
  let best: LocalCommentLikeEntry | null = null;
  for (const vk of viewerKeys) {
    const bucket = allLikes[`${vk}::${cleanMediaId}`];
    if (!bucket || typeof bucket !== 'object') continue;
    const candidates: LocalCommentLikeEntry[] = [];
    if (commentId && bucket[`id:${commentId}`]) {
      candidates.push(bucket[`id:${commentId}`]);
    }
    for (const sk of sigKeys) {
      if (bucket[sk]) candidates.push(bucket[sk]);
    }
    for (const cand of candidates) {
      if (!best || (Number(cand.updatedAt) || 0) > (Number(best.updatedAt) || 0)) {
        best = cand;
      }
    }
  }
  return best;
};

const getLocalAuthoritativeCommentVideosSet = (): Set<string> => {
  try {
    if (typeof localStorage === 'undefined') return new Set();
    const raw = localStorage.getItem(COMMENTS_AUTHORITATIVE_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map((v) => String(v || '').trim().replace(/^db-/, '')).filter(Boolean)) : new Set();
  } catch {
    return new Set();
  }
};

export const markLocalCommentsAuthoritative = (videoId: string) => {
  const cleanId = String(videoId || '').trim().replace(/^db-/, '');
  if (!cleanId || typeof localStorage === 'undefined') return;
  try {
    const set = getLocalAuthoritativeCommentVideosSet();
    set.add(cleanId);
    localStorage.setItem(COMMENTS_AUTHORITATIVE_STORAGE_KEY, JSON.stringify(Array.from(set).slice(-500)));
  } catch {}
};

export const isLocalCommentsAuthoritative = (videoId: string): boolean => {
  const cleanId = String(videoId || '').trim().replace(/^db-/, '');
  if (!cleanId) return false;
  return getLocalAuthoritativeCommentVideosSet().has(cleanId);
};

const readAllLocalCommentMeta = (): Record<string, LocalCommentMetaEntry> => {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(COMMENT_META_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

const writeAllLocalCommentMeta = (all: Record<string, LocalCommentMetaEntry>) => {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(COMMENT_META_STORAGE_KEY, JSON.stringify(all));
  } catch {}
};

const getLocalCommentMetaForVideo = (videoId: string): LocalCommentMetaEntry => {
  const cleanId = String(videoId || '').trim().replace(/^db-/, '');
  const all = readAllLocalCommentMeta();
  const entry = all[cleanId];
  return {
    deletedIds: Array.isArray(entry?.deletedIds) ? entry.deletedIds : [],
    deletedSigs: Array.isArray(entry?.deletedSigs) ? entry.deletedSigs : [],
    edits: Array.isArray(entry?.edits) ? entry.edits : [],
    pin: entry?.pin === undefined ? undefined : entry.pin,
  };
};

const saveLocalCommentMetaForVideo = (videoId: string, entry: LocalCommentMetaEntry) => {
  const cleanId = String(videoId || '').trim().replace(/^db-/, '');
  if (!cleanId) return;
  const all = readAllLocalCommentMeta();
  all[cleanId] = entry;
  writeAllLocalCommentMeta(all);
};

const getLocalDeletedCommentsCount = (videoId: string): number => {
  const meta = getLocalCommentMetaForVideo(videoId);
  return meta.deletedIds.length;
};

const getLocalCommentsCountIfPresent = (videoId: string): number | null => {
  const cleanId = String(videoId || '').trim().replace(/^db-/, '');
  if (!cleanId || typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(`@masti_comments_${cleanId}`);
    if (raw === null) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return filterOutDeletedCommentsForVideo(cleanId, parsed).length;
  } catch {
    return null;
  }
};

export const sortCommentsWithPinnedFirst = (list: any[]): any[] => {
  if (!Array.isArray(list)) return [];
  return [...list].sort((a, b) => {
    const ap = a?.isPinned ? 1 : 0;
    const bp = b?.isPinned ? 1 : 0;
    if (bp !== ap) return bp - ap;
    if (ap === 1 && bp === 1) {
      return (Number(b?.pinnedAt) || 0) - (Number(a?.pinnedAt) || 0);
    }
    return 0;
  });
};

export const filterOutDeletedCommentsForVideo = (
  videoId: string,
  list: any[],
  viewerId?: string,
): any[] => {
  if (!Array.isArray(list)) return [];
  const cleanId = String(videoId || '').trim().replace(/^db-/, '');
  if (!cleanId) return list;
  const meta = getLocalCommentMetaForVideo(cleanId);
  const delIdSet = new Set(meta.deletedIds.map((id) => String(id || '').trim()).filter(Boolean));
  const delSigs = meta.deletedSigs;
  const edits = meta.edits;
  const pinEntry = meta.pin;
  const allLikes = readAllLocalCommentLikes();
  const viewerKeys = resolveActiveCommentViewerKeys(viewerId);
  const nowMs = Date.now();

  const filtered: any[] = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const cid = String(item.id ?? item._id ?? item.commentId ?? '').trim();
    if (cid && delIdSet.has(cid)) continue;
    const itemTextRaw = String(item.comment || item.text || item.message || '').trim();
    const itemTextKey = normCommentText(itemTextRaw);
    const itemAuthors = extractCommentAuthorKeys(item);
    const matchesDeletedSig =
      Boolean(itemTextKey) &&
      delSigs.some((sig) => {
        if (!sig || sig.textKey !== itemTextKey) return false;
        if (!sig.authorKey || itemAuthors.length === 0) return true;
        return (
          itemAuthors.includes(sig.authorKey) ||
          (sig.authorKey.includes('@') && itemAuthors.includes(sig.authorKey.split('@')[0]))
        );
      });
    if (matchesDeletedSig) continue;

    let updated = { ...item, ...(cid && !item.id ? { id: cid } : {}) };
    for (const edit of edits) {
      const idMatch = cid && edit.commentId === cid;
      const sigMatch =
        edit.oldTextKey &&
        itemTextKey === edit.oldTextKey &&
        (!edit.authorKey ||
          itemAuthors.includes(edit.authorKey) ||
          (edit.authorKey.includes('@') && itemAuthors.includes(edit.authorKey.split('@')[0])));
      if (idMatch || sigMatch) {
        updated = {
          ...updated,
          comment: edit.newText,
          text: edit.newText,
          isEdited: true,
          editedAt: edit.editedAt,
        };
      }
    }

    if (pinEntry) {
      const pinIdMatch = cid && pinEntry.commentId === cid;
      const pinSigMatch =
        pinEntry.textKey &&
        normCommentText(updated.comment || updated.text) === pinEntry.textKey &&
        (!pinEntry.authorKey || itemAuthors.includes(pinEntry.authorKey));
      if (pinIdMatch || pinSigMatch) {
        updated = {
          ...updated,
          isPinned: true,
          pinnedAt: pinEntry.pinnedAt,
          pinnedBy: pinEntry.pinnedBy,
        };
      } else if (updated.isPinned) {
        updated = { ...updated, isPinned: false, pinnedAt: undefined, pinnedBy: undefined };
      }
    } else if (pinEntry === null && updated.isPinned) {
      updated = { ...updated, isPinned: false, pinnedAt: undefined, pinnedBy: undefined };
    }

    const baseIsLiked =
      typeof updated.isLiked === 'boolean'
        ? updated.isLiked
        : typeof updated.likedByMe === 'boolean'
          ? updated.likedByMe
          : typeof updated.liked === 'boolean'
            ? updated.liked
            : false;
    const baseLikes = Math.max(
      0,
      Math.floor(Number(updated.likesCount ?? updated.likes ?? 0) || 0),
    );
    const localLike = findLocalCommentLikeEntry(
      allLikes,
      viewerKeys,
      cleanId,
      cid,
      String(updated.comment || updated.text || itemTextRaw || ''),
      itemAuthors,
    );

    let resolvedIsLiked = baseIsLiked;
    let resolvedLikes = baseLikes;
    if (localLike) {
      const isFreshOrLocalOnly =
        !localLike.synced ||
        cid.startsWith('c_') ||
        cleanId.startsWith('ad_') ||
        nowMs - (Number(localLike.updatedAt) || 0) < 30000;
      if (baseIsLiked === localLike.liked) {
        resolvedIsLiked = localLike.liked;
        resolvedLikes = localLike.liked
          ? Math.max(baseLikes, localLike.likesCount ?? 1, 1)
          : baseLikes;
      } else if (isFreshOrLocalOnly) {
        resolvedIsLiked = localLike.liked;
        if (localLike.liked) {
          resolvedLikes = Math.max(baseLikes + 1, localLike.likesCount ?? 1, 1);
        } else {
          resolvedLikes = Math.max(0, baseLikes - 1);
        }
      }
    }

    updated = {
      ...updated,
      isLiked: resolvedIsLiked,
      likedByMe: resolvedIsLiked,
      likes: resolvedLikes,
      likesCount: resolvedLikes,
    };

    filtered.push(updated);
  }
  return sortCommentsWithPinnedFirst(deduplicateComments(filtered));
};

export const deduplicateComments = (list: any[]): any[] => {
  if (!Array.isArray(list)) return [];
  const result: any[] = [];
  const idIndexMap = new Map<string, number>();
  const textIndexMap = new Map<string, number[]>();

  const mergeRichFields = (existing: any, incoming: any) => {
    const pickAvatar = (obj: any) => {
      const raw =
        obj?.profilePic ||
        obj?.userAvatar ||
        obj?.avatar ||
        obj?.profileImage ||
        obj?.avatarUrl ||
        '';
      return raw && !String(raw).includes('IMG_20261104_231552_36f534da') ? String(raw) : '';
    };
    const mergedAvatar = pickAvatar(existing) || pickAvatar(incoming);
    const mergedName =
      existing?.userName ||
      existing?.username ||
      existing?.name ||
      incoming?.userName ||
      incoming?.username ||
      incoming?.name ||
      '';
    const existingEditedMs = Date.parse(String(existing?.editedAt || '')) || 0;
    const incomingEditedMs = Date.parse(String(incoming?.editedAt || '')) || 0;
    const preferIncomingText = Boolean(
      (incoming?.isEdited && !existing?.isEdited) ||
        (incomingEditedMs > existingEditedMs),
    );
    const mergedText = String(
      preferIncomingText
        ? (incoming?.comment || incoming?.text || existing?.comment || existing?.text || '')
        : (existing?.comment || existing?.text || incoming?.comment || incoming?.text || ''),
    ).trim();
    const isPinned = Boolean(existing?.isPinned || incoming?.isPinned);
    const pinnedAt = Math.max(Number(existing?.pinnedAt || 0), Number(incoming?.pinnedAt || 0)) || undefined;
    const isEdited = Boolean(existing?.isEdited || incoming?.isEdited);
    const editedAt = incomingEditedMs >= existingEditedMs
      ? (incoming?.editedAt || existing?.editedAt)
      : (existing?.editedAt || incoming?.editedAt);
    const existingLikeTs = Number(existing?.likeUpdatedAt || 0) || 0;
    const incomingLikeTs = Number(incoming?.likeUpdatedAt || 0) || 0;
    const existingLiked = Boolean(existing?.isLiked ?? existing?.likedByMe ?? existing?.liked);
    const incomingLiked = Boolean(incoming?.isLiked ?? incoming?.likedByMe ?? incoming?.liked);
    const mergedLiked =
      incomingLikeTs > existingLikeTs
        ? incomingLiked
        : existingLikeTs > incomingLikeTs
          ? existingLiked
          : Boolean(existingLiked || incomingLiked);
    const existingLikes = Math.max(0, Math.floor(Number(existing?.likesCount ?? existing?.likes ?? 0) || 0));
    const incomingLikes = Math.max(0, Math.floor(Number(incoming?.likesCount ?? incoming?.likes ?? 0) || 0));
    const mergedLikes =
      incomingLikeTs > existingLikeTs
        ? incomingLikes
        : existingLikeTs > incomingLikeTs
          ? existingLikes
          : Math.max(existingLikes, incomingLikes, mergedLiked ? 1 : 0);
    return {
      ...incoming,
      ...existing,
      id: existing?.id || incoming?.id,
      ...(mergedName ? { username: mergedName, userName: mergedName, name: mergedName } : {}),
      ...(mergedAvatar
        ? {
            profilePic: mergedAvatar,
            userAvatar: mergedAvatar,
            avatar: mergedAvatar,
            profileImage: mergedAvatar,
            avatarUrl: mergedAvatar,
          }
        : {}),
      ...(mergedText ? { comment: mergedText, text: mergedText } : {}),
      isVerified: Boolean(existing?.isVerified || incoming?.isVerified),
      isLiked: mergedLiked,
      likedByMe: mergedLiked,
      likes: mergedLikes,
      likesCount: mergedLikes,
      ...(isPinned ? { isPinned: true, pinnedAt, pinnedBy: existing?.pinnedBy || incoming?.pinnedBy } : {}),
      ...(isEdited ? { isEdited: true, ...(editedAt ? { editedAt } : {}) } : {}),
    };
  };

  for (const c of list) {
    if (!c || typeof c !== 'object') continue;
    const cid = String(c.id ?? '').trim();
    const text = String(c.comment || c.text || c.message || c.content || '').trim().toLowerCase();
    const authorKeys = extractCommentAuthorKeys(c);

    // 1. Direct ID match
    if (cid && idIndexMap.has(cid)) {
      const idx = idIndexMap.get(cid)!;
      result[idx] = mergeRichFields(result[idx], c);
      continue;
    }

    // 2. Overlapping author + exact same text
    let matchedIdx = -1;
    if (text && authorKeys.length > 0 && textIndexMap.has(text)) {
      const candidates = textIndexMap.get(text)!;
      for (const idx of candidates) {
        const existingKeys = extractCommentAuthorKeys(result[idx]);
        if (authorKeys.some((k) => existingKeys.includes(k))) {
          matchedIdx = idx;
          break;
        }
      }
    }

    if (matchedIdx !== -1) {
      result[matchedIdx] = mergeRichFields(result[matchedIdx], c);
      if (cid) idIndexMap.set(cid, matchedIdx);
      continue;
    }

    const nextIdx = result.length;
    result.push(c);
    if (cid) idIndexMap.set(cid, nextIdx);
    if (text) {
      const arr = textIndexMap.get(text) || [];
      arr.push(nextIdx);
      textIndexMap.set(text, arr);
    }
  }
  return sortCommentsWithPinnedFirst(result);
};

export const getMastiBaseComments = async (videoId: string, viewerId?: string) => {
  const cleanId = String(videoId || '').replace(/^db-/, '');
  if (!cleanId) return [];

  const activeViewerId =
    String(viewerId || '').trim() ||
    String(getActiveMastiUserHeaders()['x-user-id'] || '').trim();

  let candidateComments: any[] = [];
  let fetchedFromUpstream = false;

  // Fetch directly from MastiBase API via mastiFetch (include userId for per-viewer isLiked)
  try {
    const baseCommentsUrl = mastiEndpoints.social.comments(cleanId);
    const commentsUrl = activeViewerId
      ? `${baseCommentsUrl}?userId=${encodeURIComponent(activeViewerId)}`
      : baseCommentsUrl;
    const res = await mastiFetch(commentsUrl, {
      method: 'GET',
      omitContentType: true,
      cache: 'no-store',
      ...(activeViewerId ? { extraHeaders: { 'x-user-id': activeViewerId } } : {}),
    });
    if (res.ok) {
      const data = await res.json().catch(() => null);
      const list = unwrapMastiResponse<any[]>(data);
      const arr = Array.isArray(data?.comments)
        ? data.comments
        : Array.isArray(list)
          ? list
          : null;
      if (arr) {
        candidateComments = arr;
        fetchedFromUpstream = true;
      }
    }
  } catch (err) {
    console.warn('[MastiBase API] Could not fetch comments from upstream:', err);
  }

  // Fallback to cached local comments only if offline/upstream unavailable
  if (!fetchedFromUpstream) {
    try {
      const raw = localStorage.getItem(`@masti_comments_${cleanId}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          candidateComments.push(...parsed);
        }
      }
    } catch {}
  }

  const mapped = candidateComments.map((comment: any) => {
    const isAdminComment = isMasterCreatorAdminRecord(comment);
    const permanentAdmin = isAdminComment ? readMasterAdminPermanentProfile() : null;

    const authorKeys = [
      comment?.userId,
      comment?.username,
      comment?.userName,
      comment?.name,
      comment?.email,
      ...(comment?.userId && String(comment.userId).includes('@')
        ? [String(comment.userId).split('@')[0]]
        : []),
    ]
      .filter(Boolean)
      .map((k) => String(k).replace(/^@+/, '').toLowerCase());

    let dynamicAuthorAvatar = '';
    for (const k of authorKeys) {
      try {
        const hit = localStorage.getItem(`@masti_profile_dp_${k}`);
        if (hit && !hit.includes('IMG_20261104_231552_36f534da')) {
          dynamicAuthorAvatar = hit;
          break;
        }
      } catch {}
    }

    const rawAvatar = isAdminComment
      ? resolveMasterAdminAvatar(
          comment?.avatar,
          comment?.userAvatar,
          comment?.profilePic,
          permanentAdmin?.profileImage,
        )
      : normalizeMastiAvatarUrl(
          dynamicAuthorAvatar ||
            comment?.profilePic ||
            comment?.userAvatar ||
            comment?.avatar ||
            comment?.profileImage ||
            comment?.avatarUrl ||
            comment?.user?.avatarUrl ||
            comment?.user?.profileImage ||
            comment?.profile?.avatarUrl ||
            '',
        );
    const cleanAvatar =
      rawAvatar && !rawAvatar.includes('IMG_20261104_231552_36f534da') ? rawAvatar : '';
    const canonComment = resolveCanonicalMastiUserIdentity({
      isAdmin: isAdminComment,
      id: comment?.user?.id || comment?.mastiBaseUserId || comment?.userId,
      email: comment?.email || comment?.userEmail || comment?.user?.email,
      username: comment?.username || comment?.user?.username,
      userName: comment?.userName || comment?.user?.userName,
      userId: comment?.userId,
      name: comment?.name || comment?.user?.name || comment?.displayName,
    });
    const cName = isAdminComment ? MASTER_CREATOR_ADMIN_DISPLAY_NAME : canonComment.displayName;
    const cHandle = isAdminComment ? MASTER_CREATOR_ADMIN_HANDLE : canonComment.handle;
    const cText = String(comment?.comment || comment?.text || comment?.message || '').trim();
    const rawIsLiked =
      typeof comment?.isLiked === 'boolean'
        ? comment.isLiked
        : typeof comment?.likedByMe === 'boolean'
          ? comment.likedByMe
          : typeof comment?.liked === 'boolean'
            ? comment.liked
            : false;
    const rawLikesCount = Math.max(
      0,
      Math.floor(Number(comment?.likesCount ?? comment?.likes ?? 0) || 0),
    );
    return {
      ...comment,
      id: String(comment?.id ?? comment?._id ?? comment?.commentId ?? '').trim() || comment?.id,
      name: cName,
      userId: cHandle,
      user: cHandle,
      userName: cHandle,
      username: canonComment.username,
      avatar: cleanAvatar,
      userAvatar: cleanAvatar,
      profilePic: cleanAvatar,
      profileImage: cleanAvatar,
      avatarUrl: cleanAvatar,
      comment: cText,
      text: cText,
      likes: rawLikesCount,
      likesCount: rawLikesCount,
      isLiked: rawIsLiked,
      likedByMe: rawIsLiked,
      time: formatCommentTime(comment?.time || comment?.createdAt),
      isVerified: isAdminComment
        ? true
        : parseMastiBaseVerifiedFlag(
            comment?.isVerified ?? comment?.user?.isVerified ?? comment?.profile?.isVerified,
          ),
    };
  });

  const deduplicated = filterOutDeletedCommentsForVideo(cleanId, mapped, activeViewerId);
  try {
    localStorage.setItem(`@masti_comments_${cleanId}`, JSON.stringify(deduplicated));
    markLocalCommentsAuthoritative(cleanId);
    patchCachedMastiBaseFeedSocial(cleanId, { comments: deduplicated.length });
  } catch {}
  return deduplicated;
};

export const likeMastiBaseComment = async (params: {
  mediaId: string;
  commentId: string;
  userId?: string;
  userName?: string;
  userAvatar?: string;
  like?: boolean;
  likesCount?: number;
  commentText?: string;
  authorKeys?: string[];
}) => {
  const cleanMediaId = String(params.mediaId || '').trim().replace(/^db-/, '');
  const commentId = String(params.commentId || '').trim();
  const activeHeaders = getActiveMastiUserHeaders();
  const rawUserId = String(params.userId || activeHeaders['x-user-id'] || '').trim();
  const userId = rawUserId.includes('@') ? rawUserId.toLowerCase() : rawUserId;
  const userName = String(params.userName || activeHeaders['x-user-name'] || '').trim();
  const targetLiked = typeof params.like === 'boolean' ? params.like : true;
  const fallbackLikes = Math.max(
    targetLiked ? 1 : 0,
    Math.floor(Number(params.likesCount ?? (targetLiked ? 1 : 0)) || 0),
  );

  if (!cleanMediaId || !commentId) {
    return {
      success: false,
      mediaId: cleanMediaId,
      commentId,
      isLiked: targetLiked,
      likesCount: fallbackLikes,
      fromFallback: true,
    };
  }

  const nowTs = Date.now();
  saveLocalCommentLikeState({
    mediaId: cleanMediaId,
    commentId,
    liked: targetLiked,
    likesCount: fallbackLikes,
    viewerId: userId,
    commentText: params.commentText,
    authorKeys: params.authorKeys,
    synced: false,
    updatedAt: nowTs,
  });

  const patchCachedCommentList = (likedVal: boolean, countVal: number, ts: number) => {
    try {
      if (typeof localStorage === 'undefined') return;
      const raw = localStorage.getItem(`@masti_comments_${cleanMediaId}`);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return;
      const textKey = normCommentText(params.commentText);
      const next = parsed.map((c: any) => {
        const cid = String(c?.id ?? c?._id ?? c?.commentId ?? '').trim();
        const sigMatch =
          !cid &&
          textKey &&
          normCommentText(c?.comment || c?.text) === textKey;
        if (cid !== commentId && !sigMatch) return c;
        return {
          ...c,
          isLiked: likedVal,
          likedByMe: likedVal,
          likes: countVal,
          likesCount: countVal,
          likeUpdatedAt: ts,
        };
      });
      localStorage.setItem(`@masti_comments_${cleanMediaId}`, JSON.stringify(next));
      markLocalCommentsAuthoritative(cleanMediaId);
    } catch {}
  };

  patchCachedCommentList(targetLiked, fallbackLikes, nowTs);

  // Optimistic local IDs (c_...) and sponsored ads stay persisted locally until server ID exists
  if (!userId || commentId.startsWith('c_') || cleanMediaId.startsWith('ad_')) {
    return {
      success: true,
      mediaId: cleanMediaId,
      commentId,
      isLiked: targetLiked,
      likesCount: fallbackLikes,
      fromFallback: true,
    };
  }

  try {
    const sendLikeRequest = async () =>
      mastiFetch(mastiEndpoints.social.commentLike(commentId), {
        method: 'POST',
        extraHeaders: {
          'x-user-id': userId,
          ...(userName ? { 'x-user-name': userName } : {}),
        },
        body: JSON.stringify({
          mediaId: cleanMediaId,
          commentId,
          userId,
          ...(userName ? { userName } : {}),
          ...(params.userAvatar ? { userAvatar: params.userAvatar } : {}),
          like: targetLiked,
        }),
      });

    let res = await sendLikeRequest();
    let data = await res.json().catch(() => null);
    if (res.ok && data && data.success !== false) {
      let normalized = normalizeMastiBaseActionResponse(data);
      if (typeof normalized.isLiked === 'boolean' && normalized.isLiked !== targetLiked) {
        res = await sendLikeRequest();
        data = await res.json().catch(() => null);
        if (res.ok && data && data.success !== false) {
          normalized = normalizeMastiBaseActionResponse(data);
        }
      }
      const confirmedLiked =
        typeof normalized.isLiked === 'boolean' ? normalized.isLiked : targetLiked;
      const rawCount = Number(normalized.likesCount);
      const confirmedCount = Number.isFinite(rawCount)
        ? Math.max(confirmedLiked ? 1 : 0, Math.floor(rawCount))
        : fallbackLikes;
      const confirmedTs = Date.now();
      saveLocalCommentLikeState({
        mediaId: cleanMediaId,
        commentId,
        liked: confirmedLiked,
        likesCount: confirmedCount,
        viewerId: userId,
        commentText: params.commentText,
        authorKeys: params.authorKeys,
        synced: true,
        updatedAt: confirmedTs,
      });
      patchCachedCommentList(confirmedLiked, confirmedCount, confirmedTs);
      return {
        ...normalized,
        success: true,
        mediaId: cleanMediaId,
        commentId,
        isLiked: confirmedLiked,
        likesCount: confirmedCount,
        fromFallback: false,
      };
    }
  } catch (err) {
    console.warn('[MastiBase API] Comment like sync failed:', err);
  }

  return {
    success: true,
    mediaId: cleanMediaId,
    commentId,
    isLiked: targetLiked,
    likesCount: fallbackLikes,
    fromFallback: true,
  };
};

export const getUserSocialCache = (userId: string) => {
  try {
    const raw = localStorage.getItem(`@masti_social_${userId}`);
    return raw ? JSON.parse(raw) : { liked: {}, saved: {}, following: {}, shares: {} };
  } catch {
    return { liked: {}, saved: {}, following: {}, shares: {} };
  }
};

export const saveUserSocialCache = (userId: string, data: any) => {
  try {
    localStorage.setItem(`@masti_social_${userId}`, JSON.stringify(data));
  } catch {}
};

export const commentOnMastiBaseVideo = async (videoIdOrPayload: any, commentArg?: string, userArg?: any) => {
  const isObj = typeof videoIdOrPayload === 'object' && videoIdOrPayload !== null;
  const mediaId = String(isObj ? (videoIdOrPayload.mediaId || videoIdOrPayload.videoId || videoIdOrPayload.id) : videoIdOrPayload).replace(/^db-/, '');
  const comment = isObj ? (videoIdOrPayload.comment || videoIdOrPayload.text || '') : (commentArg || '');
  const userId = String(isObj ? (videoIdOrPayload.userId || videoIdOrPayload.email || '') : (userArg?.email || userArg?.userId || userArg?.accountId || '')).trim();
  const userName = String(isObj ? (videoIdOrPayload.userName || videoIdOrPayload.name || videoIdOrPayload.username || '') : (userArg?.name || userArg?.username || '')).trim();
  const userAvatar = isObj ? (videoIdOrPayload.userAvatar || videoIdOrPayload.avatarUrl || videoIdOrPayload.profilePic || videoIdOrPayload.profileImage || '') : (userArg?.profileImage || userArg?.profilePic || '');
  const cleanAvatar = userAvatar && !userAvatar.includes('IMG_20261104_231552_36f534da') ? userAvatar : '';
  const finalName = userName || (userId.includes('@') ? userId.split('@')[0] : userId) || 'User';

  if (!userId || !mediaId) {
    return { success: false, error: 'Sign in required to comment.' };
  }

  const newComment = {
    id: 'c_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
    videoId: mediaId,
    userId,
    userName: finalName,
    username: finalName,
    name: finalName,
    userAvatar: cleanAvatar,
    profilePic: cleanAvatar,
    avatar: cleanAvatar,
    profileImage: cleanAvatar,
    avatarUrl: cleanAvatar,
    text: comment,
    comment,
    likes: 0,
    createdAt: 'Just now',
    time: 'now',
  };

  // Clear any matching deleted-comment tombstone if user explicitly posts this text again
  try {
    const meta = getLocalCommentMetaForVideo(mediaId);
    const newTextKey = normCommentText(comment);
    const newAuthors = extractCommentAuthorKeys(newComment);
    if (meta.deletedSigs.length > 0 && newTextKey) {
      meta.deletedSigs = meta.deletedSigs.filter(
        (sig) => !(sig.textKey === newTextKey && (!sig.authorKey || newAuthors.includes(sig.authorKey))),
      );
      saveLocalCommentMetaForVideo(mediaId, meta);
    }
  } catch {}

  let commentListLen = 0;
  try {
    const existing = JSON.parse(localStorage.getItem(`@masti_comments_${mediaId}`) || '[]');
    const deduplicated = filterOutDeletedCommentsForVideo(mediaId, [...existing, newComment]);
    commentListLen = deduplicated.length;
    localStorage.setItem(`@masti_comments_${mediaId}`, JSON.stringify(deduplicated));
    markLocalCommentsAuthoritative(mediaId);
  } catch {}

  // Post directly to MastiBase API via mastiFetch
  try {
    const res = await mastiFetch(mastiEndpoints.social.comment, {
      method: 'POST',
      extraHeaders: {
        'x-user-id': userId,
        'x-user-name': newComment.userName,
      },
      body: JSON.stringify({
        mediaId,
        userId,
        userName: newComment.userName,
        ...(cleanAvatar ? { userAvatar: cleanAvatar } : {}),
        comment,
      }),
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data && data.success !== false) {
      const normalized = normalizeMastiBaseActionResponse(data);
      const nextCommentCount =
        typeof normalized.commentsCount === 'number' && Number.isFinite(normalized.commentsCount)
          ? normalized.commentsCount
          : Math.max(1, commentListLen);
      patchCachedMastiBaseFeedSocial(mediaId, { comments: nextCommentCount });
      return {
        ...normalized,
        commentsCount: nextCommentCount,
      };
    }
  } catch (err) {
    console.warn('[MastiBase API] Comment sync failed:', err);
  }

  patchCachedMastiBaseFeedSocial(mediaId, { comments: commentListLen });
  return { success: true, comment: newComment, commentsCount: commentListLen };
};

export const editMastiBaseComment = async (params: {
  mediaId: string;
  commentId: string;
  userId: string;
  userName?: string;
  comment: string;
  originalText?: string;
}) => {
  const cleanId = String(params.mediaId || '').trim().replace(/^db-/, '');
  const commentId = String(params.commentId || '').trim();
  const nextText = String(params.comment || '').trim();
  const userId = String(params.userId || '').trim();
  const originalText = String(params.originalText || '').trim();
  if (!cleanId || !commentId || !nextText) {
    return { success: false, error: 'Missing required comment fields.' };
  }
  const editedAt = new Date().toISOString();
  const oldTextKey = normCommentText(originalText);
  const authorKeys = extractCommentAuthorKeys({ userId, userName: params.userName });

  try {
    const meta = getLocalCommentMetaForVideo(cleanId);
    meta.edits = meta.edits.filter(
      (e) => e.commentId !== commentId && (!oldTextKey || e.oldTextKey !== oldTextKey || !authorKeys.includes(e.authorKey)),
    );
    meta.edits.push({
      commentId,
      authorKey: authorKeys[0] || '',
      oldTextKey,
      newText: nextText,
      editedAt,
    });
    saveLocalCommentMetaForVideo(cleanId, meta);
  } catch {}

  let updatedList: any[] = [];
  try {
    const existing = JSON.parse(localStorage.getItem(`@masti_comments_${cleanId}`) || '[]');
    if (Array.isArray(existing)) {
      const modified = existing.map((c: any) => {
        const cid = String(c?.id || '').trim();
        const isTarget =
          cid === commentId ||
          (oldTextKey && normCommentText(c?.comment || c?.text) === oldTextKey && authorKeys.some((k) => extractCommentAuthorKeys(c).includes(k)));
        if (!isTarget) return c;
        return {
          ...c,
          comment: nextText,
          text: nextText,
          isEdited: true,
          editedAt,
        };
      });
      updatedList = filterOutDeletedCommentsForVideo(cleanId, modified);
      localStorage.setItem(`@masti_comments_${cleanId}`, JSON.stringify(updatedList));
      markLocalCommentsAuthoritative(cleanId);
    }
  } catch {}

  try {
    await mastiFetch(
      `${mastiEndpoints.social.comments(cleanId)}/${encodeURIComponent(commentId)}`,
      {
        method: 'PATCH',
        extraHeaders: userId ? { 'x-user-id': userId } : {},
        body: JSON.stringify({ comment: nextText, text: nextText, userId }),
      },
    ).catch(() => {});
  } catch {}

  return {
    success: true,
    comments: updatedList,
    commentsCount: updatedList.length,
    editedAt,
  };
};

export const deleteMastiBaseComment = async (params: {
  mediaId: string;
  commentId: string;
  userId?: string;
  commentText?: string;
  authorKeys?: string[];
}) => {
  const cleanId = String(params.mediaId || '').trim().replace(/^db-/, '');
  const commentId = String(params.commentId || '').trim();
  const commentText = String(params.commentText || '').trim();
  const userId = String(params.userId || '').trim();
  const authorKeys = Array.from(
    new Set([
      ...(Array.isArray(params.authorKeys) ? params.authorKeys : []),
      ...extractCommentAuthorKeys({ userId }),
    ].map((k) => String(k || '').trim().replace(/^@+/, '').toLowerCase()).filter(Boolean)),
  );
  if (!cleanId || !commentId) {
    return { success: false, error: 'Missing mediaId or commentId.' };
  }

  try {
    const meta = getLocalCommentMetaForVideo(cleanId);
    if (!meta.deletedIds.includes(commentId)) {
      meta.deletedIds.push(commentId);
    }
    const textKey = normCommentText(commentText);
    if (textKey) {
      const keysToSave = authorKeys.length > 0 ? authorKeys : [''];
      const nowMs = Date.now();
      for (const ak of keysToSave) {
        if (!meta.deletedSigs.some((s) => s.textKey === textKey && s.authorKey === ak)) {
          meta.deletedSigs.push({ authorKey: ak, textKey, deletedAt: nowMs });
        }
      }
    }
    if (meta.pin && meta.pin.commentId === commentId) {
      meta.pin = null;
    }
    saveLocalCommentMetaForVideo(cleanId, meta);
  } catch {}

  let remainingList: any[] = [];
  try {
    const existing = JSON.parse(localStorage.getItem(`@masti_comments_${cleanId}`) || '[]');
    if (Array.isArray(existing)) {
      remainingList = filterOutDeletedCommentsForVideo(cleanId, existing);
      localStorage.setItem(`@masti_comments_${cleanId}`, JSON.stringify(remainingList));
      markLocalCommentsAuthoritative(cleanId);
      patchCachedMastiBaseFeedSocial(cleanId, { comments: remainingList.length });
    }
  } catch {}

  try {
    const extraHeaders = userId ? { 'x-user-id': userId } : {};
    await Promise.allSettled([
      mastiFetch(
        `${mastiEndpoints.social.comments(cleanId)}/${encodeURIComponent(commentId)}`,
        {
          method: 'DELETE',
          omitContentType: true,
          extraHeaders,
        },
      ),
      mastiFetch(mastiEndpoints.social.deleteComment(commentId), {
        method: 'DELETE',
        omitContentType: true,
        extraHeaders,
      }),
    ]);
  } catch {}

  return {
    success: true,
    comments: remainingList,
    commentsCount: remainingList.length,
  };
};

export const pinMastiBaseComment = async (params: {
  mediaId: string;
  commentId: string;
  ownerId: string;
  pinned: boolean;
  commentText?: string;
  authorKeys?: string[];
}) => {
  const cleanId = String(params.mediaId || '').trim().replace(/^db-/, '');
  const commentId = String(params.commentId || '').trim();
  const pinned = Boolean(params.pinned);
  const ownerId = String(params.ownerId || '').trim();
  const commentText = String(params.commentText || '').trim();
  const authorKeys = Array.from(
    new Set((params.authorKeys || []).map((k) => String(k || '').trim().replace(/^@+/, '').toLowerCase()).filter(Boolean)),
  );
  if (!cleanId || !commentId) {
    return { success: false, error: 'Missing mediaId or commentId.' };
  }

  const pinnedAt = Date.now();
  try {
    const meta = getLocalCommentMetaForVideo(cleanId);
    meta.pin = pinned
      ? {
          commentId,
          authorKey: authorKeys[0] || '',
          textKey: normCommentText(commentText),
          pinnedAt,
          pinnedBy: ownerId,
        }
      : null;
    saveLocalCommentMetaForVideo(cleanId, meta);
  } catch {}

  let updatedList: any[] = [];
  try {
    const existing = JSON.parse(localStorage.getItem(`@masti_comments_${cleanId}`) || '[]');
    if (Array.isArray(existing)) {
      updatedList = filterOutDeletedCommentsForVideo(cleanId, existing);
      localStorage.setItem(`@masti_comments_${cleanId}`, JSON.stringify(updatedList));
      markLocalCommentsAuthoritative(cleanId);
    }
  } catch {}

  return {
    success: true,
    isPinned: pinned,
    comments: updatedList,
    commentsCount: updatedList.length,
  };
};

export const likeMastiBaseVideo = async (videoIdOrPayload: any, likeArg?: boolean, user?: any) => {
  const isObj = typeof videoIdOrPayload === 'object' && videoIdOrPayload !== null;
  const rawMediaId = String(isObj ? (videoIdOrPayload.mediaId || videoIdOrPayload.videoId || videoIdOrPayload.id) : videoIdOrPayload).trim();
  const mediaId = rawMediaId.replace(/^db-/, '');
  const rawUserId = String(isObj ? (videoIdOrPayload.userId || videoIdOrPayload.email || '') : (user?.email || user?.userId || user?.accountId || '')).trim();
  const userId = rawUserId.includes('@') ? rawUserId.toLowerCase() : rawUserId;
  const rawName = String(isObj ? (videoIdOrPayload.userName || videoIdOrPayload.name || '') : (user?.name || user?.username || '')).trim();
  const userName = rawName || (userId.includes('@') ? userId.split('@')[0] : userId);
  const userAvatar = isObj ? (videoIdOrPayload.userAvatar || videoIdOrPayload.avatarUrl || '') : (user?.profileImage || '');
  const isLike = isObj ? (typeof videoIdOrPayload.like === 'boolean' ? videoIdOrPayload.like : true) : (typeof likeArg === 'boolean' ? likeArg : true);

  if (!userId || !mediaId) {
    return { success: false, mediaId, videoId: mediaId, isLiked: isLike, fromFallback: true };
  }

  const updateLocalLikeCache = (likedVal: boolean) => {
    const cache = getUserSocialCache(userId);
    cache.liked = cache.liked || {};
    cache.liked[mediaId] = likedVal;
    cache.liked[`db-${mediaId}`] = likedVal;
    if (rawMediaId) cache.liked[rawMediaId] = likedVal;
    saveUserSocialCache(userId, cache);
  };
  updateLocalLikeCache(isLike);

  try {
    const res = await mastiFetch(mastiEndpoints.social.like, {
      method: 'POST',
      extraHeaders: {
        'x-user-id': userId,
        'x-user-name': userName,
      },
      body: JSON.stringify({
        mediaId,
        userId,
        userName,
        ...(userAvatar ? { userAvatar } : {}),
        like: isLike,
      }),
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data && data.success !== false) {
      const normalized = normalizeMastiBaseActionResponse(data);
      const confirmedLiked =
        typeof normalized.isLiked === 'boolean' ? normalized.isLiked : isLike;
      updateLocalLikeCache(confirmedLiked);
      if (typeof normalized.likesCount === 'number' && Number.isFinite(normalized.likesCount)) {
        patchCachedMastiBaseFeedSocial(mediaId, { likes: normalized.likesCount });
      }
      return {
        ...normalized,
        mediaId,
        videoId: mediaId,
        isLiked: confirmedLiked,
        fromFallback: false,
      };
    }
  } catch (err) {
    console.warn('[MastiBase API] Like sync failed:', err);
  }
  return { success: true, mediaId, videoId: mediaId, isLiked: isLike, fromFallback: true };
};

export const bookmarkMastiBaseVideo = async (videoIdOrPayload: any, bookmarkArg?: boolean, user?: any) => {
  const isObj = typeof videoIdOrPayload === 'object' && videoIdOrPayload !== null;
  const rawMediaId = String(isObj ? (videoIdOrPayload.mediaId || videoIdOrPayload.videoId || videoIdOrPayload.id) : videoIdOrPayload).trim();
  const mediaId = rawMediaId.replace(/^db-/, '');
  const rawUserId = String(isObj ? (videoIdOrPayload.userId || videoIdOrPayload.email || '') : (user?.email || user?.userId || user?.accountId || '')).trim();
  const userId = rawUserId.includes('@') ? rawUserId.toLowerCase() : rawUserId;
  const userName = isObj ? (videoIdOrPayload.userName || videoIdOrPayload.name) : (user?.name || user?.username);
  const userAvatar = isObj ? (videoIdOrPayload.userAvatar || videoIdOrPayload.avatarUrl || '') : (user?.profileImage || '');
  const isBookmark = isObj ? (typeof videoIdOrPayload.bookmark === 'boolean' ? videoIdOrPayload.bookmark : true) : (typeof bookmarkArg === 'boolean' ? bookmarkArg : true);

  if (!userId || !mediaId) {
    return { success: false, mediaId, videoId: mediaId, isBookmarked: isBookmark, fromFallback: true };
  }

  const updateLocalBookmarkCache = (savedVal: boolean) => {
    const cache = getUserSocialCache(userId);
    cache.saved = cache.saved || {};
    cache.saved[mediaId] = savedVal;
    cache.saved[`db-${mediaId}`] = savedVal;
    if (rawMediaId) cache.saved[rawMediaId] = savedVal;
    saveUserSocialCache(userId, cache);
  };
  updateLocalBookmarkCache(isBookmark);

  try {
    const res = await mastiFetch(mastiEndpoints.social.bookmark, {
      method: 'POST',
      extraHeaders: {
        'x-user-id': userId,
        ...(userName ? { 'x-user-name': String(userName) } : {}),
      },
      body: JSON.stringify({
        mediaId,
        userId,
        ...(userName ? { userName } : {}),
        ...(userAvatar ? { userAvatar } : {}),
        isBookmark,
      }),
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data && data.success !== false) {
      const normalized = normalizeMastiBaseActionResponse(data);
      const confirmedBookmarked =
        typeof normalized.isBookmarked === 'boolean' ? normalized.isBookmarked : isBookmark;
      updateLocalBookmarkCache(confirmedBookmarked);
      const finalCount =
        typeof normalized.savesCount === 'number' && Number.isFinite(normalized.savesCount)
          ? normalized.savesCount
          : undefined;
      if (typeof finalCount === 'number') {
        patchCachedMastiBaseFeedSocial(mediaId, { saves: finalCount });
      }
      return {
        ...normalized,
        ...(typeof finalCount === 'number' ? { savesCount: finalCount } : {}),
        mediaId,
        videoId: mediaId,
        isBookmarked: confirmedBookmarked,
        fromFallback: false,
      };
    }
  } catch (err) {
    console.warn('[MastiBase API] Bookmark sync failed:', err);
  }
  return { success: true, mediaId, videoId: mediaId, isBookmarked: isBookmark, fromFallback: true };
};

export const shareMastiBaseVideo = async (videoIdOrPayload: any, platformArg = 'direct', user?: any) => {
  const isObj = typeof videoIdOrPayload === 'object' && videoIdOrPayload !== null;
  const rawMediaId = String(isObj ? (videoIdOrPayload.mediaId || videoIdOrPayload.videoId || videoIdOrPayload.id) : videoIdOrPayload).trim();
  const mediaId = rawMediaId.replace(/^db-/, '');
  const rawUserId = String(isObj ? (videoIdOrPayload.userId || videoIdOrPayload.email || '') : (user?.email || user?.userId || user?.accountId || '')).trim();
  const userId = rawUserId.includes('@') ? rawUserId.toLowerCase() : rawUserId;
  const userName = isObj ? (videoIdOrPayload.userName || videoIdOrPayload.name || '') : (user?.name || user?.username || '');
  const userAvatar = isObj ? (videoIdOrPayload.userAvatar || videoIdOrPayload.avatarUrl || '') : (user?.profileImage || '');
  const platform = isObj ? (videoIdOrPayload.platform || 'direct') : platformArg;

  if (!userId || !mediaId) {
    return { success: false, mediaId, videoId: mediaId, fromFallback: true };
  }

  if (userId) {
    const cache = getUserSocialCache(userId);
    cache.shares = cache.shares || {};
    cache.shares[mediaId] = (cache.shares[mediaId] || 0) + 1;
    saveUserSocialCache(userId, cache);
  }

  try {
    const res = await mastiFetch(mastiEndpoints.social.share, {
      method: 'POST',
      extraHeaders: {
        'x-user-id': userId,
        ...(userName ? { 'x-user-name': String(userName) } : {}),
      },
      body: JSON.stringify({
        mediaId,
        userId,
        ...(userName ? { userName } : {}),
        ...(userAvatar ? { userAvatar } : {}),
        platform,
      }),
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data && data.success !== false) {
      const normalized = normalizeMastiBaseActionResponse(data);
      const upstreamCount =
        typeof normalized.sharesCount === 'number' && Number.isFinite(normalized.sharesCount)
          ? normalized.sharesCount
          : undefined;
      const finalSharesCount = upstreamCount !== undefined ? upstreamCount : 1;
      patchCachedMastiBaseFeedSocial(mediaId, { shares: finalSharesCount });
      return {
        ...normalized,
        sharesCount: finalSharesCount,
        totalShares: finalSharesCount,
        success: true,
        mediaId,
        videoId: mediaId,
        fromFallback: false,
      };
    }
  } catch (err) {
    console.warn('[MastiBase API] Share sync failed:', err);
  }
  return { success: true, mediaId, videoId: mediaId, fromFallback: true };
};

export const recordMastiBaseVideoView = async (
  videoIdOrPayload:
    | string
    | {
        mediaId?: string;
        videoId?: string;
        id?: string;
        viewerId?: string;
        userId?: string;
        viewerName?: string;
        userName?: string;
        durationSec?: number;
      },
  viewerIdArg?: string,
  viewerNameArg?: string,
  durationSecArg?: number,
) => {
  const isObj = typeof videoIdOrPayload === 'object' && videoIdOrPayload !== null;
  const rawMediaId = String(
    isObj ? (videoIdOrPayload.mediaId || videoIdOrPayload.videoId || videoIdOrPayload.id || '') : videoIdOrPayload,
  ).trim();
  const mediaId = rawMediaId.replace(/^db-/, '');
  if (!mediaId) {
    return { success: false, mediaId: '', videoId: '', fromFallback: true };
  }
  const activeHeaders = getActiveMastiUserHeaders();
  const rawViewerId = String(
    (isObj ? (videoIdOrPayload.viewerId || videoIdOrPayload.userId) : viewerIdArg) ||
      activeHeaders['x-user-id'] ||
      '',
  ).trim();
  const viewerId = rawViewerId.includes('@') ? rawViewerId.toLowerCase() : rawViewerId;
  const viewerName = String(
    (isObj ? (videoIdOrPayload.viewerName || videoIdOrPayload.userName) : viewerNameArg) ||
      activeHeaders['x-user-name'] ||
      '',
  ).trim();
  const rawDuration = isObj ? videoIdOrPayload.durationSec : durationSecArg;
  const durationSec =
    typeof rawDuration === 'number' && Number.isFinite(rawDuration) && rawDuration >= 0
      ? Math.round(rawDuration * 100) / 100
      : undefined;

  try {
    const res = await mastiFetch(mastiEndpoints.social.view, {
      method: 'POST',
      extraHeaders: {
        ...(viewerId ? { 'x-user-id': viewerId } : {}),
        ...(viewerName ? { 'x-user-name': viewerName } : {}),
      },
      body: JSON.stringify({
        mediaId,
        viewerId: viewerId || 'guest',
        ...(viewerName ? { viewerName, userName: viewerName } : {}),
        ...(durationSec !== undefined ? { durationSec } : {}),
      }),
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data && data.success !== false) {
      const normalized = normalizeMastiBaseActionResponse(data);
      const viewsCount =
        typeof normalized.viewsCount === 'number' && Number.isFinite(normalized.viewsCount)
          ? normalized.viewsCount
          : undefined;
      return {
        ...normalized,
        ...(typeof viewsCount === 'number' ? { viewsCount, views: viewsCount } : {}),
        success: true,
        mediaId,
        videoId: mediaId,
        fromFallback: false,
      };
    }
  } catch (err) {
    console.warn('[MastiBase API] View sync failed:', err);
  }
  return { success: false, mediaId, videoId: mediaId, fromFallback: true };
};

export const startMastiBaseViewSession = async (mediaIdInput: string): Promise<string> => {
  const mediaId = String(mediaIdInput || '').trim().replace(/^db-/, '');
  if (!mediaId) return '';
  try {
    const res = await mastiFetch(mastiEndpoints.social.viewStart, {
      method: 'POST',
      body: JSON.stringify({ mediaId }),
    });
    if (!res.ok) return '';
    const data = await res.json().catch(() => null);
    return String(
      data?.watchSessionId ||
        data?.data?.watchSessionId ||
        data?.sessionId ||
        data?.data?.sessionId ||
        data?.id ||
        '',
    ).trim();
  } catch {
    return '';
  }
};

export const completeMastiBaseViewSession = async (
  mediaIdInput: string,
  watchSessionIdInput: string,
) => {
  const mediaId = String(mediaIdInput || '').trim().replace(/^db-/, '');
  const watchSessionId = String(watchSessionIdInput || '').trim();
  if (!mediaId || !watchSessionId) return { success: false };
  try {
    const res = await mastiFetch(mastiEndpoints.social.viewComplete, {
      method: 'POST',
      body: JSON.stringify({ mediaId, watchSessionId }),
      keepalive: true,
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data) {
      return { success: data.success !== false, ...data };
    }
  } catch {}
  return { success: false };
};

export const recordMastiBaseWatchTelemetry = async (payload: {
  mediaId?: string;
  videoId?: string;
  id?: string;
  viewerId?: string;
  userId?: string;
  watchTimeSec: number;
  durationSec?: number;
  completionRate?: number;
  replayed?: boolean;
  skipped?: boolean;
}) => {
  const rawMediaId = String(payload?.mediaId || payload?.videoId || payload?.id || '').trim();
  const mediaId = rawMediaId.replace(/^db-/, '');
  if (!mediaId) {
    return { success: false, mediaId: '', videoId: '' };
  }
  const activeHeaders = getActiveMastiUserHeaders();
  const rawViewerId = String(payload.viewerId || payload.userId || activeHeaders['x-user-id'] || '').trim();
  const viewerId = rawViewerId.includes('@') ? rawViewerId.toLowerCase() : rawViewerId;
  const watchTimeSec = Math.max(0, Math.round((Number(payload.watchTimeSec) || 0) * 100) / 100);
  const durationSec =
    typeof payload.durationSec === 'number' && Number.isFinite(payload.durationSec) && payload.durationSec > 0
      ? Math.round(payload.durationSec * 100) / 100
      : 0;
  const completionRate =
    typeof payload.completionRate === 'number' && Number.isFinite(payload.completionRate)
      ? Math.max(0, Math.round(payload.completionRate * 1000) / 1000)
      : durationSec > 0
        ? Math.max(0, Math.round((watchTimeSec / durationSec) * 1000) / 1000)
        : 0;
  const replayed = Boolean(payload.replayed);
  const skipped = typeof payload.skipped === 'boolean' ? payload.skipped : watchTimeSec < 2 && !replayed;

  try {
    const res = await mastiFetch(mastiEndpoints.social.watch, {
      method: 'POST',
      extraHeaders: viewerId ? { 'x-user-id': viewerId } : {},
      body: JSON.stringify({
        mediaId,
        viewerId: viewerId || 'guest',
        watchTimeSec,
        durationSec,
        completionRate,
        replayed,
        skipped,
      }),
      keepalive: true,
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data && data.success !== false) {
      return { success: true, mediaId, videoId: mediaId, ...data };
    }
  } catch (err) {
    console.warn('[MastiBase API] Watch telemetry sync failed:', err);
  }
  return { success: false, mediaId, videoId: mediaId };
};

export const deleteMastiBaseVideo = async (
  videoId: string,
  options?: { userId?: string | null; userEmail?: string | null; videoUrl?: string | null },
) => {
  const rawId = String(videoId || '').trim();
  const cleanId = rawId.replace(/^db-/, '');
  saveLocalDeletedVideoIds([rawId, cleanId, cleanId ? `db-${cleanId}` : '', options?.videoUrl]);

  let clientMastiBaseDeleted = false;
  if (cleanId) {
    const queryParts: string[] = [];
    if (options?.userId) queryParts.push(`userId=${encodeURIComponent(options.userId)}`);
    if (options?.userEmail) queryParts.push(`userEmail=${encodeURIComponent(options.userEmail)}`);
    const qs = queryParts.length > 0 ? `?${queryParts.join('&')}` : '';
    const body = JSON.stringify({
      id: cleanId,
      mediaId: cleanId,
      videoId: cleanId,
      ...(options?.userId ? { userId: options.userId } : {}),
      ...(options?.userEmail ? { userEmail: options.userEmail } : {}),
    });
    const directEndpoints = [
      `${mastiEndpoints.media.detail(cleanId)}${qs}`,
      `/api/videos/${encodeURIComponent(cleanId)}${qs}`,
      `/api/v1/videos/${encodeURIComponent(cleanId)}${qs}`,
    ];
    try {
      const results = await Promise.all(
        directEndpoints.map(async (ep) => {
          try {
            const res = await mastiFetch(ep, {
              method: 'DELETE',
              body,
            });
            return res.ok;
          } catch {
            return false;
          }
        }),
      );
      clientMastiBaseDeleted = results.some(Boolean);
    } catch {}
  }

  return {
    success: clientMastiBaseDeleted,
    videoId: cleanId || rawId,
    mastiBaseDeleted: clientMastiBaseDeleted,
  };
};

export const getMastiBaseBookmarks = async (emailOrId: string): Promise<any[] | null> => {
  const clean = String(emailOrId || '').trim();
  if (!clean) return null;
  try {
    const res = await fetch(`${API_BASE}/api/v1/social/bookmarks/${encodeURIComponent(clean)}?_t=${Date.now()}`, {
      cache: 'no-store',
      headers: apiHeaders({ 'x-user-id': clean }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data && data.success !== false && Array.isArray(data.bookmarks)) {
      return data.bookmarks;
    }
  } catch (err) {
    console.warn('[MastiBase API] Could not fetch bookmarks:', err);
  }
  return null;
};

const ADMOB_CONFIG_STORAGE_KEY = '@masti_admob_config_v1';
const MASTIBASE_DEFAULT_ADMOB_APP_ID = 'ca-app-pub-2157984710551814~4141673875';
const MASTIBASE_DEFAULT_BANNER_UNIT_ID = 'ca-app-pub-2157984710551814/9226479590';
const MASTIBASE_DEFAULT_INTERSTITIAL_UNIT_ID = 'ca-app-pub-2157984710551814/5965891433';
const MASTIBASE_DEFAULT_REWARDED_UNIT_ID = 'ca-app-pub-2157984710551814/9602204914';
const MASTIBASE_DEFAULT_NATIVE_UNIT_ID = 'ca-app-pub-2157984710551814/8253464229';
const GOOGLE_TEST_ADMOB_APP_ID = 'ca-app-pub-3940256099942544~3347511713';
const GOOGLE_TEST_BANNER_UNIT_ID = 'ca-app-pub-3940256099942544/6300978111';
const GOOGLE_TEST_INTERSTITIAL_UNIT_ID = 'ca-app-pub-3940256099942544/1033173712';
const GOOGLE_TEST_REWARDED_UNIT_ID = 'ca-app-pub-3940256099942544/5224354917';
const GOOGLE_TEST_NATIVE_UNIT_ID = 'ca-app-pub-3940256099942544/2247696110';
const GOOGLE_TEST_APP_OPEN_UNIT_ID = 'ca-app-pub-3940256099942544/9257395921';

export const isGoogleTestAdUnitId = (value?: string | null): boolean =>
  /^ca-app-pub-3940256099942544(\/|$|~)/.test(String(value || '').trim());

const normalizeCustomAdUnits = (rawUnits: any): MastiBaseCustomAdUnit[] => {
  if (Array.isArray(rawUnits)) {
    return rawUnits
      .filter((u) => u && typeof u === 'object' && String(u.adUnitId || u.unitId || u.id || '').trim())
      .map((u) => ({
        id: u.id ? String(u.id).trim() : undefined,
        name: u.name ? String(u.name).trim() : undefined,
        adUnitId: String(u.adUnitId || u.unitId || u.id || '').trim(),
        type: u.type ? String(u.type).trim().toLowerCase() : undefined,
        placement: u.placement ? String(u.placement).trim().toLowerCase() : undefined,
        isEnabled: u.isEnabled !== false,
      }));
  }
  if (rawUnits && typeof rawUnits === 'object') {
    return Object.entries(rawUnits)
      .map(([key, val]) => {
        if (typeof val === 'string' && val.trim()) {
          return { name: key, placement: key, adUnitId: val.trim(), isEnabled: true };
        }
        if (val && typeof val === 'object' && String((val as any).adUnitId || (val as any).unitId || '').trim()) {
          const obj = val as any;
          return {
            id: obj.id ? String(obj.id).trim() : key,
            name: obj.name ? String(obj.name).trim() : key,
            adUnitId: String(obj.adUnitId || obj.unitId || '').trim(),
            type: obj.type ? String(obj.type).trim().toLowerCase() : undefined,
            placement: obj.placement ? String(obj.placement).trim().toLowerCase() : key,
            isEnabled: obj.isEnabled !== false,
          };
        }
        return null;
      })
      .filter(Boolean) as MastiBaseCustomAdUnit[];
  }
  return [];
};

const normalizeMastiBaseAdsConfig = (raw: any): MastiBaseAdsConfig => {
  const payload = raw?.data && typeof raw.data === 'object' ? raw.data : raw || {};
  const globalAdsEnabled = Boolean(
    payload.isAdMobEnabled ?? payload.globalAdsEnabled ?? payload.enabled ?? true,
  );
  const rawTestFlag = Boolean(
    payload.rawTestMode ?? payload.testMode ?? payload.testAdsEnabled ?? false,
  );
  const parsedFreq = Number(
    payload.reelsAdFrequency ?? payload.adFrequency ?? payload.interstitialFrequency ?? 4,
  );
  const adFrequency = Number.isFinite(parsedFreq) && parsedFreq >= 1 ? Math.floor(parsedFreq) : 4;
  const parsedBannerFreq = Number(payload.bannerFrequency ?? adFrequency);
  const bannerFrequency =
    Number.isFinite(parsedBannerFreq) && parsedBannerFreq >= 1
      ? Math.floor(parsedBannerFreq)
      : adFrequency;

  const cleanUnit = (value: any, testFallback: string) => {
    const str = typeof value === 'string' ? value.trim() : '';
    if (str) return str;
    return rawTestFlag ? testFallback : '';
  };

  const appId = cleanUnit(payload.appId, GOOGLE_TEST_ADMOB_APP_ID);
  const bannerAdUnitId = cleanUnit(payload.bannerAdUnitId, GOOGLE_TEST_BANNER_UNIT_ID);
  const interstitialAdUnitId = cleanUnit(payload.interstitialAdUnitId, GOOGLE_TEST_INTERSTITIAL_UNIT_ID);
  const rewardedAdUnitId = cleanUnit(payload.rewardedAdUnitId, GOOGLE_TEST_REWARDED_UNIT_ID);
  const nativeAdUnitId = cleanUnit(payload.nativeAdUnitId, GOOGLE_TEST_NATIVE_UNIT_ID);
  const appOpenAdUnitId = cleanUnit(payload.appOpenAdUnitId, GOOGLE_TEST_APP_OPEN_UNIT_ID);
  const customAdUnits = normalizeCustomAdUnits(payload.customAdUnits);

  // Whenever MastiBase provides real publisher AdMob unit IDs (not Google's 3940256099942544 sample IDs),
  // request the real live units first; rawTestMode preserves whether MastiBase permits test fallback on No Fill.
  const hasRealLiveUnits = [
    nativeAdUnitId,
    interstitialAdUnitId,
    bannerAdUnitId,
    rewardedAdUnitId,
    appOpenAdUnitId,
  ].some((id) => Boolean(id) && !isGoogleTestAdUnitId(id));
  const testAdsEnabled = hasRealLiveUnits ? false : rawTestFlag;

  const isMonetizationEnabled =
    payload.isMonetizationEnabled !== undefined
      ? Boolean(payload.isMonetizationEnabled)
      : payload.isEnabled !== undefined
        ? Boolean(payload.isEnabled)
        : true;

  const rawTheme = payload.theme && typeof payload.theme === 'object' ? payload.theme : undefined;
  const theme: MastiBaseRemoteTheme | undefined = rawTheme
    ? {
        iconStyle: typeof rawTheme.iconStyle === 'string' ? rawTheme.iconStyle : undefined,
        fontFamily: typeof rawTheme.fontFamily === 'string' ? rawTheme.fontFamily : undefined,
        isDarkMode: typeof rawTheme.isDarkMode === 'boolean' ? rawTheme.isDarkMode : undefined,
        layoutType: typeof rawTheme.layoutType === 'string' ? rawTheme.layoutType : undefined,
        borderRadius: Number.isFinite(Number(rawTheme.borderRadius))
          ? Number(rawTheme.borderRadius)
          : undefined,
        cameraEngine: typeof rawTheme.cameraEngine === 'string' ? rawTheme.cameraEngine : undefined,
        primaryColor: typeof rawTheme.primaryColor === 'string' ? rawTheme.primaryColor : undefined,
        secondaryColor:
          typeof rawTheme.secondaryColor === 'string' ? rawTheme.secondaryColor : undefined,
      }
    : undefined;

  return {
    enabled: globalAdsEnabled,
    isEnabled: isMonetizationEnabled,
    isAdMobEnabled: globalAdsEnabled,
    globalAdsEnabled,
    testAdsEnabled,
    testMode: rawTestFlag,
    rawTestMode: rawTestFlag,
    appId,
    bannerAdUnitId,
    interstitialAdUnitId,
    rewardedAdUnitId,
    nativeAdUnitId,
    appOpenAdUnitId,
    customAdUnits,
    adFrequency,
    reelsAdFrequency: adFrequency,
    bannerFrequency,
    interstitialFrequency: adFrequency,
    isUploadAllowed: payload.isUploadAllowed !== false,
    isMaintenanceMode: Boolean(payload.isMaintenanceMode),
    isVerificationEnabled: payload.isVerificationEnabled !== false,
    isMonetizationEnabled,
    isVirtualGiftingEnabled: Boolean(payload.isVirtualGiftingEnabled),
    isSubscriptionsEnabled: Boolean(payload.isSubscriptionsEnabled),
    isBadgesEnabled: Boolean(payload.isBadgesEnabled),
    minWithdrawalAmount: Number.isFinite(Number(payload.minWithdrawalAmount))
      ? Number(payload.minWithdrawalAmount)
      : undefined,
    earningRatePer1000Views: Number.isFinite(Number(payload.earningRatePer1000Views))
      ? Number(payload.earningRatePer1000Views)
      : undefined,
    announcementText:
      typeof payload.announcementText === 'string' ? payload.announcementText.trim() : '',
    theme,
    updatedAt: typeof payload.updatedAt === 'string' ? payload.updatedAt : undefined,
  };
};

export const getMastiBaseAdsConfig = async (): Promise<MastiBaseAdsConfig> => {
  try {
    const [admobResult, monCfgResult] = await Promise.allSettled([
      fetch(`${API_BASE}/api/v1/admob`, {
        headers: apiHeaders(),
        cache: 'no-store',
      }),
      fetch(`${API_BASE}/api/v1/social/monetization/config`, {
        headers: apiHeaders(),
        cache: 'no-store',
      }),
    ]);

    let admobPayload: Record<string, any> | null = null;
    if (admobResult.status === 'fulfilled' && admobResult.value.ok) {
      const rawAd = await admobResult.value.json().catch(() => null);
      if (rawAd) {
        admobPayload = rawAd?.data && typeof rawAd.data === 'object' ? rawAd.data : rawAd;
      }
    }

    let monCfgPayload: Record<string, any> | null = null;
    if (monCfgResult.status === 'fulfilled' && monCfgResult.value.ok) {
      const rawMon = await monCfgResult.value.json().catch(() => null);
      if (rawMon) {
        monCfgPayload = rawMon?.data && typeof rawMon.data === 'object' ? rawMon.data : rawMon;
      }
    }

    if (admobPayload || monCfgPayload) {
      const merged = {
        ...(monCfgPayload || {}),
        ...(admobPayload || {}),
        ...(monCfgPayload?.isEnabled !== undefined || monCfgPayload?.isMonetizationEnabled !== undefined
          ? {
              isEnabled: Boolean(
                monCfgPayload.isEnabled ?? monCfgPayload.isMonetizationEnabled ?? admobPayload?.isMonetizationEnabled ?? true,
              ),
              isMonetizationEnabled: Boolean(
                monCfgPayload.isEnabled ?? monCfgPayload.isMonetizationEnabled ?? admobPayload?.isMonetizationEnabled ?? true,
              ),
            }
          : {}),
      };
      const normalized = normalizeMastiBaseAdsConfig(merged);
      try {
        localStorage.setItem(ADMOB_CONFIG_STORAGE_KEY, JSON.stringify(normalized));
      } catch {}
      return normalized;
    }
  } catch (err) {
    console.warn('[MastiBase API] Could not fetch AdMob/monetization config:', err);
  }

  try {
    const cachedRaw = localStorage.getItem(ADMOB_CONFIG_STORAGE_KEY);
    if (cachedRaw) {
      const cached = JSON.parse(cachedRaw);
      if (cached && typeof cached === 'object') {
        return normalizeMastiBaseAdsConfig(cached);
      }
    }
  } catch {}

  return normalizeMastiBaseAdsConfig({
    isEnabled: true,
    isAdMobEnabled: true,
    isVerificationEnabled: true,
    isMonetizationEnabled: true,
    testMode: false,
    adFrequency: 4,
    reelsAdFrequency: 4,
    appId: MASTIBASE_DEFAULT_ADMOB_APP_ID,
    bannerAdUnitId: MASTIBASE_DEFAULT_BANNER_UNIT_ID,
    interstitialAdUnitId: MASTIBASE_DEFAULT_INTERSTITIAL_UNIT_ID,
    rewardedAdUnitId: MASTIBASE_DEFAULT_REWARDED_UNIT_ID,
    nativeAdUnitId: MASTIBASE_DEFAULT_NATIVE_UNIT_ID,
  });
};

export const getMastiBaseMonetization = async (emailOrCandidates: string | string[]) => {
  const candidates = Array.from(
    new Set(
      (Array.isArray(emailOrCandidates) ? emailOrCandidates : [emailOrCandidates])
        .map((value) => String(value ?? '').trim())
        .filter((value) => Boolean(value) && !/^(newuser|user|usr_anonymous|anonymous)$/i.test(value.replace(/^@+/, ''))),
    ),
  );

  for (const identifier of candidates) {
    try {
      const res = await fetch(`${API_BASE}/api/v1/social/monetization/${encodeURIComponent(identifier)}`, {
        headers: apiHeaders({ 'x-user-id': identifier }),
        cache: 'no-store',
      });
      if (!res.ok) continue;
      const raw = await res.json().catch(() => null);
      if (!raw || raw.success === false) continue;

      const nested = raw.data && typeof raw.data === 'object' && !Array.isArray(raw.data) ? raw.data : {};
      const monObj = raw.monetization && typeof raw.monetization === 'object' ? raw.monetization : {};
      const merged = { ...monObj, ...nested, ...raw };
      const pickLiveNumber = (...candidates: unknown[]) => {
        for (const val of candidates) {
          const n = Number(val);
          if (Number.isFinite(n) && n > 0) return n;
        }
        return 0;
      };
      const parsedEnabled = parseMastiBaseMonetizationFlag(merged);
      const isEnabled = parsedEnabled === true;
      const rawWalletBalance = pickLiveNumber(
        raw.availableBalance,
        raw.available,
        raw.walletBalance,
        raw.balance,
        nested.availableBalance,
        nested.available,
        nested.walletBalance,
        nested.balance,
        monObj.availableBalance,
        monObj.available,
        monObj.walletBalance,
        monObj.balance,
      );
      const rawTotalEarnings = pickLiveNumber(
        raw.totalEarnings,
        raw.totalEarned,
        raw.lifetimeEarnings,
        raw.total,
        raw.estimatedEarningsInr,
        nested.totalEarnings,
        nested.totalEarned,
        nested.lifetimeEarnings,
        nested.total,
        nested.estimatedEarningsInr,
        monObj.totalEarnings,
        monObj.totalEarned,
        monObj.lifetimeEarnings,
        monObj.total,
        monObj.estimatedEarningsInr,
      );
      const rawPendingBalance = pickLiveNumber(
        raw.pendingBalance,
        raw.pending,
        nested.pendingBalance,
        nested.pending,
        monObj.pendingBalance,
        monObj.pending,
      );
      const rawTotalViews = pickLiveNumber(
        raw.totalViews,
        nested.totalViews,
        monObj.totalViews,
      );
      const rawMonetizedViews = pickLiveNumber(
        raw.monetizedViews,
        raw.eligibleViews,
        nested.monetizedViews,
        nested.eligibleViews,
        monObj.monetizedViews,
        monObj.eligibleViews,
      );
      const extractObjectBonusAmount = (val: unknown): number => {
        if (!val || typeof val !== 'object' || Array.isArray(val)) return 0;
        const obj = val as Record<string, unknown>;
        return pickLiveNumber(
          obj.amount,
          obj.total,
          obj.balance,
          obj.value,
          obj.bonusAmount,
          obj.extraBonus,
          obj.adminBonus,
        );
      };
      const rawBonusArraySources = [
        raw.bonusHistory,
        raw.bonuses,
        raw.bonusRecords,
        raw.adminBonuses,
        raw.bonusTransactions,
        raw.extraBonuses,
        nested.bonusHistory,
        nested.bonuses,
        nested.bonusRecords,
        nested.adminBonuses,
        nested.bonusTransactions,
        nested.extraBonuses,
        monObj.bonusHistory,
        monObj.bonuses,
        monObj.bonusRecords,
        monObj.adminBonuses,
        monObj.bonusTransactions,
        monObj.extraBonuses,
        (raw.bonus && typeof raw.bonus === 'object' ? (raw.bonus as any).history ?? (raw.bonus as any).records ?? (raw.bonus as any).items : null),
        (nested.bonus && typeof nested.bonus === 'object' ? (nested.bonus as any).history ?? (nested.bonus as any).records ?? (nested.bonus as any).items : null),
        (monObj.bonus && typeof monObj.bonus === 'object' ? (monObj.bonus as any).history ?? (monObj.bonus as any).records ?? (monObj.bonus as any).items : null),
      ];
      const rawBonusHistory: any[] = [];
      for (const src of rawBonusArraySources) {
        if (Array.isArray(src)) {
          rawBonusHistory.push(...src);
        }
      }
      const bonusHistorySum = rawBonusHistory.reduce((acc, item) => {
        const amt = Number(
          item?.amount ?? item?.bonusAmount ?? item?.extraBonus ?? item?.value ?? item?.credit ?? 0,
        );
        return Number.isFinite(amt) && amt > 0 ? acc + amt : acc;
      }, 0);
      const rawExtraBonusScalar = pickLiveNumber(
        raw.extraBonus,
        raw.adminBonus,
        raw.bonusAmount,
        raw.bonusBalance,
        raw.bonusEarnings,
        raw.manualBonus,
        raw.bonus,
        extractObjectBonusAmount(raw.bonus),
        extractObjectBonusAmount(raw.extraBonus),
        extractObjectBonusAmount(raw.adminBonus),
        nested.extraBonus,
        nested.adminBonus,
        nested.bonusAmount,
        nested.bonusBalance,
        nested.bonusEarnings,
        nested.manualBonus,
        nested.bonus,
        extractObjectBonusAmount(nested.bonus),
        extractObjectBonusAmount(nested.extraBonus),
        extractObjectBonusAmount(nested.adminBonus),
        monObj.extraBonus,
        monObj.adminBonus,
        monObj.bonusAmount,
        monObj.bonusBalance,
        monObj.bonusEarnings,
        monObj.manualBonus,
        monObj.bonus,
        extractObjectBonusAmount(monObj.bonus),
        extractObjectBonusAmount(monObj.extraBonus),
        extractObjectBonusAmount(monObj.adminBonus),
      );
      const rawExtraBonus = Math.max(rawExtraBonusScalar, bonusHistorySum);
      const bonusNote = String(
        raw.bonusNote ??
          raw.bonusReason ??
          raw.bonusMessage ??
          nested.bonusNote ??
          nested.bonusReason ??
          nested.bonusMessage ??
          monObj.bonusNote ??
          monObj.bonusReason ??
          (raw.bonus && typeof raw.bonus === 'object' ? (raw.bonus as any).note ?? (raw.bonus as any).reason : '') ??
          '',
      ).trim();
      const lastBonusAt =
        raw.lastBonusAt ??
        raw.bonusAwardedAt ??
        nested.lastBonusAt ??
        nested.bonusAwardedAt ??
        monObj.lastBonusAt ??
        monObj.bonusAwardedAt ??
        (raw.bonus && typeof raw.bonus === 'object' ? (raw.bonus as any).updatedAt ?? (raw.bonus as any).awardedAt : undefined);
      const hasWalletOverride = Boolean(
        raw.hasWalletOverride ?? nested.hasWalletOverride ?? monObj.hasWalletOverride,
      );
      const hasEarningsOverride = Boolean(
        raw.hasEarningsOverride ?? nested.hasEarningsOverride ?? monObj.hasEarningsOverride,
      );
      const walletBalance = isEnabled ? rawWalletBalance : 0;
      const totalEarnings = isEnabled ? rawTotalEarnings : 0;
      const pendingBalance = isEnabled ? rawPendingBalance : 0;
      const extraBonus = isEnabled ? rawExtraBonus : 0;
      const rpm = Number(merged.rpm ?? merged.ratePerThousandViews ?? 0) || 0;
      const rewardViewsTarget = pickLiveNumber(
        raw.rewardViewsTarget,
        nested.rewardViewsTarget,
        monObj.rewardViewsTarget,
      );
      const rewardAmount = pickLiveNumber(
        raw.rewardAmount,
        nested.rewardAmount,
        monObj.rewardAmount,
      );
      const perViewEarning = pickLiveNumber(
        raw.perViewEarning,
        nested.perViewEarning,
        monObj.perViewEarning,
      );
      const walletTransactions = Array.isArray(raw.walletTransactions)
        ? raw.walletTransactions
        : Array.isArray(nested.walletTransactions)
          ? nested.walletTransactions
          : Array.isArray(monObj.walletTransactions)
            ? monObj.walletTransactions
            : [];
      const monetizationStatus = String(
        merged.monetizationStatus ??
          merged.appSyncStatus ??
          (isEnabled ? 'active' : 'disabled'),
      ).trim().toLowerCase();

      return {
        ...merged,
        data: raw.data ?? merged,
        monetization: raw.monetization ?? monObj,
        success: true,
        isEnabled,
        monetizationEnabled: isEnabled,
        monetizationStatus,
        appSyncStatus: merged.appSyncStatus ?? (isEnabled ? 'MONETIZED_ACTIVE' : 'MONETIZED_DISABLED'),
        statusMessage: String(merged.statusMessage || '').trim(),
        isAdMobOnly: Boolean(merged.isAdMobOnly ?? !isEnabled),
        viewfundEnabled: isEnabled,
        eligibleForPayout: isEnabled,
        coins: isEnabled ? Math.round(walletBalance * 10) : 0,
        diamonds: isEnabled ? Math.round(walletBalance / 2) : 0,
        estimatedEarningsInr: walletBalance,
        walletBalance,
        availableBalance: walletBalance,
        pendingBalance,
        extraBonus,
        bonusHistory: isEnabled ? rawBonusHistory : [],
        bonusNote,
        lastBonusAt,
        hasWalletOverride,
        hasEarningsOverride,
        minPayoutAmount: Number(merged.minWithdrawalAmount ?? merged.minPayoutAmount ?? 500) || 500,
        totalEarnings,
        rpm,
        rewardViewsTarget: isEnabled ? rewardViewsTarget : 0,
        rewardAmount: isEnabled ? rewardAmount : 0,
        perViewEarning: isEnabled ? perViewEarning : 0,
        walletTransactions: isEnabled ? walletTransactions : [],
        totalViews: isEnabled ? rawTotalViews : 0,
        monetizedViews: isEnabled ? rawMonetizedViews : 0,
        currency: String(merged.currency || 'INR'),
      };
    } catch (err) {
      console.warn('[MastiBase API] Could not load monetization:', err);
    }
  }

  return {
    success: false,
    isEnabled: false,
    monetizationEnabled: false,
    monetizationStatus: 'disabled',
    appSyncStatus: 'MONETIZED_DISABLED',
    statusMessage: '',
    isAdMobOnly: true,
    viewfundEnabled: false,
    coins: 0,
    diamonds: 0,
    estimatedEarningsInr: 0,
    walletBalance: 0,
    availableBalance: 0,
    pendingBalance: 0,
    extraBonus: 0,
    bonusHistory: [],
    bonusNote: '',
    lastBonusAt: undefined,
    eligibleForPayout: false,
    minPayoutAmount: 500,
    totalEarnings: 0,
    rpm: 0,
    rewardViewsTarget: 0,
    rewardAmount: 0,
    perViewEarning: 0,
    walletTransactions: [],
    totalViews: 0,
    monetizedViews: 0,
    currency: 'INR',
  };
};

export interface MastiBasePayoutSetupPayload {
  method: 'upi' | 'phonepe' | 'bank_transfer' | 'bank';
  originalName?: string;
  accountHolderName?: string;
  upiId?: string;
  phonepeUpiId?: string;
  bankName?: string;
  accountNumber?: string;
  ifsc?: string;
  ifscCode?: string;
  panNumber?: string;
  mobileNumber?: string;
  gmailAddress?: string;
  country?: string;
  state?: string;
  district?: string;
  post?: string;
  zipCode?: string;
}

export const saveMastiBasePayoutSetup = async (payload: MastiBasePayoutSetupPayload) => {
  const normalizedMethod =
    payload.method === 'bank'
      ? 'bank_transfer'
      : payload.method === 'phonepe'
        ? 'phonepe'
        : payload.method === 'bank_transfer'
          ? 'bank_transfer'
          : 'upi';
  const cleanUpi = String(payload.upiId || payload.phonepeUpiId || '').trim().toLowerCase();
  const body = {
    method: normalizedMethod,
    originalName: String(payload.originalName || payload.accountHolderName || '').trim(),
    accountHolderName: String(payload.accountHolderName || payload.originalName || '').trim(),
    upiId: cleanUpi,
    phonepeUpiId: String(payload.phonepeUpiId || cleanUpi).trim().toLowerCase(),
    bankName: String(payload.bankName || '').trim(),
    accountNumber: String(payload.accountNumber || '').replace(/\s/g, ''),
    ifsc: String(payload.ifsc || payload.ifscCode || '').trim().toUpperCase(),
    panNumber: String(payload.panNumber || '').trim().toUpperCase(),
    mobileNumber: String(payload.mobileNumber || '').replace(/\D/g, ''),
    gmailAddress: String(payload.gmailAddress || '').trim().toLowerCase(),
    country: String(payload.country || 'India').trim(),
    state: String(payload.state || '').trim(),
    district: String(payload.district || payload.post || '').trim(),
    post: String(payload.post || '').trim(),
    zipCode: String(payload.zipCode || '').trim(),
  };

  let res = await fetch(`${API_BASE}/api/videos/social/monetization/payout-setup`, {
    method: 'POST',
    headers: apiHeaders(),
    body: JSON.stringify(body),
  });
  if (res.status === 404 || res.status === 405) {
    res = await fetch(`${API_BASE}/api/videos/social/monetization/payout-setup`, {
      method: 'PUT',
      headers: apiHeaders(),
      body: JSON.stringify(body),
    });
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || data?.success === false) {
    throw new Error(
      data?.error || data?.message || `Could not save payout setup (HTTP ${res.status}).`,
    );
  }
  return data || { success: true };
};

export const getMastiBasePayoutSetup = async (userIdOrEmail?: string) => {
  try {
    const cleanId = String(userIdOrEmail || '').trim();
    const res = await fetch(`${API_BASE}/api/videos/social/monetization/payout-setup?_t=${Date.now()}`, {
      method: 'GET',
      headers: apiHeaders(cleanId ? { 'x-user-id': cleanId } : {}),
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const raw = await res.json().catch(() => null);
    const data = unwrapMastiResponse<any>(raw) || raw?.payoutSetup || raw?.setup || raw?.data || raw;
    if (!data || typeof data !== 'object') return null;
    const src = data.payoutSetup && typeof data.payoutSetup === 'object' ? data.payoutSetup : data;
    const rawMethod = String(src.method || '').trim().toLowerCase();
    const method: 'upi' | 'phonepe' | 'bank' =
      rawMethod === 'phonepe'
        ? 'phonepe'
        : rawMethod === 'bank' || rawMethod === 'bank_transfer'
          ? 'bank'
          : 'upi';
    return {
      method,
      originalName: String(src.originalName || src.accountHolderName || '').trim(),
      accountHolderName: String(src.accountHolderName || src.originalName || '').trim(),
      upiId: String(src.upiId || src.upi || src.vpa || '').trim(),
      phonepeUpiId: String(src.phonepeUpiId || src.upiId || '').trim(),
      bankName: String(src.bankName || '').trim(),
      accountNumber: String(src.accountNumber || src.bankAccountNumber || '').trim(),
      ifscCode: String(src.ifscCode || src.ifsc || '').trim(),
      panNumber: String(src.panNumber || '').trim(),
      mobileNumber: String(src.mobileNumber || '').trim(),
      gmailAddress: String(src.gmailAddress || src.email || '').trim(),
      country: String(src.country || 'India').trim(),
      state: String(src.state || '').trim(),
      district: String(src.district || '').trim(),
      post: String(src.post || '').trim(),
      zipCode: String(src.zipCode || '').trim(),
      completedAt: Number(src.completedAt || src.updatedAt || 0) || Date.now(),
    };
  } catch (err) {
    console.warn('[MastiBase API] Could not fetch payout setup:', err);
    return null;
  }
};

export const requestMastiBasePayout = async (accountIdOrPayload: any, amount?: number, details?: any) => {
  const isObj = typeof accountIdOrPayload === 'object' && accountIdOrPayload !== null;
  const payoutDetails = isObj ? accountIdOrPayload : (details ?? {});
  const nestedSetup =
    payoutDetails?.payoutSetup && typeof payoutDetails.payoutSetup === 'object'
      ? payoutDetails.payoutSetup
      : payoutDetails?.kycDetails && typeof payoutDetails.kycDetails === 'object'
        ? payoutDetails.kycDetails
        : {};
  const rawBank =
    payoutDetails?.bankDetails && typeof payoutDetails.bankDetails === 'object'
      ? payoutDetails.bankDetails
      : payoutDetails?.bankAccount && typeof payoutDetails.bankAccount === 'object'
        ? payoutDetails.bankAccount
        : {};

  const accountId = String(
    isObj
      ? (accountIdOrPayload.userId || accountIdOrPayload.email || accountIdOrPayload.mastiBaseUserId || '')
      : (accountIdOrPayload || ''),
  ).trim();
  const payoutAmount = Number(isObj ? (accountIdOrPayload.amount ?? 0) : (amount ?? 0));

  const resolvedAccountNumber = String(
    payoutDetails?.accountNumber ??
      payoutDetails?.bankAccountNumber ??
      rawBank?.accountNumber ??
      rawBank?.bankAccountNumber ??
      nestedSetup?.accountNumber ??
      '',
  ).replace(/\s/g, '');
  const resolvedBankName = String(
    payoutDetails?.bankName ??
      rawBank?.bankName ??
      rawBank?.bank ??
      nestedSetup?.bankName ??
      '',
  ).trim();
  const resolvedIfscCode = String(
    payoutDetails?.ifscCode ??
      payoutDetails?.ifsc ??
      rawBank?.ifscCode ??
      rawBank?.ifsc ??
      nestedSetup?.ifscCode ??
      '',
  ).trim().toUpperCase();
  const resolvedUpiId = String(
    payoutDetails?.upiId ??
      payoutDetails?.upi ??
      payoutDetails?.vpa ??
      rawBank?.upiId ??
      nestedSetup?.upiId ??
      '',
  ).trim().toLowerCase();
  const explicitMethod = String(
    payoutDetails?.method ?? payoutDetails?.payoutMethod ?? nestedSetup?.method ?? '',
  ).trim().toLowerCase();
  const method: 'upi' | 'phonepe' | 'bank_transfer' =
    explicitMethod === 'bank_transfer' || explicitMethod === 'bank' || (!explicitMethod && Boolean(resolvedAccountNumber))
      ? 'bank_transfer'
      : explicitMethod === 'phonepe'
        ? 'phonepe'
        : 'upi';
  const isBankMethod = method === 'bank_transfer';

  const resolvedPanName = String(
    payoutDetails?.panName ??
      payoutDetails?.panCardName ??
      payoutDetails?.legalName ??
      nestedSetup?.panName ??
      '',
  ).trim();
  const resolvedPanNumber = String(
    payoutDetails?.panNumber ??
      payoutDetails?.pan ??
      payoutDetails?.panCardNumber ??
      payoutDetails?.permanentAccountNumber ??
      nestedSetup?.panNumber ??
      '',
  ).trim().toUpperCase();
  const resolvedDob = String(
    payoutDetails?.dateOfBirth ?? payoutDetails?.dob ?? nestedSetup?.dateOfBirth ?? '',
  ).trim();
  const resolvedPhone = String(
    payoutDetails?.phoneNumber ??
      payoutDetails?.phone ??
      payoutDetails?.mobile ??
      nestedSetup?.phoneNumber ??
      '',
  ).trim();
  const resolvedPayoutEmail = String(
    payoutDetails?.payoutEmail ??
      payoutDetails?.contactEmail ??
      nestedSetup?.email ??
      payoutDetails?.email ??
      '',
  ).trim();
  const resolvedAddress = String(
    payoutDetails?.address ?? payoutDetails?.streetAddress ?? nestedSetup?.address ?? '',
  ).trim();
  const resolvedPostOffice = String(
    payoutDetails?.postOffice ??
      payoutDetails?.post ??
      payoutDetails?.city ??
      nestedSetup?.postOffice ??
      '',
  ).trim();
  const resolvedCity = String(
    payoutDetails?.city ?? resolvedPostOffice ?? '',
  ).trim();
  const resolvedState = String(
    payoutDetails?.state ?? nestedSetup?.state ?? '',
  ).trim();
  const resolvedCountry = String(
    payoutDetails?.country ?? nestedSetup?.country ?? '',
  ).trim();
  const resolvedZipCode = String(
    payoutDetails?.zipCode ??
      payoutDetails?.pincode ??
      payoutDetails?.postalCode ??
      payoutDetails?.pinCode ??
      nestedSetup?.zipCode ??
      '',
  ).trim();
  const resolvedSetupCompletedAt = Number(
    payoutDetails?.payoutSetupCompletedAt ?? nestedSetup?.completedAt ?? 0,
  ) || undefined;

  const resolvedName = String(
    payoutDetails?.name ??
      payoutDetails?.creatorName ??
      payoutDetails?.accountHolderName ??
      rawBank?.accountHolderName ??
      rawBank?.holderName ??
      rawBank?.accountName ??
      payoutDetails?.holderName ??
      resolvedPanName ??
      '',
  ).trim();
  const resolvedHolderName = String(
    payoutDetails?.accountHolderName ??
      rawBank?.accountHolderName ??
      rawBank?.holderName ??
      rawBank?.accountName ??
      payoutDetails?.holderName ??
      resolvedPanName ??
      resolvedName,
  ).trim();

  const fullAddressLine = [
    resolvedAddress,
    resolvedPostOffice,
    resolvedState,
    resolvedCountry,
  ]
    .filter(Boolean)
    .join(', ') + (resolvedZipCode ? ` - ${resolvedZipCode}` : '');

  const kycSummaryParts = [
    resolvedPanName ? `PAN Name: ${resolvedPanName}` : '',
    resolvedPanNumber ? `PAN: ${resolvedPanNumber}` : '',
    resolvedDob ? `DOB: ${resolvedDob}` : '',
    resolvedPhone ? `Phone: ${resolvedPhone}` : '',
    resolvedPayoutEmail ? `Email: ${resolvedPayoutEmail}` : '',
    fullAddressLine ? `Address: ${fullAddressLine}` : '',
  ].filter(Boolean);

  const rawAccountInfo = String(payoutDetails?.accountInfo ?? '').trim();
  const isRawJsonAccountInfo = rawAccountInfo.startsWith('{') && rawAccountInfo.endsWith('}');
  const formattedBankInfo = `Bank: ${resolvedBankName} | Account Holder: ${resolvedHolderName || resolvedName} | Account: ${resolvedAccountNumber} | IFSC: ${resolvedIfscCode}`;
  const baseAccountInfo =
    isBankMethod
      ? (rawAccountInfo && !isRawJsonAccountInfo ? rawAccountInfo : formattedBankInfo)
      : (resolvedUpiId
          ? `${method === 'phonepe' ? 'PhonePe' : 'UPI'}: ${resolvedUpiId}${resolvedHolderName ? ` | Holder: ${resolvedHolderName}` : ''}`
          : (rawAccountInfo && rawAccountInfo !== 'user@ybl' ? rawAccountInfo : ''));
  const hasKycInBase = /\bPAN:/i.test(baseAccountInfo);
  const accountInfo =
    !hasKycInBase && kycSummaryParts.length > 0
      ? [baseAccountInfo, ...kycSummaryParts].filter(Boolean).join(' | ')
      : baseAccountInfo;

  const kycDetailsObj =
    kycSummaryParts.length > 0
      ? {
          panName: resolvedPanName || undefined,
          panNumber: resolvedPanNumber || undefined,
          dateOfBirth: resolvedDob || undefined,
          dob: resolvedDob || undefined,
          phoneNumber: resolvedPhone || undefined,
          phone: resolvedPhone || undefined,
          email: resolvedPayoutEmail || undefined,
          address: resolvedAddress || undefined,
          postOffice: resolvedPostOffice || undefined,
          city: resolvedCity || undefined,
          state: resolvedState || undefined,
          country: resolvedCountry || undefined,
          zipCode: resolvedZipCode || undefined,
          pincode: resolvedZipCode || undefined,
        }
      : undefined;

  const fullPayoutSetupObj = {
    method,
    payoutMethod: method,
    ...(!isBankMethod
      ? {
          upiId: resolvedUpiId || undefined,
        }
      : {
          bankName: resolvedBankName || undefined,
          accountHolderName: resolvedHolderName || resolvedName || undefined,
          accountNumber: resolvedAccountNumber || undefined,
          ifscCode: resolvedIfscCode || undefined,
        }),
    ...(kycDetailsObj || {}),
    completedAt: resolvedSetupCompletedAt,
  };

  const normalizedBankDetails =
    isBankMethod
      ? {
          ...(typeof rawBank === 'object' && rawBank ? rawBank : {}),
          bankName: resolvedBankName,
          accountHolderName: resolvedHolderName || resolvedName,
          accountName: resolvedHolderName || resolvedName,
          holderName: resolvedHolderName || resolvedName,
          accountNumber: resolvedAccountNumber,
          bankAccountNumber: resolvedAccountNumber,
          ifscCode: resolvedIfscCode,
          ifsc: resolvedIfscCode,
          ...(kycDetailsObj || {}),
        }
      : undefined;

  const normalizedUpiDetails =
    !isBankMethod
      ? {
          upiId: resolvedUpiId || undefined,
          vpa: resolvedUpiId || undefined,
          accountHolderName: resolvedHolderName || resolvedPanName || resolvedName || undefined,
          ...(kycDetailsObj || {}),
        }
      : undefined;

  const payload = {
    ...(isObj ? accountIdOrPayload : {}),
    userId: accountId,
    amount: payoutAmount,
    requestedAmount: payoutAmount,
    method,
    payoutMethod: method,
    accountInfo,
    name: resolvedName || resolvedHolderName || undefined,
    accountHolderName: resolvedHolderName || resolvedName || undefined,
    holderName: resolvedHolderName || resolvedName || undefined,
    accountName: resolvedHolderName || resolvedName || undefined,
    panName: resolvedPanName || undefined,
    panCardName: resolvedPanName || undefined,
    legalName: resolvedPanName || undefined,
    panNumber: resolvedPanNumber || undefined,
    pan: resolvedPanNumber || undefined,
    panCardNumber: resolvedPanNumber || undefined,
    permanentAccountNumber: resolvedPanNumber || undefined,
    dateOfBirth: resolvedDob || undefined,
    dob: resolvedDob || undefined,
    phoneNumber: resolvedPhone || undefined,
    phone: resolvedPhone || undefined,
    mobile: resolvedPhone || undefined,
    payoutEmail: resolvedPayoutEmail || undefined,
    contactEmail: resolvedPayoutEmail || undefined,
    address: resolvedAddress || undefined,
    streetAddress: resolvedAddress || undefined,
    postOffice: resolvedPostOffice || undefined,
    post: resolvedPostOffice || undefined,
    city: resolvedCity || undefined,
    state: resolvedState || undefined,
    country: resolvedCountry || undefined,
    zipCode: resolvedZipCode || undefined,
    pincode: resolvedZipCode || undefined,
    postalCode: resolvedZipCode || undefined,
    pinCode: resolvedZipCode || undefined,
    payoutSetupCompletedAt: resolvedSetupCompletedAt,
    kycDetails: kycDetailsObj,
    panDetails: kycDetailsObj,
    payoutSetup: fullPayoutSetupObj,
    payoutDetails: fullPayoutSetupObj,
    ...(!isBankMethod
      ? {
          upiId: resolvedUpiId || undefined,
          upi: resolvedUpiId || undefined,
          vpa: resolvedUpiId || undefined,
          upiDetails: normalizedUpiDetails,
        }
      : {
          bankName: resolvedBankName || undefined,
          accountNumber: resolvedAccountNumber || undefined,
          bankAccountNumber: resolvedAccountNumber || undefined,
          ifscCode: resolvedIfscCode || undefined,
          ifsc: resolvedIfscCode || undefined,
          bankDetails: normalizedBankDetails,
        }),
  };

  const res = await fetch(`${API_BASE}/api/v1/social/monetization/payout`, {
    method: 'POST',
    headers: apiHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || data.success === false) {
    throw new Error(
      data?.error ||
        data?.message ||
        `Payout request rejected (HTTP ${res.status}).`,
    );
  }
  return data;
};

export interface MastiBasePayoutSnapshot {
  id: string;
  payoutKey: string;
  status: 'pending' | 'approved' | 'rejected';
  rawStatus: string;
  amount: number;
  reason: string;
  submittedAt: number;
  processAfter: number;
  resolvedAt: number;
}

const parseMbPayoutTs = (value: unknown): number => {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value < 1_000_000_000_000 ? value * 1000 : value;
  }
  if (typeof value === 'string' && value.trim()) {
    const num = Number(value);
    if (Number.isFinite(num)) {
      return num < 1_000_000_000_000 ? num * 1000 : num;
    }
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
};

export const normalizeMastiBasePayoutStatus = (
  rawStatus: unknown,
): 'pending' | 'approved' | 'rejected' => {
  const s = String(rawStatus ?? '').trim().toLowerCase();
  if (
    [
      'approved',
      'paid',
      'completed',
      'complete',
      'success',
      'successful',
      'settled',
      'processed',
      'disbursed',
      'accepted',
    ].includes(s)
  ) {
    return 'approved';
  }
  if (
    [
      'rejected',
      'declined',
      'failed',
      'cancelled',
      'canceled',
      'denied',
      'reversed',
    ].includes(s)
  ) {
    return 'rejected';
  }
  return 'pending';
};

export const extractMastiBasePayoutStatus = (
  data: Record<string, any> | null | undefined,
): MastiBasePayoutSnapshot | null => {
  if (!data || typeof data !== 'object') return null;
  const nestedData =
    data.data && typeof data.data === 'object' && !Array.isArray(data.data)
      ? data.data
      : {};
  const monObj =
    data.monetization && typeof data.monetization === 'object' && !Array.isArray(data.monetization)
      ? data.monetization
      : {};
  const holdDuration = 72 * 60 * 60 * 1000;

  const payoutCandidates = [
    data.pendingPayout,
    data.pendingPayoutRequest,
    data.latestPayout,
    data.lastPayout,
    data.payoutRequest,
    data.payout,
    ...(Array.isArray(data.payouts) ? data.payouts : []),
    ...(Array.isArray(data.payoutRequests) ? data.payoutRequests : []),
    ...(Array.isArray(data.withdrawals) ? data.withdrawals : []),
    ...(Array.isArray(data.withdrawalRequests) ? data.withdrawalRequests : []),
    ...(Array.isArray(data.payoutHistory) ? data.payoutHistory : []),
    nestedData.pendingPayout,
    nestedData.pendingPayoutRequest,
    nestedData.latestPayout,
    nestedData.lastPayout,
    nestedData.payoutRequest,
    nestedData.payout,
    ...(Array.isArray(nestedData.payouts) ? nestedData.payouts : []),
    ...(Array.isArray(nestedData.payoutRequests) ? nestedData.payoutRequests : []),
    ...(Array.isArray(nestedData.withdrawals) ? nestedData.withdrawals : []),
    ...(Array.isArray(nestedData.withdrawalRequests) ? nestedData.withdrawalRequests : []),
    ...(Array.isArray(nestedData.payoutHistory) ? nestedData.payoutHistory : []),
    monObj.pendingPayout,
    monObj.latestPayout,
    monObj.lastPayout,
    monObj.payoutRequest,
    ...(Array.isArray(monObj.payouts) ? monObj.payouts : []),
    ...(Array.isArray(monObj.payoutRequests) ? monObj.payoutRequests : []),
  ].filter((value) => value && typeof value === 'object' && !Array.isArray(value));

  const snapshots: MastiBasePayoutSnapshot[] = [];

  for (const payout of payoutCandidates) {
    const rawStatus = String(
      payout.status ??
        payout.state ??
        payout.payoutStatus ??
        payout.approvalStatus ??
        '',
    ).trim();
    const status = normalizeMastiBasePayoutStatus(rawStatus);
    const submittedAtValue = parseMbPayoutTs(
      payout.requestedAt ??
        payout.submittedAt ??
        payout.createdAt ??
        payout.requested_at ??
        data.payoutRequestedAt ??
        data.payoutSubmittedAt,
    );
    const processAfterValue = parseMbPayoutTs(
      payout.processAfter ??
        payout.holdUntil ??
        payout.process_at ??
        payout.processBy ??
        data.payoutProcessAfter ??
        data.payoutHoldUntil,
    );
    const resolvedAtValue = parseMbPayoutTs(
      payout.approvedAt ??
        payout.paidAt ??
        payout.completedAt ??
        payout.rejectedAt ??
        payout.processedAt ??
        payout.reviewedAt ??
        payout.updatedAt ??
        data.payoutResolvedAt,
    );
    const submittedAt =
      submittedAtValue ||
      (processAfterValue ? Math.max(0, processAfterValue - holdDuration) : resolvedAtValue);
    if (!submittedAt && !resolvedAtValue && !rawStatus) continue;
    const processAfter =
      processAfterValue || (submittedAt ? submittedAt + holdDuration : 0);
    const resolvedAt = resolvedAtValue || (status !== 'pending' ? submittedAt : 0);
    const amount = Number(
      payout.amount ??
        payout.requestedAmount ??
        payout.payoutAmount ??
        data.payoutRequestedAmount ??
        0,
    );
    const safeAmount = Number.isFinite(amount) && amount > 0 ? amount : 0;
    const reason = String(
      payout.rejectionReason ??
        payout.rejectReason ??
        payout.declineReason ??
        payout.failureReason ??
        payout.reason ??
        payout.adminNote ??
        payout.adminMessage ??
        payout.remarks ??
        payout.note ??
        payout.comment ??
        payout.message ??
        data.payoutRejectionReason ??
        data.payoutReason ??
        data.payoutAdminMessage ??
        '',
    ).trim();
    const id = String(
      payout.id ?? payout.payoutId ?? payout._id ?? payout.requestId ?? '',
    ).trim();
    const payoutKey = `${id || submittedAt || resolvedAt || safeAmount}_${status}`;
    snapshots.push({
      id,
      payoutKey,
      status,
      rawStatus: rawStatus.toLowerCase(),
      amount: safeAmount,
      reason,
      submittedAt: submittedAt || resolvedAt || 0,
      processAfter,
      resolvedAt,
    });
  }

  if (snapshots.length > 0) {
    snapshots.sort((a, b) => {
      const timeA = Math.max(a.resolvedAt, a.submittedAt, a.processAfter);
      const timeB = Math.max(b.resolvedAt, b.submittedAt, b.processAfter);
      if (timeB !== timeA) return timeB - timeA;
      // Prefer explicit resolution over pending if timestamps tie
      if (a.status !== b.status) {
        return a.status === 'pending' ? 1 : -1;
      }
      return 0;
    });
    return snapshots[0];
  }

  // Fallback for top-level payout status fields without a nested payout object
  const topRawStatus = String(
    data.payoutStatus ??
      nestedData.payoutStatus ??
      monObj.payoutStatus ??
      '',
  ).trim();
  const topSubmittedAt = parseMbPayoutTs(
    data.payoutRequestedAt ??
      data.payoutSubmittedAt ??
      data.payout_requested_at ??
      nestedData.payoutRequestedAt,
  );
  const topProcessAfter = parseMbPayoutTs(
    data.payoutProcessAfter ??
      data.payoutHoldUntil ??
      nestedData.payoutProcessAfter,
  );
  const topResolvedAt = parseMbPayoutTs(
    data.payoutResolvedAt ??
      data.payoutApprovedAt ??
      data.payoutRejectedAt ??
      nestedData.payoutResolvedAt,
  );
  if (!topRawStatus && !topSubmittedAt && !topProcessAfter) return null;

  const status = normalizeMastiBasePayoutStatus(topRawStatus);
  const submittedAt =
    topSubmittedAt ||
    (topProcessAfter ? Math.max(0, topProcessAfter - holdDuration) : topResolvedAt);
  const processAfter =
    topProcessAfter || (submittedAt ? submittedAt + holdDuration : 0);
  const amount = Number(data.payoutRequestedAmount ?? nestedData.payoutRequestedAmount ?? 0);
  const safeAmount = Number.isFinite(amount) && amount > 0 ? amount : 0;
  const reason = String(
    data.payoutRejectionReason ??
      data.payoutReason ??
      data.payoutAdminMessage ??
      nestedData.payoutRejectionReason ??
      nestedData.payoutReason ??
      '',
  ).trim();
  const payoutKey = `${submittedAt || topResolvedAt || safeAmount}_${status}`;
  return {
    id: '',
    payoutKey,
    status,
    rawStatus: topRawStatus.toLowerCase(),
    amount: safeAmount,
    reason,
    submittedAt,
    processAfter,
    resolvedAt: topResolvedAt || (status !== 'pending' ? submittedAt : 0),
  };
};

const DEFAULT_INBOX_NOTIFICATIONS: any[] = [];

const READ_NOTIF_IDS_STORAGE_KEY = '@masti_read_notif_ids_v1';

export const getLocalReadNotificationIds = (): Set<string> => {
  try {
    const raw = localStorage.getItem(READ_NOTIF_IDS_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
};

export const markLocalReadNotificationIds = (ids: string[]) => {
  if (!Array.isArray(ids) || ids.length === 0) return;
  try {
    const existing = getLocalReadNotificationIds();
    ids.forEach((id) => {
      const s = String(id || '').trim();
      if (s) existing.add(s);
    });
    const trimmed = Array.from(existing).slice(-1000);
    localStorage.setItem(READ_NOTIF_IDS_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {}
};

const DISMISSED_NOTIF_IDS_STORAGE_KEY = '@masti_dismissed_notif_ids_v1';
const DISMISSED_NOTIF_SIGS_STORAGE_KEY = '@masti_dismissed_notif_sigs_v1';

export interface DismissedNotifSignature {
  type: string;
  videoId: string;
  comment: string;
  actors: string[];
  recipients?: string[];
  dismissedAt?: number;
  title?: string;
  message?: string;
}

const normalizeMbNotifKey = (val: unknown): string =>
  String(val ?? '').trim().replace(/^@+/, '').toLowerCase();

const SOCIAL_MB_NOTIF_TYPES = new Set(['like', 'comment', 'share', 'save', 'follow']);

const normalizeMbNotifType = (rawItem: any): string => {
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

const normalizeMbNotifVideoId = (val: unknown): string =>
  String(val ?? '').trim().replace(/^db-/i, '').toLowerCase();

const isVideoAssetUrl = (url: string): boolean =>
  /\.(mp4|webm|mov|m4v|m3u8)(\?|$)/i.test(String(url || '').trim());

const extractCommentTextFromMastiBaseMessage = (message: any, explicitComment?: any): string => {
  const direct = String(explicitComment || '').trim();
  if (direct) return direct;
  const msg = String(message || '').trim();
  if (!msg) return '';
  const colonIdx = msg.indexOf(':');
  const candidate = colonIdx !== -1 ? msg.slice(colonIdx + 1).trim() : msg;
  return candidate.replace(/^["'“”]|["'“”]$/g, '').trim() || msg;
};

const FAKE_ACTOR_KEY_SET = new Set([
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

export const isPlaceholderActorValue = (val: unknown): boolean => {
  const norm = String(val ?? '')
    .trim()
    .replace(/^@+(?=[^@]+$)/, '')
    .replace(/^@+/, '')
    .toLowerCase();
  if (!norm) return true;
  if (FAKE_ACTOR_KEY_SET.has(norm)) return true;
  if (/^usr_anonymous\b/.test(norm)) return true;
  return false;
};

const SYSTEM_ADMIN_NOTIF_TYPES = new Set([
  'system',
  'welcome',
  'admin_welcome',
  'verification',
  'verify',
  'monetization',
  'monetize',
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
  'challenge_active',
  'challenge_eligible',
  'challenge_credited',
]);

const resolveSemanticMastiBaseNotifType = (raw: any, normalizedType: string): string => {
  if (normalizedType !== 'system') return normalizedType;
  const text = `${String(raw?.title || '')} ${String(raw?.message || '')}`.toLowerCase();
  if (/welcome\s+to\s+masti\s+video|account\s+masti\s+video\s+official\s+par\s+successfully\s+ban\s+gaya/i.test(text)) {
    return 'welcome';
  }
  if (/blue\s*tick|verified\s*badge|account\s+verified/i.test(text)) {
    return 'verification';
  }
  if (/monetiz/i.test(text)) {
    return 'monetization';
  }
  if (/payout\s+rejected|payment\s+details\s+verify/i.test(text)) {
    return 'payout_rejected';
  }
  if (/payment\s+successful|payout\b.*\bapprov/i.test(text)) {
    return 'payout_approved';
  }
  return 'system';
};

export const extractActorNameFromNotificationText = (text: unknown): string => {
  const s = String(text ?? '').trim();
  if (!s) return '';
  if (/^(new\s+(like|comment|share|save|follow|follower|activity)|badhaai\s+ho|someone|a\s+fan|masti\s+user)\b/i.test(s)) {
    return '';
  }
  const actionMatch = s.match(
    /^(.+?)\s+(?:liked\s+your\s+video|commented(?:\s+on\s+your\s+video|\s*:)|replied\s+to|saved\s+your\s+video|shared\s+your\s+video|started\s+following\s+you|followed\s+you|sent\s+you\s+a\s+notification)\b/i,
  );
  if (actionMatch?.[1]) {
    const candidate = actionMatch[1].trim().replace(/^@+/, '');
    if (candidate && candidate.length <= 48 && !isPlaceholderActorValue(candidate)) {
      return candidate;
    }
  }
  const colonMatch = s.match(/^(@?[a-z0-9._-]{2,40})\s*:\s*/i);
  if (colonMatch?.[1]) {
    const candidate = colonMatch[1].trim().replace(/^@+/, '');
    if (candidate && !isPlaceholderActorValue(candidate)) {
      return candidate;
    }
  }
  return '';
};

export const resolveNotificationActorMeta = (raw: any) => {
  if (!raw || typeof raw !== 'object') {
    return {
      isAdminActor: false,
      actorId: '',
      actorHandle: '',
      actorName: '',
      actorAvatar: '',
      senderAliases: [] as string[],
    };
  }
  const normKey = (v: unknown) => String(v ?? '').trim().toLowerCase().replace(/^@+/, '');
  const rawType = String(raw.type || raw.notificationType || '').trim().toLowerCase();
  const nestedActorObj =
    (raw.actor && typeof raw.actor === 'object' ? raw.actor : null) ||
    (raw.sender && typeof raw.sender === 'object' ? raw.sender : null) ||
    (raw.fromUser && typeof raw.fromUser === 'object' ? raw.fromUser : null);

  const hasExplicitActorField = Boolean(
    raw.actorId ||
      raw.senderId ||
      raw.fromUserId ||
      raw.actorName ||
      raw.senderName ||
      raw.fromUserName ||
      nestedActorObj,
  );
  const recSet = new Set(
    [
      raw.recipientId,
      raw.videoOwnerId,
      ...(hasExplicitActorField ? [raw.userId] : []),
      ...(Array.isArray(raw.recipientAliases) ? raw.recipientAliases : []),
    ]
      .map(normKey)
      .filter((k) => Boolean(k) && k !== 'all' && !isPlaceholderActorValue(k)),
  );

  if (SYSTEM_ADMIN_NOTIF_TYPES.has(rawType)) {
    const adminPic = resolveMasterAdminAvatar(
      raw.actorAvatar,
      raw.senderAvatar,
      raw.fromProfilePic,
      raw.avatar,
      raw.profilePic,
    );
    return {
      isAdminActor: true,
      actorId: MASTER_CREATOR_ADMIN_MASTIBASE_ID,
      actorHandle: MASTER_CREATOR_ADMIN_HANDLE,
      actorName: MASTER_CREATOR_ADMIN_DISPLAY_NAME,
      actorAvatar: adminPic,
      senderAliases: Array.from(
        new Set(MASTER_CREATOR_ADMIN_LEGACY_ALIASES.map((v) => v.replace(/^@+/, '').toLowerCase())),
      ),
    };
  }

  const msgActor =
    extractActorNameFromNotificationText(raw.message) ||
    extractActorNameFromNotificationText(raw.title);

  const rawNameCandidates = [
    raw.actorName,
    raw.senderName,
    raw.fromUserName,
    raw.actorUsername,
    raw.senderUsername,
    raw.username,
    raw.userName,
    nestedActorObj?.name,
    nestedActorObj?.username,
    nestedActorObj?.userName,
  ]
    .map((v) => String(v ?? '').trim())
    .filter((v) => Boolean(v) && !isPlaceholderActorValue(v) && !/^notification-/i.test(v));

  const rawIdCandidates = [
    raw.actorId,
    raw.senderId,
    raw.fromUserId,
    raw.actorUsername,
    raw.senderUsername,
    raw.actorEmail,
    raw.senderEmail,
    raw.username,
    raw.userName,
    !hasExplicitActorField && !recSet.has(normKey(raw.userId)) ? raw.userId : '',
    nestedActorObj?.id,
    nestedActorObj?.mastiBaseUserId,
    nestedActorObj?.email,
    nestedActorObj?.username,
    nestedActorObj?.userName,
    nestedActorObj?.userId,
    ...(Array.isArray(raw.senderAliases) ? raw.senderAliases : []),
  ]
    .map((v) => String(v ?? '').trim())
    .filter((v) => Boolean(v) && !isPlaceholderActorValue(v) && !/^notification-/i.test(v));

  const explicitPrimaryActorId = [
    raw.actorId,
    raw.senderId,
    raw.fromUserId,
    raw.senderUid,
    nestedActorObj?.id,
    nestedActorObj?.mastiBaseUserId,
  ]
    .map((v) => String(v ?? '').trim())
    .find((v) => Boolean(v) && !isPlaceholderActorValue(v) && !/^notification-/i.test(v)) || '';

  const nonAdminMsgActor =
    msgActor && !isPlaceholderActorValue(msgActor) && !isMasterCreatorAdminIdentity(msgActor)
      ? msgActor
      : '';
  const nonAdminNames = rawNameCandidates.filter((v) => !isMasterCreatorAdminIdentity(v));
  const nonAdminIds = rawIdCandidates.filter((v) => !isMasterCreatorAdminIdentity(v));

  const explicitPrimaryIsAdmin = Boolean(
    explicitPrimaryActorId && isMasterCreatorAdminIdentity(explicitPrimaryActorId),
  );
  const hasNonAdminSignal = Boolean(nonAdminMsgActor || nonAdminNames.length > 0 || nonAdminIds.length > 0);
  const hasAdminSignal = isMasterCreatorAdminIdentity(msgActor, ...rawNameCandidates, ...rawIdCandidates);
  const isAdminActor = explicitPrimaryIsAdmin || (!hasNonAdminSignal && hasAdminSignal);

  if (isAdminActor) {
    const adminPic = resolveMasterAdminAvatar(
      raw.actorAvatar,
      raw.senderAvatar,
      raw.fromProfilePic,
      raw.avatar,
      raw.profilePic,
      nestedActorObj?.avatarUrl,
      nestedActorObj?.profileImage,
      nestedActorObj?.avatar,
    );
    const adminAliases = Array.from(
      new Set([
        ...rawIdCandidates.map(normKey),
        ...rawNameCandidates.map(normKey),
        ...MASTER_CREATOR_ADMIN_LEGACY_ALIASES.map((v) => v.replace(/^@+/, '').toLowerCase()),
      ].filter((k) => Boolean(k) && !isPlaceholderActorValue(k))),
    );
    return {
      isAdminActor: true,
      actorId: MASTER_CREATOR_ADMIN_MASTIBASE_ID,
      actorHandle: MASTER_CREATOR_ADMIN_HANDLE,
      actorName: MASTER_CREATOR_ADMIN_DISPLAY_NAME,
      actorAvatar: adminPic,
      senderAliases: adminAliases,
    };
  }

  const cleanAvatarRaw = normalizeMastiAvatarUrl(
    raw.actorAvatar ||
      raw.senderAvatar ||
      raw.fromProfilePic ||
      raw.avatar ||
      raw.profilePic ||
      nestedActorObj?.avatarUrl ||
      nestedActorObj?.profileImage ||
      nestedActorObj?.avatar ||
      '',
  );
  // MastiBase fills actorAvatar with Admin's default DP alongside usr_rajkali_owner; discard it so real actor DP resolves
  const actorAvatar = isDefaultMasterAdminAvatar(cleanAvatarRaw) ? '' : cleanAvatarRaw;

  const preferredHandleSrc =
    nonAdminMsgActor ||
    nonAdminNames[0] ||
    nonAdminIds.find((v) => v.startsWith('@') && !v.includes('.')) ||
    nonAdminIds.find((v) => !v.includes('@') && !v.startsWith('usr_') && v.length < 24) ||
    nonAdminIds[0] ||
    '';

  const actorHandle = preferredHandleSrc
    ? (preferredHandleSrc.includes('@') && preferredHandleSrc.includes('.')
        ? `@${preferredHandleSrc.split('@')[0].replace(/^@+/, '')}`
        : (preferredHandleSrc.startsWith('@') ? preferredHandleSrc : `@${preferredHandleSrc}`))
    : '';
  const actorName = nonAdminNames[0] || nonAdminMsgActor || actorHandle.replace(/^@+/, '') || '';
  const actorId =
    nonAdminIds.find((v) => v && !isMasterCreatorAdminIdentity(v)) ||
    normKey(preferredHandleSrc) ||
    '';

  const senderAliases = Array.from(
    new Set(
      [
        normKey(nonAdminMsgActor),
        ...nonAdminNames.map(normKey),
        ...nonAdminIds.map(normKey),
        normKey(actorHandle),
      ]
        .flatMap((k) => {
          if (!k || isPlaceholderActorValue(k) || isMasterCreatorAdminIdentity(k)) return [];
          if (k.includes('@')) {
            const local = k.split('@')[0]?.trim();
            return local && !isPlaceholderActorValue(local) && !isMasterCreatorAdminIdentity(local)
              ? [k, local]
              : [k];
          }
          return [k];
        })
        .filter((k) => Boolean(k) && !isPlaceholderActorValue(k) && !isMasterCreatorAdminIdentity(k)),
    ),
  );

  return {
    isAdminActor: false,
    actorId,
    actorHandle,
    actorName,
    actorAvatar,
    senderAliases,
  };
};

const extractMbNotifRecipients = (rawItem: any): string[] => {
  if (!rawItem || typeof rawItem !== 'object') return [];
  const rawTokens = [
    rawItem.recipientId,
    rawItem.videoOwnerId,
    rawItem.userId,
    ...(Array.isArray(rawItem.recipientAliases) ? rawItem.recipientAliases : []),
  ]
    .map(normalizeMbNotifKey)
    .filter((k) => Boolean(k) && k !== 'all' && !isPlaceholderActorValue(k));
  const out = new Set<string>(rawTokens);
  rawTokens.forEach((tok) => {
    if (tok.includes('@')) {
      const local = tok.split('@')[0]?.trim();
      if (local && !isPlaceholderActorValue(local)) out.add(local);
    }
  });
  return Array.from(out);
};

const extractMbNotifActors = (rawItem: any): string[] => {
  if (!rawItem || typeof rawItem !== 'object') return [];
  const recipientSet = new Set(extractMbNotifRecipients(rawItem));
  const meta = resolveNotificationActorMeta(rawItem);
  const rawTokens = (
    meta.isAdminActor
      ? [
          meta.actorId,
          meta.actorHandle,
          meta.actorName,
          ...meta.senderAliases,
        ]
      : [
          meta.actorId,
          meta.actorHandle,
          meta.actorName,
          ...meta.senderAliases,
        ]
  )
    .map(normalizeMbNotifKey)
    .filter((k) => Boolean(k) && !isPlaceholderActorValue(k) && !/^notification-/i.test(k) && !recipientSet.has(k));

  const out = new Set<string>(rawTokens);
  rawTokens.forEach((tok) => {
    if (tok.includes('@')) {
      const local = tok.split('@')[0]?.trim();
      if (local && !isPlaceholderActorValue(local) && !recipientSet.has(local)) out.add(local);
    }
  });
  try {
    getCachedMastiBaseAliases(Array.from(out)).forEach((alias) => {
      const norm = normalizeMbNotifKey(alias);
      if (
        norm &&
        !isPlaceholderActorValue(norm) &&
        !recipientSet.has(norm) &&
        (meta.isAdminActor || !isMasterCreatorAdminIdentity(norm))
      ) {
        out.add(norm);
      }
    });
  } catch {}
  return Array.from(out);
};

export const buildMastiBaseNotifSignature = (rawItem: any): DismissedNotifSignature | null => {
  if (!rawItem || typeof rawItem !== 'object') return null;
  const type = normalizeMbNotifType(rawItem);
  if (type === 'chat' || type === 'direct_chat_message') return null;
  const videoId = type === 'follow' ? '' : normalizeMbNotifVideoId(rawItem.videoId || rawItem.mediaId);
  const comment = type === 'comment'
    ? extractCommentTextFromMastiBaseMessage(rawItem.message, rawItem.comment)
        .replace(/^["'“”]+|["'“”]+$/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase()
    : '';
  const actors = extractMbNotifActors(rawItem);
  const recipients = extractMbNotifRecipients(rawItem);
  const title = String(rawItem.title || '').trim().toLowerCase();
  const message = String(rawItem.message || '').trim().toLowerCase();
  const isNonSocial = !SOCIAL_MB_NOTIF_TYPES.has(type);
  if (actors.length === 0 && !title && !message && !comment) return null;
  return {
    type,
    videoId,
    comment,
    actors,
    ...(recipients.length > 0 ? { recipients } : {}),
    ...(isNonSocial ? { title, message } : {}),
  };
};

export const getLocalDismissedNotificationIds = (): Set<string> => {
  try {
    const raw = localStorage.getItem(DISMISSED_NOTIF_IDS_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.map((v) => String(v || '').trim().replace(/^fs_/, '')).filter(Boolean))
      : new Set();
  } catch {
    return new Set();
  }
};

export const markLocalDismissedNotificationIds = (ids: string[]) => {
  if (!Array.isArray(ids) || ids.length === 0) return;
  try {
    const existing = getLocalDismissedNotificationIds();
    ids.forEach((id) => {
      const raw = String(id || '').trim();
      const s = raw.replace(/^fs_/, '');
      if (s) existing.add(s);
    });
    const trimmed = Array.from(existing).slice(-2000);
    localStorage.setItem(DISMISSED_NOTIF_IDS_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {}
};

export const getLocalDismissedNotificationSignatures = (): DismissedNotifSignature[] => {
  try {
    const raw = localStorage.getItem(DISMISSED_NOTIF_SIGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((s) => s && typeof s === 'object') : [];
  } catch {
    return [];
  }
};

export const markLocalDismissedNotificationSignatures = (
  items: any[],
  extraRecipientAliases: string[] = [],
) => {
  if (!Array.isArray(items) || items.length === 0) return;
  try {
    const existing = getLocalDismissedNotificationSignatures();
    const dismissedAtNow = Date.now();
    const expandedExtras = Array.from(
      new Set(
        [
          ...extraRecipientAliases,
          ...getCachedMastiBaseAliases(extraRecipientAliases),
        ]
          .map(normalizeMbNotifKey)
          .filter((k) => Boolean(k) && !isPlaceholderActorValue(k)),
      ),
    );
    for (const item of items) {
      const rawSig = buildMastiBaseNotifSignature(item);
      if (!rawSig) continue;
      const mergedRecs = Array.from(
        new Set([...(rawSig.recipients || []), ...expandedExtras]),
      );
      const sig: DismissedNotifSignature = {
        ...rawSig,
        ...(mergedRecs.length > 0 ? { recipients: mergedRecs } : {}),
      };
      const dup = existing.find((e) => {
        if (e.type !== sig.type) return false;
        if (sig.type !== 'follow' && e.videoId !== sig.videoId) return false;
        if (sig.type === 'comment' && e.comment !== sig.comment) return false;
        if (sig.title !== undefined && (e.title !== sig.title || e.message !== sig.message)) return false;
        if (
          Array.isArray(e.recipients) &&
          e.recipients.length > 0 &&
          Array.isArray(sig.recipients) &&
          sig.recipients.length > 0 &&
          !sig.recipients.some((r) => e.recipients!.includes(r))
        ) {
          return false;
        }
        if (sig.actors.length === 0 || !Array.isArray(e.actors) || e.actors.length === 0) {
          return sig.actors.length === 0 && (!e.actors || e.actors.length === 0);
        }
        return sig.actors.some((a) => e.actors.includes(a));
      });
      if (dup) {
        dup.actors = Array.from(new Set([...(dup.actors || []), ...sig.actors]));
        if (Array.isArray(sig.recipients) && sig.recipients.length > 0) {
          dup.recipients = Array.from(new Set([...(dup.recipients || []), ...sig.recipients]));
        }
        dup.dismissedAt = dismissedAtNow;
      } else {
        existing.push({ ...sig, dismissedAt: dismissedAtNow });
      }
    }
    localStorage.setItem(DISMISSED_NOTIF_SIGS_STORAGE_KEY, JSON.stringify(existing.slice(-2000)));
  } catch {}
};

export const isMastiBaseNotificationDismissed = (
  rawItem: any,
  dismissedIdsSet?: Set<string>,
  dismissedSigs?: DismissedNotifSignature[],
): boolean => {
  if (!rawItem || typeof rawItem !== 'object') return false;
  const ids = dismissedIdsSet || getLocalDismissedNotificationIds();
  const candidateIds = [
    rawItem.notificationId,
    rawItem.id,
    rawItem._id,
    ...(Array.isArray(rawItem._mergedIds) ? rawItem._mergedIds : []),
  ]
    .map((v) => String(v || '').trim().replace(/^fs_/, ''))
    .filter((v) => Boolean(v) && v !== 'undefined' && v !== 'null');
  if (candidateIds.some((id) => ids.has(id))) return true;

  const sig = buildMastiBaseNotifSignature(rawItem);
  if (!sig) return false;
  const expandedSigRecipients = sig.recipients && sig.recipients.length > 0
    ? Array.from(
        new Set([
          ...sig.recipients,
          ...getCachedMastiBaseAliases(sig.recipients).map(normalizeMbNotifKey).filter(Boolean),
        ]),
      )
    : [];
  const sigs = dismissedSigs || getLocalDismissedNotificationSignatures();
  const isNonSocial = !SOCIAL_MB_NOTIF_TYPES.has(sig.type);
  return sigs.some((s) => {
    if (!s || s.type !== sig.type) return false;
    if (isNonSocial) {
      if (sig.title || sig.message) {
        return s.title === sig.title && s.message === sig.message;
      }
      if (sig.comment && s.comment !== sig.comment) return false;
      return sig.actors.length > 0 && Array.isArray(s.actors) && sig.actors.some((a) => s.actors.includes(a));
    }
    if (sig.type !== 'follow' && s.videoId !== sig.videoId) return false;
    if (sig.type === 'comment' && s.comment !== sig.comment) return false;
    if (
      Array.isArray(s.recipients) &&
      s.recipients.length > 0 &&
      expandedSigRecipients.length > 0
    ) {
      const expandedStoredRecs = Array.from(
        new Set([
          ...s.recipients,
          ...getCachedMastiBaseAliases(s.recipients).map(normalizeMbNotifKey).filter(Boolean),
        ]),
      );
      if (!expandedSigRecipients.some((r) => expandedStoredRecs.includes(r))) {
        return false;
      }
    }
    if (sig.actors.length === 0 || !Array.isArray(s.actors) || s.actors.length === 0) return false;
    return sig.actors.some((a) => s.actors.includes(a));
  });
};

export const preserveMastiBaseNotificationsLocally = (
  ownerAliases: string[],
  items: any[],
) => {
  if (typeof localStorage === 'undefined' || !Array.isArray(ownerAliases) || !Array.isArray(items)) return;
  const dismissedIds = getLocalDismissedNotificationIds();
  const dismissedSigs = getLocalDismissedNotificationSignatures();
  const normOwnerSet = new Set(
    [...ownerAliases, ...getCachedMastiBaseAliases(ownerAliases)]
      .map(normalizeMbNotifKey)
      .filter((k) => Boolean(k) && !isPlaceholderActorValue(k)),
  );
  if (normOwnerSet.size === 0) return;

  const doesItemTargetOwner = (it: any): boolean => {
    if (!it || typeof it !== 'object') return false;
    const rawType = String(it.type || it.notificationType || '').trim().toLowerCase();
    const recTokens = [
      it.recipientId,
      it.videoOwnerId,
      it.userId,
      ...(Array.isArray(it.recipientAliases) ? it.recipientAliases : []),
    ]
      .map(normalizeMbNotifKey)
      .filter((k) => Boolean(k) && k !== 'all' && !isPlaceholderActorValue(k));
    if (recTokens.length === 0) return false;
    if (!recTokens.some((r) => normOwnerSet.has(r))) return false;
    if (SOCIAL_MB_NOTIF_TYPES.has(rawType)) {
      const actorTokens = extractMbNotifActors(it);
      if (actorTokens.some((a) => normOwnerSet.has(a))) return false;
    }
    return true;
  };

  const safeItems = items.filter(
    (item) =>
      item &&
      !isMastiBaseNotificationDismissed(item, dismissedIds, dismissedSigs) &&
      doesItemTargetOwner(item),
  );
  if (safeItems.length === 0) return;
  ownerAliases.forEach((alias) => {
    const clean = normalizeMbNotifKey(alias);
    if (!clean || isPlaceholderActorValue(clean)) return;
    try {
      const key = `@masti_notifs_${clean}`;
      const existingRaw = localStorage.getItem(key);
      const existing: any[] = existingRaw ? JSON.parse(existingRaw) : [];
      const mergedMap = new Map<string, any>();
      (Array.isArray(existing) ? existing : []).forEach((it) => {
        if (
          !it ||
          isMastiBaseNotificationDismissed(it, dismissedIds, dismissedSigs) ||
          !doesItemTargetOwner(it)
        ) {
          return;
        }
        const id = String(it.notificationId || it.id || '').trim().replace(/^fs_/, '');
        if (id) mergedMap.set(id, { ...it, id, notificationId: id });
      });
      safeItems.forEach((it) => {
        const id = String(it.notificationId || it.id || '').trim().replace(/^fs_/, '');
        if (id) mergedMap.set(id, { ...it, id, notificationId: id });
      });
      localStorage.setItem(key, JSON.stringify(Array.from(mergedMap.values()).slice(0, 100)));
    } catch {}
  });
};

export const getMastiBaseNotifications = async (ownerId?: string) => {
  const rawQueryId = String(ownerId || '').trim().replace(/^@+/, '');
  const cleanId = rawQueryId.toLowerCase();
  if (!cleanId || isPlaceholderActorValue(cleanId)) return [];

  const validQueryOwnerSet = new Set(
    [cleanId, ...getCachedMastiBaseAliases([cleanId])]
      .map(normalizeMbNotifKey)
      .filter((k) => Boolean(k) && !isPlaceholderActorValue(k)),
  );

  const list: any[] = [];
  const seenIds = new Set<string>();
  const localReadIds = getLocalReadNotificationIds();
  const localDismissedIds = getLocalDismissedNotificationIds();
  const localDismissedSigs = getLocalDismissedNotificationSignatures();

  const normalizeKey = (v: any) => String(v || '').trim().toLowerCase().replace(/^@+/, '');

  const upsertItem = (raw: any, fromTrustedRemoteQuery = false) => {
    if (!raw || typeof raw !== 'object') return;
    const rawType = String(raw.type || raw.notificationType || '').trim().toLowerCase();
    // Direct chat notifications belong in the chat conversations list, not activity rows
    if (rawType === 'chat' || rawType === 'direct_chat_message') return;

    const rawNormType = rawType === 'bookmark' ? 'save' : (rawType || 'activity');
    const normalizedType = resolveSemanticMastiBaseNotifType(raw, rawNormType);
    const actorMeta = resolveNotificationActorMeta(raw);

    // Strict real-user check: drop usr_anonymous / Masti User / Someone / A Fan / unattributed fake rows
    if (!actorMeta.actorId && !actorMeta.actorName && !actorMeta.actorHandle) return;

    // Validate recipient strictly so foreign rows are never absorbed into another user's feed
    const explicitRecCandidates = [
      raw.recipientId,
      raw.videoOwnerId,
      raw.userId,
      ...(Array.isArray(raw.recipientAliases) ? raw.recipientAliases : []),
    ]
      .map(normalizeKey)
      .filter((k) => Boolean(k) && k !== 'all' && !isPlaceholderActorValue(k));

    if (fromTrustedRemoteQuery) {
      if (
        explicitRecCandidates.length > 0 &&
        !explicitRecCandidates.some((k) => validQueryOwnerSet.has(k))
      ) {
        return;
      }
    } else {
      if (
        explicitRecCandidates.length === 0 ||
        !explicitRecCandidates.some((k) => validQueryOwnerSet.has(k))
      ) {
        return;
      }
    }

    // Only suppress actor===owner self-actions for social interactions, never for Admin/System notices
    const isSocialType = SOCIAL_MB_NOTIF_TYPES.has(normalizedType);
    if (
      isSocialType &&
      (actorMeta.senderAliases.includes(cleanId) ||
        actorMeta.senderAliases.some((s) => validQueryOwnerSet.has(s)) ||
        (actorMeta.actorId && validQueryOwnerSet.has(normalizeKey(actorMeta.actorId))))
    ) {
      return;
    }

    const rawId = String(raw.notificationId || raw.id || raw._id || '').trim().replace(/^fs_/, '');
    const normActor = normalizeKey(actorMeta.actorId || actorMeta.actorHandle || actorMeta.actorName);
    const id =
      rawId ||
      `mb_${normalizedType}_${normActor || 'actor'}_${String(raw.mediaId || raw.videoId || '').trim()}_${String(raw.createdAt || '').trim()}`;
    if (!id || seenIds.has(id) || isMastiBaseNotificationDismissed({ ...raw, id, notificationId: id }, localDismissedIds, localDismissedSigs)) return;

    const rawThumb = String(raw.mediaThumbnail || raw.videoThumbnail || '').trim();
    const videoThumbnail = rawThumb && !isVideoAssetUrl(rawThumb) ? rawThumb : '';
    const recipientVal = normalizeKey(raw.recipientId || raw.userId || raw.videoOwnerId) || cleanId;
    const recipientAliases = Array.from(
      new Set(
        [
          recipientVal,
          cleanId,
          normalizeKey(raw.userId),
          normalizeKey(raw.videoOwnerId),
          ...(Array.isArray(raw.recipientAliases) ? raw.recipientAliases.map(normalizeKey) : []),
        ].filter((k) => Boolean(k) && !isPlaceholderActorValue(k)),
      ),
    );
    const senderAliases = actorMeta.senderAliases;
    if (senderAliases.length === 0) return;

    const commentVal =
      normalizedType === 'comment'
        ? extractCommentTextFromMastiBaseMessage(raw.message, raw.comment)
        : String(raw.comment || '');
    const isRead = Boolean(raw.isRead || raw.read || localReadIds.has(id));

    const isAdminActor = actorMeta.isAdminActor;
    const finalActorName = actorMeta.actorName;
    const finalActorHandle = actorMeta.actorHandle;
    const finalActorAvatar = actorMeta.actorAvatar;
    const resolvedActorId = isAdminActor
      ? MASTER_CREATOR_ADMIN_MASTIBASE_ID
      : (actorMeta.actorId || normActor || senderAliases[0]);
    const resolvedSenderId = isAdminActor
      ? MASTER_CREATOR_ADMIN_MASTIBASE_ID
      : (normActor || senderAliases[0]);

    seenIds.add(id);
    const { userId: _rawRecipientUserId, ...rawWithoutRecipientUserId } = raw;
    list.push({
      ...rawWithoutRecipientUserId,
      notificationId: id,
      id,
      type: normalizedType,
      recipientId: recipientVal,
      recipientAliases,
      videoOwnerId: raw.videoOwnerId ? String(raw.videoOwnerId) : recipientVal,
      actorId: resolvedActorId,
      actorName: finalActorName,
      senderId: resolvedSenderId,
      senderAliases,
      senderName: finalActorName,
      senderAvatar: finalActorAvatar,
      fromUserId: finalActorHandle,
      fromUserName: finalActorName,
      fromProfilePic: finalActorAvatar,
      avatar: finalActorAvatar,
      profilePic: finalActorAvatar,
      ...(isAdminActor ? { isVerified: true } : { isVerified: false }),
      videoId: String(raw.mediaId || raw.videoId || ''),
      videoThumbnail,
      comment: commentVal,
      title: String(raw.title || ''),
      message: String(raw.message || ''),
      isRead,
      read: isRead,
      createdAt: String(raw.createdAt || new Date().toISOString()),
    });
  };

  // 1. Fetch live notifications from MastiBase Cloud API (fast timeout so Inbox stays snappy)
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId = controller ? setTimeout(() => controller.abort(), 4000) : null;
  try {
    const res = await fetch(`${API_BASE}/api/v1/social/notifications/${encodeURIComponent(rawQueryId)}`, {
      headers: apiHeaders({ 'x-user-id': rawQueryId }),
      ...(controller ? { signal: controller.signal } : {}),
    });
    if (res.ok) {
      const data = await res.json().catch(() => null);
      const remoteList = Array.isArray(data?.data)
        ? data.data
        : Array.isArray(data?.notifications)
          ? data.notifications
          : Array.isArray(data?.data?.notifications)
            ? data.data.notifications
            : [];
      remoteList.forEach((item: any) => upsertItem(item, true));
    }
  } catch (err) {
    console.warn('[MastiBase API] Could not fetch remote notifications:', err);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }

  // 2. Merge with localStorage per-user cache (and strip fake/dismissed/foreign cached rows)
  try {
    const userKey = `@masti_notifs_${cleanId}`;
    const rawUser = localStorage.getItem(userKey);
    if (rawUser) {
      const userNotifs = JSON.parse(rawUser);
      if (Array.isArray(userNotifs)) {
        const cleanedCached = userNotifs.filter((item) => {
          if (!item || typeof item !== 'object') return false;
          const rawItemType = String(item.type || item.notificationType || '').trim().toLowerCase();
          if (rawItemType === 'chat' || rawItemType === 'direct_chat_message') return false;
          if (isMastiBaseNotificationDismissed(item, localDismissedIds, localDismissedSigs)) return false;
          const recs = [
            item.recipientId,
            item.videoOwnerId,
            item.userId,
            ...(Array.isArray(item.recipientAliases) ? item.recipientAliases : []),
          ]
            .map(normalizeKey)
            .filter((k) => Boolean(k) && k !== 'all' && !isPlaceholderActorValue(k));
          if (recs.length === 0 || !recs.some((k) => validQueryOwnerSet.has(k))) return false;
          const cachedMeta = resolveNotificationActorMeta(item);
          if (!cachedMeta.actorId && !cachedMeta.actorName && !cachedMeta.actorHandle) return false;
          const cachedSemType = resolveSemanticMastiBaseNotifType(
            item,
            rawItemType === 'bookmark' ? 'save' : (rawItemType || 'activity'),
          );
          if (
            SOCIAL_MB_NOTIF_TYPES.has(cachedSemType) &&
            (cachedMeta.senderAliases.includes(cleanId) ||
              cachedMeta.senderAliases.some((s) => validQueryOwnerSet.has(s)) ||
              (cachedMeta.actorId && validQueryOwnerSet.has(normalizeKey(cachedMeta.actorId))))
          ) {
            return false;
          }
          return true;
        });
        if (cleanedCached.length !== userNotifs.length) {
          localStorage.setItem(userKey, JSON.stringify(cleanedCached));
        }
        cleanedCached.forEach((item) => upsertItem(item, false));
      }
    }
  } catch {}

  list.sort((a, b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0));

  const expandActorSet = (item: any): string[] => {
    const out = new Set<string>();
    const raw = [
      item.actorId,
      item.senderId,
      item.fromUserId,
      item.fromUserName,
      item.actorName,
      item.senderName,
      ...(Array.isArray(item.senderAliases) ? item.senderAliases : []),
    ];
    raw.forEach((v) => {
      const k = normalizeKey(v);
      if (!k || isPlaceholderActorValue(k)) return;
      out.add(k);
      if (k.includes('@')) {
        const local = k.split('@')[0]?.trim();
        if (local && !isPlaceholderActorValue(local)) out.add(local);
      }
    });
    return Array.from(out);
  };

  const deduped: Array<{
    item: any;
    type: string;
    videoId: string;
    comment: string;
    title: string;
    message: string;
    actors: Set<string>;
    mergedIds: Set<string>;
  }> = [];

  for (const item of list) {
    const t = String(item.type || '').trim().toLowerCase();
    const semType = t === 'bookmark' ? 'save' : (t === 'comments' ? 'comment' : t);
    const vid = semType === 'follow' ? '' : String(item.videoId || '').trim().replace(/^db-/i, '').toLowerCase();
    const cmt = semType === 'comment'
      ? String(item.comment || '').replace(/^["'“”]+|["'“”]+$/g, '').replace(/\s+/g, ' ').trim().toLowerCase()
      : '';
    const ttl = !SOCIAL_MB_NOTIF_TYPES.has(semType) ? String(item.title || '').trim().toLowerCase() : '';
    const msg = !SOCIAL_MB_NOTIF_TYPES.has(semType) ? String(item.message || '').trim().toLowerCase() : '';
    const actors = expandActorSet(item);
    const itemId = String(item.notificationId || item.id || '').trim();

    const match = deduped.find((g) => {
      if (g.type !== semType) return false;
      if (!SOCIAL_MB_NOTIF_TYPES.has(semType)) {
        return g.title === ttl && g.message === msg;
      }
      if (semType !== 'follow' && g.videoId !== vid) return false;
      if (semType === 'comment' && g.comment !== cmt) return false;
      return actors.some((a) => g.actors.has(a));
    });

    if (!match) {
      deduped.push({
        item: { ...item, ...(itemId ? { _mergedIds: [itemId] } : {}) },
        type: semType,
        videoId: vid,
        comment: cmt,
        title: ttl,
        message: msg,
        actors: new Set(actors),
        mergedIds: new Set(itemId ? [itemId] : []),
      });
    } else {
      actors.forEach((a) => match.actors.add(a));
      if (itemId) match.mergedIds.add(itemId);
      const mergedRead = Boolean(match.item.read || match.item.isRead || item.read || item.isRead);
      match.item = {
        ...match.item,
        read: mergedRead,
        isRead: mergedRead,
        videoThumbnail: match.item.videoThumbnail || item.videoThumbnail || '',
        fromProfilePic: match.item.fromProfilePic || item.fromProfilePic || '',
        senderAvatar: match.item.senderAvatar || item.senderAvatar || '',
        avatar: match.item.avatar || item.avatar || '',
        profilePic: match.item.profilePic || item.profilePic || '',
        _mergedIds: Array.from(match.mergedIds),
      };
    }
  }

  return deduped.map((g) => g.item);
};

export const markMastiBaseNotificationRead = async (id: string, ownerId?: string) => {
  const cleanId = String(id || '').trim().replace(/^fs_/, '');
  if (cleanId) {
    markLocalReadNotificationIds([cleanId]);
  }
  try {
    if (ownerId) {
      const cleanKey = `@masti_notifs_${String(ownerId).toLowerCase().replace(/^@+/, '')}`;
      const rawUser = localStorage.getItem(cleanKey);
      if (rawUser) {
        const userNotifs = JSON.parse(rawUser);
        if (Array.isArray(userNotifs)) {
          userNotifs.forEach((n: any) => {
            if (!cleanId || n.id === cleanId || n.notificationId === cleanId) {
              n.read = true;
              n.isRead = true;
            }
          });
          localStorage.setItem(cleanKey, JSON.stringify(userNotifs));
        }
      }
    }
  } catch {}
  if (cleanId) {
    try {
      const activeHeaders = getActiveMastiUserHeaders();
      const actor = String(ownerId || activeHeaders['x-user-id'] || '').trim();
      const res = await fetch(`${API_BASE}/api/v1/social/notifications/read/${encodeURIComponent(cleanId)}`, {
        method: 'POST',
        headers: apiHeaders(actor ? { 'x-user-id': actor } : {}),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data) {
        return { success: true, ...data };
      }
    } catch (err) {
      console.warn('[MastiBase API] Could not mark notification read:', err);
    }
  }
  return { success: true };
};

export const markMastiBaseAllNotificationsRead = async (ownerId?: string) => {
  const activeHeaders = getActiveMastiUserHeaders();
  const targetOwner = String(ownerId || activeHeaders['x-user-id'] || '').trim();
  if (!targetOwner) return { success: false };
  try {
    const cleanKey = `@masti_notifs_${targetOwner.toLowerCase().replace(/^@+/, '')}`;
    const rawUser = localStorage.getItem(cleanKey);
    if (rawUser) {
      const userNotifs = JSON.parse(rawUser);
      if (Array.isArray(userNotifs)) {
        const idsToMark: string[] = [];
        userNotifs.forEach((n: any) => {
          n.read = true;
          n.isRead = true;
          const nid = String(n.notificationId || n.id || '').trim();
          if (nid) idsToMark.push(nid);
        });
        if (idsToMark.length > 0) markLocalReadNotificationIds(idsToMark);
        localStorage.setItem(cleanKey, JSON.stringify(userNotifs));
      }
    }
  } catch {}
  try {
    const res = await fetch(
      `${API_BASE}/api/v1/social/notifications/read-all/${encodeURIComponent(targetOwner)}`,
      {
        method: 'POST',
        headers: apiHeaders({ 'x-user-id': targetOwner }),
      },
    );
    const data = await res.json().catch(() => null);
    if (res.ok && data) {
      return { success: true, ...data };
    }
  } catch (err) {
    console.warn('[MastiBase API] Could not mark all notifications read:', err);
  }
  return { success: true };
};

export const deleteMastiBaseNotifications = async (
  ownerIds: string[],
  notificationIds: string[],
  dismissedItems: any[] = [],
  remainingNotifications: any[] = [],
): Promise<{ success: boolean; deletedAliases: string[] }> => {
  const cleanIds = Array.from(
    new Set(
      [
        ...(Array.isArray(notificationIds) ? notificationIds : []),
        ...dismissedItems.flatMap((it) => [
          it?.notificationId,
          it?.id,
          it?._id,
          ...(Array.isArray(it?._mergedIds) ? it._mergedIds : []),
        ]),
      ]
        .map((id) => String(id || '').trim().replace(/^fs_/, ''))
        .filter((id) => Boolean(id) && id !== 'undefined' && id !== 'null'),
    ),
  );

  if (cleanIds.length > 0) {
    markLocalDismissedNotificationIds(cleanIds);
  }
  if (dismissedItems.length > 0) {
    markLocalDismissedNotificationSignatures(dismissedItems);
  }

  const dismissedIdsSet = getLocalDismissedNotificationIds();
  const dismissedSigs = getLocalDismissedNotificationSignatures();

  const itemRecipientAliases = dismissedItems.flatMap((it) => [
    it?.recipientId,
    it?.videoOwnerId,
    ...(Array.isArray(it?.recipientAliases) ? it.recipientAliases : []),
  ]);

  const rawAliases = Array.from(
    new Set(
      [
        ...(Array.isArray(ownerIds) ? ownerIds : []),
        ...itemRecipientAliases,
        ...getCachedMastiBaseAliases([...(ownerIds || []), ...itemRecipientAliases]),
      ]
        .map((v) => String(v || '').trim().replace(/^@+(?=[^@]+$)/, ''))
        .filter((v) => Boolean(v) && !isPlaceholderActorValue(v)),
    ),
  );

  // Strip dismissed items from every @masti_notifs_* localStorage cache
  try {
    if (typeof localStorage !== 'undefined') {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || !key.startsWith('@masti_notifs_')) continue;
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            const filtered = parsed.filter(
              (item) => item && !isMastiBaseNotificationDismissed(item, dismissedIdsSet, dismissedSigs),
            );
            if (filtered.length !== parsed.length) {
              localStorage.setItem(key, JSON.stringify(filtered));
            }
          }
        } catch {}
      }
    }
  } catch {}

  const resolvedMore = await resolveMastiBaseOwnerAliases(rawAliases).catch(() => rawAliases);
  const allDeleteCandidates = Array.from(
    new Set(
      [...rawAliases, ...resolvedMore]
        .map((v) => String(v || '').trim().replace(/^@+/, ''))
        .filter((v) => Boolean(v) && !isPlaceholderActorValue(v)),
    ),
  ).sort((a, b) => {
    const rank = (v: string) => (v.startsWith('usr_') ? 0 : v.includes('@') ? 1 : v.length >= 20 ? 2 : 3);
    return rank(a) - rank(b);
  });

  // Preserve any non-dismissed notifications locally before clearing MastiBase user inbox
  if (Array.isArray(remainingNotifications) && remainingNotifications.length > 0) {
    preserveMastiBaseNotificationsLocally(allDeleteCandidates, remainingNotifications);
  }

  const deletedAliases: string[] = [];
  const idsToDelete = cleanIds.slice(0, 15);

  if (idsToDelete.length > 0) {
    await Promise.allSettled(
      allDeleteCandidates
        .filter((a) => !/^user_[a-z0-9]{6,}$/i.test(a) || a.startsWith('usr_'))
        .slice(0, 10)
        .map(async (alias) => {
          let anyOk = false;
          for (const targetId of idsToDelete) {
            try {
              const qs = `?notificationId=${encodeURIComponent(targetId)}`;
              const res = await fetch(
                `${API_BASE}/api/v1/social/notifications/${encodeURIComponent(alias)}${qs}`,
                {
                  method: 'DELETE',
                  headers: apiHeaders({ 'x-user-id': alias }),
                  body: JSON.stringify({
                    notificationId: targetId,
                    id: targetId,
                    notificationIds: cleanIds,
                  }),
                },
              );
              if (res.ok) {
                anyOk = true;
              }
            } catch {}
          }
          if (anyOk) {
            deletedAliases.push(alias);
          }
        }),
    );
  }

  return { success: deletedAliases.length > 0, deletedAliases };
};

export const createMastiBaseNotification = async (targetIdOrPayload: any, notificationArg?: any) => {
  const isObj = typeof targetIdOrPayload === 'object' && targetIdOrPayload !== null;
  const payload = isObj ? targetIdOrPayload : (notificationArg || {});
  const rawRecipientCandidates = [
    isObj ? payload.recipientId : targetIdOrPayload,
    payload.videoOwnerId,
    ...(Array.isArray(payload.recipientAliases) ? payload.recipientAliases : []),
  ]
    .map((v) => String(v || '').trim())
    .filter(Boolean);
  const targetId = String(rawRecipientCandidates[0] || '').trim();
  const cleanTarget = targetId.toLowerCase().replace(/^@+/, '');

  const rawSenderId = String(payload.senderId || payload.fromUserId || payload.actorId || '').trim();
  const cleanSender = rawSenderId.toLowerCase().replace(/^@+/, '');

  if (
    !cleanTarget ||
    !cleanSender ||
    isPlaceholderActorValue(cleanTarget) ||
    isPlaceholderActorValue(cleanSender)
  ) {
    return { success: true, skipped: true };
  }

  const notifType = String(payload.type || 'activity').trim().toLowerCase();
  const isSocial = SOCIAL_MB_NOTIF_TYPES.has(notifType);
  const normRecAliases = Array.from(
    new Set(
      rawRecipientCandidates
        .map(normalizeMbNotifKey)
        .filter((k) => Boolean(k) && k !== 'all' && !isPlaceholderActorValue(k)),
    ),
  );

  // 1. Never notify oneself on social actions (allow Official Admin system notices)
  if (
    isSocial &&
    (cleanTarget === cleanSender || normRecAliases.includes(cleanSender))
  ) {
    return { success: true, skipped: true };
  }

  const notifId = payload.notificationId || payload.id || 'notif_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
  const fromUserName = payload.senderName || payload.fromUserName || payload.userName || rawSenderId;
  const fromProfilePic = payload.senderAvatar || payload.fromProfilePic || payload.profilePic || payload.avatar || '';
  const finalRecipientAliases = normRecAliases.length > 0 ? normRecAliases : [cleanTarget];

  const newNotif: Record<string, any> = {
    notificationId: notifId,
    id: notifId,
    type: payload.type || 'activity',
    title: payload.title || '',
    message: payload.message || '',
    senderId: cleanSender,
    senderName: fromUserName,
    senderAvatar: fromProfilePic,
    fromUserId: `@${cleanSender}`,
    fromUserName,
    fromProfilePic,
    avatar: fromProfilePic,
    profilePic: fromProfilePic,
    videoId: payload.videoId ? String(payload.videoId) : '',
    videoOwnerId: String(payload.videoOwnerId || cleanTarget).trim().toLowerCase().replace(/^@+/, ''),
    recipientId: cleanTarget,
    recipientAliases: finalRecipientAliases,
    comment: payload.comment || '',
    isRead: false,
    read: false,
    createdAt: payload.createdAt || new Date().toISOString(),
  };

  // Persist supported admin/system/monetization notifications on MastiBase backend
  const shouldPersistOnServer =
    SYSTEM_ADMIN_NOTIF_TYPES.has(notifType) && Boolean(newNotif.title || newNotif.message);
  if (shouldPersistOnServer) {
    try {
      const resolvedAliases = await resolveMastiBaseOwnerAliases([
        ...rawRecipientCandidates,
        ...finalRecipientAliases,
      ]).catch(() => finalRecipientAliases);
      const serverRecipientId =
        resolvedAliases.find((a) => a.startsWith('usr_') && a !== 'usr_anonymous') ||
        resolvedAliases.find((a) => a.includes('@') && !/@(masti\.in|mastiapp\.io|phone\.firebase\.masti\.in)$/i.test(a)) ||
        rawRecipientCandidates.find((a) => !isPlaceholderActorValue(a)) ||
        cleanTarget;

      const serverType = notifType === 'monetization' || notifType === 'monetize' ? 'monetization' : 'system';
      if (serverRecipientId && !isPlaceholderActorValue(serverRecipientId)) {
        const res = await fetch(`${API_BASE}/api/v1/social/notifications/create`, {
          method: 'POST',
          headers: apiHeaders({ 'x-user-id': serverRecipientId }),
          body: JSON.stringify({
            userId: serverRecipientId,
            type: serverType,
            title: String(newNotif.title || 'Masti Video Official'),
            message: String(newNotif.message || newNotif.title || ''),
          }),
        });
        const serverJson = await res.json().catch(() => null);
        const createdServerId = String(serverJson?.data?.id || serverJson?.id || '').trim();
        if (createdServerId) {
          newNotif.notificationId = createdServerId;
          newNotif.id = createdServerId;
        }
      }
    } catch (err) {
      console.warn('[MastiBase API] Could not persist notification to server:', err);
    }
  }

  try {
    for (const aliasKey of finalRecipientAliases) {
      if (!aliasKey || isPlaceholderActorValue(aliasKey)) continue;
      const cleanKey = `@masti_notifs_${aliasKey}`;
      const rawUser = localStorage.getItem(cleanKey);
      const userNotifs: any[] = rawUser ? JSON.parse(rawUser) : [];
      const isUserDuplicate = userNotifs.some((n: any) =>
        n.type === newNotif.type &&
        String(n.videoId || '') === String(newNotif.videoId || '') &&
        String(n.senderId || n.fromUserId || '').toLowerCase().replace(/^@+/, '') === cleanSender &&
        (newNotif.type !== 'comment' || n.comment === newNotif.comment) &&
        (isSocial || (String(n.title || '') === String(newNotif.title || '') && String(n.message || '') === String(newNotif.message || ''))) &&
        (!n.isRead && !n.read)
      );
      if (!isUserDuplicate) {
        userNotifs.unshift(newNotif);
        localStorage.setItem(cleanKey, JSON.stringify(userNotifs.slice(0, 50)));
      }
    }
  } catch {}

  return { success: true, notification: newNotif };
};

const MASTI_UID_MAP_PREFIX = '@masti_uid_map_';
const MASTI_ALIAS_MAP_PREFIX = '@masti_alias_map_';
const MASTI_PLACEHOLDER_ALIAS_SET = new Set([
  'all',
  'local_user',
  'user',
  'newuser',
  'creator',
  'you',
  'usr_anonymous',
  'anonymous',
  'masti creator',
]);

const normalizeMastiAliasKey = (val: unknown): string =>
  String(val ?? '').trim().replace(/^@+/, '').toLowerCase();

export const saveMastiBaseUidMapping = (
  aliases: Array<string | null | undefined>,
  resolvedProfile?: {
    id?: string | null;
    mastiBaseUserId?: string | null;
    email?: string | null;
    username?: string | null;
    userId?: string | null;
  },
) => {
  try {
    if (typeof localStorage === 'undefined') return;
    const allAliases = Array.from(
      new Set(
        [
          ...aliases,
          resolvedProfile?.id,
          resolvedProfile?.mastiBaseUserId,
          resolvedProfile?.email,
          resolvedProfile?.username,
          resolvedProfile?.userId,
        ]
          .map(normalizeMastiAliasKey)
          .filter(
            (k) =>
              Boolean(k) &&
              !MASTI_PLACEHOLDER_ALIAS_SET.has(k) &&
              !isNonActorMastiRowId(k),
          ),
      ),
    );
    if (allAliases.length === 0) return;

    const canonicalMbId = [resolvedProfile?.mastiBaseUserId, resolvedProfile?.id, ...allAliases]
      .map(normalizeMastiAliasKey)
      .find((k) => k.startsWith('usr_') && k !== 'usr_anonymous');

    const isRealEmailAlias = (k: string) =>
      k.includes('@') &&
      !k.endsWith('@masti.in') &&
      !k.endsWith('@mastiapp.io') &&
      !k.endsWith('@phone.firebase.masti.in');

    const targetRealEmail = [resolvedProfile?.email, ...aliases]
      .map(normalizeMastiAliasKey)
      .find(isRealEmailAlias);

    const sanitizedInputAliases = allAliases.filter((k) => {
      if (canonicalMbId && k.startsWith('usr_') && k !== 'usr_anonymous' && k !== canonicalMbId) {
        return false;
      }
      if (targetRealEmail && isRealEmailAlias(k) && k !== targetRealEmail) {
        return false;
      }
      return true;
    });
    if (sanitizedInputAliases.length === 0) return;

    const mergedSet = new Set<string>(sanitizedInputAliases);
    sanitizedInputAliases.forEach((alias) => {
      try {
        const raw = localStorage.getItem(`${MASTI_ALIAS_MAP_PREFIX}${alias}`);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            const parsedKeys = parsed.map(normalizeMastiAliasKey).filter(Boolean);
            const conflictEmail = targetRealEmail
              ? parsedKeys.find((k) => isRealEmailAlias(k) && k !== targetRealEmail)
              : undefined;
            const conflictUsrId = canonicalMbId
              ? parsedKeys.find(
                  (k) => k.startsWith('usr_') && k !== 'usr_anonymous' && k !== canonicalMbId,
                )
              : undefined;
            if (!conflictEmail && !conflictUsrId) {
              parsedKeys.forEach((k) => mergedSet.add(k));
            }
          }
        }
      } catch {}
    });

    const finalAliases = Array.from(mergedSet);
    finalAliases.forEach((alias) => {
      try {
        localStorage.setItem(`${MASTI_ALIAS_MAP_PREFIX}${alias}`, JSON.stringify(finalAliases));
        if (canonicalMbId) {
          localStorage.setItem(`${MASTI_UID_MAP_PREFIX}${alias}`, canonicalMbId);
        }
      } catch {}
    });
  } catch {}
};

export const getCachedMastiBaseAliases = (aliases: Array<string | null | undefined>): string[] => {
  const result = new Set<string>();
  const seed = aliases
    .map(normalizeMastiAliasKey)
    .filter((k) => Boolean(k) && !MASTI_PLACEHOLDER_ALIAS_SET.has(k) && !isNonActorMastiRowId(k));

  const isRealEmailKey = (k: string) =>
    k.includes('@') &&
    !k.endsWith('@masti.in') &&
    !k.endsWith('@mastiapp.io') &&
    !k.endsWith('@phone.firebase.masti.in');
  const seedUsrIds = new Set(seed.filter((k) => k.startsWith('usr_') && k !== 'usr_anonymous'));
  const seedRealEmails = new Set(seed.filter(isRealEmailKey));

  seed.forEach((k) => {
    result.add(k);
    try {
      if (typeof localStorage === 'undefined') return;
      const mappedUid = normalizeMastiAliasKey(localStorage.getItem(`${MASTI_UID_MAP_PREFIX}${k}`));
      if (
        mappedUid &&
        !MASTI_PLACEHOLDER_ALIAS_SET.has(mappedUid) &&
        !isNonActorMastiRowId(mappedUid) &&
        (seedUsrIds.size === 0 || !mappedUid.startsWith('usr_') || seedUsrIds.has(mappedUid))
      ) {
        result.add(mappedUid);
      }
      const rawGroup = localStorage.getItem(`${MASTI_ALIAS_MAP_PREFIX}${k}`);
      if (rawGroup) {
        const parsed = JSON.parse(rawGroup);
        if (Array.isArray(parsed)) {
          const cleanGroup = parsed
            .map(normalizeMastiAliasKey)
            .filter((x) => Boolean(x) && !MASTI_PLACEHOLDER_ALIAS_SET.has(x) && !isNonActorMastiRowId(x));
          const groupConflictsUsr =
            seedUsrIds.size > 0 &&
            cleanGroup.some((x) => x.startsWith('usr_') && x !== 'usr_anonymous' && !seedUsrIds.has(x));
          const groupConflictsEmail =
            seedRealEmails.size > 0 &&
            cleanGroup.some((x) => isRealEmailKey(x) && !seedRealEmails.has(x));
          if (!groupConflictsUsr && !groupConflictsEmail) {
            cleanGroup.forEach((x) => result.add(x));
          }
        }
      }
    } catch {}
  });

  return Array.from(result);
};

export const resolveMastiBaseOwnerAliases = async (
  aliases: Array<string | null | undefined>,
): Promise<string[]> => {
  const cached = getCachedMastiBaseAliases(aliases);
  if (cached.length === 0) return [];
  const hasRealMastiBaseId = cached.some((a) => a.startsWith('usr_') && a !== 'usr_anonymous');
  if (hasRealMastiBaseId) return cached;

  const lookupCandidates = cached
    .filter((a) => a.includes('@') || (!/^user_[a-z0-9]{6,}$/i.test(a) && a.length >= 3))
    .sort((a, b) => (a.includes('@') ? 0 : 1) - (b.includes('@') ? 0 : 1))
    .slice(0, 2);

  await Promise.all(
    lookupCandidates.map(async (cand) => {
      try {
        const profile = await getMastiBaseProfile(cand);
        if (profile) {
          saveMastiBaseUidMapping([cand, ...cached], {
            id: profile.id,
            mastiBaseUserId: profile.mastiBaseUserId,
            email: profile.email,
            username: profile.username,
            userId: profile.userId,
          });
        }
      } catch {}
    }),
  );

  return getCachedMastiBaseAliases([...cached, ...aliases]);
};

export const followMastiBaseCreator = async (followerIdOrPayload: any, followingIdArg?: string) => {
  const isObj = typeof followerIdOrPayload === 'object' && followerIdOrPayload !== null;
  const rawFollowerId = String(isObj ? (followerIdOrPayload.followerId || followerIdOrPayload.userId || '') : (followerIdOrPayload || '')).trim();
  const rawFollowingId = String(isObj ? (followerIdOrPayload.followingId || followerIdOrPayload.creatorId || followerIdOrPayload.targetId || '') : (followingIdArg || '')).trim();
  const followerId = rawFollowerId.includes('@') && rawFollowerId.includes('.') ? rawFollowerId.toLowerCase() : rawFollowerId;
  const followingId = rawFollowingId.includes('@') && rawFollowingId.includes('.') ? rawFollowingId.toLowerCase() : rawFollowingId;
  const followerName = isObj ? (followerIdOrPayload.followerName || followerIdOrPayload.userName || followerIdOrPayload.name || '') : '';
  const followerAvatar = isObj ? (followerIdOrPayload.followerAvatar || followerIdOrPayload.userAvatar || followerIdOrPayload.avatarUrl || '') : '';

  const action = isObj ? (followerIdOrPayload.action || (followerIdOrPayload.isFollowing === false ? 'unfollow' : 'follow')) : 'follow';

  if (
    !followerId ||
    !followingId ||
    followerId.toLowerCase() === 'usr_anonymous' ||
    followerId.toLowerCase() === 'guest' ||
    followingId.toLowerCase() === 'usr_anonymous' ||
    followingId.toLowerCase() === 'guest'
  ) {
    return {
      success: false,
      error: 'Valid account identity required.',
      isFollowing: action !== 'unfollow',
      followerId,
      followingId,
      fromFallback: true,
    };
  }

  try {
    const res = await fetch(`${API_BASE}/api/v1/social/follow`, {
      method: 'POST',
      headers: apiHeaders({
        'x-user-id': followerId,
        ...(followerName ? { 'x-user-name': String(followerName) } : {}),
      }),
      body: JSON.stringify({
        followerId,
        followingId,
        action,
        isFollowing: action !== 'unfollow',
        ...(followerName ? { followerName, userName: followerName } : {}),
        ...(followerAvatar ? { followerAvatar, userAvatar: followerAvatar } : {}),
      }),
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data && data.success !== false) {
      return {
        ...normalizeMastiBaseActionResponse(data),
        fromFallback: false,
      };
    }
    return {
      success: false,
      error: data?.error || data?.message || `HTTP ${res.status}`,
      fromFallback: false,
    };
  } catch (err) {
    console.warn('[MastiBase API] Follow sync failed:', err);
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Network error updating follow',
      followerId,
      followingId,
      fromFallback: true,
    };
  }
};

const normalizeSocialFollowListItem = (raw: any, targetUserId: string, side: 'followers' | 'following') => {
  if (!raw || typeof raw !== 'object') return null;
  const userSub = raw.user && typeof raw.user === 'object' ? raw.user : null;
  const sideIdCandidates =
    side === 'followers'
      ? [raw.followerId, raw.followerUid, raw.followerUserId, raw.followerEmail, userSub?.id, userSub?.mastiBaseUserId, userSub?.email, userSub?.username]
      : [raw.followingId, raw.followeeBackendId, raw.followeeId, raw.followeeUserId, raw.followingEmail, raw.followeeEmail, userSub?.id, userSub?.mastiBaseUserId, userSub?.email, userSub?.username];
  const rawId =
    sideIdCandidates
      .map((v) => String(v ?? '').trim())
      .find((v) => Boolean(v) && !isNonActorMastiRowId(v)) || '';

  const sideUsernameRaw = String(
    (side === 'followers' ? raw.followerUsername : raw.followingUsername || raw.followeeUsername) ||
      userSub?.username ||
      userSub?.userName ||
      raw.username ||
      '',
  )
    .trim()
    .replace(/^@+/, '');
  const rawUsername = sideUsernameRaw && !isNonActorMastiRowId(sideUsernameRaw) ? sideUsernameRaw : '';

  const sideEmailRaw = String(
    (side === 'followers' ? raw.followerEmail : raw.followingEmail || raw.followeeEmail) ||
      userSub?.email ||
      (rawId.includes('@') && rawId.includes('.') ? rawId : ''),
  ).trim();
  const rawEmail = sideEmailRaw && !isNonActorMastiRowId(sideEmailRaw) ? sideEmailRaw : '';

  const sideNameRaw = String(
    (side === 'followers' ? raw.followerName : raw.followingName || raw.followeeName) ||
      userSub?.name ||
      userSub?.displayName ||
      raw.name ||
      '',
  ).trim();
  const rawNameClean = sideNameRaw && !isNonActorMastiRowId(sideNameRaw) ? sideNameRaw : '';

  const targetIsAdmin = isMasterCreatorAdminIdentity(targetUserId);
  const targetCleanNorm = String(targetUserId ?? '').trim().replace(/^@+/, '').toLowerCase();
  const rawIdNorm = rawId.replace(/^@+/, '').toLowerCase();
  const rawActorIsAdmin = targetIsAdmin
    ? isMasterCreatorAdminIdentity(rawId, rawEmail, rawUsername, userSub?.id, userSub?.email, userSub?.username)
    : isMasterCreatorAdminIdentity(rawId, rawEmail, rawUsername, rawNameClean, userSub?.id, userSub?.email, userSub?.username);

  const isTargetLeakedLabel = (cand: string): boolean => {
    if (!cand || rawActorIsAdmin) return false;
    if (targetIsAdmin && isMasterCreatorAdminIdentity(cand)) return true;
    const candNorm = cand.trim().replace(/^@+/, '').toLowerCase();
    return Boolean(targetCleanNorm && rawIdNorm && rawIdNorm !== targetCleanNorm && candNorm === targetCleanNorm);
  };

  // Guard against MastiBase rows where target's or admin's display name is echoed in actor name/username
  const safeActorNameRaw = isTargetLeakedLabel(rawNameClean) ? '' : rawNameClean;
  const safeActorUsernameRaw = isTargetLeakedLabel(rawUsername) ? '' : rawUsername;

  const rawAvatarInput =
    (side === 'followers' ? (raw.followerAvatar || raw.followerPic) : (raw.followingAvatar || raw.followeeAvatar || raw.followeePic)) ||
    userSub?.avatarUrl ||
    userSub?.profileImage ||
    raw.avatarUrl ||
    raw.profileImage ||
    '';

  if (rawActorIsAdmin) {
    const adminPerm = readMasterAdminPermanentProfile();
    const adminAvatar = resolveMasterAdminAvatar(rawAvatarInput, adminPerm?.profileImage);
    const adminAliases = Array.from(
      new Set(
        MASTER_CREATOR_ADMIN_LEGACY_ALIASES.map((v) =>
          String(v ?? '').trim().replace(/^@+/, '').toLowerCase(),
        ).filter(Boolean),
      ),
    );
    const targetClean = String(targetUserId || '').trim().replace(/^@+/, '').toLowerCase();
    const targetHandle = targetUserId.startsWith('@') || targetUserId.includes('@') ? targetUserId : `@${targetClean}`;
    if (side === 'followers') {
      return {
        id: String(raw.id || `${MASTER_CREATOR_ADMIN_USERNAME}__${targetClean}`),
        followerId: MASTER_CREATOR_ADMIN_HANDLE,
        followerUserId: MASTER_CREATOR_ADMIN_HANDLE,
        followerName: MASTER_CREATOR_ADMIN_DISPLAY_NAME,
        followerPic: adminAvatar,
        followerEmail: MASTER_CREATOR_ADMIN_EMAIL,
        followerUid: MASTER_CREATOR_ADMIN_MASTIBASE_ID,
        followerVerified: true,
        followerAliases: adminAliases,
        followeeId: targetHandle,
        followeeAliases: [targetClean].filter(Boolean),
        createdAt: String(raw.createdAt || new Date().toISOString()),
        updatedAt: String(raw.updatedAt || raw.createdAt || new Date().toISOString()),
        source: 'mastibase',
      };
    }
    return {
      id: String(raw.id || `${targetClean}__${MASTER_CREATOR_ADMIN_USERNAME}`),
      followerId: targetHandle,
      followerUserId: targetHandle,
      followerAliases: [targetClean].filter(Boolean),
      followeeId: MASTER_CREATOR_ADMIN_HANDLE,
      followeeBackendId: MASTER_CREATOR_ADMIN_MASTIBASE_ID,
      followeeEmail: MASTER_CREATOR_ADMIN_EMAIL,
      followeeName: MASTER_CREATOR_ADMIN_DISPLAY_NAME,
      followeePic: adminAvatar,
      followeeVerified: true,
      followeeAliases: adminAliases,
      createdAt: String(raw.createdAt || new Date().toISOString()),
      updatedAt: String(raw.updatedAt || raw.createdAt || new Date().toISOString()),
      source: 'mastibase',
    };
  }

  const cachedForRawId =
    rawId && (/^usr_/i.test(rawId) || (rawId.length >= 20 && !/\s/.test(rawId)))
      ? getCachedMastiBaseAliases([rawId, rawEmail])
      : [];
  const cachedUsername =
    cachedForRawId.find(
      (a) =>
        a &&
        !isInternalMastiRecordId(a) &&
        !a.includes('@') &&
        !isPlaceholderMastiHandle(a) &&
        a.length < 28 &&
        !/^[a-z0-9]{24,}$/i.test(a),
    ) || '';

  const effectiveUsername = safeActorUsernameRaw || cachedUsername;
  const rawHandleCanon =
    effectiveUsername
      ? resolveCanonicalMastiUserIdentity({
          id: rawId,
          mastiBaseUserId: rawId.startsWith('usr_') ? rawId : undefined,
          email: rawEmail,
          username: effectiveUsername,
          name: safeActorNameRaw,
        })
      : rawId && !isInternalMastiRecordId(rawId)
        ? resolveCanonicalMastiUserIdentity({
            id: rawId,
            email: rawEmail,
            userId: rawId,
            name: safeActorNameRaw,
          })
        : null;

  const handle = rawHandleCanon
    ? rawHandleCanon.handle
    : (rawEmail || (rawId && !isNonActorMastiRowId(rawId) ? rawId : ''));
  if (!handle) return null;

  const displayName = rawHandleCanon
    ? rawHandleCanon.displayName
    : (safeActorNameRaw && !isInternalMastiRecordId(safeActorNameRaw)
        ? safeActorNameRaw.replace(/^@+/, '').trim()
        : handle.replace(/^@+/, ''));

  const rawAvatar = normalizeMastiAvatarUrl(rawAvatarInput);
  const cleanAvatar = isDefaultMasterAdminAvatar(rawAvatar) ? '' : rawAvatar;

  const explicitSideUid = String(
    (side === 'followers'
      ? (raw.followerUid || raw.followerFirebaseUid)
      : (raw.followeeBackendId || raw.followingUid || raw.followeeUid || raw.followingFirebaseUid)) ||
      userSub?.firebaseUid ||
      '',
  ).trim();

  const actorBackendId =
    [
      side === 'followers' ? raw.followerUid : raw.followeeBackendId,
      userSub?.mastiBaseUserId,
      userSub?.id,
      rawId.startsWith('usr_') || (rawId.length >= 20 && !/\s/.test(rawId)) ? rawId : '',
      explicitSideUid,
    ]
      .map((v) => String(v ?? '').trim())
      .find((v) => Boolean(v) && !isNonActorMastiRowId(v) && v.toLowerCase() !== 'usr_anonymous') || undefined;

  const aliases = Array.from(
    new Set(
      [rawId, effectiveUsername, rawEmail, handle, actorBackendId, explicitSideUid]
        .map((v) => String(v ?? '').trim().replace(/^@+/, '').toLowerCase())
        .filter((k) => Boolean(k) && !isNonActorMastiRowId(k)),
    ),
  );
  const targetClean = String(targetUserId || '').trim().replace(/^@+/, '').toLowerCase();
  const targetHandle = targetUserId.startsWith('@') || targetUserId.includes('@') ? targetUserId : `@${targetClean}`;
  const isVerified = parseMastiBaseVerifiedFlag(
    (side === 'followers' ? raw.followerVerified : raw.followingVerified) ?? userSub?.isVerified ?? raw.isVerified,
  );
  if (side === 'followers') {
    return {
      id: String(raw.id || `${aliases[0]}__${targetClean}`),
      followerId: handle,
      followerUserId: handle,
      followerName: displayName || handle,
      followerPic: cleanAvatar,
      followerEmail: rawEmail || undefined,
      followerUid: actorBackendId,
      followerVerified: isVerified,
      followerAliases: aliases,
      followeeId: targetHandle,
      followeeAliases: [targetClean].filter(Boolean),
      createdAt: String(raw.createdAt || new Date().toISOString()),
      updatedAt: String(raw.updatedAt || raw.createdAt || new Date().toISOString()),
      source: 'mastibase',
    };
  }
  return {
    id: String(raw.id || `${targetClean}__${aliases[0]}`),
    followerId: targetHandle,
    followerUserId: targetHandle,
    followerAliases: [targetClean].filter(Boolean),
    followeeId: handle,
    followeeBackendId: actorBackendId,
    followeeEmail: rawEmail || undefined,
    followeeName: displayName || handle,
    followeePic: cleanAvatar,
    followeeVerified: isVerified,
    followeeAliases: aliases,
    createdAt: String(raw.createdAt || new Date().toISOString()),
    updatedAt: String(raw.updatedAt || raw.createdAt || new Date().toISOString()),
    source: 'mastibase',
  };
};

const isTargetMatchingActiveUser = (targetIdentifier: string): boolean => {
  const cleanTarget = String(targetIdentifier || '').trim().replace(/^@+/, '').toLowerCase();
  if (!cleanTarget) return false;
  const activeTokens = new Set<string>();
  const addToken = (val: unknown) => {
    const s = String(val ?? '').trim().replace(/^@+/, '').toLowerCase();
    if (s) activeTokens.add(s);
  };
  if (activeMastiUserContext) {
    addToken(activeMastiUserContext.mastiBaseUserId);
    addToken(activeMastiUserContext.userId);
    addToken(activeMastiUserContext.email);
    addToken(activeMastiUserContext.uid);
    addToken(activeMastiUserContext.userName);
  }
  if (typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem('@masti_current_user');
      if (raw) {
        const cur = JSON.parse(raw);
        if (cur && typeof cur === 'object') {
          addToken(cur.mastiBaseUserId);
          addToken(cur.email);
          addToken(cur.uid);
          addToken(cur.userId);
          addToken(cur.username);
        }
      }
    } catch {}
  }
  return activeTokens.has(cleanTarget);
};

const buildPublicMastiHeaders = (
  queryId: string,
  baseHeaders: Record<string, string> = {},
): Record<string, string> => {
  const out: Record<string, string> = {};
  const xApiKey = baseHeaders['x-api-key'] || API_KEY;
  if (xApiKey) out['x-api-key'] = xApiKey;
  if (queryId) out['x-user-id'] = queryId;
  return out;
};

export const getMastiBaseFollowers = async (userId: string) => {
  const cleanId = String(userId || '').trim().replace(/^@+(?=[^@]+$)/, '');
  const queryId = isMasterCreatorAdminIdentity(cleanId) ? MASTER_CREATOR_ADMIN_MASTIBASE_ID : cleanId;
  if (!queryId) return { success: false, followers: [], total: 0, fromFallback: true };
  try {
    const baseHeaders = apiHeaders();
    const useOwnerHeaders = isTargetMatchingActiveUser(queryId) && Boolean(baseHeaders['Authorization']);
    const ownerHeaders = {
      ...baseHeaders,
      ...(baseHeaders['x-user-id'] ? {} : { 'x-user-id': queryId }),
    };
    const publicHeaders = buildPublicMastiHeaders(queryId, baseHeaders);
    const url = `${API_BASE}/api/v1/social/followers/${encodeURIComponent(queryId)}?_t=${Date.now()}`;
    let res = await fetch(url, {
      cache: 'no-store',
      headers: useOwnerHeaders ? ownerHeaders : publicHeaders,
    });
    let data = await res.json().catch(() => null);
    if (useOwnerHeaders && (res.status === 401 || res.status === 403 || !res.ok || !data || data.success === false)) {
      res = await fetch(url, {
        cache: 'no-store',
        headers: publicHeaders,
      });
      data = await res.json().catch(() => null);
    }
    if (res.ok && data && data.success !== false) {
      const rawList = Array.isArray(data)
        ? data
        : Array.isArray(data.followers)
          ? data.followers
          : Array.isArray(data.data?.followers)
            ? data.data.followers
            : Array.isArray(data.data)
              ? data.data
              : Array.isArray(data.list)
                ? data.list
                : Array.isArray(data.items)
                  ? data.items
                  : [];
      const mapped = rawList
        .map((item: any) => normalizeSocialFollowListItem(item, queryId, 'followers'))
        .filter(Boolean);
      const total = mapped.length;
      return {
        success: true,
        followers: mapped,
        total,
        fromFallback: false,
      };
    }
  } catch (err) {
    console.warn('[MastiBase API] Could not fetch followers list:', err);
  }
  return { success: false, followers: [], total: 0, fromFallback: true };
};

export const getMastiBaseFollowing = async (userId: string) => {
  const cleanId = String(userId || '').trim().replace(/^@+(?=[^@]+$)/, '');
  const queryId = isMasterCreatorAdminIdentity(cleanId) ? MASTER_CREATOR_ADMIN_MASTIBASE_ID : cleanId;
  if (!queryId) return { success: false, following: [], total: 0, fromFallback: true };
  try {
    const baseHeaders = apiHeaders();
    const useOwnerHeaders = isTargetMatchingActiveUser(queryId) && Boolean(baseHeaders['Authorization']);
    const ownerHeaders = {
      ...baseHeaders,
      ...(baseHeaders['x-user-id'] ? {} : { 'x-user-id': queryId }),
    };
    const publicHeaders = buildPublicMastiHeaders(queryId, baseHeaders);
    const url = `${API_BASE}/api/v1/social/following/${encodeURIComponent(queryId)}?_t=${Date.now()}`;
    let res = await fetch(url, {
      cache: 'no-store',
      headers: useOwnerHeaders ? ownerHeaders : publicHeaders,
    });
    let data = await res.json().catch(() => null);
    if (useOwnerHeaders && (res.status === 401 || res.status === 403 || !res.ok || !data || data.success === false)) {
      res = await fetch(url, {
        cache: 'no-store',
        headers: publicHeaders,
      });
      data = await res.json().catch(() => null);
    }
    if (res.ok && data && data.success !== false) {
      const rawList = Array.isArray(data)
        ? data
        : Array.isArray(data.following)
          ? data.following
          : Array.isArray(data.data?.following)
            ? data.data.following
            : Array.isArray(data.data)
              ? data.data
              : Array.isArray(data.list)
                ? data.list
                : Array.isArray(data.items)
                  ? data.items
                  : [];
      const mapped = rawList
        .map((item: any) => normalizeSocialFollowListItem(item, queryId, 'following'))
        .filter(Boolean);
      const total = mapped.length;
      return {
        success: true,
        following: mapped,
        total,
        fromFallback: false,
      };
    }
  } catch (err) {
    console.warn('[MastiBase API] Could not fetch following list:', err);
  }
  return { success: false, following: [], total: 0, fromFallback: true };
};

const normalizeProfileFollowLists = (params: {
  rawFollowersArr: any[] | null;
  rawFollowingArr: any[] | null;
  ownerId: string;
  ownerHandle: string;
  ownerName: string;
  ownerAvatar: string;
  ownerEmail?: string;
  ownerVerified: boolean;
  ownerAliases: string[];
}) => {
  const {
    rawFollowersArr,
    rawFollowingArr,
    ownerId,
    ownerHandle,
    ownerName,
    ownerAvatar,
    ownerEmail,
    ownerVerified,
    ownerAliases,
  } = params;

  const isGenericFollowLabel = (val: any) => {
    const s = String(val ?? '').trim().replace(/^@+/, '').toLowerCase();
    return (
      !s ||
      isNonActorMastiRowId(s) ||
      s === 'usr_anonymous' ||
      s === 'anonymous' ||
      s === 'guest' ||
      s === 'user' ||
      s === 'creator' ||
      s === 'someone' ||
      s === 'unknown' ||
      s === 'masti user' ||
      s === 'masti creator' ||
      s === 'new user' ||
      s === 'newuser'
    );
  };

  const isHardUserId = (v: any) => {
    const s = String(v ?? '').trim().toLowerCase();
    return Boolean(s && s.startsWith('usr_') && s !== 'usr_anonymous');
  };
  const isHardRealEmail = (v: any) => {
    const s = String(v ?? '').trim().toLowerCase();
    return Boolean(
      s &&
        s.includes('@') &&
        !s.endsWith('@masti.in') &&
        !s.endsWith('@mastiapp.io') &&
        !s.endsWith('@phone.firebase.masti.in'),
    );
  };
  const getMappedUsrForAlias = (aliasVal: string): string => {
    const clean = String(aliasVal ?? '').trim().replace(/^@+/, '').toLowerCase();
    if (!clean || isGenericFollowLabel(clean)) return '';
    const cached = getCachedMastiBaseAliases([clean]);
    return cached.find((a) => a.startsWith('usr_') && a !== 'usr_anonymous') || '';
  };

  const normalizeFollowActor = (raw: any, side: 'follower' | 'followee') => {
    if (!raw || typeof raw !== 'object') return null;
    if (side === 'followee') {
      const explicitRowFollower = [raw.followerId, raw.followerEmail, raw.followerUserId]
        .map((v) => String(v ?? '').trim().replace(/^@+/, '').toLowerCase())
        .filter((v) => Boolean(v) && !isGenericFollowLabel(v));
      const hasExplicitFollowee = Boolean(
        raw.followingId || raw.followeeId || raw.followeeUserId || raw.followingEmail || raw.followeeEmail,
      );
      if (
        explicitRowFollower.length > 0 &&
        hasExplicitFollowee &&
        ownerAliases.length > 0 &&
        !explicitRowFollower.some((k) => ownerAliases.includes(k))
      ) {
        return null;
      }
    }
    const prefix = side === 'follower' ? 'follower' : 'following';
    const altPrefix = side === 'follower' ? 'follower' : 'followee';
    const rawActorId =
      [
        raw[`${prefix}Id`],
        raw[`${altPrefix}Id`],
        raw[`${altPrefix}UserId`],
        raw[`${altPrefix}BackendId`],
        raw.actorId,
        raw.senderId,
        raw.fromUserId,
        raw.userId,
        !raw.followerId && !raw.followingId && !raw.followeeId ? raw.id : '',
      ]
        .map((v) => String(v ?? '').trim())
        .find((v) => Boolean(v) && !isNonActorMastiRowId(v)) || '';
    const rawUsernameField = String(
      raw[`${prefix}Username`] ??
        raw[`${altPrefix}Username`] ??
        raw[`${prefix}Handle`] ??
        raw[`${altPrefix}Handle`] ??
        raw.actorUsername ??
        raw.username ??
        '',
    ).trim();
    const rawEmailField = String(
      raw[`${prefix}Email`] ??
        raw[`${altPrefix}Email`] ??
        raw.actorEmail ??
        raw.email ??
        '',
    )
      .trim()
      .toLowerCase();
    const rawActorName = String(
      raw[`${prefix}Name`] ??
        raw[`${altPrefix}Name`] ??
        raw.actorName ??
        raw.senderName ??
        raw.fromUserName ??
        raw.name ??
        '',
    ).trim();
    const rawPic = normalizeMastiAvatarUrl(
      raw[`${prefix}Avatar`] ??
        raw[`${altPrefix}Avatar`] ??
        raw[`${altPrefix}Pic`] ??
        raw[`${prefix}Pic`] ??
        raw.actorAvatar ??
        raw.senderAvatar ??
        raw.avatarUrl ??
        raw.profileImage ??
        '',
    );
    const actorVerified = parseMastiBaseVerifiedFlag(
      raw[`${prefix}Verified`] ?? raw[`${altPrefix}Verified`] ?? raw.isVerified,
    );

    const anonActorId = isGenericFollowLabel(rawActorId);
    const hardActorId = !anonActorId ? rawActorId : '';
    const hardActorLower = hardActorId.toLowerCase();
    const isHardActorAdmin = Boolean(
      (hardActorId && isMasterCreatorAdminIdentity(hardActorId)) ||
        (isHardRealEmail(rawEmailField) && isMasterCreatorAdminIdentity(rawEmailField)),
    );

    if (isHardActorAdmin) {
      const adminPerm = readMasterAdminPermanentProfile();
      const adminAliases = Array.from(
        new Set(
          MASTER_CREATOR_ADMIN_LEGACY_ALIASES.map((v) =>
            String(v ?? '').trim().replace(/^@+/, '').toLowerCase(),
          ).filter(Boolean),
        ),
      );
      if (adminAliases.some((k) => ownerAliases.includes(k))) return null;
      return {
        canonicalHandle: MASTER_CREATOR_ADMIN_HANDLE,
        displayName: MASTER_CREATOR_ADMIN_DISPLAY_NAME,
        avatar: resolveMasterAdminAvatar(rawPic, adminPerm?.profileImage),
        email: MASTER_CREATOR_ADMIN_EMAIL,
        uid: MASTER_CREATOR_ADMIN_MASTIBASE_ID,
        verified: true,
        hardIds: [MASTER_CREATOR_ADMIN_MASTIBASE_ID, MASTER_CREATOR_ADMIN_EMAIL],
        softAliases: [
          MASTER_CREATOR_ADMIN_HANDLE.replace(/^@+/, '').toLowerCase(),
          'rajkalikumar8789',
          'masti video official',
        ],
        aliases: adminAliases,
        rowId: String(raw.id || '').trim(),
        createdAt: String(raw.createdAt || new Date().toISOString()),
        updatedAt: String(raw.updatedAt || raw.createdAt || new Date().toISOString()),
      };
    }

    const cachedForHardId = isHardUserId(hardActorId)
      ? getCachedMastiBaseAliases([hardActorId, rawEmailField])
      : [];
    const cachedHandleForHardId =
      cachedForHardId.find(
        (a) =>
          a &&
          !a.startsWith('usr_') &&
          !a.includes('@') &&
          !isGenericFollowLabel(a) &&
          a.length < 24 &&
          !/^[a-z0-9]{24,}$/i.test(a),
      ) || '';

    const isConflictingNameForHardId = (candidate: string): boolean => {
      if (!isHardUserId(hardActorId) || !candidate) return false;
      const mappedUsr = getMappedUsrForAlias(candidate);
      if (mappedUsr && mappedUsr !== hardActorLower) return true;
      if (cachedHandleForHardId) {
        const normCand = candidate.trim().replace(/^@+/, '').toLowerCase();
        if (normCand && normCand !== cachedHandleForHardId) return true;
      }
      return false;
    };

    const isOwnerLeakedLabel = (candidate: string): boolean => {
      const norm = candidate.trim().replace(/^@+/, '').toLowerCase();
      return Boolean(norm && ownerAliases.includes(norm));
    };

    const safeUsernameField =
      !isGenericFollowLabel(rawUsernameField) &&
      !isOwnerLeakedLabel(rawUsernameField) &&
      !isConflictingNameForHardId(rawUsernameField)
        ? rawUsernameField
        : '';
    const safeActorName =
      !isGenericFollowLabel(rawActorName) &&
      !isOwnerLeakedLabel(rawActorName) &&
      !isConflictingNameForHardId(rawActorName)
        ? rawActorName
        : '';

    const validHandleSource =
      safeUsernameField ||
      cachedHandleForHardId ||
      (hardActorId && !isHardUserId(hardActorId) && hardActorId.length <= 32 ? hardActorId : '') ||
      (safeActorName && !/\s/.test(safeActorName) ? safeActorName : '') ||
      (safeActorName ? safeActorName.replace(/\s+/g, '') : '') ||
      '';

    let canonicalHandle = '';
    if (validHandleSource) {
      canonicalHandle =
        validHandleSource.includes('@') && validHandleSource.includes('.')
          ? validHandleSource
          : `@${validHandleSource.replace(/^@+/, '')}`;
    } else if (rawEmailField && !rawEmailField.endsWith('@mastiapp.io')) {
      canonicalHandle = rawEmailField;
    } else if (hardActorId) {
      canonicalHandle = hardActorId;
    }

    if (!canonicalHandle) return null;

    const explicitUidRaw = String(raw[`${altPrefix}Uid`] || raw[`${prefix}Uid`] || '').trim();
    const explicitUid = isNonActorMastiRowId(explicitUidRaw) ? '' : explicitUidRaw;
    const actorBackendUid =
      hardActorId && (isHardUserId(hardActorId) || hardActorId.length >= 20)
        ? hardActorId
        : explicitUid && !isGenericFollowLabel(explicitUid)
          ? explicitUid
          : undefined;

    const hardIds = Array.from(
      new Set(
        [
          isHardUserId(hardActorId) ? hardActorLower : '',
          isHardUserId(actorBackendUid) ? String(actorBackendUid).toLowerCase() : '',
          isHardRealEmail(rawEmailField) ? rawEmailField : '',
          actorBackendUid && actorBackendUid.length >= 20 ? actorBackendUid.toLowerCase() : '',
        ].filter((k) => Boolean(k) && !isGenericFollowLabel(k)),
      ),
    );

    const softAliases = Array.from(
      new Set(
        [
          canonicalHandle,
          safeUsernameField,
          cachedHandleForHardId,
          !isHardUserId(hardActorId) ? hardActorId : '',
          safeActorName && !/\s/.test(safeActorName) ? safeActorName : '',
        ]
          .map((v) => String(v ?? '').trim().replace(/^@+/, '').toLowerCase())
          .filter((k) => Boolean(k) && !isGenericFollowLabel(k) && !hardIds.includes(k)),
      ),
    );

    const actorAliases = Array.from(new Set([...hardIds, ...softAliases]));

    const isSelfOwner =
      hardIds.length > 0
        ? hardIds.some((k) => ownerAliases.includes(k))
        : actorAliases.some((k) => ownerAliases.includes(k));
    if (isSelfOwner) return null;

    const displayName = safeActorName
      ? safeActorName.replace(/^@+/, '').trim()
      : canonicalHandle.replace(/^@+/, '');

    return {
      canonicalHandle,
      displayName: displayName || canonicalHandle.replace(/^@+/, ''),
      avatar: isDefaultMasterAdminAvatar(rawPic) && !isHardActorAdmin ? '' : rawPic,
      email: rawEmailField || undefined,
      uid: actorBackendUid,
      verified: actorVerified,
      hardIds,
      softAliases,
      aliases: actorAliases.length > 0 ? actorAliases : [canonicalHandle.replace(/^@+/, '').toLowerCase()],
      rowId: String(raw.id || '').trim(),
      createdAt: String(raw.createdAt || new Date().toISOString()),
      updatedAt: String(raw.updatedAt || raw.createdAt || new Date().toISOString()),
    };
  };

  const sortActorsHardFirst = (items: any[], side: 'follower' | 'followee') => {
    const prefix = side === 'follower' ? 'follower' : 'following';
    const altPrefix = side === 'follower' ? 'follower' : 'followee';
    return [...items].sort((a, b) => {
      const aId = String(a?.[`${prefix}Id`] ?? a?.[`${altPrefix}Id`] ?? a?.actorId ?? '').trim();
      const bId = String(b?.[`${prefix}Id`] ?? b?.[`${altPrefix}Id`] ?? b?.actorId ?? '').trim();
      const aHard = isHardUserId(aId) || isHardRealEmail(a?.[`${prefix}Email`] ?? a?.actorEmail) ? 1 : 0;
      const bHard = isHardUserId(bId) || isHardRealEmail(b?.[`${prefix}Email`] ?? b?.actorEmail) ? 1 : 0;
      if (bHard !== aHard) return bHard - aHard;
      const aTs = Date.parse(String(a?.updatedAt || a?.createdAt || '')) || 0;
      const bTs = Date.parse(String(b?.updatedAt || b?.createdAt || '')) || 0;
      return bTs - aTs;
    });
  };

  const dedupeActorRecords = (
    actors: Array<NonNullable<ReturnType<typeof normalizeFollowActor>>>,
  ) => {
    const seenHardIds = new Set<string>();
    const seenSoftKeys = new Set<string>();
    const out: Array<NonNullable<ReturnType<typeof normalizeFollowActor>>> = [];
    for (const actor of actors) {
      if (actor.hardIds.length > 0) {
        if (actor.hardIds.some((k) => seenHardIds.has(k))) continue;
        actor.hardIds.forEach((k) => seenHardIds.add(k));
        actor.softAliases.forEach((k) => seenSoftKeys.add(k));
        out.push(actor);
      } else {
        const softMatchKeys = [
          ...actor.softAliases,
          actor.canonicalHandle.replace(/^@+/, '').toLowerCase(),
        ].filter((k) => Boolean(k) && !isGenericFollowLabel(k));
        if (softMatchKeys.some((k) => seenSoftKeys.has(k))) continue;
        softMatchKeys.forEach((k) => seenSoftKeys.add(k));
        out.push(actor);
      }
    }
    return out;
  };

  const followerRawCombined = sortActorsHardFirst(
    Array.isArray(rawFollowersArr) ? rawFollowersArr : [],
    'follower',
  );
  const dedupedFollowerActors = dedupeActorRecords(
    followerRawCombined
      .map((item: any) => normalizeFollowActor(item, 'follower'))
      .filter((a): a is NonNullable<typeof a> => Boolean(a)),
  );
  const normalizedFollowers = dedupedFollowerActors.map((actor) => ({
    id: actor.rowId || `${actor.aliases[0]}__${ownerAliases[0] || ownerHandle.replace(/^@+/, '').toLowerCase()}`,
    followerId: actor.canonicalHandle,
    followerUserId: actor.canonicalHandle,
    followerName: actor.displayName,
    followerPic: actor.avatar,
    followerEmail: actor.email,
    followerUid: actor.uid,
    followerVerified: actor.verified,
    followerAliases: actor.aliases,
    followeeId: ownerHandle,
    followeeBackendId: ownerId || undefined,
    followeeEmail: ownerEmail,
    followeeName: ownerName,
    followeePic: ownerAvatar,
    followeeVerified: ownerVerified,
    followeeAliases: ownerAliases,
    createdAt: actor.createdAt,
    updatedAt: actor.updatedAt,
    source: 'mastibase',
  }));

  const followingRawSorted = sortActorsHardFirst(
    Array.isArray(rawFollowingArr) ? rawFollowingArr : [],
    'followee',
  );
  const dedupedFollowingActors = dedupeActorRecords(
    followingRawSorted
      .map((item: any) => normalizeFollowActor(item, 'followee'))
      .filter((a): a is NonNullable<typeof a> => Boolean(a)),
  );
  const normalizedFollowing = dedupedFollowingActors.map((target) => ({
    id: target.rowId || `${ownerAliases[0] || ownerHandle.replace(/^@+/, '').toLowerCase()}__${target.aliases[0]}`,
    followerId: ownerHandle,
    followerUserId: ownerHandle,
    followerName: ownerName,
    followerPic: ownerAvatar,
    followerEmail: ownerEmail,
    followerUid: ownerId || undefined,
    followerVerified: ownerVerified,
    followerAliases: ownerAliases,
    followeeId: target.canonicalHandle,
    followeeBackendId: target.uid,
    followeeEmail: target.email,
    followeeName: target.displayName,
    followeePic: target.avatar,
    followeeVerified: target.verified,
    followeeAliases: target.aliases,
    createdAt: target.createdAt,
    updatedAt: target.updatedAt,
    source: 'mastibase',
  }));

  return {
    hasFollowLists: Boolean(rawFollowersArr !== null || rawFollowingArr !== null),
    followers: normalizedFollowers,
    following: normalizedFollowing,
  };
};

export const getMastiBaseProfile = async (emailOrId: string) => {
  const cleanIdentifier = String(emailOrId || '').trim().replace(/^@+(?=[^@]+$)/, '');
  const isIdentifierAdmin = isMasterCreatorAdminIdentity(cleanIdentifier);
  const queryIdentifier = isIdentifierAdmin ? MASTER_CREATOR_ADMIN_MASTIBASE_ID : cleanIdentifier;
  if (!cleanIdentifier) {
    return {
      id: '',
      mastiBaseUserId: undefined,
      email: undefined,
      userId: '',
      username: '',
      name: 'Masti Creator',
      bio: '',
      followersCount: 0,
      followingCount: 0,
      postsCount: 0,
      views: 0,
      likes: 0,
      comments: 0,
      shares: 0,
      saves: 0,
      totalViews: 0,
      totalLikes: 0,
      totalComments: 0,
      totalShares: 0,
      totalSaves: 0,
      likesCount: 0,
      isVerified: false,
      avatarUrl: '',
      profileImage: '',
      avatar: '',
      socialLinks: {},
      monetization: null,
      monetizationEnabled: undefined,
    };
  }
  try {
    const baseHeaders = apiHeaders();
    const useOwnerHeaders = isTargetMatchingActiveUser(queryIdentifier) && Boolean(baseHeaders['Authorization']);
    const ownerHeaders = {
      ...baseHeaders,
      ...(baseHeaders['x-user-id'] ? {} : { 'x-user-id': queryIdentifier }),
    };
    const publicHeaders = buildPublicMastiHeaders(queryIdentifier, baseHeaders);
    const url = `${API_BASE}/api/v1/social/user/${encodeURIComponent(queryIdentifier)}/synced-profile?_t=${Date.now()}`;
    let res = await fetch(url, {
      headers: useOwnerHeaders ? ownerHeaders : publicHeaders,
      cache: 'no-store',
    });
    let data = await res.json().catch(() => null);
    if (useOwnerHeaders && (res.status === 401 || res.status === 403 || !res.ok || !data || data.success === false)) {
      res = await fetch(url, {
        headers: publicHeaders,
        cache: 'no-store',
      });
      data = await res.json().catch(() => null);
    }
    if (res.ok && data && data.success !== false) {
      const rootData = data.data && typeof data.data === 'object' ? data.data : {};
      const userObj = data.user || rootData.user || {};
      const profileObj = data.profile || rootData.profile || {};
      const resolvedId = String(userObj.id || profileObj.id || rootData.mastiBaseUserId || data.mastiBaseUserId || '').trim();
      const resolvedEmail = String(userObj.email || profileObj.email || rootData.email || data.email || (cleanIdentifier.includes('@') ? cleanIdentifier : '')).trim();
      const rawName = String(userObj.name || profileObj.name || rootData.name || data.name || '').trim();
      const explicitUsername = String(
        userObj.username ||
        profileObj.username ||
        rootData.username ||
        data.username ||
        ''
      ).trim();
      const isAdminProfile = isIdentifierAdmin || isMasterCreatorAdminIdentity(resolvedId, resolvedEmail, rawName, explicitUsername);
      const profileCanon = resolveCanonicalMastiUserIdentity({
        isAdmin: isAdminProfile,
        id: resolvedId,
        mastiBaseUserId: resolvedId,
        email: resolvedEmail,
        username: explicitUsername,
        userName: userObj.userName || profileObj.userName || rootData.userName || data.userName,
        userId: userObj.userId || profileObj.userId || rootData.userId || data.userId,
        name: rawName,
        fallbackHandle: !isInternalMastiRecordId(cleanIdentifier) ? cleanIdentifier : '',
      });
      const rawUsername = profileCanon.username;
      const cleanAvatar = normalizeMastiAvatarUrl(
        userObj.avatarUrl ||
        profileObj.avatarUrl ||
        rootData.avatarUrl ||
        data.avatarUrl ||
        data.profileImage ||
        '',
        isAdminProfile,
      );
      const permanentAdmin = isAdminProfile ? readMasterAdminPermanentProfile() : null;
      const resolvedVerified = isAdminProfile
        ? true
        : [
            userObj.isVerified,
            rootData.user?.isVerified,
            profileObj.isVerified,
            rootData.profile?.isVerified,
            rootData.isVerified,
            data.isVerified,
            userObj.verified,
            profileObj.verified,
            data.verified,
            userObj.isBlueTick,
            profileObj.isBlueTick,
            data.isBlueTick,
          ].some(parseMastiBaseVerifiedFlag);
      const rawMonetization = rootData.monetization || data.monetization || userObj.monetization || profileObj.monetization || null;
      const monetizationEnabled = parseMastiBaseMonetizationFlag(rawMonetization || rootData || data);

      const finalAvatar = isAdminProfile
        ? (() => {
            const recentlySavedLocally = Date.now() - lastLocalAdminProfileWriteAt < 15000;
            if (recentlySavedLocally) {
              return resolveMasterAdminAvatar(cleanAvatar, permanentAdmin?.profileImage);
            }
            if (isCustomMasterAdminAvatar(cleanAvatar) && cleanAvatar !== permanentAdmin?.profileImage) {
              saveMasterAdminPermanentProfile({
                profileImage: cleanAvatar,
                hasCustomDp: true,
                _fromRemoteSync: true,
              });
            }
            return cleanAvatar || resolveMasterAdminAvatar(permanentAdmin?.profileImage);
          })()
        : cleanAvatar;
      const remoteSocial = userObj.socialLinks || profileObj.socialLinks || rootData.socialLinks || data.socialLinks || {};
      const finalSocialLinks = isAdminProfile
        ? { ...(permanentAdmin?.socialLinks || {}), ...remoteSocial }
        : remoteSocial;
      const remoteBio = String(userObj.bio ?? profileObj.bio ?? rootData.bio ?? data.bio ?? '').trim();
      const finalBio = isAdminProfile
        ? (remoteBio || permanentAdmin?.bio || MASTER_CREATOR_ADMIN_BIO)
        : remoteBio;

      const ownerHandle = isAdminProfile
        ? MASTER_CREATOR_ADMIN_HANDLE
        : profileCanon.handle;
      const ownerId = isAdminProfile ? MASTER_CREATOR_ADMIN_MASTIBASE_ID : (resolvedId || resolvedEmail || cleanIdentifier);
      const ownerName = isAdminProfile ? MASTER_CREATOR_ADMIN_DISPLAY_NAME : profileCanon.displayName;
      const ownerEmail = isAdminProfile ? MASTER_CREATOR_ADMIN_EMAIL : (resolvedEmail || undefined);
      const ownerAliases = Array.from(
        new Set(
          [
            ownerId,
            resolvedId,
            ownerHandle,
            rawUsername,
            ownerEmail,
            cleanIdentifier,
            ...(isAdminProfile ? MASTER_CREATOR_ADMIN_LEGACY_ALIASES : []),
          ]
            .map((v) => String(v ?? '').trim().replace(/^@+/, '').toLowerCase())
            .filter((k) => Boolean(k) && !isNonActorMastiRowId(k) && !isPlaceholderMastiHandle(k)),
        ),
      );

      const rawFollowersArr = Array.isArray(rootData.followers)
        ? rootData.followers
        : Array.isArray(data.followers)
          ? data.followers
          : Array.isArray(userObj.followers)
            ? userObj.followers
            : Array.isArray(profileObj.followers)
              ? profileObj.followers
              : null;
      const rawFollowingArr = Array.isArray(rootData.following)
        ? rootData.following
        : Array.isArray(data.following)
          ? data.following
          : Array.isArray(userObj.following)
            ? userObj.following
            : Array.isArray(profileObj.following)
              ? profileObj.following
              : null;
      const rawNotifsArr = Array.isArray(rootData.notifications)
        ? rootData.notifications
        : Array.isArray(data.notifications)
          ? data.notifications
          : Array.isArray(userObj.notifications)
            ? userObj.notifications
            : Array.isArray(profileObj.notifications)
              ? profileObj.notifications
              : [];

      const rawFollowersVal =
        userObj.followersCount ?? profileObj.followersCount ?? rootData.followersCount ?? data.followersCount;
      const rawFollowingVal =
        userObj.followingCount ?? profileObj.followingCount ?? rootData.followingCount ?? data.followingCount;
      const rawFollowersCount = Number(rawFollowersVal ?? 0);
      const rawFollowingCount = Number(rawFollowingVal ?? 0);
      const isFakePlaceholderCount = (c: number) => [1420, 1421, 156, 1422, 1423].includes(c);
      const hasExplicitFollowersCount =
        rawFollowersVal !== undefined &&
        rawFollowersVal !== null &&
        Number.isFinite(rawFollowersCount) &&
        !isFakePlaceholderCount(rawFollowersCount);
      const hasExplicitFollowingCount =
        rawFollowingVal !== undefined &&
        rawFollowingVal !== null &&
        Number.isFinite(rawFollowingCount) &&
        !isFakePlaceholderCount(rawFollowingCount);
      const rawParsedFollowers = isFakePlaceholderCount(rawFollowersCount) ? 0 : Math.max(0, rawFollowersCount);
      const rawParsedFollowing = isFakePlaceholderCount(rawFollowingCount) ? 0 : Math.max(0, rawFollowingCount);

      const {
        hasFollowLists,
        followers: normalizedFollowers,
        following: normalizedFollowing,
      } = normalizeProfileFollowLists({
        rawFollowersArr,
        rawFollowingArr,
        ownerId: resolvedId,
        ownerHandle,
        ownerName,
        ownerAvatar: finalAvatar,
        ownerEmail,
        ownerVerified: resolvedVerified,
        ownerAliases,
      });

      // Always align counts with the real deduplicated MastiBase lists when arrays are present.
      const parsedFollowersCount = Array.isArray(rawFollowersArr)
        ? normalizedFollowers.length
        : (hasExplicitFollowersCount ? rawParsedFollowers : 0);
      const parsedFollowingCount = Array.isArray(rawFollowingArr)
        ? normalizedFollowing.length
        : (hasExplicitFollowingCount ? rawParsedFollowing : 0);

      const uploadedMediaList = Array.isArray(rootData.uploadedMedia)
        ? rootData.uploadedMedia
        : Array.isArray(data.uploadedMedia)
          ? data.uploadedMedia
          : [];
      const rawPostsVal =
        userObj.postsCount ?? profileObj.postsCount ?? rootData.postsCount ?? data.postsCount;
      const hasExplicitPostsCount =
        rawPostsVal !== undefined && rawPostsVal !== null && Number.isFinite(Number(rawPostsVal));
      const rawPostsCount = Number(rawPostsVal ?? 0);
      const videoPostsCount = hasExplicitPostsCount
        ? rawPostsCount
        : (uploadedMediaList.length > 0
            ? uploadedMediaList.filter(
                (m: any) =>
                  m &&
                  m.mediaType !== 'image' &&
                  String(m.title || '').trim() !== 'Video Thumbnail',
              ).length
            : rawPostsCount);

      const totalViews = Number(
        userObj.totalViews ??
          userObj.views ??
          profileObj.totalViews ??
          profileObj.views ??
          rootData.totalViews ??
          rootData.views ??
          data.totalViews ??
          data.views ??
          0,
      );
      const totalLikes = Number(
        userObj.totalLikesReceived ??
          userObj.totalLikes ??
          userObj.likes ??
          profileObj.totalLikesReceived ??
          profileObj.totalLikes ??
          profileObj.likes ??
          rootData.totalLikes ??
          rootData.likes ??
          data.totalLikes ??
          data.likes ??
          0,
      );
      const totalComments = Number(
        userObj.totalComments ??
          userObj.comments ??
          profileObj.totalComments ??
          profileObj.comments ??
          rootData.totalComments ??
          rootData.comments ??
          data.totalComments ??
          data.comments ??
          0,
      );
      const totalShares = Number(
        userObj.totalShares ??
          userObj.shares ??
          profileObj.totalShares ??
          profileObj.shares ??
          rootData.totalShares ??
          rootData.shares ??
          data.totalShares ??
          data.shares ??
          0,
      );
      const totalSaves = Number(
        userObj.totalSaves ??
          userObj.totalBookmarks ??
          userObj.saves ??
          profileObj.totalSaves ??
          profileObj.totalBookmarks ??
          profileObj.saves ??
          rootData.totalSaves ??
          rootData.saves ??
          data.totalSaves ??
          data.saves ??
          0,
      );

      const resolvedProfile = {
        id: isAdminProfile ? MASTER_CREATOR_ADMIN_MASTIBASE_ID : (resolvedId || resolvedEmail || cleanIdentifier),
        mastiBaseUserId: isAdminProfile ? MASTER_CREATOR_ADMIN_MASTIBASE_ID : (resolvedId || undefined),
        email: isAdminProfile ? MASTER_CREATOR_ADMIN_EMAIL : (resolvedEmail || undefined),
        userId: ownerHandle,
        username: isAdminProfile ? MASTER_CREATOR_ADMIN_USERNAME : rawUsername,
        userName: isAdminProfile
          ? MASTER_CREATOR_ADMIN_HANDLE
          : (rawUsername ? `@${rawUsername.replace(/^@+/, '')}` : ''),
        name: ownerName,
        bio: finalBio,
        followersCount: parsedFollowersCount,
        followingCount: parsedFollowingCount,
        followers: normalizedFollowers,
        following: normalizedFollowing,
        hasFollowLists,
        postsCount: rawPostsCount,
        videoPostsCount,
        uploadedMedia: uploadedMediaList,
        likesCount: totalLikes,
        views: totalViews,
        likes: totalLikes,
        comments: totalComments,
        shares: totalShares,
        saves: totalSaves,
        totalViews,
        totalLikes,
        totalComments,
        totalShares,
        totalSaves,
        totalUploads: Number(userObj.totalUploads ?? profileObj.totalUploads ?? rootData.totalUploads ?? data.totalUploads ?? 0),
        unreadNotificationsCount: Number(
          data.unreadNotificationsCount ??
            rootData.unreadNotificationsCount ??
            userObj.unreadNotificationsCount ??
            profileObj.unreadNotificationsCount ??
            0,
        ) || 0,
        unreadChatsCount: Number(
          data.unreadChatsCount ??
            rootData.unreadChatsCount ??
            userObj.unreadChatsCount ??
            profileObj.unreadChatsCount ??
            0,
        ) || 0,
        notifications: Array.isArray(data.notifications)
          ? data.notifications
          : Array.isArray(rootData.notifications)
            ? rootData.notifications
            : undefined,
        chatThreads: Array.isArray(data.chatThreads)
          ? data.chatThreads
          : Array.isArray(rootData.chatThreads)
            ? rootData.chatThreads
            : undefined,
        hasLikedMediaIds:
          Array.isArray(data.likedMediaIds) ||
          Array.isArray(rootData.likedMediaIds) ||
          Array.isArray(userObj.likedMediaIds) ||
          Array.isArray(profileObj.likedMediaIds),
        likedMediaIds: (
          Array.isArray(data.likedMediaIds)
            ? data.likedMediaIds
            : Array.isArray(rootData.likedMediaIds)
              ? rootData.likedMediaIds
              : Array.isArray(userObj.likedMediaIds)
                ? userObj.likedMediaIds
                : Array.isArray(profileObj.likedMediaIds)
                  ? profileObj.likedMediaIds
                  : []
        )
          .map((v: any) => String(v || '').trim())
          .filter(Boolean),
        hasSavedMediaIds:
          Array.isArray(data.savedMediaIds) ||
          Array.isArray(rootData.savedMediaIds) ||
          Array.isArray(userObj.savedMediaIds) ||
          Array.isArray(profileObj.savedMediaIds),
        savedMediaIds: (
          Array.isArray(data.savedMediaIds)
            ? data.savedMediaIds
            : Array.isArray(rootData.savedMediaIds)
              ? rootData.savedMediaIds
              : Array.isArray(userObj.savedMediaIds)
                ? userObj.savedMediaIds
                : Array.isArray(profileObj.savedMediaIds)
                  ? profileObj.savedMediaIds
                  : []
        )
          .map((v: any) => String(v || '').trim())
          .filter(Boolean),
        isVerified: resolvedVerified,
        avatarUrl: finalAvatar,
        profileImage: finalAvatar,
        avatar: finalAvatar,
        socialLinks: finalSocialLinks,
        monetization: rawMonetization,
        monetizationEnabled,
        isSyntheticStub: isAdminProfile
          ? false
          : Boolean(
              resolvedEmail &&
              resolvedEmail.endsWith('@mastiapp.io') &&
              !cleanIdentifier.endsWith('@mastiapp.io') &&
              !resolvedId.startsWith('usr_')
            ),
      };
      if (isAdminProfile) {
        saveMasterAdminPermanentProfile({
          bio: finalBio,
          profileImage: finalAvatar,
          ...(isCustomMasterAdminAvatar(finalAvatar) ? { hasCustomDp: true } : {}),
          socialLinks: finalSocialLinks,
        });
        saveMastiBaseUidMapping(MASTER_CREATOR_ADMIN_LEGACY_ALIASES, resolvedProfile);
      } else if ((resolvedId || resolvedEmail) && !resolvedProfile.isSyntheticStub) {
        saveMastiBaseUidMapping([cleanIdentifier], resolvedProfile);
      }
      return resolvedProfile;
    }
  } catch (err) {
    console.warn('[MastiBase API] Could not fetch synced profile:', err);
  }

  if (isIdentifierAdmin) {
    const fallbackAdmin = readMasterAdminPermanentProfile();
    saveMastiBaseUidMapping(MASTER_CREATOR_ADMIN_LEGACY_ALIASES, fallbackAdmin);
    return {
      ...fallbackAdmin,
      followersCount: 0,
      followingCount: 0,
      postsCount: 0,
      views: 0,
      likes: 0,
      comments: 0,
      shares: 0,
      saves: 0,
      totalViews: 0,
      totalLikes: 0,
      totalComments: 0,
      totalShares: 0,
      totalSaves: 0,
      followers: [],
      following: [],
      hasFollowLists: false,
      likesCount: 0,
      monetization: null,
      monetizationEnabled: true,
      lookupFailed: true,
    };
  }

  return {
    id: cleanIdentifier,
    email: cleanIdentifier.includes('@') ? cleanIdentifier : undefined,
    userId: cleanIdentifier,
    username: cleanIdentifier.includes('@') ? cleanIdentifier.split('@')[0] : cleanIdentifier.replace(/^@+/, ''),
    name: 'Masti Creator',
    bio: '',
    followersCount: 0,
    followingCount: 0,
    followers: [],
    following: [],
    hasFollowLists: false,
    likesCount: 0,
    isVerified: false,
    avatarUrl: '',
    profileImage: '',
    avatar: '',
    socialLinks: {},
    monetization: null,
    monetizationEnabled: undefined,
    lookupFailed: true,
  };
};

export const getMastiBaseCreatorProfile = async (creatorId: string) => {
  const cleanIdentifier = String(creatorId || '').trim().replace(/^@+(?=[^@]+$)/, '');
  if (!cleanIdentifier) {
    return getMastiBaseProfile(creatorId);
  }
  const isIdentifierAdmin = isMasterCreatorAdminIdentity(cleanIdentifier);
  const queryIdentifier = isIdentifierAdmin ? MASTER_CREATOR_ADMIN_MASTIBASE_ID : cleanIdentifier;
  try {
    const baseHeaders = apiHeaders();
    const useOwnerHeaders = isTargetMatchingActiveUser(queryIdentifier) && Boolean(baseHeaders['Authorization']);
    const ownerHeaders = {
      ...baseHeaders,
      ...(baseHeaders['x-user-id'] ? {} : { 'x-user-id': queryIdentifier }),
    };
    const publicHeaders = buildPublicMastiHeaders(queryIdentifier, baseHeaders);
    const url = `${API_BASE}/api/v1/social/user/${encodeURIComponent(queryIdentifier)}?_t=${Date.now()}`;
    let res = await fetch(url, {
      headers: useOwnerHeaders ? ownerHeaders : publicHeaders,
      cache: 'no-store',
    });
    let raw = res.ok ? await res.json().catch(() => null) : null;
    const rawHasFollowLists = Boolean(
      raw &&
        (Array.isArray(raw.followers) ||
          Array.isArray(raw.data?.followers) ||
          Array.isArray(raw.user?.followers)),
    );
    if (useOwnerHeaders && (!res.ok || !raw || raw.success === false || !rawHasFollowLists)) {
      res = await fetch(url, {
        headers: publicHeaders,
        cache: 'no-store',
      });
      raw = res.ok ? await res.json().catch(() => null) : null;
    }
    if (res.ok) {
      if (raw && raw.success !== false) {
        const unwrapped = unwrapMastiResponse<any>(raw) || {};
        const userObj = raw.user || unwrapped.user || raw.profile || unwrapped.profile || (unwrapped?.id ? unwrapped : {});
        const resolvedId = String(userObj.id || unwrapped.id || raw.mastiBaseUserId || '').trim();
        const resolvedEmail = String(userObj.email || unwrapped.email || raw.email || '').trim();
        const rawName = String(userObj.name || unwrapped.name || raw.name || '').trim();
        const explicitUsername = String(userObj.username || unwrapped.username || raw.username || '').trim();
        const isAdminProfile =
          isIdentifierAdmin ||
          isMasterCreatorAdminIdentity(resolvedId, resolvedEmail, rawName, explicitUsername);
        const profileCanon = resolveCanonicalMastiUserIdentity({
          isAdmin: isAdminProfile,
          id: resolvedId,
          mastiBaseUserId: resolvedId,
          email: resolvedEmail,
          username: explicitUsername,
          userName: userObj.userName || unwrapped.userName || raw.userName,
          userId: userObj.userId || unwrapped.userId || raw.userId,
          name: rawName,
          fallbackHandle: !isInternalMastiRecordId(cleanIdentifier) ? cleanIdentifier : '',
        });
        const uploadedMediaList = Array.isArray(raw.uploadedMedia)
          ? raw.uploadedMedia
          : Array.isArray(unwrapped.uploadedMedia)
            ? unwrapped.uploadedMedia
            : Array.isArray(userObj.uploadedMedia)
              ? userObj.uploadedMedia
              : [];
        const rawFollowersCount = Number(
          userObj.followersCount ?? unwrapped.followersCount ?? raw.followersCount ?? 0,
        );
        const rawFollowingCount = Number(
          userObj.followingCount ?? unwrapped.followingCount ?? raw.followingCount ?? 0,
        );
        const rawPostsVal = userObj.postsCount ?? unwrapped.postsCount ?? raw.postsCount;
        const postsCount =
          rawPostsVal !== undefined && rawPostsVal !== null && Number.isFinite(Number(rawPostsVal))
            ? Number(rawPostsVal)
            : uploadedMediaList.length;
        const cleanAvatar = normalizeMastiAvatarUrl(
          userObj.avatarUrl || unwrapped.avatarUrl || raw.avatarUrl || userObj.profileImage || '',
          isAdminProfile,
        );
        const permanentAdmin = isAdminProfile ? readMasterAdminPermanentProfile() : null;
        const finalAvatar = isAdminProfile
          ? cleanAvatar || resolveMasterAdminAvatar(permanentAdmin?.profileImage)
          : cleanAvatar;
        const resolvedVerified = isAdminProfile
          ? true
          : [userObj.isVerified, unwrapped.isVerified, raw.isVerified, userObj.verified, raw.verified].some(
              parseMastiBaseVerifiedFlag,
            );
        if (resolvedId || explicitUsername || rawName || uploadedMediaList.length > 0) {
          const resolvedOwnerId = isAdminProfile
            ? MASTER_CREATOR_ADMIN_MASTIBASE_ID
            : (resolvedId || resolvedEmail || cleanIdentifier);
          const resolvedOwnerHandle = isAdminProfile ? MASTER_CREATOR_ADMIN_HANDLE : profileCanon.handle;
          const resolvedOwnerName = isAdminProfile ? MASTER_CREATOR_ADMIN_DISPLAY_NAME : profileCanon.displayName;
          const resolvedOwnerEmail = isAdminProfile ? MASTER_CREATOR_ADMIN_EMAIL : (resolvedEmail || undefined);
          const resolvedFirebaseUid = String(
            userObj.firebaseUid || unwrapped.firebaseUid || raw.firebaseUid || '',
          ).trim() || undefined;
          const creatorAliases = Array.from(
            new Set(
              [
                resolvedOwnerId,
                resolvedId,
                resolvedOwnerHandle,
                profileCanon.username,
                resolvedOwnerEmail,
                resolvedFirebaseUid,
                cleanIdentifier,
                ...(isAdminProfile ? MASTER_CREATOR_ADMIN_LEGACY_ALIASES : []),
              ]
                .map((v) => String(v ?? '').trim().replace(/^@+/, '').toLowerCase())
                .filter((k) => Boolean(k) && !isNonActorMastiRowId(k) && !isPlaceholderMastiHandle(k)),
            ),
          );
          const rawCreatorFollowers = Array.isArray(unwrapped.followers)
            ? unwrapped.followers
            : Array.isArray(raw.followers)
              ? raw.followers
              : Array.isArray(userObj.followers)
                ? userObj.followers
                : null;
          const rawCreatorFollowing = Array.isArray(unwrapped.following)
            ? unwrapped.following
            : Array.isArray(raw.following)
              ? raw.following
              : Array.isArray(userObj.following)
                ? userObj.following
                : null;
          const normalizedCreatorFollows = normalizeProfileFollowLists({
            rawFollowersArr: rawCreatorFollowers,
            rawFollowingArr: rawCreatorFollowing,
            ownerId: resolvedId,
            ownerHandle: resolvedOwnerHandle,
            ownerName: resolvedOwnerName,
            ownerAvatar: finalAvatar,
            ownerEmail: resolvedOwnerEmail,
            ownerVerified: resolvedVerified,
            ownerAliases: creatorAliases,
          });
          const effectiveFollowersCount = Array.isArray(rawCreatorFollowers)
            ? Math.max(
                normalizedCreatorFollows.followers.length,
                Number.isFinite(rawFollowersCount) ? rawFollowersCount : 0,
              )
            : Math.max(0, Number.isFinite(rawFollowersCount) ? rawFollowersCount : 0);
          const effectiveFollowingCount = Array.isArray(rawCreatorFollowing)
            ? Math.max(
                normalizedCreatorFollows.following.length,
                Number.isFinite(rawFollowingCount) ? rawFollowingCount : 0,
              )
            : Math.max(0, Number.isFinite(rawFollowingCount) ? rawFollowingCount : 0);
          const resolvedCreatorProfile = {
            id: resolvedOwnerId,
            mastiBaseUserId: isAdminProfile ? MASTER_CREATOR_ADMIN_MASTIBASE_ID : (resolvedId || undefined),
            firebaseUid: resolvedFirebaseUid,
            email: resolvedOwnerEmail,
            userId: resolvedOwnerHandle,
            username: isAdminProfile ? MASTER_CREATOR_ADMIN_USERNAME : profileCanon.username,
            userName: isAdminProfile
              ? MASTER_CREATOR_ADMIN_HANDLE
              : (profileCanon.username ? `@${profileCanon.username.replace(/^@+/, '')}` : ''),
            name: resolvedOwnerName,
            bio: String(userObj.bio ?? unwrapped.bio ?? raw.bio ?? (isAdminProfile ? permanentAdmin?.bio || MASTER_CREATOR_ADMIN_BIO : '')).trim(),
            followersCount: effectiveFollowersCount,
            followingCount: effectiveFollowingCount,
            postsCount,
            videoPostsCount: uploadedMediaList.length > 0
              ? uploadedMediaList.filter((m: any) => m && m.mediaType !== 'image' && String(m.title || '').trim() !== 'Video Thumbnail').length
              : postsCount,
            uploadedMedia: uploadedMediaList,
            totalViews: Number(userObj.totalViews ?? unwrapped.totalViews ?? raw.totalViews ?? 0),
            totalLikes: Number(userObj.totalLikes ?? unwrapped.totalLikes ?? raw.totalLikes ?? 0),
            totalComments: Number(userObj.totalComments ?? unwrapped.totalComments ?? raw.totalComments ?? 0),
            totalShares: Number(userObj.totalShares ?? unwrapped.totalShares ?? raw.totalShares ?? 0),
            totalSaves: Number(userObj.totalSaves ?? unwrapped.totalSaves ?? raw.totalSaves ?? 0),
            likesCount: Number(userObj.totalLikes ?? unwrapped.totalLikes ?? raw.totalLikes ?? 0),
            isVerified: resolvedVerified,
            avatarUrl: finalAvatar,
            profileImage: finalAvatar,
            avatar: finalAvatar,
            socialLinks: userObj.socialLinks || unwrapped.socialLinks || raw.socialLinks || {},
            monetization: userObj.monetization || unwrapped.monetization || raw.monetization || null,
            monetizationEnabled: parseMastiBaseMonetizationFlag(
              userObj.monetization || unwrapped.monetization || raw.monetization || unwrapped || raw,
            ),
            hasFollowLists: normalizedCreatorFollows.hasFollowLists,
            followers: normalizedCreatorFollows.followers,
            following: normalizedCreatorFollows.following,
            isSyntheticStub: false,
          };
          saveMastiBaseUidMapping([cleanIdentifier], resolvedCreatorProfile);
          return resolvedCreatorProfile;
        }
      }
    }
  } catch (err) {
    console.warn('[MastiBase API] Creator public profile lookup fallback:', err);
  }
  return getMastiBaseProfile(cleanIdentifier);
};

export const resolveOwnMastiBaseProfile = async (identity: {
  mastiBaseUserId?: string | null;
  email?: string | null;
  firebaseUid?: string | null;
  userId?: string | null;
  username?: string | null;
}) => {
  const cachedAliases = getCachedMastiBaseAliases([
    identity.mastiBaseUserId,
    identity.email,
    identity.firebaseUid,
    identity.userId,
    identity.username,
  ]);
  const cachedUsrId = cachedAliases.find((a) => a.startsWith('usr_') && a !== 'usr_anonymous');
  const rawEmail = String(identity.email || '').trim().toLowerCase();
  const isSyntheticAuthEmail =
    !rawEmail || rawEmail.endsWith('@masti.in') || rawEmail.endsWith('@phone.firebase.masti.in');
  const rawHandle = String(identity.username || identity.userId || '').trim().replace(/^@+/, '');
  const isPlaceholderHandle =
    !rawHandle || /^(user|newuser|masti user|masti creator|creator)$/i.test(rawHandle) || /^user_[a-z0-9]+$/i.test(rawHandle);

  const isAdminLookup = isMasterCreatorAdminIdentity(
    identity.mastiBaseUserId,
    identity.email,
    identity.firebaseUid,
    identity.userId,
    identity.username,
  );
  const rawCandidates = [
    ...(isAdminLookup ? [MASTER_CREATOR_ADMIN_MASTIBASE_ID, MASTER_CREATOR_ADMIN_EMAIL] : []),
    identity.mastiBaseUserId,
    cachedUsrId,
    !isSyntheticAuthEmail ? rawEmail : '',
    identity.firebaseUid,
    isSyntheticAuthEmail ? rawEmail : '',
    !isPlaceholderHandle ? rawHandle : '',
  ]
    .map((v) => String(v ?? '').trim())
    .filter(Boolean);

  const candidates = Array.from(new Set(rawCandidates));
  if (candidates.length === 0) return null;

  const matchesOwnIdentity = (profile: any) => {
    if (!profile || profile.lookupFailed) return false;
    if (!isAdminLookup && isMasterCreatorAdminRecord(profile)) {
      return false;
    }
    const profileEmail = String(profile.email || '').trim().toLowerCase();
    const hasRealProfileEmail =
      Boolean(profileEmail) &&
      !profileEmail.endsWith('@mastiapp.io') &&
      !profileEmail.endsWith('@masti.in') &&
      !profileEmail.endsWith('@phone.firebase.masti.in');
    if (!isAdminLookup && rawEmail && !isSyntheticAuthEmail && hasRealProfileEmail && profileEmail !== rawEmail) {
      return false;
    }
    return true;
  };

  const isRealProfile = (profile: any) => {
    if (!matchesOwnIdentity(profile)) return false;
    const hasRealUsrId = Boolean(profile.mastiBaseUserId && String(profile.mastiBaseUserId).startsWith('usr_'));
    return Boolean(!profile.isSyntheticStub && (hasRealUsrId || profile.isVerified || (profile.email && !String(profile.email).endsWith('@mastiapp.io'))));
  };

  const primaryId = isAdminLookup
    ? MASTER_CREATOR_ADMIN_MASTIBASE_ID
    : (identity.mastiBaseUserId || cachedUsrId || '');
  if (primaryId) {
    const primaryProfile: any = await getMastiBaseProfile(String(primaryId).trim()).catch(() => null);
    if (isRealProfile(primaryProfile)) {
      return primaryProfile;
    }
  }

  const remaining = candidates.filter((c) => c !== primaryId);
  if (remaining.length === 0) return null;

  const results = await Promise.all(
    remaining.map((cand) => getMastiBaseProfile(cand).catch(() => null)),
  );
  let fallbackProfile: any = null;
  for (const profile of results) {
    if (!matchesOwnIdentity(profile)) continue;
    if (!fallbackProfile) fallbackProfile = profile;
    if (isRealProfile(profile)) {
      return profile;
    }
  }
  return fallbackProfile;
};

export const lookupMastiBaseUser = async (identifier: string) => {
  return getMastiBaseCreatorProfile(identifier);
};

export const syncMastiBaseUser = async (profileData: {
  email: string;
  name?: string;
  userName?: string;
  username?: string;
  userId?: string;
  mastiBaseUserId?: string;
  avatarUrl?: string;
  profileImage?: string;
  bio?: string;
  firebaseUid?: string;
  firebaseIdToken?: string;
  phoneNumber?: string;
  socialLinks?: Record<string, string>;
}) => {
  const isAdminSync = isMasterCreatorAdminRecord(profileData);
  const permanentAdmin = isAdminSync ? readMasterAdminPermanentProfile() : null;
  const email = isAdminSync
    ? MASTER_CREATOR_ADMIN_EMAIL
    : String(profileData.email || '').trim().toLowerCase();
  const rawHandle = isAdminSync
    ? MASTER_CREATOR_ADMIN_USERNAME
    : String(
        profileData.userId || profileData.userName || profileData.username || ''
      ).trim();
  const cleanHandle = rawHandle.replace(/^@+/, '').trim();
  const isGenericHandle = !cleanHandle || /^(user|newuser)$/i.test(cleanHandle);
  const handleWithAt = !isGenericHandle ? `@${cleanHandle}` : '';
  const displayName = isAdminSync
    ? MASTER_CREATOR_ADMIN_DISPLAY_NAME
    : String(profileData.name || '').trim();
  const cleanAvatar = normalizeMastiAvatarUrl(
    profileData.avatarUrl ||
      profileData.profileImage ||
      (isAdminSync && permanentAdmin?.hasCustomDp ? permanentAdmin.profileImage : ''),
    isAdminSync,
  );
  const validRemoteAvatar = cleanAvatar && /^https?:\/\//i.test(cleanAvatar) && !/images\.unsplash\.com\/photo-1534528741775/i.test(cleanAvatar)
    ? cleanAvatar
    : '';
  // MastiBash's mutable display/handle field is user.name (updated via userName in social/user/sync
  // and name in email-sync). For the master admin account we always preserve "Masti Video Official".
  const mastiBashUserLabel = isAdminSync
    ? MASTER_CREATOR_ADMIN_DISPLAY_NAME
    : (handleWithAt || displayName || (email ? email.split('@')[0] : 'Masti Creator'));

  let resolvedMastiBaseId = isAdminSync
    ? MASTER_CREATOR_ADMIN_MASTIBASE_ID
    : String(profileData.mastiBaseUserId || '').trim();
  let resolvedUser: any = null;
  let detectedVerified = isAdminSync;
  const activeEmail = String(activeMastiUserContext?.email || '').trim().toLowerCase();
  const activeMbId = String(activeMastiUserContext?.mastiBaseUserId || '').trim();
  const isSyncingOtherUser = Boolean(
    !isAdminSync &&
      ((activeEmail && email && activeEmail !== email) ||
        (activeMbId && resolvedMastiBaseId && activeMbId !== resolvedMastiBaseId)),
  );

  const existingUserSession = getMastiBaseUserSession({
    uid: profileData.firebaseUid,
    email,
    mastiBaseUserId: resolvedMastiBaseId,
    userId: handleWithAt,
  });
  const storedMbAuth = !isSyncingOtherUser ? readMastiAuthStorage() : { token: '', user: null, apiKey: '' };
  const storedMbMatchesTarget = Boolean(
    storedMbAuth.user &&
      ((email &&
        storedMbAuth.user.email &&
        String(storedMbAuth.user.email).trim().toLowerCase() === email) ||
        (resolvedMastiBaseId &&
          String(storedMbAuth.user.id || storedMbAuth.user.mastiBaseUserId || '').trim() ===
            resolvedMastiBaseId) ||
        (profileData.firebaseUid &&
          (storedMbAuth.user.firebaseUid === profileData.firebaseUid ||
            storedMbAuth.user.uid === profileData.firebaseUid))),
  );
  let returnedToken = String(
    existingUserSession?.token || (storedMbMatchesTarget ? storedMbAuth.token : '') || '',
  ).trim();
  let returnedUserApiKey = String(
    existingUserSession?.apiKey || (storedMbMatchesTarget ? storedMbAuth.apiKey : '') || '',
  ).trim();

  const applyReturnedCredentials = (loginData: any, candidateId: string) => {
    if (!loginData || typeof loginData !== 'object') return;
    const tok = String(
      loginData.token || loginData.accessToken || loginData.jwt || loginData.data?.token || '',
    ).trim();
    const uKey = String(
      loginData.user?.apiKey || loginData.apiKey || loginData.data?.user?.apiKey || '',
    ).trim();
    const effectiveCandId = String(
      candidateId ||
        loginData.user?.id ||
        loginData.data?.user?.id ||
        loginData.mastiBaseUserId ||
        resolvedMastiBaseId ||
        '',
    ).trim();
    if (tok) returnedToken = tok;
    if (uKey) returnedUserApiKey = uKey;
    if (tok || uKey || effectiveCandId) {
      saveMastiBaseUserSession(
        {
          uid: profileData.firebaseUid,
          email,
          mastiBaseUserId: effectiveCandId,
          userId: handleWithAt,
        },
        {
          token: tok || returnedToken,
          apiKey: uKey || returnedUserApiKey,
          mastiBaseUserId: effectiveCandId,
          email,
          uid: profileData.firebaseUid,
          userName: mastiBashUserLabel,
        },
      );
      if (!isSyncingOtherUser) {
        const syncedUserObj = loginData.user || loginData.data?.user || resolvedUser;
        persistMastiAuthStorage({
          token: tok || returnedToken || undefined,
          user:
            syncedUserObj ||
            (effectiveCandId
              ? {
                  id: effectiveCandId,
                  email,
                  firebaseUid: profileData.firebaseUid,
                  name: mastiBashUserLabel,
                  username: cleanHandle || undefined,
                }
              : undefined),
          apiKey: uKey || returnedUserApiKey || undefined,
        });
        setMastiBaseActiveUser({
          uid: profileData.firebaseUid,
          email: email || undefined,
          name: mastiBashUserLabel,
          userId: handleWithAt || undefined,
          mastiBaseUserId: effectiveCandId || undefined,
          token: tok || returnedToken || undefined,
          apiKey: uKey || returnedUserApiKey || undefined,
        });
      }
    }
  };

  try {
    const hasRealEmail =
      Boolean(email) &&
      !email.endsWith('@masti.in') &&
      !email.endsWith('@mastiapp.io') &&
      !email.endsWith('@phone.firebase.masti.in');

    const callCleanFirebaseLogin = async (loginPayload: Record<string, any>) => {
      const cleanHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(API_KEY ? { 'x-api-key': API_KEY } : {}),
      };
      const firstRes = await fetch(`${API_BASE}/api/auth/firebase-login`, {
        method: 'POST',
        headers: cleanHeaders,
        body: JSON.stringify(loginPayload),
      });
      const firstData = await firstRes.json().catch(() => null);
      if (
        !firstRes.ok &&
        (firstRes.status === 400 || firstRes.status === 409) &&
        loginPayload.username &&
        /username|taken/i.test(String(firstData?.error || firstData?.message || ''))
      ) {
        const retryPayload = { ...loginPayload };
        delete retryPayload.username;
        const retryRes = await fetch(`${API_BASE}/api/auth/firebase-login`, {
          method: 'POST',
          headers: cleanHeaders,
          body: JSON.stringify(retryPayload),
        });
        const retryData = await retryRes.json().catch(() => null);
        return retryData;
      }
      return firstData;
    };

    // 1. Ensure user exists and capture permanent mastiBaseUserId + per-user token/apiKey
    if (profileData.firebaseIdToken) {
      const loginPayload: Record<string, any> = {
        firebaseIdToken: profileData.firebaseIdToken,
        ...(profileData.firebaseUid ? { firebaseUid: profileData.firebaseUid } : {}),
        email,
        name: mastiBashUserLabel,
        username: cleanHandle || (email ? email.split('@')[0] : undefined),
        bio: profileData.bio ?? '',
        ...(profileData.phoneNumber ? { phoneNumber: profileData.phoneNumber } : {}),
      };
      if (validRemoteAvatar) {
        loginPayload.avatarUrl = validRemoteAvatar;
      }
      const loginData = await callCleanFirebaseLogin(loginPayload);
      if (loginData) {
        const returnedLoginEmail = String(loginData.user?.email || '').trim().toLowerCase();
        if (isAdminSync || !hasRealEmail || !returnedLoginEmail || returnedLoginEmail === email) {
          resolvedMastiBaseId = String(
            loginData.mastiBaseUserId || loginData.user?.id || resolvedMastiBaseId || '',
          ).trim();
          resolvedUser = loginData.user || loginData;
          applyReturnedCredentials(loginData, resolvedMastiBaseId);
          if (parseMastiBaseVerifiedFlag(loginData.user?.isVerified ?? loginData.isVerified)) {
            detectedVerified = true;
          }
        }
      }
    }

    const sendSyncWithUsernameFallback = async (
      url: string,
      method: 'POST' | 'PUT',
      headers: Record<string, string>,
      payload: Record<string, any>,
    ): Promise<{ ok: boolean; status: number; data: any }> => {
      try {
        const res = await fetch(url, {
          method,
          headers,
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => null);
        if (
          !res.ok &&
          (res.status === 400 || res.status === 409) &&
          payload.username &&
          /username|taken/i.test(String(data?.error || data?.message || ''))
        ) {
          const retryPayload = { ...payload };
          delete retryPayload.username;
          const retryRes = await fetch(url, {
            method,
            headers,
            body: JSON.stringify(retryPayload),
          });
          const retryData = await retryRes.json().catch(() => null);
          return { ok: retryRes.ok, status: retryRes.status, data: retryData };
        }
        return { ok: res.ok, status: res.status, data };
      } catch {
        return { ok: false, status: 0, data: null };
      }
    };

    const performSyncRequests = async (targetUserId: string) => {
      const effectiveUserBearer = String(
        returnedToken || profileData.firebaseIdToken || '',
      ).trim();
      const requestHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
        'x-api-key': returnedUserApiKey || API_KEY,
        'x-user-id': targetUserId || email,
        ...(mastiBashUserLabel ? { 'x-user-name': mastiBashUserLabel } : {}),
        ...(effectiveUserBearer ? { Authorization: `Bearer ${effectiveUserBearer}` } : {}),
      };
      const socialLinksPayload =
        profileData.socialLinks && typeof profileData.socialLinks === 'object'
          ? {
              instagram: String(profileData.socialLinks.instagram || '').trim(),
              youtube: String(profileData.socialLinks.youtube || '').trim(),
              facebook: String(profileData.socialLinks.facebook || '').trim(),
              website: String(profileData.socialLinks.website || '').trim(),
              whatsapp: String(profileData.socialLinks.whatsapp || '').trim(),
            }
          : undefined;
      const socialSyncPayload: Record<string, any> = {
        email,
        userEmail: email,
        userId: targetUserId || email,
        firebaseUid: profileData.firebaseUid || undefined,
        userName: mastiBashUserLabel,
        name: mastiBashUserLabel,
        username: !isGenericHandle ? cleanHandle : undefined,
        bio: profileData.bio ?? '',
      };
      if (validRemoteAvatar) {
        socialSyncPayload.userAvatar = validRemoteAvatar;
        socialSyncPayload.avatarUrl = validRemoteAvatar;
        socialSyncPayload.profileImage = validRemoteAvatar;
      }
      if (socialLinksPayload) {
        socialSyncPayload.socialLinks = socialLinksPayload;
      }

      const profileMePayload: Record<string, any> = {
        name: mastiBashUserLabel,
        username: !isGenericHandle ? cleanHandle : undefined,
        bio: profileData.bio ?? '',
        ...(validRemoteAvatar ? { avatarUrl: validRemoteAvatar } : {}),
        ...(socialLinksPayload ? { socialLinks: socialLinksPayload } : {}),
      };

      const profileMePromise = sendSyncWithUsernameFallback(
        `${API_BASE}/api/videos/social/profile/me`,
        'PUT',
        requestHeaders,
        profileMePayload,
      );

      const socialPromise = sendSyncWithUsernameFallback(
        `${API_BASE}/api/v1/social/user/sync`,
        'POST',
        requestHeaders,
        socialSyncPayload,
      );

      const emailSyncPayload: Record<string, any> | null = email
        ? {
            email,
            firebaseUid: profileData.firebaseUid || undefined,
            name: mastiBashUserLabel,
            username: !isGenericHandle ? cleanHandle : undefined,
            userName: mastiBashUserLabel,
            bio: profileData.bio ?? '',
            ...(socialLinksPayload ? { socialLinks: socialLinksPayload } : {}),
            ...(validRemoteAvatar ? { avatarUrl: validRemoteAvatar, userAvatar: validRemoteAvatar } : {}),
          }
        : null;

      const emailPromise = emailSyncPayload
        ? sendSyncWithUsernameFallback(
            `${API_BASE}/api/auth/email-sync`,
            'POST',
            requestHeaders,
            emailSyncPayload,
          )
        : Promise.resolve(null);

      return Promise.all([socialPromise, emailPromise, profileMePromise]);
    };

    const effectiveUserBearerAtSync = String(
      returnedToken || profileData.firebaseIdToken || '',
    ).trim();
    const canSyncRemoteProfile = Boolean(
      (effectiveUserBearerAtSync || returnedUserApiKey || isAdminSync) &&
        !(isSyncingOtherUser && !effectiveUserBearerAtSync && !returnedUserApiKey),
    );

    let socialResult: { ok: boolean; status: number; data: any } = { ok: false, status: 0, data: null };
    let emailResult: { ok: boolean; status: number; data: any } | null = null;
    let profileMeResult: { ok: boolean; status: number; data: any } = { ok: false, status: 0, data: null };

    // 2. Sync user profile via PUT /api/videos/social/profile/me, POST /api/v1/social/user/sync AND /api/auth/email-sync in parallel
    if (canSyncRemoteProfile) {
      [socialResult, emailResult, profileMeResult] = await performSyncRequests(
        resolvedMastiBaseId || email,
      );
      if (!socialResult.ok && socialResult.status) {
        console.warn('[MastiBase API] social/user/sync returned status:', socialResult.status);
      }
      if (emailResult && !emailResult.ok && emailResult.status) {
        console.warn('[MastiBase API] email-sync returned status:', emailResult.status);
      }
    }

    let socialData = socialResult.data;
    let profileMeData = profileMeResult.data;
    let emailOk = Boolean(emailResult?.ok);
    let emailData: any = emailResult?.data || null;

    const socialUserEmail = String(socialData?.data?.user?.email || '').trim().toLowerCase();
    const emailUserEmail = String(emailData?.user?.email || '').trim().toLowerCase();
    const mismatchedSocialTarget = Boolean(
      !isAdminSync &&
        hasRealEmail &&
        resolvedMastiBaseId &&
        socialUserEmail &&
        socialUserEmail !== email,
    );

    if (mismatchedSocialTarget && canSyncRemoteProfile) {
      const recoveredId =
        emailUserEmail === email && emailData?.user?.id
          ? String(emailData.user.id).trim()
          : '';
      resolvedMastiBaseId = recoveredId;
      if (!resolvedMastiBaseId && profileData.firebaseIdToken) {
        const reLoginData = await callCleanFirebaseLogin({
          firebaseIdToken: profileData.firebaseIdToken,
          ...(profileData.firebaseUid ? { firebaseUid: profileData.firebaseUid } : {}),
          email,
          name: mastiBashUserLabel,
          username: !isGenericHandle ? cleanHandle : email.split('@')[0],
          bio: profileData.bio ?? '',
          ...(profileData.phoneNumber ? { phoneNumber: profileData.phoneNumber } : {}),
          ...(validRemoteAvatar ? { avatarUrl: validRemoteAvatar } : {}),
        }).catch(() => null);
        if (reLoginData) {
          resolvedMastiBaseId = String(
            reLoginData.mastiBaseUserId || reLoginData.user?.id || '',
          ).trim();
          resolvedUser = reLoginData.user || resolvedUser;
          applyReturnedCredentials(reLoginData, resolvedMastiBaseId);
        }
      }
      if (returnedToken || profileData.firebaseIdToken || returnedUserApiKey) {
        [socialResult, emailResult, profileMeResult] = await performSyncRequests(
          resolvedMastiBaseId || email,
        );
        socialData = socialResult.data;
        profileMeData = profileMeResult.data;
        emailOk = Boolean(emailResult?.ok);
        emailData = emailResult?.data || null;
      }
    }

    const profileMeUser = profileMeData?.user || profileMeData?.profile || profileMeData?.data?.user;
    if (profileMeUser && typeof profileMeUser === 'object') {
      const pEmail = String(profileMeUser.email || '').trim().toLowerCase();
      if (isAdminSync || !hasRealEmail || !pEmail || pEmail === email) {
        resolvedUser = { ...(resolvedUser || {}), ...profileMeUser };
        resolvedMastiBaseId = String(profileMeUser.id || resolvedMastiBaseId || '').trim();
        applyReturnedCredentials(profileMeData, resolvedMastiBaseId);
        if (parseMastiBaseVerifiedFlag(profileMeUser.isVerified ?? profileMeData?.isVerified)) {
          detectedVerified = true;
        }
      }
    }

    if (socialData?.data?.user) {
      const sEmail = String(socialData.data.user.email || '').trim().toLowerCase();
      if (isAdminSync || !hasRealEmail || !sEmail || sEmail === email) {
        resolvedUser = { ...(resolvedUser || {}), ...socialData.data.user };
        resolvedMastiBaseId = String(socialData.data.user.id || resolvedMastiBaseId || '').trim();
        applyReturnedCredentials(socialData, resolvedMastiBaseId);
        if (parseMastiBaseVerifiedFlag(socialData.data.user.isVerified ?? socialData.data?.isVerified)) {
          detectedVerified = true;
        }
      }
    }

    if (emailData?.user || emailData?.token) {
      const eEmail = String(emailData?.user?.email || '').trim().toLowerCase();
      if (isAdminSync || !hasRealEmail || !eEmail || eEmail === email) {
        if (emailData?.user) {
          resolvedUser = { ...(resolvedUser || {}), ...emailData.user };
        }
        resolvedMastiBaseId = String(emailData?.user?.id || resolvedMastiBaseId || '').trim();
        applyReturnedCredentials(emailData, resolvedMastiBaseId);
        if (parseMastiBaseVerifiedFlag(emailData?.user?.isVerified ?? emailData?.isVerified)) {
          detectedVerified = true;
        }
      }
    }

    const syncSucceeded = Boolean(profileMeResult.ok || socialResult.ok || emailOk);
    const finalAvatar = normalizeMastiAvatarUrl(
      (syncSucceeded ? validRemoteAvatar : '') || resolvedUser?.avatarUrl || '',
      isAdminSync,
    );
    const resolvedAdminSyncAvatar = isAdminSync
      ? resolveMasterAdminAvatar(validRemoteAvatar, finalAvatar, cleanAvatar, permanentAdmin?.profileImage)
      : finalAvatar;
    if (isAdminSync) {
      saveMasterAdminPermanentProfile({
        bio: String(profileData.bio || '').trim() || resolvedUser?.bio || permanentAdmin?.bio || MASTER_CREATOR_ADMIN_BIO,
        profileImage: resolvedAdminSyncAvatar,
        ...(isCustomMasterAdminAvatar(resolvedAdminSyncAvatar) ? { hasCustomDp: true } : {}),
        socialLinks: profileData.socialLinks || resolvedUser?.socialLinks || permanentAdmin?.socialLinks || {},
      });
      saveMastiBaseUidMapping(MASTER_CREATOR_ADMIN_LEGACY_ALIASES, {
        id: MASTER_CREATOR_ADMIN_MASTIBASE_ID,
        mastiBaseUserId: MASTER_CREATOR_ADMIN_MASTIBASE_ID,
        email: MASTER_CREATOR_ADMIN_EMAIL,
        username: MASTER_CREATOR_ADMIN_USERNAME,
        userId: MASTER_CREATOR_ADMIN_HANDLE,
      });
    } else if (resolvedMastiBaseId || email) {
      saveMastiBaseUidMapping(
        [profileData.firebaseUid, email, cleanHandle, resolvedMastiBaseId],
        {
          id: resolvedMastiBaseId || email,
          mastiBaseUserId: resolvedMastiBaseId || undefined,
          email,
          username: cleanHandle || resolvedUser?.username || '',
          userId: handleWithAt || mastiBashUserLabel,
        },
      );
    }
    return {
      success: syncSucceeded,
      id: resolvedMastiBaseId || email,
      mastiBaseUserId: resolvedMastiBaseId || undefined,
      token: returnedToken || undefined,
      apiKey: returnedUserApiKey || undefined,
      email,
      name: isAdminSync ? MASTER_CREATOR_ADMIN_DISPLAY_NAME : (resolvedUser?.name || mastiBashUserLabel),
      username: isAdminSync ? MASTER_CREATOR_ADMIN_USERNAME : (cleanHandle || resolvedUser?.username || ''),
      userId: isAdminSync ? MASTER_CREATOR_ADMIN_HANDLE : (handleWithAt || mastiBashUserLabel),
      avatarUrl: resolvedAdminSyncAvatar,
      profileImage: resolvedAdminSyncAvatar,
      bio: isAdminSync
        ? (String(profileData.bio || '').trim() || resolvedUser?.bio || permanentAdmin?.bio || MASTER_CREATOR_ADMIN_BIO)
        : (resolvedUser?.bio ?? profileData.bio ?? ''),
      isVerified: isAdminSync ? true : (detectedVerified || parseMastiBaseVerifiedFlag(resolvedUser?.isVerified)),
      socialLinks: resolvedUser?.socialLinks || profileData.socialLinks || {},
      profile: resolvedUser || profileData,
    };
  } catch (err) {
    console.warn('[MastiBase API] Auth sync failed:', err);
  }
  const offlineFallbackAvatar = isAdminSync
    ? resolveMasterAdminAvatar(validRemoteAvatar, cleanAvatar, permanentAdmin?.profileImage)
    : (validRemoteAvatar || cleanAvatar);
  return {
    success: false,
    id: resolvedMastiBaseId || email,
    mastiBaseUserId: resolvedMastiBaseId || undefined,
    email,
    name: isAdminSync ? MASTER_CREATOR_ADMIN_DISPLAY_NAME : mastiBashUserLabel,
    username: isAdminSync ? MASTER_CREATOR_ADMIN_USERNAME : cleanHandle,
    userId: isAdminSync ? MASTER_CREATOR_ADMIN_HANDLE : handleWithAt,
    avatarUrl: offlineFallbackAvatar,
    profileImage: offlineFallbackAvatar,
    bio: isAdminSync ? (String(profileData.bio || '').trim() || permanentAdmin?.bio || MASTER_CREATOR_ADMIN_BIO) : (profileData.bio ?? ''),
    ...(isAdminSync ? { isVerified: true } : {}),
    socialLinks: profileData.socialLinks || permanentAdmin?.socialLinks || {},
    profile: profileData,
  };
};

export const searchMastiBase = async (q: string, type = 'all') => {
  const cleanQ = String(q || '').trim().toLowerCase().replace(/^@+/, '');
  const queryMatchesAdmin =
    cleanQ.length >= 2 &&
    ('mastivideoofficial'.includes(cleanQ) ||
      'masti video official'.includes(cleanQ) ||
      'rajkalikumar8789'.includes(cleanQ) ||
      'raj kali kumar'.includes(cleanQ));
  try {
    const res = await fetch(
      `${API_BASE}/api/v1/search?query=${encodeURIComponent(q)}&type=${encodeURIComponent(type)}&_t=${Date.now()}`,
      {
        cache: 'no-store',
        headers: apiHeaders(),
      },
    );
    const data = await res.json();
    if (data && data.success) {
      const results = Array.isArray(data.results) ? data.results : [];
      const rawUsers =
        Array.isArray(data.users) && data.users.length > 0
          ? data.users
          : results.filter((r: any) => r?.type === 'user' || (!r?.type && (r?.username || r?.email || r?.isVerified !== undefined)));
      const rawVideos =
        Array.isArray(data.videos) && data.videos.length > 0
          ? data.videos
          : results.filter((r: any) => r?.type === 'video' || Boolean(r?.videoUrl || r?.fileUrl));
      const rawHashtags =
        Array.isArray(data.hashtags) && data.hashtags.length > 0
          ? data.hashtags
          : results.filter((r: any) => r?.type === 'hashtag' || Boolean(r?.hashtag));

      const normalizedUsers = rawUsers
        .filter((u: any) => {
          const uname = String(u?.username || u?.userName || '').trim();
          const nameVal = String(u?.name || u?.displayName || '').trim();
          const emailVal = String(u?.email || '').trim();
          // Skip malformed phantom records with no username/name and "@handle" stored inside email
          if (!uname && !nameVal && emailVal.startsWith('@') && !emailVal.includes('.')) {
            return false;
          }
          return true;
        })
        .map((u: any) => {
        const isAdminUser = isMasterCreatorAdminRecord(u);
        if (isAdminUser) {
          const perm = readMasterAdminPermanentProfile();
          const avatar = resolveMasterAdminAvatar(u?.avatarUrl, u?.profileImage, perm?.profileImage);
          return {
            ...u,
            id: MASTER_CREATOR_ADMIN_MASTIBASE_ID,
            mastiBaseUserId: MASTER_CREATOR_ADMIN_MASTIBASE_ID,
            email: MASTER_CREATOR_ADMIN_EMAIL,
            name: MASTER_CREATOR_ADMIN_DISPLAY_NAME,
            username: MASTER_CREATOR_ADMIN_USERNAME,
            userName: MASTER_CREATOR_ADMIN_HANDLE,
            user: MASTER_CREATOR_ADMIN_HANDLE,
            userId: MASTER_CREATOR_ADMIN_HANDLE,
            avatarUrl: avatar,
            profileImage: avatar,
            bio: u?.bio || perm.bio || MASTER_CREATOR_ADMIN_BIO,
            isVerified: true,
          };
        }
        const canonUser = resolveCanonicalMastiUserIdentity({
          id: u?.id,
          mastiBaseUserId: u?.mastiBaseUserId || u?.id,
          email: u?.email,
          username: u?.username,
          userName: u?.userName,
          userId: u?.userId,
          user: u?.user,
          name: u?.name || u?.displayName,
        });
        const cleanAvatar = normalizeMastiAvatarUrl(u?.avatarUrl || u?.profileImage || '');
        return {
          ...u,
          mastiBaseUserId: canonUser.backendUserId || u?.mastiBaseUserId || u?.id,
          backendUserId: canonUser.backendUserId || u?.mastiBaseUserId || u?.id,
          username: canonUser.username,
          userName: canonUser.handle,
          user: canonUser.handle,
          userId: canonUser.handle,
          name: canonUser.displayName,
          avatarUrl: cleanAvatar,
          profileImage: cleanAvatar,
          isVerified: parseMastiBaseVerifiedFlag(u?.isVerified ?? u?.profile?.isVerified),
        };
      });

      if (queryMatchesAdmin && !normalizedUsers.some((u: any) => isMasterCreatorAdminRecord(u))) {
        const adminProfile = await getMastiBaseProfile(MASTER_CREATOR_ADMIN_MASTIBASE_ID).catch(() => null);
        if (adminProfile) {
          normalizedUsers.unshift({
            ...adminProfile,
            id: MASTER_CREATOR_ADMIN_MASTIBASE_ID,
            mastiBaseUserId: MASTER_CREATOR_ADMIN_MASTIBASE_ID,
            name: MASTER_CREATOR_ADMIN_DISPLAY_NAME,
            username: MASTER_CREATOR_ADMIN_USERNAME,
            user: MASTER_CREATOR_ADMIN_HANDLE,
            userId: MASTER_CREATOR_ADMIN_HANDLE,
            isVerified: true,
          });
        }
      }

      return {
        users: normalizedUsers,
        videos: rawVideos.map((v: any) => {
          const isAdminVideo = isMasterCreatorAdminRecord(v);
          const canonVideo = resolveCanonicalMastiUserIdentity({
            isAdmin: isAdminVideo,
            id: v?.profile?.id || v?.userId,
            mastiBaseUserId: v?.profile?.mastiBaseUserId || v?.profile?.id || v?.backendUserId,
            backendUserId: v?.backendUserId || v?.profile?.id,
            email: v?.profile?.email || v?.ownerEmail || v?.email,
            username: v?.profile?.username || v?.username,
            userName: v?.profile?.userName || v?.userName,
            userId: v?.profile?.userId || v?.userId,
            user: v?.user,
            name: v?.profile?.name || v?.name,
          });
          const avatar = isAdminVideo
            ? resolveMasterAdminAvatar(v?.profile?.avatarUrl, v?.profileImage, v?.avatarUrl)
            : normalizeMastiAvatarUrl(v?.profile?.avatarUrl || v?.profileImage || v?.avatarUrl || '');
          return {
            ...v,
            name: canonVideo.displayName,
            user: canonVideo.handle,
            userId: canonVideo.handle,
            username: canonVideo.username,
            userName: canonVideo.handle,
            backendUserId: isAdminVideo ? MASTER_CREATOR_ADMIN_MASTIBASE_ID : (canonVideo.backendUserId || v?.backendUserId || v?.profile?.id),
            profileImage: avatar,
            isVerified: isAdminVideo ? true : parseMastiBaseVerifiedFlag(v?.profile?.isVerified ?? v?.isVerified),
            ...(v?.profile
              ? {
                  profile: {
                    ...v.profile,
                    name: canonVideo.displayName,
                    username: canonVideo.username,
                    userId: canonVideo.handle,
                    avatarUrl: avatar,
                    isVerified: isAdminVideo ? true : parseMastiBaseVerifiedFlag(v.profile.isVerified ?? v.isVerified),
                  },
                }
              : {}),
          };
        }),
        hashtags: rawHashtags,
      };
    }
  } catch (err) {
    console.warn('[MastiBase API] Search failed:', err);
  }
  return { users: [], videos: [], hashtags: [] };
};

export const uploadMastiBaseMedia = async (formData: FormData) => {
  try {
    const res = await fetch(`${API_BASE}/api/v1/media/upload`, {
      method: 'POST',
      headers: apiHeaders({}, false),
      body: formData,
    });
    const data = await res.json();
    return data;
  } catch (err) {
    console.warn('[MastiBase API] Media upload failed:', err);
    return { success: false, error: err instanceof Error ? err.message : 'Upload failed' };
  }
};

export interface MastiBaseChatNotificationThread {
  notificationId: string;
  notificationIds?: string[];
  peerId: string;
  peerName: string;
  peerAvatar: string;
  peerUserId?: string;
  peerEmail?: string;
  peerAliases?: string[];
  lastMessage: string;
  lastMessageAt: string;
  isRead: boolean;
}

export const getMastiBaseChatNotifications = async (
  ownerAliases: string[],
): Promise<MastiBaseChatNotificationThread[]> => {
  const cleanAliases = Array.from(
    new Set(
      (Array.isArray(ownerAliases) ? ownerAliases : [])
        .map((v) => String(v ?? '').trim().replace(/^@+/, ''))
        .filter((v) => Boolean(v) && !isPlaceholderActorValue(v)),
    ),
  ).slice(0, 6);
  if (cleanAliases.length === 0) return [];

  const ownerSet = new Set<string>();
  [...cleanAliases, ...getCachedMastiBaseAliases(cleanAliases)].forEach((a) => {
    const lower = String(a || '').replace(/^@+/, '').toLowerCase();
    if (!lower || isPlaceholderActorValue(lower)) return;
    ownerSet.add(lower);
    if (lower.includes('@')) {
      const local = lower.split('@')[0]?.trim();
      if (local && !isPlaceholderActorValue(local)) ownerSet.add(local);
    }
  });

  const responses = await Promise.all(
    cleanAliases.map(async (alias) => {
      try {
        const res = await fetchWithChatTimeout(
          `${API_BASE}/api/v1/social/notifications/${encodeURIComponent(alias)}`,
          { headers: apiHeaders() },
          7500,
        );
        if (!res.ok) return [];
        const data = await res.json().catch(() => null);
        if (Array.isArray(data?.data)) return data.data;
        if (Array.isArray(data?.notifications)) return data.notifications;
        if (Array.isArray(data?.data?.notifications)) return data.data.notifications;
        return [];
      } catch {
        return [];
      }
    }),
  );

  const threads: MastiBaseChatNotificationThread[] = [];

  responses.flat().forEach((raw: any) => {
    if (!raw || typeof raw !== 'object') return;
    const rawType = String(raw.type || raw.notificationType || '')
      .trim()
      .toLowerCase()
      .replace(/[\s-]+/g, '_');
    if (rawType !== 'chat' && rawType !== 'direct_chat_message') return;

    const actorCandidates = [
      raw.actorId,
      raw.senderId,
      raw.fromUserId,
      raw.senderEmail,
      raw.actorEmail,
      raw.senderUsername,
      raw.actorUsername,
      raw.senderUserId,
      raw.userId,
      ...(Array.isArray(raw.senderAliases) ? raw.senderAliases : []),
    ]
      .map((v) => String(v ?? '').trim())
      .filter((v) => Boolean(v) && !isPlaceholderActorValue(v));

    const peerRaw = actorCandidates[0] || '';
    const normPeer = peerRaw.replace(/^@+/, '').toLowerCase();
    if (!normPeer || ownerSet.has(normPeer)) return;

    const expandedActorAliases = Array.from(
      new Set(
        [
          normPeer,
          ...actorCandidates.map((v) => v.replace(/^@+/, '').toLowerCase()),
          ...getCachedMastiBaseAliases(actorCandidates),
        ].filter((v) => Boolean(v) && !isPlaceholderActorValue(v) && !ownerSet.has(v)),
      ),
    );
    if (expandedActorAliases.some((a) => ownerSet.has(a))) return;

    const detectedEmail = actorCandidates.find((c) => c.includes('@'));
    const detectedUserId = actorCandidates.find(
      (c) => !c.includes('@') && !/^usr_/i.test(c) && !/^[a-z0-9]{24,}$/i.test(c),
    );

    const rawName = String(raw.actorName || raw.senderName || raw.fromUserName || '').trim();
    const isAdminPeer = isMasterCreatorAdminIdentity(
      normPeer,
      detectedEmail,
      detectedUserId,
      rawName,
      ...actorCandidates,
    );
    const permanentAdminPeer = isAdminPeer ? readMasterAdminPermanentProfile() : null;
    const peerName = isAdminPeer
      ? MASTER_CREATOR_ADMIN_DISPLAY_NAME
      : (rawName && !isPlaceholderActorValue(rawName) ? rawName : peerRaw);
    const rawPeerAvatar = normalizeMastiAvatarUrl(
      raw.actorAvatar || raw.senderAvatar || raw.fromProfilePic || raw.avatar || raw.profilePic || '',
    );
    const peerAvatar = isAdminPeer
      ? resolveMasterAdminAvatar(rawPeerAvatar, permanentAdminPeer?.profileImage)
      : rawPeerAvatar;
    const createdAt = String(raw.createdAt || raw.updatedAt || new Date().toISOString());
    const lastMessage = String(raw.message || raw.text || raw.comment || '').trim();
    const notifId = String(raw.notificationId || raw.id || raw._id || `${normPeer}_${createdAt}`);
    const isRead = Boolean(raw.isRead || raw.read);

    const existingIdx = threads.findIndex((t) => {
      const tAliases = new Set([
        t.peerId.replace(/^@+/, '').toLowerCase(),
        ...(t.peerAliases || []),
      ]);
      return expandedActorAliases.some((a) => tAliases.has(a));
    });

    const nextTs = Date.parse(createdAt) || 0;
    if (existingIdx === -1) {
      threads.push({
        notificationId: notifId,
        notificationIds: [notifId],
        peerId: isAdminPeer ? MASTER_CREATOR_ADMIN_MASTIBASE_ID : peerRaw.replace(/^@+/, ''),
        peerName: peerName && !isPlaceholderActorValue(peerName) ? peerName : peerRaw,
        peerAvatar,
        peerUserId: isAdminPeer ? MASTER_CREATOR_ADMIN_HANDLE : detectedUserId,
        peerEmail: isAdminPeer ? MASTER_CREATOR_ADMIN_EMAIL : detectedEmail,
        peerAliases: isAdminPeer
          ? Array.from(new Set([...expandedActorAliases, ...MASTER_CREATOR_ADMIN_LEGACY_ALIASES.map((v) => v.replace(/^@+/, '').toLowerCase())]))
          : expandedActorAliases,
        lastMessage: lastMessage || 'Sent you a message',
        lastMessageAt: createdAt,
        isRead,
      });
    } else {
      const existing = threads[existingIdx];
      const prevTs = Date.parse(existing.lastMessageAt) || 0;
      const unionAliases = Array.from(
        new Set([...(existing.peerAliases || []), ...expandedActorAliases]),
      );
      const unionNotifIds = Array.from(
        new Set([...(existing.notificationIds || [existing.notificationId]), notifId]),
      );
      const keepNew = nextTs >= prevTs;
      threads[existingIdx] = {
        ...existing,
        notificationId: keepNew ? notifId : existing.notificationId,
        notificationIds: unionNotifIds,
        peerId: existing.peerId || peerRaw.replace(/^@+/, ''),
        peerName:
          (keepNew && peerName && !isPlaceholderActorValue(peerName) && peerName.toLowerCase() !== normPeer
            ? peerName
            : '') ||
          (existing.peerName && !isPlaceholderActorValue(existing.peerName) ? existing.peerName : '') ||
          peerName ||
          peerRaw,
        peerAvatar: existing.peerAvatar || peerAvatar,
        peerUserId: existing.peerUserId || detectedUserId,
        peerEmail: existing.peerEmail || detectedEmail,
        peerAliases: unionAliases,
        lastMessage: keepNew ? (lastMessage || existing.lastMessage || 'Sent you a message') : existing.lastMessage,
        lastMessageAt: keepNew ? createdAt : existing.lastMessageAt,
        isRead: keepNew ? isRead : existing.isRead && isRead,
      };
    }
  });

  return threads.sort(
    (a, b) => (Date.parse(b.lastMessageAt) || 0) - (Date.parse(a.lastMessageAt) || 0),
  );
};

export const sendMastiBaseChatMessage = async (payload: {
  userId?: string;
  userName?: string;
  senderId: string;
  senderName?: string;
  senderAvatar?: string;
  receiverId: string;
  receiverName?: string;
  receiverAvatar?: string;
  message: string;
  clientId?: string;
}) => {
  try {
    const senderId = String(payload.senderId || payload.userId || '').trim();
    const userId = String(payload.userId || senderId).trim();
    const senderName = String(payload.senderName || payload.userName || senderId).trim();
    const receiverId = String(payload.receiverId || '').trim();
    const body = {
      userId,
      userName: senderName,
      senderId,
      senderName,
      senderAvatar: compactChatAvatarForWire(payload.senderAvatar),
      receiverId,
      receiverName: payload.receiverName || '',
      receiverAvatar: compactChatAvatarForWire(payload.receiverAvatar),
      message: payload.message,
      ...(payload.clientId ? { clientId: payload.clientId } : {}),
    };
    const res = await fetchWithChatTimeout(
      `${API_BASE}/api/v1/social/chat/send`,
      {
        method: 'POST',
        headers: apiHeaders({
          ...(senderId || userId ? { 'x-user-id': senderId || userId } : {}),
          ...(senderName ? { 'x-user-name': senderName } : {}),
        }),
        body: JSON.stringify(body),
      },
      9500,
    );
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      return {
        success: false,
        networkError: res.status >= 500 || res.status === 408 || res.status === 429,
        status: res.status,
        error: data?.error || data?.message || `HTTP ${res.status}`,
      };
    }
    return data || { success: true };
  } catch (err) {
    console.warn('[MastiBase API] Chat send failed:', err);
    return {
      success: false,
      networkError: true,
      error: err instanceof Error ? err.message : 'Message send failed',
    };
  }
};

export const getMastiBaseChatConversation = async (user1: string, user2: string) => {
  const u1 = String(user1 || '').trim();
  const u2 = String(user2 || '').trim();
  if (!u1 || !u2) return [];
  const activeHeaders = getActiveMastiUserHeaders();
  const effectiveViewer = activeHeaders['x-user-id'] || u1;
  try {
    const res = await fetchWithChatTimeout(
      `${API_BASE}/api/v1/social/chat/conversation?user1=${encodeURIComponent(u1)}&user2=${encodeURIComponent(u2)}`,
      {
        headers: apiHeaders(effectiveViewer ? { 'x-user-id': effectiveViewer } : {}),
      },
      7500,
    );
    if (!res.ok) return [];
    const data = await res.json().catch(() => null);
    const rawList = Array.isArray(data?.messages)
      ? data.messages
      : Array.isArray(data?.data)
        ? data.data
        : Array.isArray(data?.data?.messages)
          ? data.data.messages
          : [];
    return rawList.map((m: any) => {
      const isAdminMsg = isMasterCreatorAdminIdentity(
        m?.senderId,
        m?.userId,
        m?.senderName,
        m?.userName,
        m?.senderEmail,
      );
      const adminPerm = isAdminMsg ? readMasterAdminPermanentProfile() : null;
      const rawSenderAvatar = normalizeMastiAvatarUrl(m?.senderAvatar || m?.userAvatar || '');
      return {
        ...m,
        id: String(m?.id || m?.messageId || `${m?.senderId || 'u'}_${m?.createdAt || ''}_${String(m?.message || m?.text || '').slice(0, 12)}`),
        senderId: String(m?.senderId || m?.userId || ''),
        senderName: isAdminMsg
          ? MASTER_CREATOR_ADMIN_DISPLAY_NAME
          : String(m?.senderName || m?.userName || ''),
        senderAvatar: isAdminMsg
          ? resolveMasterAdminAvatar(rawSenderAvatar, adminPerm?.profileImage)
          : rawSenderAvatar,
        receiverId: String(m?.receiverId || m?.recipientId || ''),
        text: String(m?.text ?? m?.message ?? ''),
        message: String(m?.message ?? m?.text ?? ''),
        createdAt: String(m?.createdAt || m?.timestamp || new Date().toISOString()),
      };
    });
  } catch (err) {
    console.warn('[MastiBase API] Chat conversation fetch failed:', err);
  }
  return [];
};

export const getMastiBaseChatThreads = async (myEmailOrId?: string) => {
  const activeHeaders = getActiveMastiUserHeaders();
  const targetId = String(myEmailOrId || activeHeaders['x-user-id'] || '').trim();
  if (!targetId) return [];
  try {
    const res = await fetchWithChatTimeout(
      `${API_BASE}/api/v1/social/chat/threads/${encodeURIComponent(targetId)}`,
      {
        headers: apiHeaders({ 'x-user-id': targetId }),
        cache: 'no-store',
      },
      7500,
    );
    if (!res.ok) return [];
    const data = await res.json().catch(() => null);
    const rawThreads = Array.isArray(data?.threads)
      ? data.threads
      : Array.isArray(data?.data)
        ? data.data
        : Array.isArray(data?.chatThreads)
          ? data.chatThreads
          : [];
    return rawThreads
      .map((t: any) => {
        const peerRaw = String(
          t?.peerId ||
            t?.peerEmail ||
            t?.otherUserId ||
            t?.userId ||
            t?.partnerId ||
            t?.email ||
            '',
        ).trim();
        if (!peerRaw) return null;
        const isAdminPeer = isMasterCreatorAdminIdentity(
          peerRaw,
          t?.peerEmail,
          t?.peerName,
          t?.userName,
        );
        const adminPerm = isAdminPeer ? readMasterAdminPermanentProfile() : null;
        const rawAvatar = normalizeMastiAvatarUrl(t?.peerAvatar || t?.avatarUrl || t?.avatar || '');
        const peerAvatar = isAdminPeer
          ? resolveMasterAdminAvatar(rawAvatar, adminPerm?.profileImage)
          : rawAvatar;
        const peerName = isAdminPeer
          ? MASTER_CREATOR_ADMIN_DISPLAY_NAME
          : String(t?.peerName || t?.name || t?.userName || peerRaw).trim();
        return {
          ...t,
          peerId: isAdminPeer ? MASTER_CREATOR_ADMIN_MASTIBASE_ID : peerRaw.replace(/^@+/, ''),
          peerName,
          peerAvatar,
          peerEmail: isAdminPeer ? MASTER_CREATOR_ADMIN_EMAIL : (t?.peerEmail || (peerRaw.includes('@') ? peerRaw : undefined)),
          peerUserId: isAdminPeer ? MASTER_CREATOR_ADMIN_HANDLE : (t?.peerUserId || t?.username || undefined),
          lastMessage: String(t?.lastMessage || t?.message || t?.text || ''),
          lastMessageAt: String(t?.lastMessageAt || t?.updatedAt || t?.createdAt || ''),
          unreadCount: Number(t?.unreadCount ?? (t?.isRead === false || t?.read === false ? 1 : 0)) || 0,
          isOnline: Boolean(t?.isOnline),
          lastMessageIsMine: Boolean(t?.lastMessageIsMine || t?.lastSenderIsMine),
        };
      })
      .filter(Boolean);
  } catch (err) {
    console.warn('[MastiBase API] Chat threads fetch failed:', err);
  }
  return [];
};

export const initiateMastiBaseCall = async (payload: {
  receiverId: string;
  receiverName: string;
  callType: 'video' | 'audio';
}) => {
  try {
    const res = await fetch(`${API_BASE}/api/v1/social/call`, {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    return data;
  } catch (err) {
    console.warn('[MastiBase API] Call initiate failed:', err);
    return { success: false, error: err instanceof Error ? err.message : 'Call initiation failed' };
  }
};

export const sendMastiBaseCallSignal = async (payload: {
  senderId: string;
  receiverId: string;
  type: 'offer' | 'answer' | 'candidate';
  payload: any;
}) => {
  try {
    const res = await fetch(`${API_BASE}/api/v1/social/call/signal`, {
      method: 'POST',
      headers: apiHeaders(payload.senderId ? { 'x-user-id': payload.senderId } : {}),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    return data;
  } catch (err) {
    console.warn('[MastiBase API] Call signal send failed:', err);
    return { success: false, error: err instanceof Error ? err.message : 'Signal send failed' };
  }
};

export const getMastiBaseCallSignals = async (myEmail: string) => {
  const cleanEmail = String(myEmail || '').trim();
  if (!cleanEmail) return [];
  try {
    const res = await fetch(`${API_BASE}/api/v1/social/call/signals/${encodeURIComponent(cleanEmail)}`, {
      headers: apiHeaders({ 'x-user-id': cleanEmail }),
    });
    const data = await res.json();
    if (data && data.success && Array.isArray(data.signals)) {
      return data.signals;
    }
  } catch (err) {
    console.warn('[MastiBase API] Call signals fetch failed:', err);
  }
  return [];
};

export const updateMastiBaseCallStatus = async (payload: {
  callId: string;
  status: 'connected' | 'ended';
}) => {
  try {
    const res = await fetch(`${API_BASE}/api/v1/social/call/status`, {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    return data;
  } catch (err) {
    console.warn('[MastiBase API] Call status update failed:', err);
    return { success: false, error: err instanceof Error ? err.message : 'Status update failed' };
  }
};

const ALL_VIDEO_QUALITIES = ['240p', '260p', '360p', '460p', '480p', '720p', '1080p'] as const;
const LOCAL_SERVER_BASE = String((import.meta as any)?.env?.VITE_API_BASE_URL || '').replace(/\/+$/, '');

export const getMastiAudios = async () => {
  try {
    const mediaList = await getMastiBaseMediaLibrary({ folder: 'audio', limit: 40 });
    return (Array.isArray(mediaList) ? mediaList : [])
      .map((item: any, idx: number) => {
        const audioUrl = String(item?.audioUrl || item?.url || item?.fileUrl || '').trim();
        if (!audioUrl || !/^https?:\/\//i.test(audioUrl)) return null;
        return {
          id: String(item?.id || `audio_${idx + 1}`),
          title: String(item?.title || item?.name || 'Audio Track'),
          artist: String(item?.artist || item?.userName || item?.username || 'Masti Creator'),
          cover: normalizeMastiAvatarUrl(item?.posterUrl || item?.thumbnailUrl || item?.cover || ''),
          duration: String(item?.duration || '0:30'),
          audioUrl,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  } catch {
    return [];
  }
};

export const uploadVideoToMastiBash = async (
  fileUri: string,
  userEmailOrMetadata?: any,
  onProgressCallback?: any,
  extraMetadata?: any,
) => {
  let userEmail = 'user@masti.in';
  let title = 'Masti Video';
  let description = '#masti #trending';
  let onProgress = typeof onProgressCallback === 'function' ? onProgressCallback : undefined;
  const mergedMeta: any = {};

  if (typeof userEmailOrMetadata === 'string') {
    userEmail = userEmailOrMetadata;
  } else if (typeof userEmailOrMetadata === 'object' && userEmailOrMetadata !== null) {
    Object.assign(mergedMeta, userEmailOrMetadata);
    userEmail = userEmailOrMetadata.userEmail || userEmailOrMetadata.email || userEmail;
    title = userEmailOrMetadata.title || title;
    description = userEmailOrMetadata.description || description;
  }

  if (typeof onProgressCallback === 'object' && onProgressCallback !== null) {
    const meta = onProgressCallback;
    Object.assign(mergedMeta, meta);
    userEmail = meta.userEmail || userEmail;
    title = meta.title || title;
    description = meta.description || description;
  }

  if (extraMetadata && typeof extraMetadata === 'object') {
    Object.assign(mergedMeta, extraMetadata);
    userEmail = extraMetadata.userEmail || extraMetadata.email || userEmail;
    title = extraMetadata.title || title;
    description = extraMetadata.description || extraMetadata.caption || description;
    if (typeof extraMetadata.onProgress === 'function') onProgress = extraMetadata.onProgress;
  }

  const cleanUsername = String(mergedMeta.userId || mergedMeta.userName || mergedMeta.username || '')
    .trim()
    .replace(/^@+/, '');
  const handleWithAt = cleanUsername ? `@${cleanUsername}` : '';
  const creatorLabel = handleWithAt || String(mergedMeta.name || '').trim();
  const uploadOwnerId = String(
    mergedMeta.mastiBaseUserId || userEmail || mergedMeta.firebaseUid || handleWithAt || '',
  ).trim();
  const uploadUserHeaders: Record<string, string> = {
    ...(userEmail && userEmail !== 'user@masti.in' ? { 'x-user-id': userEmail } : uploadOwnerId ? { 'x-user-id': uploadOwnerId } : {}),
    ...(creatorLabel ? { 'x-user-name': creatorLabel } : {}),
  };

  try {
    const formData = new FormData();
    formData.append('userEmail', userEmail);
    formData.append('title', title);
    formData.append('description', description);
    if (cleanUsername) formData.append('username', cleanUsername);
    if (creatorLabel) formData.append('userName', creatorLabel);
    if (uploadOwnerId || handleWithAt) formData.append('userId', uploadOwnerId || handleWithAt);
    if (handleWithAt) formData.append('handle', handleWithAt);
    if (mergedMeta.firebaseUid) formData.append('firebaseUid', String(mergedMeta.firebaseUid));
    if (mergedMeta.mastiBaseUserId) formData.append('mastiBaseUserId', String(mergedMeta.mastiBaseUserId));
    if (mergedMeta.avatarUrl || mergedMeta.userAvatar) {
      const av = String(mergedMeta.avatarUrl || mergedMeta.userAvatar);
      formData.append('userAvatar', av);
      formData.append('avatarUrl', av);
    }
    if (mergedMeta.thumbnailUrl) formData.append('thumbnailUrl', String(mergedMeta.thumbnailUrl));
    const posterUrlVal = String(mergedMeta.posterUrl || mergedMeta.thumbnailUrl || '').trim();
    if (posterUrlVal) formData.append('posterUrl', posterUrlVal);
    if (description) formData.append('caption', String(mergedMeta.caption || description));
    if (mergedMeta.folder) formData.append('folder', String(mergedMeta.folder));
    if (Array.isArray(mergedMeta.tags) && mergedMeta.tags.length > 0) {
      formData.append('tags', JSON.stringify(mergedMeta.tags));
    } else if (typeof mergedMeta.tags === 'string' && mergedMeta.tags.trim()) {
      formData.append('tags', mergedMeta.tags.trim());
    }
    if (mergedMeta.song?.title) formData.append('soundtrackTitle', String(mergedMeta.song.title));
    const resolvedVisibility =
      String(mergedMeta.visibility || '').trim().toLowerCase() ||
      (String(mergedMeta.privacy || '').trim().toLowerCase() === 'private' ? 'private' : 'public');
    formData.append('visibility', resolvedVisibility);
    if (mergedMeta.privacy) formData.append('privacy', String(mergedMeta.privacy));
    const isOriginalUpload =
      mergedMeta.isOriginal !== undefined
        ? Boolean(mergedMeta.isOriginal)
        : !(mergedMeta.song && mergedMeta.song.title && mergedMeta.song.title !== 'Original Audio');
    formData.append('isOriginal', String(isOriginalUpload));
    if (typeof mergedMeta.hideLikes === 'boolean') formData.append('hideLikes', String(mergedMeta.hideLikes));
    if (typeof mergedMeta.hideComments === 'boolean') formData.append('hideComments', String(mergedMeta.hideComments));
    if (typeof mergedMeta.hideSaves === 'boolean') formData.append('hideSaves', String(mergedMeta.hideSaves));
    if (typeof mergedMeta.hideShares === 'boolean') formData.append('hideShares', String(mergedMeta.hideShares));
    if (typeof mergedMeta.brandedContent === 'boolean') {
      formData.append('brandedContent', String(mergedMeta.brandedContent));
      formData.append('isSponsored', String(mergedMeta.brandedContent));
    }
    if (typeof mergedMeta.highQuality === 'boolean') formData.append('highQuality', String(mergedMeta.highQuality));
    if (Array.isArray(mergedMeta.taggedPeople) && mergedMeta.taggedPeople.length > 0) {
      formData.append('taggedPeople', JSON.stringify(mergedMeta.taggedPeople));
    }
    if (Array.isArray(mergedMeta.links) && mergedMeta.links.length > 0) {
      formData.append('links', JSON.stringify(mergedMeta.links));
    }
    if (onProgress) onProgress(10);

    let blob: Blob | null = null;
    if (fileUri) {
      if (fileUri.startsWith('data:')) {
        const parts = fileUri.split(',');
        const mimeMatch = parts[0].match(/:(.*?);/);
        const mime = mimeMatch ? mimeMatch[1] : 'video/mp4';
        const bstr = atob(parts[1]);
        let n = bstr.length;
        const u8arr = new Uint8Array(n);
        while (n--) u8arr[n] = bstr.charCodeAt(n);
        blob = new Blob([u8arr], { type: mime });
      } else {
        blob = await (await fetch(fileUri)).blob();
      }
    }

    const songObj = mergedMeta.song;
    const hasMuxableSongAudio = Boolean(
      songObj?.audioUrl &&
        /^https?:\/\//i.test(String(songObj.audioUrl)) &&
        songObj.title !== 'Original Audio',
    );
    const hasSegmentEdits =
      Array.isArray(mergedMeta.segments) &&
      mergedMeta.segments.length > 0 &&
      (mergedMeta.segments.length > 1 ||
        mergedMeta.segments[0]?.start > 0.005 ||
        mergedMeta.segments[0]?.end < 0.995);

    let audioMuxedInVideo = false;
    let muxedLocalUrl: string | undefined;
    let muxedDuration: number | undefined;
    let compressedWidth: number | undefined;
    let compressedHeight: number | undefined;
    let muxJobId = '';

    if (blob && blob.size > 100 && (hasMuxableSongAudio || hasSegmentEdits) && Boolean(LOCAL_SERVER_BASE)) {
      try {
        if (onProgress) onProgress(18);
        const muxParams = new URLSearchParams();
        muxParams.set('mimeType', blob.type || 'video/webm');
        if (hasMuxableSongAudio) {
          muxParams.set('audioUrl', String(songObj.audioUrl));
          if (Number.isFinite(Number(songObj.trimStart))) {
            muxParams.set('trimStart', String(Math.max(0, Number(songObj.trimStart))));
          }
          if (Number.isFinite(Number(songObj.trimEnd)) && Number(songObj.trimEnd) > Number(songObj.trimStart || 0)) {
            muxParams.set('trimEnd', String(Number(songObj.trimEnd)));
          }
          muxParams.set(
            'musicVol',
            String(typeof mergedMeta.musicVol === 'number' ? mergedMeta.musicVol : 100),
          );
          muxParams.set(
            'originalSoundVol',
            String(typeof mergedMeta.originalSoundVol === 'number' ? mergedMeta.originalSoundVol : 0),
          );
        } else {
          muxParams.set(
            'originalSoundVol',
            String(typeof mergedMeta.originalSoundVol === 'number' ? mergedMeta.originalSoundVol : 100),
          );
        }
        if (hasSegmentEdits) muxParams.set('segments', JSON.stringify(mergedMeta.segments));

        const muxContentType =
          blob.type && !/json|text|html/i.test(blob.type)
            ? blob.type
            : 'application/octet-stream';
        const muxRes = await fetch(`${LOCAL_SERVER_BASE}/api/media/mux?${muxParams.toString()}`, {
          method: 'POST',
          headers: { 'Content-Type': muxContentType },
          body: blob,
        });
        if (muxRes.ok) {
          const muxedBlob = await muxRes.blob();
          if (muxedBlob && muxedBlob.size > 100) {
            blob = muxedBlob;
            audioMuxedInVideo = muxRes.headers.get('X-Audio-Muxed') === '1';
            muxJobId = String(muxRes.headers.get('X-Mux-Job-Id') || '').trim();
            const durHeader = Number(muxRes.headers.get('X-Video-Duration') || 0);
            if (Number.isFinite(durHeader) && durHeader > 0.1) muxedDuration = durHeader;
            if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
              muxedLocalUrl = URL.createObjectURL(muxedBlob);
            }
          }
        }
      } catch (muxErr) {
        console.warn('[MastiBase] Server mux skipped, uploading raw video + metadata:', muxErr);
      }
    } else if (blob && blob.size > 100 && Boolean(LOCAL_SERVER_BASE)) {
      // Automatically compress uploaded videos cleanly (libx264 CRF 22, <=1080p, +faststart) without visible quality loss
      try {
        if (onProgress) onProgress(18);
        const compressParams = new URLSearchParams();
        compressParams.set('mimeType', blob.type || 'video/mp4');
        const compressContentType =
          blob.type && !/json|text|html/i.test(blob.type)
            ? blob.type
            : 'application/octet-stream';
        const compressRes = await fetch(
          `${LOCAL_SERVER_BASE}/api/media/compress-upload?${compressParams.toString()}`,
          {
            method: 'POST',
            headers: { 'Content-Type': compressContentType },
            body: blob,
          },
        );
        if (compressRes.ok) {
          const compressedBlob = await compressRes.blob();
          if (compressedBlob && compressedBlob.size > 100) {
            blob = compressedBlob;
            muxJobId = String(compressRes.headers.get('X-Mux-Job-Id') || '').trim();
            const durHeader = Number(compressRes.headers.get('X-Video-Duration') || 0);
            if (Number.isFinite(durHeader) && durHeader > 0.1) muxedDuration = durHeader;
            const wHeader = Number(compressRes.headers.get('X-Video-Width') || 0);
            const hHeader = Number(compressRes.headers.get('X-Video-Height') || 0);
            if (Number.isFinite(wHeader) && wHeader > 0) compressedWidth = wHeader;
            if (Number.isFinite(hHeader) && hHeader > 0) compressedHeight = hHeader;
            if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
              muxedLocalUrl = URL.createObjectURL(compressedBlob);
            }
          }
        }
      } catch (compErr) {
        console.warn('[MastiBase] Auto compression skipped, continuing with original video:', compErr);
      }
    }

    if (songObj) {
      if (songObj.id) {
        formData.append('songId', String(songObj.id));
        formData.append('musicId', String(songObj.id));
      }
      if (songObj.title) {
        formData.append('songTitle', String(songObj.title));
        formData.append('musicTitle', String(songObj.title));
      }
      if (songObj.artist) {
        formData.append('songArtist', String(songObj.artist));
        formData.append('musicArtist', String(songObj.artist));
      }
      if (songObj.cover) {
        formData.append('songCover', String(songObj.cover));
        formData.append('musicCover', String(songObj.cover));
      }
      if (songObj.audioUrl) {
        formData.append('audioUrl', String(songObj.audioUrl));
        formData.append('musicUrl', String(songObj.audioUrl));
      }
      formData.append(
        'music',
        JSON.stringify({
          id: songObj.id,
          title: songObj.title,
          artist: songObj.artist,
          cover: songObj.cover,
          url: songObj.audioUrl,
          audioUrl: songObj.audioUrl,
          trimStart: songObj.trimStart,
          trimEnd: songObj.trimEnd,
          audioMuxedInVideo,
        }),
      );
    }

    if (blob && typeof document !== 'undefined' && (!compressedWidth || !compressedHeight || !muxedDuration)) {
      try {
        const probeResult = await new Promise<{ width?: number; height?: number; duration?: number }>((resolve) => {
          const tempUrl = URL.createObjectURL(blob);
          const videoEl = document.createElement('video');
          videoEl.preload = 'metadata';
          videoEl.muted = true;
          const finish = (dims: { width?: number; height?: number; duration?: number }) => {
            try {
              URL.revokeObjectURL(tempUrl);
            } catch {}
            resolve(dims);
          };
          const timer = setTimeout(() => finish({}), 1500);
          videoEl.onloadedmetadata = () => {
            clearTimeout(timer);
            finish({
              width: videoEl.videoWidth || undefined,
              height: videoEl.videoHeight || undefined,
              duration: Number.isFinite(videoEl.duration) && videoEl.duration > 0 ? videoEl.duration : undefined,
            });
          };
          videoEl.onerror = () => {
            clearTimeout(timer);
            finish({});
          };
          videoEl.src = tempUrl;
        });
        if (!compressedWidth && probeResult.width) compressedWidth = probeResult.width;
        if (!compressedHeight && probeResult.height) compressedHeight = probeResult.height;
        if (!muxedDuration && probeResult.duration) muxedDuration = probeResult.duration;
      } catch {}
    }

    if (compressedWidth && compressedWidth > 0) formData.append('width', String(Math.round(compressedWidth)));
    if (compressedHeight && compressedHeight > 0) formData.append('height', String(Math.round(compressedHeight)));
    if (muxedDuration && muxedDuration > 0) formData.append('duration', String(Math.round(muxedDuration)));
    if (blob) {
      const uploadFilename =
        blob.type && blob.type.includes('webm') && !audioMuxedInVideo ? 'masti_upload.webm' : 'masti_upload.mp4';
      formData.append('files', blob, uploadFilename);
    }

    if (onProgress) onProgress(35);

    const storedQualityHint = getStoredMastiVideoQualitySync(
      mergedMeta.accountId || mergedMeta.firebaseUid,
    );
    const preferredQuality =
      mergedMeta.preferredQuality && mergedMeta.preferredQuality !== 'auto'
        ? mergedMeta.preferredQuality
        : storedQualityHint !== 'auto'
          ? storedQualityHint
          : '720p';
    const prepareJobId = `job_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const transcodeContentType =
      blob?.type && !/json|text|html/i.test(blob.type) ? blob.type : 'application/octet-stream';

    // Start adaptive bitrate + HLS transcoding only when explicit LOCAL_SERVER_BASE is configured
    const preparePromise: Promise<boolean> =
      blob && blob.size > 100 && Boolean(LOCAL_SERVER_BASE)
        ? (() => {
            const pParams = new URLSearchParams();
            pParams.set('jobId', prepareJobId);
            if (preferredQuality) pParams.set('preferredQuality', String(preferredQuality));
            if (muxJobId) pParams.set('muxJobId', muxJobId);
            if (blob.type) pParams.set('mimeType', blob.type);
            return fetch(`${LOCAL_SERVER_BASE}/api/media/transcode-prepare?${pParams.toString()}`, {
              method: 'POST',
              ...(muxJobId
                ? {}
                : {
                    headers: { 'Content-Type': transcodeContentType },
                    body: blob,
                  }),
            })
              .then((r) => r.ok)
              .catch(() => false);
          })()
        : Promise.resolve(false);

    const data: any = await new Promise((resolve, reject) => {
      try {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', `${MASTI_BASE_URL}${mastiEndpoints.media.upload}`);
        const xhrHeaders = buildMastiHeaders(uploadUserHeaders, false);
        Object.entries(xhrHeaders).forEach(([k, v]) => {
          if (v) xhr.setRequestHeader(k, v);
        });
        if (xhr.upload && onProgress) {
          xhr.upload.onprogress = (e) => {
            if (e.lengthComputable && e.total > 0) {
              const pct = Math.min(65, Math.max(25, Math.round(25 + (e.loaded / e.total) * 40)));
              onProgress(pct);
            }
          };
        }
        xhr.onload = () => {
          try {
            const parsed = xhr.responseText ? JSON.parse(xhr.responseText) : null;
            if (xhr.status >= 200 && xhr.status < 300 && parsed && parsed.success !== false) {
              resolve(parsed);
            } else {
              reject(new Error(parsed?.error || parsed?.message || `Upload failed (${xhr.status})`));
            }
          } catch {
            reject(new Error(`Invalid upload response (${xhr.status})`));
          }
        };
        xhr.onerror = () => {
          reject(new Error('Network error while uploading video'));
        };
        xhr.send(formData);
      } catch {
        mastiFetch(mastiEndpoints.media.upload, {
          method: 'POST',
          extraHeaders: uploadUserHeaders,
          body: formData,
        })
          .then(async (r) => {
            const parsed = await r.json().catch(() => null);
            if (!r.ok || !parsed || parsed.success === false) {
              throw new Error(parsed?.error || parsed?.message || `Upload failed (${r.status})`);
            }
            return parsed;
          })
          .then(resolve)
          .catch(reject);
      }
    });

    const payload = data?.data || data?.media || data;
    const videoId = data?.videoId || payload?.id || data?.id || 'v_' + Date.now();
    const finalUrl =
      payload?.videoUrl ||
      payload?.secure_url ||
      payload?.fileUrl ||
      payload?.url ||
      data?.videoUrl ||
      data?.secure_url ||
      data?.fileUrl ||
      data?.url ||
      muxedLocalUrl ||
      fileUri;
    const finalThumb =
      payload?.thumbnailUrl ||
      payload?.thumbnail_url ||
      payload?.thumbnail ||
      data?.thumbnailUrl ||
      data?.thumbnail_url ||
      data?.thumbnail ||
      '';

    if (onProgress) onProgress(68);

    let generatedQualityUrls: Record<string, string> = {};
    let generatedQualities: Array<{ id: string; quality: string; label: string; url: string; bytes?: number }> = [];

    const existingQualities = payload?.qualities || data?.qualities;
    if (Array.isArray(existingQualities)) {
      for (const qItem of existingQualities) {
        const qName = String(qItem?.quality || qItem?.id || qItem?.label || '').trim();
        if (qName && qItem?.url) {
          generatedQualityUrls[qName] = String(qItem.url);
        }
      }
    }
    if (payload?.qualityUrls && typeof payload.qualityUrls === 'object') {
      generatedQualityUrls = { ...generatedQualityUrls, ...payload.qualityUrls };
    } else if (data?.qualityUrls && typeof data.qualityUrls === 'object') {
      generatedQualityUrls = { ...generatedQualityUrls, ...data.qualityUrls };
    }

    let transcodePct = 68;
    const transcodeTicker =
      typeof window !== 'undefined' && onProgress
        ? window.setInterval(() => {
            transcodePct = Math.min(98, transcodePct + 1);
            onProgress(transcodePct);
          }, 420)
        : null;

    let resolvedHlsUrl = '';
    try {
      let transcodeJson: any = null;
      const canUseLocalMediaServer = Boolean(LOCAL_SERVER_BASE);
      const uploaderHeaders = getActiveMastiUserHeaders();
      const uploaderAuthToken = String(uploaderHeaders['Authorization'] || '')
        .replace(/^Bearer\s+/i, '')
        .trim();
      const preparedOk = canUseLocalMediaServer ? await preparePromise : false;
      if (preparedOk) {
        const bindRes = await fetch(`${LOCAL_SERVER_BASE}/api/media/bind-qualities`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jobId: prepareJobId,
            videoId: String(videoId),
            videoUrl: finalUrl && /^https?:\/\//i.test(String(finalUrl)) ? String(finalUrl) : '',
            preferredQuality: String(preferredQuality || '720p'),
            userEmail: String(userEmail || ''),
            firebaseUid: String(mergedMeta.firebaseUid || ''),
            mastiBaseUserId: String(mergedMeta.mastiBaseUserId || payload?.userId || ''),
            ...(uploaderAuthToken ? { authToken: uploaderAuthToken } : {}),
          }),
        });
        if (bindRes.ok) {
          transcodeJson = await bindRes.json().catch(() => null);
        }
      }

      if (!transcodeJson && canUseLocalMediaServer) {
        const qParams = new URLSearchParams();
        qParams.set('videoId', String(videoId));
        if (preferredQuality) qParams.set('preferredQuality', String(preferredQuality));
        if (userEmail) qParams.set('userEmail', String(userEmail));
        if (mergedMeta.firebaseUid) qParams.set('firebaseUid', String(mergedMeta.firebaseUid));
        if (mergedMeta.mastiBaseUserId || payload?.userId) {
          qParams.set('mastiBaseUserId', String(mergedMeta.mastiBaseUserId || payload?.userId));
        }
        if (uploaderAuthToken) qParams.set('authToken', uploaderAuthToken);
        if (muxJobId) qParams.set('muxJobId', muxJobId);
        if (finalUrl && /^https?:\/\//i.test(String(finalUrl))) {
          qParams.set('videoUrl', String(finalUrl));
        }
        if (blob?.type) {
          qParams.set('mimeType', blob.type);
        }
        const transcodeRes = await fetch(`${LOCAL_SERVER_BASE}/api/media/transcode-qualities?${qParams.toString()}`, {
          method: 'POST',
          ...(!muxJobId && blob && blob.size > 100
            ? {
                headers: { 'Content-Type': transcodeContentType },
                body: blob,
              }
            : {}),
        });
        if (transcodeRes.ok) {
          transcodeJson = await transcodeRes.json().catch(() => null);
        }
      }

      if (transcodeJson?.qualityUrls && typeof transcodeJson.qualityUrls === 'object') {
        generatedQualityUrls = {
          ...generatedQualityUrls,
          ...transcodeJson.qualityUrls,
        };
      }
      if (Array.isArray(transcodeJson?.qualities) && transcodeJson.qualities.length > 0) {
        generatedQualities = transcodeJson.qualities;
      }
      if (transcodeJson?.hlsUrl && typeof transcodeJson.hlsUrl === 'string') {
        resolvedHlsUrl = String(transcodeJson.hlsUrl).trim();
      } else if (transcodeJson?.adaptiveStreamUrl && /\.m3u8(\?|$)/i.test(String(transcodeJson.adaptiveStreamUrl))) {
        resolvedHlsUrl = String(transcodeJson.adaptiveStreamUrl).trim();
      }
    } catch (transcodeErr) {
      console.warn('[MastiBase] Multi-quality transcode fallback:', transcodeErr);
    } finally {
      if (transcodeTicker !== null && typeof window !== 'undefined') {
        window.clearInterval(transcodeTicker);
      }
    }

    if (!resolvedHlsUrl) {
      const upstreamHls = String(
        payload?.hlsUrl ||
          payload?.hls_url ||
          data?.hlsUrl ||
          data?.hls_url ||
          (/\.m3u8(\?|$)/i.test(String(generatedQualityUrls.auto || '')) ? generatedQualityUrls.auto : '') ||
          '',
      ).trim();
      if (upstreamHls) resolvedHlsUrl = upstreamHls;
    }

    if (resolvedHlsUrl) {
      generatedQualityUrls.auto = resolvedHlsUrl;
    } else if (!generatedQualityUrls.auto && finalUrl) {
      generatedQualityUrls.auto = finalUrl;
    }

    const byQuality = new Map<string, { id: string; quality: string; label: string; url: string; bytes?: number }>();
    for (const existing of generatedQualities) {
      const qKey = typeof existing === 'string' ? existing : existing?.quality;
      const qUrl = typeof existing === 'string' ? (generatedQualityUrls[qKey] || '') : existing?.url;
      if (qKey && qUrl) {
        byQuality.set(qKey, typeof existing === 'string' ? { id: qKey, quality: qKey, label: qKey, url: qUrl } : existing);
      }
    }
    for (const qKey of ALL_VIDEO_QUALITIES) {
      const qUrl = generatedQualityUrls[qKey];
      if (qUrl && qUrl !== finalUrl && !byQuality.has(qKey)) {
        byQuality.set(qKey, {
          id: qKey,
          quality: qKey,
          label: qKey,
          url: qUrl,
        });
      }
    }
    generatedQualities = ALL_VIDEO_QUALITIES.map((qKey) => byQuality.get(qKey)).filter(Boolean) as Array<{
      id: string;
      quality: string;
      label: string;
      url: string;
      bytes?: number;
    }>;

    const qualityStatus = String(
      payload?.qualityStatus ||
        data?.qualityStatus ||
        (resolvedHlsUrl || generatedQualities.length > 0 ? 'ready' : 'pending'),
    )
      .trim()
      .toLowerCase();

    if (resolvedHlsUrl || generatedQualities.length > 0) {
      saveLocalVideoQualities([String(videoId), `db-${videoId}`, finalUrl], {
        videoId: String(videoId),
        originalUrl: finalUrl,
        ...(resolvedHlsUrl ? { hlsUrl: resolvedHlsUrl } : {}),
        qualityUrls: generatedQualityUrls,
        qualities: generatedQualities,
      });
    }

    if (onProgress) onProgress(100);

    return {
      success: true,
      id: videoId,
      videoId,
      url: finalUrl,
      fileUrl: finalUrl,
      secure_url: finalUrl,
      hlsUrl: resolvedHlsUrl || undefined,
      thumbnailUrl: finalThumb,
      thumbnail_url: finalThumb,
      qualities: generatedQualities,
      renditions: generatedQualities,
      qualityUrls: generatedQualityUrls,
      qualityStatus,
      width:
        typeof payload?.width === 'number'
          ? payload.width
          : typeof data?.width === 'number'
            ? data.width
            : compressedWidth,
      height:
        typeof payload?.height === 'number'
          ? payload.height
          : typeof data?.height === 'number'
            ? data.height
            : compressedHeight,
      sourceShortSide:
        typeof payload?.sourceShortSide === 'number'
          ? payload.sourceShortSide
          : typeof data?.sourceShortSide === 'number'
            ? data.sourceShortSide
            : compressedWidth && compressedHeight
              ? Math.min(compressedWidth, compressedHeight)
              : undefined,
      adaptiveStreamUrl: resolvedHlsUrl || payload?.adaptiveStreamUrl || data?.adaptiveStreamUrl || finalUrl,
      audioMuxedInVideo,
      muxedLocalUrl,
      duration: muxedDuration,
      metadata: {
        userEmail,
        title,
        description,
        username: cleanUsername,
        userId: handleWithAt,
      },
    };
  } catch (err) {
    console.warn('[MastiBase API] Video upload failed:', err);
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Upload failed',
    };
  }
};

export const uploadMastiBaseMediaQualityVariant = async (
  mediaId: string,
  quality: string,
  file: Blob | File | string,
  userId?: string,
) => {
  const cleanId = String(mediaId || '').trim().replace(/^db-/, '');
  const cleanQuality = String(quality || '').trim();
  if (!cleanId || !cleanQuality) return { success: false, error: 'Missing mediaId or quality' };
  try {
    let uploadBlobOrFile: Blob | File;
    let fileName = `${cleanQuality}.mp4`;
    if (typeof file === 'string') {
      const resBlob = await fetch(file);
      uploadBlobOrFile = await resBlob.blob();
    } else {
      uploadBlobOrFile = file;
      fileName = (file as File)?.name || fileName;
    }
    const postVariant = async (targetQuality: string) => {
      const formData = new FormData();
      formData.append('file', uploadBlobOrFile, fileName.replace(cleanQuality, targetQuality));
      const res = await fetch(
        `${API_BASE}/api/v1/media/${encodeURIComponent(cleanId)}/quality/${encodeURIComponent(targetQuality)}`,
        {
          method: 'POST',
          headers: apiHeaders(userId ? { 'x-user-id': userId } : {}, false),
          body: formData,
        },
      );
      const data = await res.json().catch(() => null);
      return { res, data };
    };

    let { res, data } = await postVariant(cleanQuality);
    if (res.status === 400) {
      const legacyAlias =
        cleanQuality === '240p' ? '260p' : cleanQuality === '480p' ? '460p' : null;
      if (legacyAlias) {
        ({ res, data } = await postVariant(legacyAlias));
      }
    }
    if (res.ok && data) return { success: true, ...data };
    return { success: false, status: res.status, ...(data || {}) };
  } catch (err) {
    console.warn('[MastiBase API] Quality variant upload failed:', err);
    return { success: false, error: err instanceof Error ? err.message : 'Quality upload failed' };
  }
};

export const uploadMastiBaseMediaHlsVariant = async (
  mediaId: string,
  quality: string,
  playlistOrFiles: Blob | File | Array<{ name: string; file: Blob | File }>,
  userId?: string,
) => {
  const cleanId = String(mediaId || '').trim().replace(/^db-/, '');
  const cleanQuality = String(quality || '').trim();
  if (!cleanId || !cleanQuality) return { success: false, error: 'Missing mediaId or quality' };
  try {
    const formData = new FormData();
    if (Array.isArray(playlistOrFiles)) {
      playlistOrFiles.forEach((entry) => {
        if (entry?.file) {
          formData.append('files', entry.file, entry.name || 'segment.ts');
        }
      });
    } else {
      const fileName = (playlistOrFiles as File)?.name || 'playlist.m3u8';
      formData.append('file', playlistOrFiles, fileName);
    }
    const res = await fetch(
      `${API_BASE}/api/v1/media/${encodeURIComponent(cleanId)}/hls/${encodeURIComponent(cleanQuality)}`,
      {
        method: 'POST',
        headers: apiHeaders(userId ? { 'x-user-id': userId } : {}, false),
        body: formData,
      },
    );
    const data = await res.json().catch(() => null);
    if (res.ok && data) return { success: true, ...data };
    return { success: false, status: res.status, ...(data || {}) };
  } catch (err) {
    console.warn('[MastiBase API] HLS variant upload failed:', err);
    return { success: false, error: err instanceof Error ? err.message : 'HLS upload failed' };
  }
};

export const updateMastiBaseMediaQualityStatus = async (
  mediaId: string,
  qualityStatus: 'pending' | 'ready' | 'failed',
  extras?: {
    qualities?: string[];
    qualityUrls?: Record<string, string>;
    width?: number;
    height?: number;
    sourceShortSide?: number;
    userId?: string;
  },
) => {
  const cleanId = String(mediaId || '').trim().replace(/^db-/, '');
  if (!cleanId) return { success: false, error: 'Missing mediaId' };
  try {
    const res = await fetch(
      `${API_BASE}/api/v1/media/${encodeURIComponent(cleanId)}/quality-status`,
      {
        method: 'POST',
        headers: apiHeaders(extras?.userId ? { 'x-user-id': extras.userId } : {}),
        body: JSON.stringify({
          status: qualityStatus,
          qualityStatus,
          ...(Array.isArray(extras?.qualities) ? { qualities: extras.qualities } : {}),
          ...(extras?.qualityUrls ? { qualityUrls: extras.qualityUrls } : {}),
          ...(typeof extras?.width === 'number' ? { width: extras.width } : {}),
          ...(typeof extras?.height === 'number' ? { height: extras.height } : {}),
          ...(typeof extras?.sourceShortSide === 'number' ? { sourceShortSide: extras.sourceShortSide } : {}),
        }),
      },
    );
    const data = await res.json().catch(() => null);
    if (res.ok && data) return { success: true, ...data };
    return { success: false, status: res.status, ...(data || {}) };
  } catch (err) {
    console.warn('[MastiBase API] Quality status update failed:', err);
    return { success: false, error: err instanceof Error ? err.message : 'Quality status update failed' };
  }
};

export const uploadEditedVideoToMastiBash = async (
  fileUri: string,
  metadata: any,
  segments?: any[],
  onProgress?: any,
  extraMetadata?: any,
) => {
  if (typeof metadata === 'string') {
    return uploadVideoToMastiBash(fileUri, metadata, onProgress, {
      ...(extraMetadata && typeof extraMetadata === 'object' ? extraMetadata : {}),
      ...(Array.isArray(segments) && segments.length > 0 ? { segments } : {}),
    });
  }
  return uploadVideoToMastiBash(fileUri, {
    ...(metadata && typeof metadata === 'object' ? metadata : {}),
    ...(Array.isArray(segments) && segments.length > 0 ? { segments } : {}),
  });
};

export const uploadProfileImageToMastiBash = async (
  imageUri: string,
  userEmailOrAccountId?: string,
  uploadIdentity?: any,
) => {
  if (!imageUri) {
    return {
      success: false,
      url: '',
      secure_url: '',
      avatarUrl: '',
      uploadedToCloud: false,
    };
  }
  const userEmail =
    uploadIdentity?.email ||
    (userEmailOrAccountId && userEmailOrAccountId.includes('@') ? userEmailOrAccountId : 'user@masti.in');
  const rawCleanUsername = String(
    uploadIdentity?.userId || uploadIdentity?.userName || uploadIdentity?.username || '',
  )
    .trim()
    .replace(/^@+/, '');
  const cleanUsername =
    rawCleanUsername &&
    !/^(user|newuser|new user|creator|masti creator|masti user|usr_anonymous|anonymous)$/i.test(
      rawCleanUsername,
    )
      ? rawCleanUsername
      : '';
  const handleWithAt = cleanUsername ? `@${cleanUsername}` : '';
  const userLabel =
    handleWithAt ||
    (uploadIdentity?.name && !/^(new user|masti creator|user)$/i.test(String(uploadIdentity.name).trim())
      ? String(uploadIdentity.name).trim()
      : '') ||
    userEmail.split('@')[0];

  try {
    const formData = new FormData();
    formData.append('userEmail', userEmail);
    formData.append('title', `Avatar - ${userLabel}`);
    formData.append('description', '#avatar #dp #profile');
    if (cleanUsername) formData.append('username', cleanUsername);
    if (userLabel) formData.append('userName', userLabel);
    if (handleWithAt) formData.append('userId', handleWithAt);
    if (uploadIdentity?.firebaseUid) formData.append('firebaseUid', String(uploadIdentity.firebaseUid));
    if (uploadIdentity?.mastiBaseUserId) formData.append('mastiBaseUserId', String(uploadIdentity.mastiBaseUserId));

    let blob: Blob | null = null;
    if (imageUri.startsWith('data:')) {
      const parts = imageUri.split(',');
      const mimeMatch = parts[0].match(/:(.*?);/);
      const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
      const byteString = atob(parts[1]);
      const ab = new ArrayBuffer(byteString.length);
      const ia = new Uint8Array(ab);
      for (let i = 0; i < byteString.length; i++) ia[i] = byteString.charCodeAt(i);
      blob = new Blob([ia], { type: mime });
    } else {
      blob = await (await fetch(imageUri)).blob();
    }
    if (blob && blob.size > 120_000 && typeof document !== 'undefined' && typeof window !== 'undefined') {
      try {
        const compressedBlob = await new Promise<Blob | null>((resolve) => {
          const objectUrl = URL.createObjectURL(blob!);
          const img = new window.Image();
          img.onload = () => {
            try {
              const maxDim = 512;
              const scale = Math.min(1, maxDim / Math.max(img.width || maxDim, img.height || maxDim));
              const w = Math.max(1, Math.round((img.width || maxDim) * scale));
              const h = Math.max(1, Math.round((img.height || maxDim) * scale));
              const canvas = document.createElement('canvas');
              canvas.width = w;
              canvas.height = h;
              const ctx = canvas.getContext('2d');
              if (!ctx) {
                URL.revokeObjectURL(objectUrl);
                resolve(null);
                return;
              }
              ctx.drawImage(img, 0, 0, w, h);
              canvas.toBlob(
                (out) => {
                  URL.revokeObjectURL(objectUrl);
                  resolve(out && out.size > 0 && out.size < blob!.size ? out : null);
                },
                'image/jpeg',
                0.82,
              );
            } catch {
              URL.revokeObjectURL(objectUrl);
              resolve(null);
            }
          };
          img.onerror = () => {
            URL.revokeObjectURL(objectUrl);
            resolve(null);
          };
          img.src = objectUrl;
        });
        if (compressedBlob) blob = compressedBlob;
      } catch {}
    }
    if (blob) formData.append('files', blob, 'avatar.jpg');

    const res = await fetch(`${API_BASE}/api/v1/media/upload`, {
      method: 'POST',
      headers: apiHeaders(
        {
          ...(userEmail && userEmail !== 'user@masti.in' ? { 'x-user-id': userEmail } : {}),
          ...(userLabel ? { 'x-user-name': userLabel } : {}),
        },
        false,
      ),
      body: formData,
    });
    const data = await res.json().catch(() => null);
    const nested = data?.data || data?.media || {};
    const uploadedUrl =
      data?.secure_url ||
      data?.url ||
      data?.fileUrl ||
      data?.avatarUrl ||
      data?.thumbnailUrl ||
      data?.videoUrl ||
      nested?.secure_url ||
      nested?.url ||
      nested?.fileUrl ||
      nested?.avatarUrl ||
      nested?.thumbnailUrl ||
      nested?.videoUrl ||
      '';

    if (res.ok && uploadedUrl && /^https?:\/\//i.test(uploadedUrl)) {
      return {
        success: true,
        url: uploadedUrl,
        secure_url: uploadedUrl,
        avatarUrl: uploadedUrl,
        uploadedToCloud: true,
        accountId: userEmailOrAccountId,
      };
    }
    console.warn('[MastiBase API] Profile image upload non-ok/no-url:', res.status, data);
  } catch (err) {
    console.warn('[MastiBase API] Profile image upload failed, using local persistent URI:', err);
  }

  return {
    success: false,
    url: imageUri,
    secure_url: imageUri,
    avatarUrl: imageUri,
    uploadedToCloud: /^https?:\/\//i.test(imageUri),
    accountId: userEmailOrAccountId,
  };
};

export const uploadThumbnailToMastiBash = async (
  thumbUri: string,
  userEmail = 'user@masti.in',
  uploadIdentity?: any,
) => {
  if (!thumbUri) return { success: true, url: '' };
  try {
    const formData = new FormData();
    formData.append('userEmail', uploadIdentity?.email || userEmail);
    formData.append('title', 'Video Thumbnail');
    formData.append('description', '#thumbnail');
    if (uploadIdentity?.username) formData.append('username', String(uploadIdentity.username));
    if (uploadIdentity?.userName) formData.append('userName', String(uploadIdentity.userName));
    if (uploadIdentity?.firebaseUid) formData.append('firebaseUid', String(uploadIdentity.firebaseUid));

    let blob: Blob | null = null;
    if (thumbUri.startsWith('data:')) {
      const parts = thumbUri.split(',');
      const mimeMatch = parts[0].match(/:(.*?);/);
      const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
      const byteString = atob(parts[1]);
      const ab = new ArrayBuffer(byteString.length);
      const ia = new Uint8Array(ab);
      for (let i = 0; i < byteString.length; i++) ia[i] = byteString.charCodeAt(i);
      blob = new Blob([ia], { type: mime });
    } else {
      blob = await (await fetch(thumbUri)).blob();
    }
    if (blob) formData.append('files', blob, 'thumb.jpg');

    const data = await (
      await fetch(`${API_BASE}/api/v1/media/upload`, {
        method: 'POST',
        headers: apiHeaders(
          {
            ...((uploadIdentity?.email || userEmail) !== 'user@masti.in'
              ? { 'x-user-id': String(uploadIdentity?.email || userEmail) }
              : {}),
            ...(uploadIdentity?.userName ? { 'x-user-name': String(uploadIdentity.userName) } : {}),
          },
          false,
        ),
        body: formData,
      })
    ).json();
    const nested = data?.data || data?.media || {};
    const uploadedUrl =
      data?.secure_url ||
      data?.url ||
      data?.fileUrl ||
      data?.thumbnailUrl ||
      nested?.secure_url ||
      nested?.url ||
      nested?.fileUrl ||
      nested?.thumbnailUrl ||
      thumbUri;
    return { success: true, url: uploadedUrl, fileUrl: uploadedUrl, secure_url: uploadedUrl };
  } catch {
    return { success: true, url: thumbUri, fileUrl: thumbUri, secure_url: thumbUri };
  }
};

export const uploadSupportBugReportPhotoToMastiBash = async (
  photoUri: string,
  userEmail = 'user@masti.in',
  mimeType = 'image/jpeg',
) => {
  if (!photoUri) return { success: false, url: '', secure_url: '' };
  try {
    const formData = new FormData();
    formData.append('userEmail', userEmail || 'user@masti.in');
    formData.append('title', 'Support Bug Report Screenshot');
    formData.append('description', '#support #bug-report');
    formData.append('folder', 'support');

    let blob: Blob | null = null;
    if (photoUri.startsWith('data:')) {
      const parts = photoUri.split(',');
      const mimeMatch = parts[0].match(/:(.*?);/);
      const mime = mimeMatch ? mimeMatch[1] : mimeType || 'image/jpeg';
      const byteString = atob(parts[1]);
      const ab = new ArrayBuffer(byteString.length);
      const ia = new Uint8Array(ab);
      for (let i = 0; i < byteString.length; i++) ia[i] = byteString.charCodeAt(i);
      blob = new Blob([ia], { type: mime });
    } else {
      blob = await (await fetch(photoUri)).blob();
    }
    if (blob) {
      const ext = (blob.type || mimeType || 'image/jpeg').includes('png') ? 'png' : 'jpg';
      formData.append('files', blob, `bug_report_${Date.now()}.${ext}`);
    }

    const res = await fetch(`${API_BASE}/api/v1/media/upload`, {
      method: 'POST',
      headers: apiHeaders(
        userEmail && userEmail !== 'user@masti.in' ? { 'x-user-id': userEmail } : {},
        false,
      ),
      body: formData,
    });
    const data = await res.json().catch(() => null);
    const nested = data?.data || data?.media || {};
    const uploadedUrl =
      data?.secure_url ||
      data?.url ||
      data?.fileUrl ||
      nested?.secure_url ||
      nested?.url ||
      nested?.fileUrl ||
      '';
    if (res.ok && uploadedUrl) {
      return { success: true, url: uploadedUrl, secure_url: uploadedUrl };
    }
  } catch (err) {
    console.warn('[MastiBase API] Bug report photo upload failed:', err);
  }
  return {
    success: false,
    url: /^https?:\/\//i.test(photoUri) ? photoUri : '',
    secure_url: /^https?:\/\//i.test(photoUri) ? photoUri : '',
  };
};

const normalizeChallengeItem = (raw: any): MastiBaseCreatorChallenge | null => {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id ?? raw._id ?? raw.challengeId ?? '').trim();
  if (!id) return null;
  const toNum = (v: unknown) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  };
  const originalVideosTarget = Math.max(1, toNum(raw.originalVideosTarget ?? raw.videosTarget ?? raw.targetVideos ?? 1));
  const viewsPerVideoTarget = toNum(raw.viewsPerVideoTarget ?? raw.minViewsPerVideo ?? 0);
  const totalViewsTarget = toNum(raw.totalViewsTarget ?? raw.viewsTarget ?? raw.targetViews ?? 0);
  const validOriginalVideosCount = toNum(raw.validOriginalVideosCount ?? raw.originalVideosCount ?? raw.videosCount ?? 0);
  const qualifyingVideosCount = toNum(raw.qualifyingVideosCount ?? raw.qualifiedVideosCount ?? 0);
  const totalValidViews = toNum(raw.totalValidViews ?? raw.validViews ?? raw.viewsCount ?? 0);
  const bonusAmount = toNum(raw.bonusAmount ?? raw.rewardAmount ?? raw.amount ?? 0);
  const bonusCredited = Boolean(raw.bonusCredited ?? raw.isCredited ?? raw.claimed ?? raw.isClaimed ?? false);
  const isEligible = Boolean(
    raw.isEligible ??
      raw.eligible ??
      (validOriginalVideosCount >= originalVideosTarget &&
        (viewsPerVideoTarget <= 0 || qualifyingVideosCount >= originalVideosTarget) &&
        (totalViewsTarget <= 0 || totalValidViews >= totalViewsTarget)),
  );
  const status = String(
    raw.status ?? (bonusCredited ? 'credited' : isEligible ? 'eligible' : 'active'),
  ).trim().toLowerCase();
  return {
    id,
    challengeName: String(raw.challengeName ?? raw.title ?? raw.name ?? 'Creator Challenge').trim(),
    description: String(raw.description ?? raw.subtitle ?? '').trim(),
    originalVideosTarget,
    viewsPerVideoTarget,
    totalViewsTarget,
    bonusAmount,
    startAt: raw.startAt ? String(raw.startAt) : raw.startsAt ? String(raw.startsAt) : undefined,
    expiresAt: raw.expiresAt ? String(raw.expiresAt) : raw.endAt ? String(raw.endAt) : undefined,
    status,
    validOriginalVideosCount,
    qualifyingVideosCount,
    totalValidViews,
    isEligible,
    bonusCredited,
    claimedAt: raw.claimedAt ? String(raw.claimedAt) : raw.creditedAt ? String(raw.creditedAt) : undefined,
    currency: String(raw.currency ?? 'INR'),
  };
};

export const getMastiBaseCreatorChallenges = async (
  userIdOrCandidates?: string | string[],
): Promise<MastiBaseCreatorChallenge[]> => {
  const activeHeaders = getActiveMastiUserHeaders();
  const candidates = Array.from(
    new Set(
      [
        ...(Array.isArray(userIdOrCandidates)
          ? userIdOrCandidates
          : userIdOrCandidates
            ? [userIdOrCandidates]
            : []),
        activeHeaders['x-user-id'] || '',
      ]
        .map((v) => String(v ?? '').trim())
        .filter(Boolean),
    ),
  );

  const extractList = (data: any): any[] => {
    if (!data) return [];
    if (Array.isArray(data)) return data;
    if (Array.isArray(data.challenges)) return data.challenges;
    if (Array.isArray(data.items)) return data.items;
    if (Array.isArray(data.data)) return data.data;
    if (Array.isArray(data.data?.challenges)) return data.data.challenges;
    if (Array.isArray(data.data?.items)) return data.data.items;
    return [];
  };

  try {
    const res = await fetch(`${API_BASE}/api/v1/challenges/my?_t=${Date.now()}`, {
      headers: apiHeaders(candidates[0] ? { 'x-user-id': candidates[0] } : {}),
      cache: 'no-store',
    });
    if (res.ok) {
      const data = await res.json().catch(() => null);
      const list = extractList(data).map(normalizeChallengeItem).filter(Boolean) as MastiBaseCreatorChallenge[];
      if (list.length > 0 || data?.success) {
        return list;
      }
    }
  } catch (err) {
    console.warn('[MastiBase API] /challenges/my failed, checking fallback:', err);
  }

  for (const id of candidates) {
    try {
      const res = await fetch(`${API_BASE}/api/v1/challenges/user/${encodeURIComponent(id)}?_t=${Date.now()}`, {
        headers: apiHeaders({ 'x-user-id': id }),
        cache: 'no-store',
      });
      if (!res.ok) continue;
      const data = await res.json().catch(() => null);
      const list = extractList(data).map(normalizeChallengeItem).filter(Boolean) as MastiBaseCreatorChallenge[];
      if (list.length > 0 || data?.success) {
        return list;
      }
    } catch {}
  }
  return [];
};

export const verifyMastiBaseChallenge = async (challengeId: string) => {
  const cleanId = String(challengeId || '').trim();
  if (!cleanId) {
    return { success: false, eligible: false, bonusCredited: false, message: 'Invalid challenge ID' };
  }
  const res = await fetch(`${API_BASE}/api/v1/challenges/${encodeURIComponent(cleanId)}/verify`, {
    method: 'POST',
    headers: apiHeaders(),
    body: JSON.stringify({}),
  });
  const data = await res.json().catch(() => null);
  const rawChallenge = data?.challenge || data?.data?.challenge;
  return {
    success: Boolean(res.ok && data?.success !== false),
    eligible: Boolean(data?.eligible ?? data?.isEligible ?? rawChallenge?.isEligible),
    alreadyClaimed: Boolean(data?.alreadyClaimed),
    bonusCredited: Boolean(data?.bonusCredited ?? data?.credited ?? rawChallenge?.bonusCredited),
    bonusAmount: Number(data?.bonusAmount ?? rawChallenge?.bonusAmount ?? 0) || 0,
    walletBalance: typeof data?.walletBalance === 'number' ? data.walletBalance : undefined,
    challenge: rawChallenge ? normalizeChallengeItem(rawChallenge) : null,
    message: String(data?.message || data?.error || (res.ok ? 'Verification completed' : `HTTP ${res.status}`)),
  };
};

export const getMastiBaseWalletTransactions = async (
  userIdOrCandidates?: string | string[],
): Promise<MastiBaseWalletTransaction[]> => {
  const activeHeaders = getActiveMastiUserHeaders();
  const candidates = Array.from(
    new Set(
      [
        ...(Array.isArray(userIdOrCandidates)
          ? userIdOrCandidates
          : userIdOrCandidates
            ? [userIdOrCandidates]
            : []),
        activeHeaders['x-user-id'] || '',
      ]
        .map((v) => String(v ?? '').trim())
        .filter(Boolean),
    ),
  );
  try {
    const res = await fetch(`${API_BASE}/api/v1/challenges/wallet/transactions?_t=${Date.now()}`, {
      headers: apiHeaders(candidates[0] ? { 'x-user-id': candidates[0] } : {}),
      cache: 'no-store',
    });
    if (!res.ok) return [];
    const data = await res.json().catch(() => null);
    const rawList = Array.isArray(data)
      ? data
      : Array.isArray(data?.transactions)
        ? data.transactions
        : Array.isArray(data?.data)
          ? data.data
          : Array.isArray(data?.data?.transactions)
            ? data.data.transactions
            : [];
    return rawList
      .filter((t: any) => t && typeof t === 'object')
      .map((t: any, idx: number) => {
        const rawTs = t.createdAt ?? t.creditedAt ?? t.timestamp ?? t.date ?? t.updatedAt;
        const parsedTs =
          typeof rawTs === 'number'
            ? (rawTs < 1e12 ? rawTs * 1000 : rawTs)
            : Date.parse(String(rawTs || '')) || Date.now();
        const amount = Number(t.amount ?? t.bonusAmount ?? t.credit ?? 0) || 0;
        const title = String(t.title ?? t.label ?? t.category ?? t.type ?? 'Wallet Credit').trim();
        const reason = String(t.reason ?? t.description ?? t.note ?? title).trim();
        return {
          id: String(t.id ?? t._id ?? t.txId ?? `wtx_${parsedTs}_${idx}`),
          type: String(t.type ?? t.category ?? 'credit').trim().toLowerCase(),
          title,
          reason,
          amount,
          currency: String(t.currency ?? 'INR'),
          status: String(t.status ?? 'credited').trim().toLowerCase(),
          createdAt: parsedTs,
          challengeId: t.challengeId ? String(t.challengeId) : undefined,
        };
      });
  } catch (err) {
    console.warn('[MastiBase API] Could not fetch wallet transactions:', err);
    return [];
  }
};

export const updateMastiBaseMyProfile = syncMastiBaseUser;

export const reportMastiBaseVideo = async (
  videoId: string,
  reason: string,
  details?: Record<string, any>,
) => {
  const cleanId = String(videoId || '').trim().replace(/^db-/, '');
  if (!cleanId) return { success: false };
  try {
    const res = await fetch(`${API_BASE}/api/videos/social/videos/${encodeURIComponent(cleanId)}/report`, {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({ reason, ...(details || {}) }),
    });
    const data = await res.json().catch(() => null);
    return { success: Boolean(res.ok && data?.success !== false), data };
  } catch {
    return { success: false };
  }
};

export const blockMastiBaseCreator = async (userId: string, block = true) => {
  const cleanId = String(userId || '').trim();
  if (!cleanId) return { success: false };
  try {
    const res = await fetch(`${API_BASE}/api/videos/social/users/${encodeURIComponent(cleanId)}/block`, {
      method: block ? 'POST' : 'DELETE',
      headers: apiHeaders(),
      body: JSON.stringify({ blocked: block }),
    });
    const data = await res.json().catch(() => null);
    return { success: Boolean(res.ok && data?.success !== false), blocked: block, data };
  } catch {
    return { success: false };
  }
};

export const muteMastiBaseCreator = async (userId: string, mute = true) => {
  const cleanId = String(userId || '').trim();
  if (!cleanId) return { success: false };
  try {
    const res = await fetch(`${API_BASE}/api/videos/social/users/${encodeURIComponent(cleanId)}/mute`, {
      method: mute ? 'POST' : 'DELETE',
      headers: apiHeaders(),
      body: JSON.stringify({ muted: mute }),
    });
    const data = await res.json().catch(() => null);
    return { success: Boolean(res.ok && data?.success !== false), muted: mute, data };
  } catch {
    return { success: false };
  }
};

export const getMastiBaseCreators = async (query = '', limit = 30) => {
  try {
    const qs = new URLSearchParams();
    if (query.trim()) qs.set('q', query.trim());
    qs.set('limit', String(limit));
    const res = await fetch(`${API_BASE}/api/v1/social/creators?${qs.toString()}`, {
      headers: apiHeaders(),
      cache: 'no-store',
    });
    if (!res.ok) return [];
    const data = await res.json().catch(() => null);
    const list = unwrapMastiResponse<any[]>(data);
    return Array.isArray(list) ? list : Array.isArray(data?.creators) ? data.creators : [];
  } catch {
    return [];
  }
};

export const getMastiBaseCreatorFiles = async (userId: string) => {
  const cleanId = String(userId || '').trim();
  if (!cleanId) return [];
  try {
    const res = await fetch(`${API_BASE}/api/v1/social/user/${encodeURIComponent(cleanId)}/files`, {
      headers: apiHeaders(),
      cache: 'no-store',
    });
    if (!res.ok) return [];
    const data = await res.json().catch(() => null);
    const list = unwrapMastiResponse<any[]>(data);
    return Array.isArray(list) ? list : Array.isArray(data?.files) ? data.files : [];
  } catch {
    return [];
  }
};

export const getMastiBaseMediaLibrary = async (params?: { folder?: string; limit?: number; page?: number }) => {
  try {
    const qs = new URLSearchParams();
    if (params?.folder) qs.set('folder', params.folder);
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.page) qs.set('page', String(params.page));
    const res = await fetch(`${API_BASE}/api/v1/media${qs.toString() ? `?${qs.toString()}` : ''}`, {
      headers: apiHeaders(),
      cache: 'no-store',
    });
    if (!res.ok) return [];
    const data = await res.json().catch(() => null);
    const list = unwrapMastiResponse<any[]>(data);
    return Array.isArray(list) ? list : Array.isArray(data?.media) ? data.media : [];
  } catch {
    return [];
  }
};

export const getMastiBaseMediaItem = async (id: string) => {
  const cleanId = String(id || '').trim().replace(/^db-/, '');
  if (!cleanId) return null;
  try {
    const res = await fetch(`${API_BASE}/api/v1/media/${encodeURIComponent(cleanId)}`, {
      headers: apiHeaders(),
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    return unwrapMastiResponse<any>(data);
  } catch {
    return null;
  }
};

export const resolveMastiBaseStreamUrl = async (id: string, quality?: string): Promise<string> => {
  const cleanId = String(id || '').trim().replace(/^db-/, '');
  if (!cleanId) return '';
  const qs = quality ? `?quality=${encodeURIComponent(quality)}` : '';
  const endpoint = `${API_BASE}/api/v1/media/stream/${encodeURIComponent(cleanId)}${qs}`;
  try {
    const res = await fetch(endpoint, {
      method: 'GET',
      headers: apiHeaders(),
      redirect: 'follow',
    });
    const contentType = String(res.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('application/json')) {
      const json = await res.json().catch(() => null);
      const streamUrl = String(
        json?.streamUrl || json?.data?.streamUrl || json?.url || '',
      ).trim();
      if (streamUrl) return streamUrl;
    }
    if (res.redirected && res.url) {
      return res.url;
    }
    if (res.ok && res.url && res.url !== endpoint) {
      return res.url;
    }
  } catch {}
  return endpoint;
};

export const getMastiBaseMediaFolders = async () => {
  try {
    const res = await fetch(`${API_BASE}/api/v1/media/folders`, {
      headers: apiHeaders(),
      cache: 'no-store',
    });
    if (!res.ok) return [];
    const data = await res.json().catch(() => null);
    const list = unwrapMastiResponse<any[]>(data);
    return Array.isArray(list) ? list : Array.isArray(data?.folders) ? data.folders : [];
  } catch {
    return [];
  }
};

export const updateMastiBaseMedia = async (id: string, patch: Record<string, any>) => {
  const cleanId = String(id || '').trim().replace(/^db-/, '');
  if (!cleanId) return null;
  try {
    const res = await fetch(`${API_BASE}/api/v1/media/${encodeURIComponent(cleanId)}`, {
      method: 'PATCH',
      headers: apiHeaders(),
      body: JSON.stringify(patch || {}),
    });
    if (!res.ok) return null;
    return await res.json().catch(() => null);
  } catch {
    return null;
  }
};

export const uploadMastiBaseMediaPoster = async (id: string, posterUrlOrPayload: string | Record<string, any>) => {
  const cleanId = String(id || '').trim().replace(/^db-/, '');
  if (!cleanId) return null;
  try {
    const body =
      typeof posterUrlOrPayload === 'string'
        ? { posterUrl: posterUrlOrPayload, thumbnailUrl: posterUrlOrPayload }
        : posterUrlOrPayload;
    const res = await fetch(`${API_BASE}/api/v1/media/${encodeURIComponent(cleanId)}/poster`, {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify(body),
    });
    if (!res.ok) return null;
    return await res.json().catch(() => null);
  } catch {
    return null;
  }
};

export const triggerMastiBaseAutoQuality = async (id: string) => {
  const cleanId = String(id || '').trim().replace(/^db-/, '');
  if (!cleanId) return null;
  try {
    const res = await fetch(`${API_BASE}/api/v1/media/${encodeURIComponent(cleanId)}/auto-quality`, {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({}),
    });
    if (!res.ok) return null;
    return await res.json().catch(() => null);
  } catch {
    return null;
  }
};

export const getMastiBaseLiveViewerCount = async (videoId: string): Promise<number> => {
  const cleanId = String(videoId || '').trim().replace(/^db-/, '');
  if (!cleanId) return 0;
  try {
    const res = await fetch(`${API_BASE}/api/videos/social/live/${encodeURIComponent(cleanId)}/count`, {
      headers: apiHeaders(),
      cache: 'no-store',
    });
    if (!res.ok) return 0;
    const data = await res.json().catch(() => null);
    return Number(data?.viewerCount ?? data?.count ?? data?.data?.count ?? 0) || 0;
  } catch {
    return 0;
  }
};

export const updateMastiBaseLiveViewerCount = async (
  videoId: string,
  payload: { action: 'join' | 'leave' | 'heartbeat'; viewerId?: string },
) => {
  const cleanId = String(videoId || '').trim().replace(/^db-/, '');
  if (!cleanId) return null;
  try {
    const res = await fetch(`${API_BASE}/api/videos/social/live/${encodeURIComponent(cleanId)}`, {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) return null;
    return await res.json().catch(() => null);
  } catch {
    return null;
  }
};

export const getMastiBaseSearchHistory = async () => {
  try {
    const res = await fetch(`${API_BASE}/api/videos/social/search/history`, {
      headers: apiHeaders(),
      cache: 'no-store',
    });
    if (!res.ok) return [];
    const data = await res.json().catch(() => null);
    const list = unwrapMastiResponse<any[]>(data);
    return Array.isArray(list) ? list : Array.isArray(data?.history) ? data.history : [];
  } catch {
    return [];
  }
};

export const deleteMastiBaseSearchHistory = async (queryOrId?: string) => {
  try {
    const qs = queryOrId ? `?q=${encodeURIComponent(queryOrId)}` : '';
    const res = await fetch(`${API_BASE}/api/videos/social/search/history${qs}`, {
      method: 'DELETE',
      headers: apiHeaders(),
    });
    return res.ok;
  } catch {
    return false;
  }
};

export const getMastiBaseInterests = async () => {
  try {
    const res = await fetch(`${API_BASE}/api/v1/social/interests`, {
      headers: apiHeaders(),
      cache: 'no-store',
    });
    if (!res.ok) return [];
    const data = await res.json().catch(() => null);
    const list = unwrapMastiResponse<any[]>(data);
    return Array.isArray(list) ? list : Array.isArray(data?.interests) ? data.interests : [];
  } catch {
    return [];
  }
};

export const markMastiBaseChatMessageRead = async (
  messageId: string,
  payload?: { readerId?: string; peerId?: string; conversationId?: string },
) => {
  const cleanId = String(messageId || '').trim();
  if (!cleanId) return false;
  try {
    const res = await fetch(`${API_BASE}/api/v1/social/chat/read/${encodeURIComponent(cleanId)}`, {
      method: 'POST',
      headers: apiHeaders(payload?.readerId ? { 'x-user-id': payload.readerId } : {}),
      body: JSON.stringify(payload || {}),
    });
    return res.ok;
  } catch {
    return false;
  }
};

export const clearMastiBaseChat = async (payload: {
  ownerId?: string;
  peerId?: string;
  conversationId?: string;
}) => {
  try {
    const res = await fetch(`${API_BASE}/api/v1/social/chat/clear`, {
      method: 'POST',
      headers: apiHeaders(payload?.ownerId ? { 'x-user-id': payload.ownerId } : {}),
      body: JSON.stringify(payload || {}),
    });
    return res.ok;
  } catch {
    return false;
  }
};

export const submitMastiBaseSupportTicket = async (payload: Record<string, any>) => {
  try {
    const res = await fetch(`${API_BASE}/api/v1/social/support/ticket`, {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify(payload || {}),
    });
    return await res.json().catch(() => null);
  } catch {
    return null;
  }
};

export const getMastiBaseSupportTickets = async () => {
  try {
    const res = await fetch(`${API_BASE}/api/v1/social/support/tickets`, {
      headers: apiHeaders(),
      cache: 'no-store',
    });
    if (!res.ok) return [];
    const data = await res.json().catch(() => null);
    const list = unwrapMastiResponse<any[]>(data);
    return Array.isArray(list) ? list : Array.isArray(data?.tickets) ? data.tickets : [];
  } catch {
    return [];
  }
};

export default {
  setMastiBaseActiveUser,
  saveMastiBaseUserSession,
  getMastiBaseUserSession,
  clearMastiBaseUserSession,
  getMastiBaseAuthHeaders,
  normalizeMastiAvatarUrl,
  normalizeMastiMediaUrl,
  normalizeMastiBaseActionResponse,
  getMastiBaseFeed,
  getCachedMastiBaseFeedSync,
  getMastiBaseComments,
  commentOnMastiBaseVideo,
  editMastiBaseComment,
  deleteMastiBaseComment,
  pinMastiBaseComment,
  filterOutDeletedCommentsForVideo,
  sortCommentsWithPinnedFirst,
  isLocalCommentsAuthoritative,
  likeMastiBaseVideo,
  bookmarkMastiBaseVideo,
  shareMastiBaseVideo,
  recordMastiBaseVideoView,
  startMastiBaseViewSession,
  completeMastiBaseViewSession,
  recordMastiBaseWatchTelemetry,
  deleteMastiBaseVideo,
  reportMastiBaseVideo,
  blockMastiBaseCreator,
  muteMastiBaseCreator,
  getMastiBaseBookmarks,
  getMastiBaseAdsConfig,
  getMastiBaseMonetization,
  getMastiBasePayoutSetup,
  saveMastiBasePayoutSetup,
  requestMastiBasePayout,
  getMastiBaseCreatorChallenges,
  verifyMastiBaseChallenge,
  getMastiBaseWalletTransactions,
  extractMastiBasePayoutStatus,
  getMastiBaseNotifications,
  markMastiBaseNotificationRead,
  markMastiBaseAllNotificationsRead,
  deleteMastiBaseNotifications,
  createMastiBaseNotification,
  followMastiBaseCreator,
  getMastiBaseFollowers,
  getMastiBaseFollowing,
  getMastiBaseCreators,
  getMastiBaseCreatorFiles,
  getMastiBaseProfile,
  getMastiBaseCreatorProfile,
  resolveOwnMastiBaseProfile,
  lookupMastiBaseUser,
  syncMastiBaseUser,
  updateMastiBaseMyProfile,
  saveMastiBaseUidMapping,
  getCachedMastiBaseAliases,
  resolveMastiBaseOwnerAliases,
  searchMastiBase,
  getMastiBaseSearchHistory,
  deleteMastiBaseSearchHistory,
  getMastiBaseInterests,
  getMastiBaseLiveViewerCount,
  updateMastiBaseLiveViewerCount,
  getMastiBaseMediaLibrary,
  getMastiBaseMediaItem,
  resolveMastiBaseStreamUrl,
  getMastiBaseMediaFolders,
  updateMastiBaseMedia,
  uploadMastiBaseMediaPoster,
  triggerMastiBaseAutoQuality,
  uploadMastiBaseMedia,
  uploadMastiBaseMediaQualityVariant,
  uploadMastiBaseMediaHlsVariant,
  updateMastiBaseMediaQualityStatus,
  getMastiAudios,
  uploadVideoToMastiBash,
  uploadEditedVideoToMastiBash,
  uploadProfileImageToMastiBash,
  uploadThumbnailToMastiBash,
  uploadSupportBugReportPhotoToMastiBash,
  sendMastiBaseChatMessage,
  getMastiBaseChatConversation,
  getMastiBaseChatThreads,
  getMastiBaseChatNotifications,
  markMastiBaseChatMessageRead,
  clearMastiBaseChat,
  submitMastiBaseSupportTicket,
  getMastiBaseSupportTickets,
  initiateMastiBaseCall,
  sendMastiBaseCallSignal,
  getMastiBaseCallSignals,
  updateMastiBaseCallStatus,
  MASTER_CREATOR_ADMIN_EMAIL,
  MASTER_CREATOR_ADMIN_MASTIBASE_ID,
  MASTER_CREATOR_ADMIN_FIREBASE_UID,
  MASTER_CREATOR_ADMIN_DISPLAY_NAME,
  MASTER_CREATOR_ADMIN_HANDLE,
  MASTER_CREATOR_ADMIN_USERNAME,
  MASTER_CREATOR_ADMIN_BIO,
  MASTER_CREATOR_ADMIN_DEFAULT_DP,
  MASTER_CREATOR_ADMIN_LOCAL_LOGO,
  MASTER_CREATOR_ADMIN_LEGACY_ALIASES,
  isMasterCreatorAdminIdentity,
  isMasterCreatorAdminRecord,
  readMasterAdminPermanentProfile,
  saveMasterAdminPermanentProfile,
};
