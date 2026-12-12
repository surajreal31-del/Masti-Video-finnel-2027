declare const process: { env: Record<string, string | undefined> };

const resolveRuntimeEnv = (key: string): string => {
  try {
    const metaEnv = (import.meta as any)?.env;
    if (metaEnv && typeof metaEnv[key] === 'string' && metaEnv[key].trim()) {
      return metaEnv[key].trim();
    }
  } catch {}
  try {
    const procEnv = ((globalThis as any)?.process as any)?.env as
      | Record<string, string | undefined>
      | undefined;
    if (procEnv && typeof procEnv[key] === 'string' && procEnv[key]!.trim()) {
      return procEnv[key]!.trim();
    }
  } catch {}
  return '';
};

const readDefinedMastiBaseUrl = (): string => {
  try {
    return String(process.env.MASTI_BASE_URL || '').trim();
  } catch {
    return '';
  }
};

const readDefinedMastiApiKey = (): string => {
  try {
    return String(process.env.MASTI_API_KEY || '').trim();
  } catch {
    return '';
  }
};

export const MASTI_BASE_URL = (
  String(
    (import.meta as any)?.env?.VITE_MASTI_API_BASE ||
      readDefinedMastiBaseUrl() ||
      resolveRuntimeEnv('MASTI_BASE_URL') ||
      resolveRuntimeEnv('VITE_MASTI_API_BASE') ||
      'https://masti-base2.lovable.app',
  ).trim()
).replace(/\/+$/, '');

export const MASTI_API_KEY = String(
  (import.meta as any)?.env?.VITE_MASTI_API_KEY ||
    readDefinedMastiApiKey() ||
    resolveRuntimeEnv('MASTI_API_KEY') ||
    resolveRuntimeEnv('VITE_MASTI_API_KEY') ||
    '',
).trim();

export const MASTI_ADMIN_EMAIL = 'rajkalikumar8789@gmail.com';

export const MB_TOKEN_STORAGE_KEY = 'mb_token';
export const MB_USER_STORAGE_KEY = 'mb_user';
export const MB_API_KEY_STORAGE_KEY = 'mb_api_key';

export interface MastiAuthHeaderContext {
  token?: string | null;
  apiKey?: string | null;
  userId?: string | null;
  userName?: string | null;
}

const MB_SESSION_PREFIX = '@masti_mb_session_';
const MB_ACTIVE_KEY_STORAGE = '@masti_mb_active_session_key';
const MB_BACKEND_ORIGIN_KEY = '@masti_backend_origin_v2';

const migrateStaleMastiBackendStorageIfNeeded = () => {
  if (typeof localStorage === 'undefined') return;
  try {
    const expectedTag = `${MASTI_BASE_URL}|v2`;
    const prevTag = localStorage.getItem(MB_BACKEND_ORIGIN_KEY);
    if (prevTag === expectedTag) return;

    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (
        key === MB_TOKEN_STORAGE_KEY ||
        key === MB_USER_STORAGE_KEY ||
        key === MB_API_KEY_STORAGE_KEY ||
        key === MB_ACTIVE_KEY_STORAGE ||
        key === '@masti_admob_config_v1' ||
        key === '@masti_master_admin_permanent_profile_v3' ||
        key.startsWith(MB_SESSION_PREFIX) ||
        key.startsWith('@masti_uid_map_') ||
        key.startsWith('@masti_feed_cache')
      ) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((k) => {
      try {
        localStorage.removeItem(k);
      } catch {}
    });
    localStorage.setItem(MB_BACKEND_ORIGIN_KEY, expectedTag);
  } catch {}
};

migrateStaleMastiBackendStorageIfNeeded();

const normalizeSessionKey = (raw: unknown): string =>
  String(raw ?? '').trim().toLowerCase().replace(/^@+/, '');

export const persistMastiAuthStorage = (data: {
  token?: string | null;
  user?: any;
  apiKey?: string | null;
}) => {
  if (typeof localStorage === 'undefined') return;
  try {
    const cleanToken = String(data.token || '').trim();
    if (cleanToken) {
      localStorage.setItem(MB_TOKEN_STORAGE_KEY, cleanToken);
    }
    const cleanApiKey = String(data.apiKey || '').trim();
    if (cleanApiKey) {
      localStorage.setItem(MB_API_KEY_STORAGE_KEY, cleanApiKey);
    }
    if (data.user && typeof data.user === 'object') {
      localStorage.setItem(MB_USER_STORAGE_KEY, JSON.stringify(data.user));
    }
  } catch {}
};

export const readMastiAuthStorage = (): {
  token: string;
  user: any | null;
  apiKey: string;
} => {
  if (typeof localStorage === 'undefined') {
    return { token: '', user: null, apiKey: '' };
  }
  let token = '';
  let apiKey = '';
  let user: any = null;
  try {
    token = String(localStorage.getItem(MB_TOKEN_STORAGE_KEY) || '').trim();
    apiKey = String(localStorage.getItem(MB_API_KEY_STORAGE_KEY) || '').trim();
    const rawUser = localStorage.getItem(MB_USER_STORAGE_KEY);
    if (rawUser) {
      const parsed = JSON.parse(rawUser);
      if (parsed && typeof parsed === 'object') user = parsed;
    }
  } catch {}
  return { token, user, apiKey };
};

export const clearMastiAuthStorage = () => {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(MB_TOKEN_STORAGE_KEY);
    localStorage.removeItem(MB_USER_STORAGE_KEY);
    localStorage.removeItem(MB_API_KEY_STORAGE_KEY);
  } catch {}
};

const isPlaceholderMastiEmail = (email: string): boolean =>
  !email || /@(masti\.in|mastiapp\.io|phone\.firebase\.masti\.in)$/i.test(email);

const isAdminIdentityValues = (values: Array<unknown>): boolean =>
  values.some((v) => {
    const s = String(v ?? '').trim().replace(/^@+/, '').toLowerCase();
    return (
      s === MASTI_ADMIN_EMAIL ||
      s === 'usr_78a10e06' ||
      s === 'usr_rajkali_owner' ||
      s === '82aotfpuytcs9es3b7jralbm2uz1' ||
      s === 'mastivideoofficial' ||
      s === 'rajkalikumar8789'
    );
  });

const doesMbStorageMatchCurrentUser = (mbUser: any, cur: any): boolean => {
  if (!cur || typeof cur !== 'object') return false;
  if (!mbUser || typeof mbUser !== 'object') return false;

  const mbIsAdmin = isAdminIdentityValues([
    mbUser.email,
    mbUser.id,
    mbUser.mastiBaseUserId,
    mbUser.firebaseUid,
    mbUser.uid,
    mbUser.username,
  ]);
  const curIsAdmin = isAdminIdentityValues([
    cur.email,
    cur.mastiBaseUserId,
    cur.uid,
    cur.userId,
    cur.username,
  ]);
  if (mbIsAdmin !== curIsAdmin) {
    return false;
  }

  const curEmail = String(cur.email || '').trim().toLowerCase();
  const mbEmail = String(mbUser.email || '').trim().toLowerCase();
  if (!isPlaceholderMastiEmail(curEmail) && !isPlaceholderMastiEmail(mbEmail) && curEmail !== mbEmail) {
    return false;
  }

  const curMbId = String(cur.mastiBaseUserId || '').trim();
  const mbId = String(mbUser.id || mbUser.mastiBaseUserId || '').trim();
  if (curMbId && mbId && curMbId !== mbId) {
    return false;
  }

  const curUid = String(cur.uid || '').trim();
  const mbUid = String(mbUser.firebaseUid || mbUser.uid || '').trim();
  if (curUid && mbUid && curUid !== mbUid) {
    return false;
  }

  return Boolean(curUid || curMbId || curEmail);
};

const readStoredTokenContextSync = (): MastiAuthHeaderContext => {
  if (typeof localStorage === 'undefined') return {};
  try {
    const rawUser = localStorage.getItem('@masti_current_user');
    let cur: any = null;
    if (rawUser) {
      cur = JSON.parse(rawUser);
    }
    if (!cur || typeof cur !== 'object' || (!cur.uid && !cur.mastiBaseUserId && !cur.email)) {
      return {};
    }

    const mbDirect = readMastiAuthStorage();
    const mbMatchesCur = doesMbStorageMatchCurrentUser(mbDirect.user, cur);
    const trustedMb = mbMatchesCur ? mbDirect : { token: '', user: null, apiKey: '' };

    const lookupKeys = Array.from(
      new Set(
        [
          cur?.uid,
          cur?.mastiBaseUserId,
          trustedMb.user?.id,
          cur?.email,
          trustedMb.user?.email,
          cur?.userId,
        ]
          .map(normalizeSessionKey)
          .filter(Boolean),
      ),
    );
    let session: any = null;
    for (const k of lookupKeys) {
      try {
        const rawSess = localStorage.getItem(`${MB_SESSION_PREFIX}${k}`);
        if (rawSess) {
          const parsedSess = JSON.parse(rawSess);
          if (parsedSess && doesMbStorageMatchCurrentUser(parsedSess, cur)) {
            session = parsedSess;
            break;
          }
        }
      } catch {}
    }
    const rawEmail = String(
      cur?.email || session?.email || trustedMb.user?.email || '',
    )
      .trim()
      .toLowerCase();
    const realEmail = !isPlaceholderMastiEmail(rawEmail) ? rawEmail : '';
    const cachedUidMapId = (() => {
      try {
        if (realEmail) {
          return String(localStorage.getItem(`@masti_uid_map_${realEmail}`) || '').trim();
        }
      } catch {}
      return '';
    })();
    const userId = String(
      cur?.mastiBaseUserId ||
        session?.mastiBaseUserId ||
        session?.userId ||
        trustedMb.user?.id ||
        cachedUidMapId ||
        realEmail ||
        cur?.uid ||
        '',
    ).trim();
    const userName = String(
      cur?.name ||
        cur?.userName ||
        cur?.username ||
        session?.userName ||
        trustedMb.user?.name ||
        trustedMb.user?.username ||
        '',
    ).trim();
    const token = String(session?.token || trustedMb.token || cur?.token || '').trim();
    const apiKey = String(session?.apiKey || trustedMb.apiKey || cur?.apiKey || '').trim();
    return { token, apiKey, userId, userName };
  } catch {
    return {};
  }
};

let activeHeaderOverrides: MastiAuthHeaderContext | null = null;
let reauthHandler: (() => Promise<MastiAuthHeaderContext | null>) | null = null;
let reauthInFlightPromise: Promise<MastiAuthHeaderContext | null> | null = null;

export const registerMastiReauthHandler = (
  handler: (() => Promise<MastiAuthHeaderContext | null>) | null,
) => {
  reauthHandler = handler;
};

const runSingleFlightReauth = async (): Promise<MastiAuthHeaderContext | null> => {
  if (!reauthHandler) return null;
  if (reauthInFlightPromise) return reauthInFlightPromise;
  reauthInFlightPromise = (async () => {
    try {
      return await reauthHandler!();
    } catch {
      return null;
    } finally {
      reauthInFlightPromise = null;
    }
  })();
  return reauthInFlightPromise;
};

export const setMastiApiAuthContext = (ctx: MastiAuthHeaderContext | null) => {
  activeHeaderOverrides = ctx;
};

export const buildMastiHeaders = (
  extra: Record<string, string> = {},
  includeContentType = true,
): Record<string, string> => {
  const stored = readStoredTokenContextSync();
  const token = String(activeHeaderOverrides?.token || stored.token || '').trim();
  const apiKey = String(activeHeaderOverrides?.apiKey || stored.apiKey || MASTI_API_KEY).trim();
  const userId = String(activeHeaderOverrides?.userId || stored.userId || '').trim();
  const userName = String(activeHeaderOverrides?.userName || stored.userName || '').trim();

  const headers: Record<string, string> = {};
  if (apiKey) headers['x-api-key'] = apiKey;
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (userId) headers['x-user-id'] = userId;
  if (userName) headers['x-user-name'] = userName;
  if (includeContentType) headers['Content-Type'] = 'application/json';

  return {
    ...headers,
    ...extra,
  };
};

export const unwrapMastiResponse = <T = any>(res: any): T => {
  if (res === null || res === undefined) return res as T;
  if (typeof res !== 'object') return res as T;
  return (
    res.data ??
    res.user ??
    res.videos ??
    res.feed ??
    res.challenges ??
    res
  ) as T;
};

export const resolveMastiApiUrl = (pathOrUrl: string): string => {
  const clean = String(pathOrUrl || '').trim();
  if (!clean) return MASTI_BASE_URL;
  if (/^https?:\/\//i.test(clean)) return clean;
  return `${MASTI_BASE_URL}${clean.startsWith('/') ? clean : `/${clean}`}`;
};

export const mastiFetch = async (
  pathOrUrl: string,
  init: RequestInit & {
    extraHeaders?: Record<string, string>;
    omitContentType?: boolean;
    timeoutMs?: number;
    skipReauth?: boolean;
  } = {},
): Promise<Response> => {
  const url = resolveMastiApiUrl(pathOrUrl);
  const { extraHeaders, omitContentType, timeoutMs, skipReauth, body, ...restInit } = init;
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  const includeContentType = !omitContentType && !isFormData;

  const performOnce = async (overrideAuth?: MastiAuthHeaderContext | null): Promise<Response> => {
    const authExtras: Record<string, string> = {};
    if (overrideAuth?.token) authExtras['Authorization'] = `Bearer ${overrideAuth.token}`;
    if (overrideAuth?.userId) authExtras['x-user-id'] = overrideAuth.userId;
    if (overrideAuth?.apiKey) authExtras['x-api-key'] = overrideAuth.apiKey;

    const headers = buildMastiHeaders(
      {
        ...(extraHeaders || {}),
        ...((restInit.headers as Record<string, string>) || {}),
        ...authExtras,
      },
      includeContentType,
    );

    if (typeof AbortController !== 'undefined' && timeoutMs && timeoutMs > 0 && !restInit.signal) {
      const controller = new AbortController();
      const timer = setTimeout(() => {
        try {
          controller.abort();
        } catch {}
      }, timeoutMs);
      try {
        return await fetch(url, {
          ...restInit,
          body,
          headers,
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timer);
      }
    }

    return fetch(url, {
      ...restInit,
      body,
      headers,
    });
  };

  const firstRes = await performOnce();
  if (
    firstRes.status === 401 &&
    !skipReauth &&
    reauthHandler &&
    !/\/api\/auth\/(firebase-login|logout|login)/i.test(url)
  ) {
    const refreshed = await runSingleFlightReauth();
    if (refreshed?.token || refreshed?.userId) {
      return performOnce(refreshed);
    }
  }
  return firstRes;
};

export const mastiJson = async <T = any>(
  pathOrUrl: string,
  init: RequestInit & {
    extraHeaders?: Record<string, string>;
    omitContentType?: boolean;
    timeoutMs?: number;
    unwrap?: boolean;
  } = {},
): Promise<{ ok: boolean; status: number; raw: any; data: T }> => {
  const res = await mastiFetch(pathOrUrl, init);
  const raw = await res.json().catch(() => null);
  const data = (init.unwrap === false ? raw : unwrapMastiResponse<T>(raw)) as T;
  return { ok: res.ok, status: res.status, raw, data };
};

let startupHealthCheckPromise: Promise<{
  healthOk: boolean;
  apiOk: boolean;
  feedOk: boolean;
  status?: number;
  feedCount?: number;
}> | null = null;

export const runMastiStartupHealthCheck = (
  force = false,
): Promise<{
  healthOk: boolean;
  apiOk: boolean;
  feedOk: boolean;
  status?: number;
  feedCount?: number;
}> => {
  if (!force && startupHealthCheckPromise) return startupHealthCheckPromise;

  const run = async () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { healthOk: false, apiOk: false, feedOk: false };
    }
    let healthOk = false;
    let apiOk = false;
    let feedOk = false;
    let status = 0;
    let feedCount = 0;

    try {
      const apiRootRes = await mastiFetch('/api', {
        method: 'GET',
        timeoutMs: 7000,
        omitContentType: true,
        skipReauth: true,
      }).catch(() => null);

      if (apiRootRes) {
        status = apiRootRes.status;
        apiOk = apiRootRes.ok;
        healthOk = apiRootRes.ok;
      }

      const feedRes = await mastiFetch('/api/videos/feed?page=1&limit=10&mode=for_you', {
        method: 'GET',
        timeoutMs: 7000,
        omitContentType: true,
        skipReauth: true,
      }).catch(() => null);

      if (feedRes && feedRes.ok) {
        feedOk = true;
        const feedJson = await feedRes.json().catch(() => null);
        const list = unwrapMastiResponse<any[]>(feedJson);
        if (Array.isArray(list)) {
          feedCount = list.length;
        }
      }
    } catch {}

    return { healthOk, apiOk, feedOk, status, feedCount };
  };

  startupHealthCheckPromise = run();
  return startupHealthCheckPromise;
};

export const mastiEndpoints = {
  health: '/api/health',
  apiRoot: '/api',
  auth: {
    me: '/api/auth/me',
    profile: '/api/auth/profile',
    firebaseLogin: '/api/auth/firebase-login',
    google: '/api/auth/google',
    phone: '/api/auth/phone',
    login: '/api/auth/login',
    logout: '/api/auth/logout',
    emailSync: '/api/auth/email-sync',
    profileMe: '/api/videos/social/profile/me',
    userSync: '/api/v1/social/user/sync',
    syncedProfile: (emailOrId: string) =>
      `/api/v1/social/user/${encodeURIComponent(emailOrId)}/synced-profile`,
    creatorProfile: (creatorId: string) =>
      `/api/v1/social/user/${encodeURIComponent(creatorId)}`,
    creatorFiles: (identifier: string) =>
      `/api/v1/social/user/${encodeURIComponent(identifier)}/files`,
    users: '/api/v1/social/users',
    creators: '/api/v1/social/creators',
  },
  feed: (params: { userId?: string; mode?: 'for_you' | 'following' | 'latest'; page?: number; limit?: number }) => {
    const qs = new URLSearchParams();
    if (params.userId) qs.set('userId', params.userId);
    qs.set('mode', params.mode || 'for_you');
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    return `/api/videos/feed?${qs.toString()}`;
  },
  social: {
    view: '/api/v1/social/view',
    viewStart: '/api/v1/social/view/start',
    viewComplete: '/api/v1/social/view/complete',
    watch: '/api/v1/social/watch',
    like: '/api/v1/social/like',
    comments: (mediaId: string) => `/api/v1/social/comments/${encodeURIComponent(mediaId)}`,
    comment: '/api/v1/social/comment',
    commentLike: (commentId: string) => `/api/v1/social/comment/${encodeURIComponent(commentId)}/like`,
    deleteComment: (commentId: string) => `/api/v1/social/comment/${encodeURIComponent(commentId)}`,
    follow: '/api/v1/social/follow',
    followers: (userId: string) => `/api/v1/social/followers/${encodeURIComponent(userId)}`,
    following: (userId: string) => `/api/v1/social/following/${encodeURIComponent(userId)}`,
    bookmark: '/api/v1/social/bookmark',
    bookmarks: (emailOrId: string) => `/api/v1/social/bookmarks/${encodeURIComponent(emailOrId)}`,
    share: '/api/v1/social/share',
    blockUser: (userId: string) => `/api/videos/social/users/${encodeURIComponent(userId)}/block`,
    muteUser: (userId: string) => `/api/videos/social/users/${encodeURIComponent(userId)}/mute`,
    reportVideo: (videoId: string) => `/api/videos/social/videos/${encodeURIComponent(videoId)}/report`,
    liveViewers: (videoId: string) => `/api/videos/social/live/${encodeURIComponent(videoId)}`,
    liveViewerCount: (videoId: string) => `/api/videos/social/live/${encodeURIComponent(videoId)}/count`,
    search: (query: string, type = 'all') =>
      `/api/v1/search?query=${encodeURIComponent(query)}&type=${encodeURIComponent(type)}`,
    searchHistory: '/api/videos/social/search/history',
    interests: '/api/v1/social/interests',
  },
  media: {
    list: '/api/v1/media',
    detail: (id: string) => `/api/v1/media/${encodeURIComponent(id)}`,
    folders: '/api/v1/media/folders',
    upload: '/api/v1/media/upload',
    uploadLegacy: '/api/videos/upload',
    uploadChunkInit: '/api/v1/media/upload/chunk/init',
    uploadChunk: '/api/v1/media/upload/chunk',
    uploadChunkComplete: '/api/v1/media/upload/chunk/complete',
    poster: (id: string) => `/api/v1/media/${encodeURIComponent(id)}/poster`,
    autoQuality: (id: string) => `/api/v1/media/${encodeURIComponent(id)}/auto-quality`,
    stream: (id: string, quality?: string) =>
      `/api/v1/media/stream/${encodeURIComponent(id)}${quality ? `?quality=${encodeURIComponent(quality)}` : ''}`,
    quality: (id: string, quality: string) =>
      `/api/v1/media/${encodeURIComponent(id)}/quality/${encodeURIComponent(quality)}`,
    hls: (id: string, quality: string) =>
      `/api/v1/media/${encodeURIComponent(id)}/hls/${encodeURIComponent(quality)}`,
    qualityStatus: (id: string) => `/api/v1/media/${encodeURIComponent(id)}/quality-status`,
  },
  monetization: {
    config: '/api/v1/social/monetization/config',
    admob: '/api/v1/admob',
    status: (emailOrId: string) => `/api/v1/social/monetization/${encodeURIComponent(emailOrId)}`,
    payoutSetup: '/api/videos/social/monetization/payout-setup',
    payout: '/api/v1/social/monetization/payout',
  },
  challenges: {
    my: '/api/v1/challenges/my',
    user: (userId: string) => `/api/v1/challenges/user/${encodeURIComponent(userId)}`,
    verify: (id: string) => `/api/v1/challenges/${encodeURIComponent(id)}/verify`,
    walletTransactions: '/api/v1/challenges/wallet/transactions',
  },
  messaging: {
    chatSend: '/api/v1/social/chat/send',
    chatThreads: (userId: string) => `/api/v1/social/chat/threads/${encodeURIComponent(userId)}`,
    chatConversation: '/api/v1/social/chat/conversation',
    chatRead: (messageId: string) => `/api/v1/social/chat/read/${encodeURIComponent(messageId)}`,
    chatClear: '/api/v1/social/chat/clear',
    notifications: (userId: string) => `/api/v1/social/notifications/${encodeURIComponent(userId)}`,
    notificationsLegacy: '/api/videos/social/notifications',
    notificationCreate: '/api/v1/social/notifications/create',
    notificationRead: (id: string) => `/api/v1/social/notifications/read/${encodeURIComponent(id)}`,
    notificationsReadAll: (userId: string) =>
      `/api/v1/social/notifications/read-all/${encodeURIComponent(userId)}`,
    notificationDelete: (userId: string, notifId: string) =>
      `/api/v1/social/notifications/${encodeURIComponent(userId)}/${encodeURIComponent(notifId)}`,
    notificationDeleteLegacy: (id: string) =>
      `/api/videos/social/notifications/${encodeURIComponent(id)}`,
    call: '/api/v1/social/call',
    callSignal: '/api/v1/social/call/signal',
    callSignals: (userId: string) => `/api/v1/social/call/signals/${encodeURIComponent(userId)}`,
    callStatus: '/api/v1/social/call/status',
  },
  support: {
    base: '/api/v1/social/support',
    user: (userId: string) => `/api/v1/social/support/${encodeURIComponent(userId)}`,
    ticket: '/api/v1/social/support/ticket',
    tickets: '/api/v1/social/support/tickets',
  },
} as const;
