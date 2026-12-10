import Hls from 'hls.js';
import { MASTI_BASE_URL, buildMastiHeaders, mastiFetch } from '../services/mastiApi';

export type ConcreteVideoQuality = '240p' | '260p' | '360p' | '460p' | '480p' | '720p' | '1080p';
export type MastiVideoQuality =
  | 'auto'
  | ConcreteVideoQuality;

export const MASTI_VIDEO_DEFAULT_QUALITY: MastiVideoQuality = 'auto';

export const MASTI_VIDEO_QUALITY_OPTIONS = [
  {
    id: 'auto' as MastiVideoQuality,
    quality: 'auto' as MastiVideoQuality,
    title: 'Auto (Network Adaptive)',
    label: 'Auto',
    description:
      '4G: 260p–360p • 5G: 720p–1080p • Data Saver: 240p–360p',
  },
];

export const DATA_SAVER_STORAGE_KEY = '@masti_data_saver_enabled';
export const VIDEO_QUALITY_MODE_STORAGE_KEY = '@masti_video_quality_mode';
export type VideoQualityMode = 'auto' | 'high' | 'low';

export const normalizeConcreteVideoQuality = (
  q: MastiVideoQuality | string | null | undefined,
): ConcreteVideoQuality => {
  const s = String(q || '').trim().toLowerCase();
  if (s === '240p') return '240p';
  if (s === '260p') return '260p';
  if (s === '360p') return '360p';
  if (s === '460p') return '460p';
  if (s === '480p') return '480p';
  if (s === '720p') return '720p';
  if (s === '1080p') return '1080p';
  return '480p';
};

export const qualityToHeightPx = (q: ConcreteVideoQuality | string): number => {
  switch (normalizeConcreteVideoQuality(q)) {
    case '240p':
      return 240;
    case '260p':
      return 260;
    case '360p':
      return 360;
    case '460p':
      return 460;
    case '480p':
      return 480;
    case '720p':
      return 720;
    case '1080p':
      return 1080;
  }
};

export const qualityToTargetBitrate = (q: ConcreteVideoQuality | string): number => {
  switch (normalizeConcreteVideoQuality(q)) {
    case '240p':
      return 250_000;
    case '260p':
      return 300_000;
    case '360p':
      return 500_000;
    case '460p':
      return 850_000;
    case '480p':
      return 920_000;
    case '720p':
      return 1_950_000;
    case '1080p':
      return 3_450_000;
  }
};

// ── Structured Video Debug Telemetry (console + ring buffer) ───────────────
export type VideoDebugEventType =
  | 'url_status'
  | 'player_error'
  | 'buffering'
  | 'preload'
  | 'playback'
  | 'cache';

export interface VideoDebugLogEntry {
  ts: number;
  iso: string;
  type: VideoDebugEventType;
  videoId?: string;
  message: string;
  data?: Record<string, any>;
}

const MAX_DEBUG_LOGS = 220;
const videoDebugLogs: VideoDebugLogEntry[] = [];

export const logVideoDebug = (
  type: VideoDebugEventType,
  message: string,
  data?: Record<string, any>,
  videoId?: string,
) => {
  const now = Date.now();
  const entry: VideoDebugLogEntry = {
    ts: now,
    iso: new Date(now).toISOString(),
    type,
    ...(videoId ? { videoId: String(videoId) } : {}),
    message,
    ...(data ? { data } : {}),
  };
  videoDebugLogs.push(entry);
  if (videoDebugLogs.length > MAX_DEBUG_LOGS) {
    videoDebugLogs.splice(0, videoDebugLogs.length - MAX_DEBUG_LOGS);
  }
  if (typeof console !== 'undefined') {
    const tag = `[MastiVideo:${type}]${videoId ? `[${videoId}]` : ''}`;
    if (type === 'player_error' || (type === 'preload' && data?.failed)) {
      console.warn(tag, message, data || '');
    } else {
      console.debug(tag, message, data || '');
    }
  }
};

export const getVideoDebugLogs = (type?: VideoDebugEventType): VideoDebugLogEntry[] =>
  type ? videoDebugLogs.filter((l) => l.type === type) : [...videoDebugLogs];

export const clearVideoDebugLogs = () => {
  videoDebugLogs.length = 0;
};

// ── Data Saver Persistence & Live Notification ─────────────────────────────
let cachedAppDataSaver: boolean | null = null;

export const getAppDataSaverSync = (): boolean => {
  if (cachedAppDataSaver !== null) return cachedAppDataSaver;
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(DATA_SAVER_STORAGE_KEY);
      cachedAppDataSaver = raw === 'true' || raw === '1';
      return cachedAppDataSaver;
    }
  } catch {}
  return false;
};

export const isDataSaverEnabled = (): boolean => {
  if (getAppDataSaverSync()) return true;
  if (typeof navigator !== 'undefined') {
    const conn =
      (navigator as any).connection ||
      (navigator as any).mozConnection ||
      (navigator as any).webkitConnection;
    if (conn?.saveData) return true;
  }
  return false;
};

const networkPolicyListeners = new Set<(reason: string) => void>();
let lastNotifiedSignature = '';

export const subscribeNetworkQualityChange = (
  listener: (reason: string) => void,
): (() => void) => {
  networkPolicyListeners.add(listener);
  return () => {
    networkPolicyListeners.delete(listener);
  };
};

export const notifyNetworkQualityChange = (reason: string, force = false) => {
  const policy = evaluateNetworkQualityPolicy();
  const sig = `${policy.networkGeneration}:${policy.dataSaver}:${policy.minQuality}-${policy.maxQuality}:${policy.targetQuality}`;
  if (!force && sig === lastNotifiedSignature && reason === 'throughput') {
    return;
  }
  lastNotifiedSignature = sig;
  networkPolicyListeners.forEach((cb) => {
    try {
      cb(reason);
    } catch {}
  });
};

let cachedVideoQualityMode: VideoQualityMode | null = null;

export const getVideoQualityModeSync = (): VideoQualityMode => {
  if (cachedVideoQualityMode !== null) return cachedVideoQualityMode;
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = String(localStorage.getItem(VIDEO_QUALITY_MODE_STORAGE_KEY) || '')
        .trim()
        .toLowerCase();
      if (raw === 'high' || raw === 'low' || raw === 'auto') {
        cachedVideoQualityMode = raw;
        return raw;
      }
    }
  } catch {}
  cachedVideoQualityMode = 'auto';
  return 'auto';
};

export const setAppDataSaverEnabled = (enabled: boolean) => {
  const next = Boolean(enabled);
  cachedAppDataSaver = next;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(DATA_SAVER_STORAGE_KEY, next ? 'true' : 'false');
    }
  } catch {}
  logVideoDebug('playback', `Data Saver ${next ? 'ENABLED (240p–360p)' : 'DISABLED'}`, {
    dataSaver: next,
  });
  notifyNetworkQualityChange('data_saver', true);
};

export const setVideoQualityMode = (mode: VideoQualityMode) => {
  const normalized: VideoQualityMode =
    mode === 'high' || mode === 'low' ? mode : 'auto';
  cachedVideoQualityMode = normalized;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(VIDEO_QUALITY_MODE_STORAGE_KEY, normalized);
    }
  } catch {}
  if (normalized === 'high' && cachedAppDataSaver) {
    cachedAppDataSaver = false;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(DATA_SAVER_STORAGE_KEY, 'false');
      }
    } catch {}
  }
  logVideoDebug('playback', `Video Quality Mode -> ${normalized.toUpperCase()}`, {
    videoQualityMode: normalized,
  });
  notifyNetworkQualityChange('quality_mode', true);
  notifyMastiVideoQualityChange('auto');
};

// ── Network Speed, Buffer Health & Native 4G/5G Telemetry ──────────────────
interface ObservedBandwidthState {
  emaMbps: number | null;
  lastSampleAt: number;
  recentStallCount: number;
  lastStallAt: number;
}

const observedBandwidth: ObservedBandwidthState = {
  emaMbps: null,
  lastSampleAt: 0,
  recentStallCount: 0,
  lastStallAt: 0,
};

export type BufferHealthLevel = 'healthy' | 'moderate' | 'poor';

interface VideoBufferHealthEntry {
  bufferedAheadSec: number;
  isBuffering: boolean;
  level: BufferHealthLevel;
  updatedAt: number;
}

const bufferHealthMap = new Map<string, VideoBufferHealthEntry>();
let activePlaybackVideoId = '';

export const updatePlaybackBufferHealth = (
  videoId: string,
  bufferedAheadSec: number,
  isBuffering: boolean,
) => {
  const key = String(videoId || '').trim();
  if (!key) return;
  activePlaybackVideoId = key;
  const safeBuf = Number.isFinite(bufferedAheadSec) ? Math.max(0, bufferedAheadSec) : 0;
  const now = Date.now();
  const recentStalls =
    now - observedBandwidth.lastStallAt <= 40_000 ? observedBandwidth.recentStallCount : 0;

  let level: BufferHealthLevel = 'moderate';
  if (isBuffering || safeBuf < 1.2 || recentStalls >= 2) {
    level = 'poor';
  } else if (safeBuf >= 3.0 && recentStalls === 0) {
    level = 'healthy';
  }

  const prev = bufferHealthMap.get(key);
  bufferHealthMap.set(key, {
    bufferedAheadSec: safeBuf,
    isBuffering,
    level,
    updatedAt: now,
  });
  if (bufferHealthMap.size > 40) {
    const firstKey = bufferHealthMap.keys().next().value;
    if (firstKey) bufferHealthMap.delete(firstKey);
  }

  if (prev && prev.level !== level && prev.level !== 'moderate') {
    notifyNetworkQualityChange('buffer_health');
  }
};

export const getPlaybackBufferHealth = (videoId?: string): VideoBufferHealthEntry | null => {
  const targetId = String(videoId || activePlaybackVideoId || '').trim();
  if (!targetId) return null;
  const entry = bufferHealthMap.get(targetId);
  if (!entry) return null;
  if (Date.now() - entry.updatedAt > 15_000) return null;
  return entry;
};

export const recordObservedBandwidthSample = (bytes: number, durationMs: number) => {
  if (!Number.isFinite(bytes) || !Number.isFinite(durationMs) || bytes < 4096 || durationMs <= 12) {
    return;
  }
  const mbps = (bytes * 8) / (durationMs / 1000) / 1_000_000;
  if (!Number.isFinite(mbps) || mbps <= 0) return;
  const clamped = Math.max(0.05, Math.min(150, mbps));
  const isStale = Date.now() - observedBandwidth.lastSampleAt > 25_000;
  observedBandwidth.emaMbps =
    observedBandwidth.emaMbps === null || isStale
      ? clamped
      : observedBandwidth.emaMbps * 0.55 + clamped * 0.45;
  observedBandwidth.lastSampleAt = Date.now();
  notifyNetworkQualityChange('throughput');
};

export const recordPlaybackStallMetric = (videoId: string, bufferingDurationMs: number) => {
  if (bufferingDurationMs < 600) return;
  const now = Date.now();
  if (now - observedBandwidth.lastStallAt > 40_000) {
    observedBandwidth.recentStallCount = 0;
  }
  observedBandwidth.recentStallCount = Math.min(10, observedBandwidth.recentStallCount + 1);
  observedBandwidth.lastStallAt = now;
  if (bufferingDurationMs >= 1800) {
    observedBandwidth.emaMbps =
      observedBandwidth.emaMbps === null ? 1.1 : Math.min(observedBandwidth.emaMbps, 1.5);
  }
  updatePlaybackBufferHealth(videoId, 0, true);
  logVideoDebug(
    'buffering',
    `Buffering finished in ${Math.round(bufferingDurationMs)}ms`,
    {
      bufferingDurationMs: Math.round(bufferingDurationMs),
      recentStallCount: observedBandwidth.recentStallCount,
      ...getNetworkTelemetry(),
    },
    videoId,
  );
  notifyNetworkQualityChange('stall', true);
};

interface NativeAndroidNetworkInfo {
  transport?: string;
  networkGen?: string;
  downstreamKbps?: number;
  isMetered?: boolean;
  tempNotMetered?: boolean;
}

const getNativeAndroidNetworkInfo = (): NativeAndroidNetworkInfo | null => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = (window as any).AndroidBridge?.getNetworkInfoJson?.();
    if (!raw || typeof raw !== 'string') return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
};

export type NetworkGeneration = 'offline' | '2g' | '3g' | '4g' | '5g' | 'wifi';

export const getNetworkTelemetry = () => {
  const conn =
    typeof navigator !== 'undefined'
      ? (navigator as any).connection ||
        (navigator as any).mozConnection ||
        (navigator as any).webkitConnection
      : null;
  const androidNet = getNativeAndroidNetworkInfo();

  const effectiveType = conn?.effectiveType ? String(conn.effectiveType).toLowerCase() : 'unknown';
  const rawConnType = conn?.type ? String(conn.type).toLowerCase() : (androidNet?.transport || 'unknown');
  const nativeDownMbps =
    typeof androidNet?.downstreamKbps === 'number' && androidNet.downstreamKbps > 0
      ? androidNet.downstreamKbps / 1000
      : null;
  const downlink =
    typeof conn?.downlink === 'number' && Number.isFinite(conn.downlink) && conn.downlink > 0
      ? conn.downlink
      : nativeDownMbps;
  const rtt = typeof conn?.rtt === 'number' && Number.isFinite(conn.rtt) ? conn.rtt : null;
  const browserSaveData = Boolean(conn?.saveData);
  const appSaveData = getAppDataSaverSync();
  const saveData = appSaveData || browserSaveData;
  const now = Date.now();
  const recentStalls =
    now - observedBandwidth.lastStallAt <= 40_000 ? observedBandwidth.recentStallCount : 0;
  const freshObservedMbps =
    observedBandwidth.emaMbps !== null && now - observedBandwidth.lastSampleAt <= 35_000
      ? Number(observedBandwidth.emaMbps.toFixed(2))
      : null;
  const online = typeof navigator === 'undefined' ? true : navigator.onLine !== false;

  let networkGeneration: NetworkGeneration = '4g';
  if (!online || androidNet?.networkGen === 'offline') {
    networkGeneration = 'offline';
  } else if (androidNet?.networkGen === '5g' || effectiveType === '5g') {
    networkGeneration = '5g';
  } else if (androidNet?.networkGen === '2g' || effectiveType === 'slow-2g' || effectiveType === '2g') {
    networkGeneration = '2g';
  } else if (androidNet?.networkGen === '3g' || effectiveType === '3g') {
    networkGeneration = '3g';
  } else if (rawConnType === 'wifi' || rawConnType === 'ethernet' || androidNet?.networkGen === 'wifi') {
    networkGeneration = 'wifi';
  } else if (androidNet?.networkGen === '4g') {
    // Android cellular 4G vs 5G upgrade check via unmetered/high downstream capability
    if (
      androidNet.tempNotMetered ||
      ((downlink !== null && downlink >= 18) && (rtt === null || rtt <= 45))
    ) {
      networkGeneration = '5g';
    } else {
      networkGeneration = '4g';
    }
  } else if (rawConnType === 'cellular') {
    if (
      effectiveType === '4g' &&
      downlink !== null &&
      downlink >= 18 &&
      (rtt === null || rtt <= 45)
    ) {
      networkGeneration = '5g';
    } else {
      networkGeneration = '4g';
    }
  } else if (effectiveType === '4g') {
    // Web/desktop browsers expose effectiveType='4g' without type; treat downlink >= 15 as 5G/Broadband,
    // and throttled/standard cellular speeds (< 15 Mbps) as 4G
    if (downlink !== null && downlink < 15) {
      networkGeneration = '4g';
    } else {
      networkGeneration = '5g';
    }
  } else {
    // Unknown browser without NetworkInformation API (e.g. Safari/Firefox) -> probe via observed speed
    if (freshObservedMbps !== null && freshObservedMbps < 5.0) {
      networkGeneration = '4g';
    } else {
      networkGeneration = '5g';
    }
  }

  return {
    effectiveType,
    connectionType: rawConnType,
    networkGeneration,
    downlink,
    rtt,
    saveData,
    appSaveData,
    browserSaveData,
    observedMbps: freshObservedMbps,
    recentStalls,
    online,
  };
};

// Listen to native browser/WebView network changes and immediately reset stale throughput
let networkListenerAttached = false;
const ensureNetworkChangeListener = () => {
  if (networkListenerAttached || typeof window === 'undefined') return;
  networkListenerAttached = true;

  const handleNetworkShift = () => {
    // Clear stale EWMA & stall penalties when the underlying network interface changes (4G <-> 5G)
    observedBandwidth.emaMbps = null;
    observedBandwidth.lastSampleAt = 0;
    observedBandwidth.recentStallCount = 0;
    observedBandwidth.lastStallAt = 0;
    const t = getNetworkTelemetry();
    logVideoDebug('playback', `Network switched -> ${t.networkGeneration.toUpperCase()}`, t);
    notifyNetworkQualityChange('network_change', true);
  };

  try {
    const conn =
      (navigator as any).connection ||
      (navigator as any).mozConnection ||
      (navigator as any).webkitConnection;
    conn?.addEventListener?.('change', handleNetworkShift);
  } catch {}

  try {
    window.addEventListener('online', handleNetworkShift);
    window.addEventListener('offline', handleNetworkShift);
    window.addEventListener('storage', (ev) => {
      if (ev.key === DATA_SAVER_STORAGE_KEY) {
        cachedAppDataSaver = ev.newValue === 'true' || ev.newValue === '1';
        notifyNetworkQualityChange('data_saver', true);
      } else if (ev.key === VIDEO_QUALITY_MODE_STORAGE_KEY) {
        const nextMode = String(ev.newValue || '').trim().toLowerCase();
        cachedVideoQualityMode =
          nextMode === 'high' || nextMode === 'low' ? nextMode : 'auto';
        notifyNetworkQualityChange('quality_mode', true);
      }
    });
  } catch {}
};

if (typeof window !== 'undefined') {
  ensureNetworkChangeListener();
}

export const appendNetworkQueryParamsToHlsUrl = (rawUrl: string): string => {
  const clean = String(rawUrl || '').trim();
  if (!clean || !isHlsStreamUrl(clean)) return clean;
  const t = getNetworkTelemetry();
  const qualityMode = getVideoQualityModeSync();
  const dataSaver = t.saveData || qualityMode === 'low' ? '1' : '0';
  const networkType: '2g' | '3g' | '4g' | '5g' =
    t.networkGeneration === '2g'
      ? '2g'
      : t.networkGeneration === '3g'
        ? '3g'
        : t.networkGeneration === '5g' || t.networkGeneration === 'wifi'
          ? '5g'
          : '4g';
  const rawMbps = t.observedMbps ?? t.downlink;
  const fallbackMbps =
    networkType === '2g' ? 0.5 : networkType === '3g' ? 1.2 : networkType === '5g' ? 20 : 4.5;
  const downlinkMbps =
    rawMbps !== null && Number.isFinite(rawMbps) && rawMbps > 0
      ? Number(rawMbps.toFixed(2))
      : fallbackMbps;

  // Preserve signed '?st=' and existing query parameters verbatim without re-encoding
  const hashIdx = clean.indexOf('#');
  const rawBeforeHash = hashIdx >= 0 ? clean.slice(0, hashIdx) : clean;
  const hashPart = hashIdx >= 0 ? clean.slice(hashIdx) : '';
  const cleanedBeforeHash = rawBeforeHash
    .replace(/([?&])(networkType|downlinkMbps|dataSaver)=[^&#]*/gi, '$1')
    .replace(/([?&])&+/g, '$1')
    .replace(/[?&]+$/g, '');
  const sep = cleanedBeforeHash.includes('?') ? '&' : '?';
  return `${cleanedBeforeHash}${sep}networkType=${networkType}&downlinkMbps=${downlinkMbps}&dataSaver=${dataSaver}${hashPart}`;
};

export interface NetworkQualityPolicy {
  mode:
    | 'data_saver'
    | 'low_quality'
    | 'high_quality'
    | '2g'
    | '3g'
    | '4g'
    | '5g'
    | 'wifi'
    | 'offline';
  networkGeneration: NetworkGeneration;
  dataSaver: boolean;
  minQuality: ConcreteVideoQuality;
  maxQuality: ConcreteVideoQuality;
  targetQuality: ConcreteVideoQuality;
  minHeightPx: number;
  maxHeightPx: number;
  targetBitrate: number;
  maxBitrate: number;
  effectiveMbps: number | null;
  bufferHealth: BufferHealthLevel;
  bufferedAheadSec: number | null;
  weak5GFallback: boolean;
  reason: string;
}

/**
 * Enforces Masti Video App's strict 7-rule Adaptive Network Quality Policy:
 * 1. Data Saver ON -> strictly 240p–360p (overrides BOTH 4G and 5G)
 * 2. 4G Network -> strictly 360p–480p (low data, clear video)
 * 3. 5G Network (or high-speed Wi-Fi) -> 720p–1080p Full HD (1080p only when real speed & buffer health allow)
 * 4. Weak 5G Protection -> checks real speed, RTT & buffer health; downgrades to 720p or 480p rather than forcing 1080p
 */
export const evaluateNetworkQualityPolicy = (videoId?: string): NetworkQualityPolicy => {
  ensureNetworkChangeListener();
  const t = getNetworkTelemetry();
  const buf = getPlaybackBufferHealth(videoId);
  const bufferHealth: BufferHealthLevel = buf?.level ?? (t.recentStalls >= 2 ? 'poor' : t.recentStalls === 1 ? 'moderate' : 'healthy');
  const bufferedAheadSec = buf ? buf.bufferedAheadSec : null;

  const effectiveMbps =
    t.observedMbps !== null && t.downlink !== null
      ? Math.min(t.observedMbps, t.downlink)
      : t.observedMbps ?? t.downlink;

  if (t.networkGeneration === 'offline') {
    return {
      mode: 'offline',
      networkGeneration: 'offline',
      dataSaver: t.saveData,
      minQuality: '240p',
      maxQuality: '360p',
      targetQuality: '360p',
      minHeightPx: 240,
      maxHeightPx: 360,
      targetBitrate: 500_000,
      maxBitrate: 550_000,
      effectiveMbps,
      bufferHealth,
      bufferedAheadSec,
      weak5GFallback: false,
      reason: 'Offline mode',
    };
  }

  // Rule 3 (Highest Priority): Data Saver ON -> strictly 240p/260p–360p on 4G, 5G & Wi-Fi
  if (t.saveData) {
    const dropTo240 =
      (effectiveMbps !== null && effectiveMbps < 1.0) ||
      t.recentStalls >= 1 ||
      bufferHealth === 'poor' ||
      t.networkGeneration === '2g';
    const target: ConcreteVideoQuality = dropTo240 ? '260p' : '360p';
    return {
      mode: 'data_saver',
      networkGeneration: t.networkGeneration,
      dataSaver: true,
      minQuality: '240p',
      maxQuality: '360p',
      targetQuality: target,
      minHeightPx: 240,
      maxHeightPx: 360,
      targetBitrate: qualityToTargetBitrate(target),
      maxBitrate: 550_000,
      effectiveMbps,
      bufferHealth,
      bufferedAheadSec,
      weak5GFallback: false,
      reason: dropTo240
        ? 'Data Saver ON + low speed/buffer -> 260p/240p'
        : 'Data Saver ON -> capped at 360p',
    };
  }

  const qualityMode = getVideoQualityModeSync();
  if (qualityMode === 'low') {
    const dropTo240 =
      (effectiveMbps !== null && effectiveMbps < 1.0) ||
      t.recentStalls >= 1 ||
      bufferHealth === 'poor' ||
      t.networkGeneration === '2g';
    const target: ConcreteVideoQuality = dropTo240 ? '260p' : '360p';
    return {
      mode: 'low_quality',
      networkGeneration: t.networkGeneration,
      dataSaver: false,
      minQuality: '240p',
      maxQuality: '360p',
      targetQuality: target,
      minHeightPx: 240,
      maxHeightPx: 360,
      targetBitrate: qualityToTargetBitrate(target),
      maxBitrate: 550_000,
      effectiveMbps,
      bufferHealth,
      bufferedAheadSec,
      weak5GFallback: false,
      reason: dropTo240
        ? 'Low Quality Setting + low speed/buffer -> 260p/240p'
        : 'Low Quality Setting -> 260p–360p (low data)',
    };
  }

  if (qualityMode === 'high') {
    const stepDownTo720 =
      t.networkGeneration === '2g' ||
      t.recentStalls >= 2 ||
      (effectiveMbps !== null && effectiveMbps < 8.0) ||
      bufferHealth === 'poor';
    const target: ConcreteVideoQuality = stepDownTo720 ? '720p' : '1080p';
    return {
      mode: 'high_quality',
      networkGeneration: t.networkGeneration,
      dataSaver: false,
      minQuality: '720p',
      maxQuality: '1080p',
      targetQuality: target,
      minHeightPx: 720,
      maxHeightPx: 1080,
      targetBitrate: qualityToTargetBitrate(target),
      maxBitrate: 4_200_000,
      effectiveMbps,
      bufferHealth,
      bufferedAheadSec,
      weak5GFallback: stepDownTo720,
      reason: stepDownTo720
        ? 'High Quality Setting (buffering/low speed) -> 720p HD'
        : 'High Quality Setting -> 1080p Full HD',
    };
  }

  if (t.networkGeneration === '2g' || (effectiveMbps !== null && effectiveMbps < 1.5)) {
    const isUltraSlow = t.networkGeneration === '2g' || (effectiveMbps !== null && effectiveMbps < 0.9);
    const target: ConcreteVideoQuality = isUltraSlow ? '260p' : '360p';
    return {
      mode: t.networkGeneration === '2g' ? '2g' : '3g',
      networkGeneration: t.networkGeneration,
      dataSaver: false,
      minQuality: '240p',
      maxQuality: '360p',
      targetQuality: target,
      minHeightPx: 240,
      maxHeightPx: 360,
      targetBitrate: qualityToTargetBitrate(target),
      maxBitrate: 550_000,
      effectiveMbps,
      bufferHealth,
      bufferedAheadSec,
      weak5GFallback: false,
      reason: `Low bandwidth (<1.5 Mbps) -> ${target}`,
    };
  }

  if (t.networkGeneration === '3g') {
    const target: ConcreteVideoQuality =
      (effectiveMbps !== null && effectiveMbps < 1.5) ||
      t.recentStalls >= 1 ||
      bufferHealth === 'poor'
        ? '260p'
        : '360p';
    return {
      mode: '3g',
      networkGeneration: '3g',
      dataSaver: false,
      minQuality: '240p',
      maxQuality: '360p',
      targetQuality: target,
      minHeightPx: 240,
      maxHeightPx: 360,
      targetBitrate: qualityToTargetBitrate(target),
      maxBitrate: 550_000,
      effectiveMbps,
      bufferHealth,
      bufferedAheadSec,
      weak5GFallback: false,
      reason: `3G Network -> ${target}`,
    };
  }

  // Rule 1: 4G Network (1.5 - 8 Mbps) -> 260p / 360p (capped at 360p)
  if (t.networkGeneration === '4g' || (effectiveMbps !== null && effectiveMbps < 8.0)) {
    const low4GSpeed =
      (effectiveMbps !== null && effectiveMbps < 2.2) ||
      (t.rtt !== null && t.rtt >= 280) ||
      t.recentStalls >= 1 ||
      bufferHealth === 'poor';
    const target: ConcreteVideoQuality = low4GSpeed ? '260p' : '360p';
    return {
      mode: '4g',
      networkGeneration: t.networkGeneration,
      dataSaver: false,
      minQuality: '260p',
      maxQuality: '360p',
      targetQuality: target,
      minHeightPx: 260,
      maxHeightPx: 360,
      targetBitrate: qualityToTargetBitrate(target),
      maxBitrate: 550_000,
      effectiveMbps,
      bufferHealth,
      bufferedAheadSec,
      weak5GFallback: false,
      reason: low4GSpeed
        ? '4G Network (congested/buffering) -> 260p'
        : '4G Network (1.5–8 Mbps) -> 360p',
    };
  }

  // Rule 2 & Rule 5: 5G / Fast Wi-Fi (>= 8 Mbps) -> 720p to 1080p Full HD, with Weak-5G Speed & Buffer Protection
  const isVeryWeak5G =
    (effectiveMbps !== null && effectiveMbps < 2.4) ||
    t.recentStalls >= 2 ||
    (t.rtt !== null && t.rtt >= 300) ||
    (bufferHealth === 'poor' && bufferedAheadSec !== null && bufferedAheadSec < 0.8 && t.recentStalls >= 1);

  if (isVeryWeak5G) {
    const target: ConcreteVideoQuality =
      effectiveMbps !== null && effectiveMbps < 1.5 ? '360p' : '460p';
    return {
      mode: t.networkGeneration === 'wifi' ? 'wifi' : '5g',
      networkGeneration: t.networkGeneration,
      dataSaver: false,
      minQuality: '260p',
      maxQuality: '480p',
      targetQuality: target,
      minHeightPx: 260,
      maxHeightPx: 480,
      targetBitrate: qualityToTargetBitrate(target),
      maxBitrate: 1_050_000,
      effectiveMbps,
      bufferHealth,
      bufferedAheadSec,
      weak5GFallback: true,
      reason: `Weak ${t.networkGeneration.toUpperCase()} speed/buffer -> safe fallback ${target}`,
    };
  }

  const isModerateOrCongested5G =
    (effectiveMbps !== null && effectiveMbps < 8.0) ||
    t.recentStalls === 1 ||
    bufferHealth === 'poor' ||
    (t.rtt !== null && t.rtt >= 140);

  if (isModerateOrCongested5G) {
    return {
      mode: t.networkGeneration === 'wifi' ? 'wifi' : '5g',
      networkGeneration: t.networkGeneration,
      dataSaver: false,
      minQuality: '460p',
      maxQuality: '720p',
      targetQuality: '720p',
      minHeightPx: 460,
      maxHeightPx: 720,
      targetBitrate: qualityToTargetBitrate('720p'),
      maxBitrate: 2_250_000,
      effectiveMbps,
      bufferHealth,
      bufferedAheadSec,
      weak5GFallback: true,
      reason: `Moderate ${t.networkGeneration.toUpperCase()} / low buffer -> capped at 720p HD`,
    };
  }

  // Optimal 5G / Wi-Fi speed (>= 8 Mbps) + healthy buffer -> 720p–1080p Full HD
  const canPlayFullHd1080 =
    (effectiveMbps === null ? (t.downlink === null || t.downlink >= 8) : effectiveMbps >= 8.0) &&
    t.recentStalls === 0 &&
    bufferHealth === 'healthy';

  const target: ConcreteVideoQuality = canPlayFullHd1080 ? '1080p' : '720p';
  return {
    mode: t.networkGeneration === 'wifi' ? 'wifi' : '5g',
    networkGeneration: t.networkGeneration,
    dataSaver: false,
    minQuality: '720p',
    maxQuality: '1080p',
    targetQuality: target,
    minHeightPx: 720,
    maxHeightPx: 1080,
    targetBitrate: qualityToTargetBitrate(target),
    maxBitrate: 4_200_000,
    effectiveMbps,
    bufferHealth,
    bufferedAheadSec,
    weak5GFallback: false,
    reason:
      target === '1080p'
        ? `Optimal ${t.networkGeneration.toUpperCase()} (>=8 Mbps) + healthy buffer -> 1080p Full HD`
        : `${t.networkGeneration.toUpperCase()} -> 720p HD`,
  };
};

export const isSlowNetworkConnection = (): boolean => {
  const policy = evaluateNetworkQualityPolicy();
  if (policy.dataSaver || policy.mode === 'low_quality') return true;
  if (policy.mode === 'high_quality') return false;
  if (policy.mode === '2g' || policy.mode === '3g' || policy.mode === 'offline') return true;
  if (policy.mode === '4g') return true;
  if (policy.weak5GFallback) return true;
  return false;
};

/**
 * Returns the exact target video quality based on Data Saver, 4G/5G network, real throughput & buffer health.
 */
export const getAdaptiveNetworkQuality = (videoId?: string): ConcreteVideoQuality => {
  return evaluateNetworkQualityPolicy(videoId).targetQuality;
};

export const isHlsStreamUrl = (url?: string | null): boolean => {
  const s = typeof url === 'string' ? url.trim() : '';
  if (!s) return false;
  return /\.m3u8(\?|$)/i.test(s) || /\/api\/media\/hls\/.+\.m3u8/i.test(s);
};

export const supportsHlsPlayback = (): boolean => {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  if (Hls.isSupported()) return true;
  try {
    const v = document.createElement('video');
    return Boolean(v.canPlayType && v.canPlayType('application/vnd.apple.mpegurl'));
  } catch {
    return false;
  }
};

const getApiServerBase = (): { base: string; isNativeNoBase: boolean } => {
  const envBase = String((import.meta as any)?.env?.VITE_API_BASE_URL || '')
    .trim()
    .replace(/\/+$/, '');
  const isCapacitor =
    typeof window !== 'undefined' &&
    (window.location?.protocol === 'capacitor:' ||
      (window.location?.hostname === 'localhost' && !window.location?.port));
  return { base: envBase, isNativeNoBase: isCapacitor && !envBase };
};

const normalizeLocalServerMediaUrl = (rawUrl: string): string => {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  if (!trimmed.startsWith('/api/')) return trimmed;
  const { base, isNativeNoBase } = getApiServerBase();
  if (isNativeNoBase) return '';
  return base ? `${base}${trimmed}` : trimmed;
};

const warmedHlsPrepareKeys = new Set<string>();

export const triggerBackgroundHlsPrepare = (_item: any) => {
  // MastiBase Backend handles adaptive HLS and multi-bitrate renditions server-side;
  // avoid triggering local /api/media/hls-prepare ffmpeg transcodes on remote media.
  return;
};

// ── Direct CDN URL Resolution Cache (eliminates double-302 latency) ────────
interface ResolvedStreamEntry {
  resolvedUrl: string;
  status: number;
  contentType: string;
  contentLength: number;
  expiresAt: number;
}

const DIRECT_URL_CACHE_TTL_MS = 25 * 60 * 1000;
const resolvedStreamUrlCache = new Map<string, ResolvedStreamEntry>();
const inFlightResolutionMap = new Map<string, Promise<string>>();

const isResolvableStreamRedirectUrl = (url: string): boolean => {
  if (!url || !/^https?:\/\//i.test(url)) return false;
  if (/^(blob:|data:|file:|capacitor:)/i.test(url)) return false;
  if (isHlsStreamUrl(url)) return false;
  if (/\/uploads\//i.test(url)) return false;
  return /\/api\/v1\/media\/stream\//i.test(url);
};

export const getResolvedStreamUrlSync = (canonicalUrl?: string | null): string => {
  const raw = typeof canonicalUrl === 'string' ? canonicalUrl.trim() : '';
  if (!raw) return '';
  const entry = resolvedStreamUrlCache.get(raw);
  if (entry && entry.expiresAt > Date.now() && entry.resolvedUrl) {
    return entry.resolvedUrl;
  }
  return raw;
};

export const invalidateResolvedStreamUrl = (canonicalOrResolvedUrl?: string | null) => {
  const target = typeof canonicalOrResolvedUrl === 'string' ? canonicalOrResolvedUrl.trim() : '';
  if (!target) return;
  resolvedStreamUrlCache.delete(target);
  for (const [k, v] of resolvedStreamUrlCache.entries()) {
    if (v.resolvedUrl === target) {
      resolvedStreamUrlCache.delete(k);
    }
  }
};

export const resolveDirectStreamUrl = async (
  canonicalUrl?: string | null,
  options?: { forceRefresh?: boolean; timeoutMs?: number; videoId?: string },
): Promise<string> => {
  const raw = typeof canonicalUrl === 'string' ? canonicalUrl.trim() : '';
  if (!raw || !isResolvableStreamRedirectUrl(raw)) return raw;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return raw;

  if (!options?.forceRefresh) {
    const existing = resolvedStreamUrlCache.get(raw);
    if (existing && existing.expiresAt > Date.now() && existing.resolvedUrl) {
      return existing.resolvedUrl;
    }
  }

  const pending = inFlightResolutionMap.get(raw);
  if (pending) return pending;

  const task = (async () => {
    const startedAt = Date.now();
    const timeoutMs = options?.timeoutMs ?? 4500;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      let resolved = raw;
      let status = 0;
      let contentType = '';
      let contentLength = 0;

      const directHeaders = buildMastiHeaders({}, false);
      const headRes = await mastiFetch(raw, {
        method: 'HEAD',
        mode: 'cors',
        credentials: 'omit',
        redirect: 'follow',
        omitContentType: true,
        extraHeaders: directHeaders,
        ...(controller ? { signal: controller.signal } : {}),
      });
      status = headRes.status;
      contentType = String(headRes.headers.get('content-type') || '');
      contentLength = Number(headRes.headers.get('content-length') || 0);
      if (headRes.ok && headRes.url && headRes.url !== raw && !contentType.toLowerCase().includes('application/json')) {
        resolved = headRes.url;
      }
      if (
        resolved === raw &&
        (contentType.toLowerCase().includes('application/json') ||
          headRes.status === 405 ||
          /\/api\/v1\/media\/stream\//i.test(raw))
      ) {
        const getRes = await mastiFetch(raw, {
          method: 'GET',
          mode: 'cors',
          credentials: 'omit',
          redirect: 'follow',
          omitContentType: true,
          extraHeaders: {
            ...directHeaders,
            Range: 'bytes=0-0',
          },
          ...(controller ? { signal: controller.signal } : {}),
        });
        status = getRes.status;
        const getCt = String(getRes.headers.get('content-type') || '');
        if (getCt.toLowerCase().includes('application/json')) {
          const payload = await getRes.json().catch(() => null);
          const extUrl = String(
            payload?.streamUrl || payload?.data?.streamUrl || payload?.url || '',
          ).trim();
          if (extUrl && /^https?:\/\//i.test(extUrl)) {
            resolved = extUrl;
            contentType = 'video/mp4';
            contentLength = 0;
          }
        } else {
          try {
            await getRes.body?.cancel();
          } catch {}
          if (getRes.ok && getRes.url) {
            resolved = getRes.url;
            contentType = getCt || contentType;
            contentLength = Number(getRes.headers.get('content-length') || 0) || contentLength;
          }
        }
      }

      if (resolved && status >= 200 && status < 400) {
        resolvedStreamUrlCache.set(raw, {
          resolvedUrl: resolved,
          status,
          contentType,
          contentLength,
          expiresAt: Date.now() + DIRECT_URL_CACHE_TTL_MS,
        });
        if (resolvedStreamUrlCache.size > 300) {
          const firstKey = resolvedStreamUrlCache.keys().next().value;
          if (firstKey) resolvedStreamUrlCache.delete(firstKey);
        }
        logVideoDebug(
          'url_status',
          `Resolved stream URL in ${Date.now() - startedAt}ms`,
          {
            canonicalUrl: raw,
            resolvedHost: (() => {
              try {
                return new URL(resolved).hostname;
              } catch {
                return '';
              }
            })(),
            status,
            contentType,
            contentLength,
          },
          options?.videoId,
        );
      }
      return resolved || raw;
    } catch (err: any) {
      logVideoDebug(
        'url_status',
        `URL resolve failed: ${err?.message || 'network error'}`,
        { canonicalUrl: raw, latencyMs: Date.now() - startedAt },
        options?.videoId,
      );
      return raw;
    } finally {
      if (timer) clearTimeout(timer);
      inFlightResolutionMap.delete(raw);
    }
  })();

  inFlightResolutionMap.set(raw, task);
  return task;
};

// ── Quality Preference Storage & Adaptive Resolution ───────────────────────
export const getMastiVideoQualityStorageKey = (accountId?: string) =>
  `@masti_video_quality_${accountId || 'global'}`;

export const isMastiVideoQuality = (val: any): val is MastiVideoQuality =>
  ['auto', '240p', '260p', '360p', '460p', '480p', '720p', '1080p'].includes(
    String(val),
  );

const qualityChangeListeners = new Set<(quality: MastiVideoQuality) => void>();

export const subscribeMastiVideoQualityChange = (
  listener: (quality: MastiVideoQuality) => void,
): (() => void) => {
  qualityChangeListeners.add(listener);
  return () => {
    qualityChangeListeners.delete(listener);
  };
};

export const notifyMastiVideoQualityChange = (quality: MastiVideoQuality) => {
  qualityChangeListeners.forEach((listener) => {
    try {
      listener(quality);
    } catch {}
  });
};

export const getMastiVideoQualityExplicitKey = (accountId?: string) =>
  `@masti_video_quality_explicit_${accountId || 'global'}`;

export const hasExplicitMastiVideoQualityChoice = (_accountId?: string | null): boolean => false;

// Automatic adaptive streaming is always active
export const getStoredMastiVideoQualitySync = (_accountId?: string | null): MastiVideoQuality => 'auto';

export const persistMastiVideoQuality = (
  _quality: MastiVideoQuality,
  _accountId?: string | null,
) => {
  notifyMastiVideoQualityChange('auto');
};

export const getAvailableMastiVideoQualities = (item?: any): MastiVideoQuality[] => {
  if (!item || typeof item !== 'object') return ['auto'];
  const originalUrl = String(item.videoUrl || item.url || item.mediaUrl || '').trim();
  const isPendingStatus = String(item.qualityStatus || '').trim().toLowerCase() === 'pending';
  const persisted = new Set<ConcreteVideoQuality>();

  if (Array.isArray(item.qualities)) {
    item.qualities.forEach((q: any) => {
      const rawKey = typeof q === 'string' ? q : q?.quality || q?.id || q?.label || '';
      const norm = String(rawKey).trim().toLowerCase();
      const qUrl = typeof q === 'object' && q?.url ? String(q.url).trim() : '';
      if (isPendingStatus && qUrl && qUrl === originalUrl) return;
      if (norm === '240p' || norm === '260p' || norm === '360p' || norm === '460p' || norm === '480p' || norm === '720p' || norm === '1080p') {
        persisted.add(norm as ConcreteVideoQuality);
      }
    });
  }

  if (item.qualityUrls && typeof item.qualityUrls === 'object') {
    (['240p', '260p', '360p', '460p', '480p', '720p', '1080p'] as ConcreteVideoQuality[]).forEach((qKey) => {
      const u = item.qualityUrls[qKey];
      if (typeof u === 'string' && u.trim()) {
        if (isPendingStatus && u.trim() === originalUrl) return;
        persisted.add(qKey);
      }
    });
  }

  const ordered = ORDERED_QUALITIES.filter((q) => persisted.has(q));
  return ['auto', ...ordered];
};

const QUALITY_KEY_ALIASES: Record<ConcreteVideoQuality, string[]> = {
  '240p': ['240p', '260p'],
  '260p': ['260p', '240p'],
  '360p': ['360p'],
  '460p': ['460p', '480p'],
  '480p': ['480p', '460p'],
  '720p': ['720p'],
  '1080p': ['1080p'],
};

const ORDERED_QUALITIES: ConcreteVideoQuality[] = ['240p', '260p', '360p', '460p', '480p', '720p', '1080p'];

export const resolveMastiVideoQuality = (
  itemOrQuality: any,
  preferredQuality: MastiVideoQuality = 'auto',
) => {
  let targetQuality: MastiVideoQuality = 'auto';
  let item: any = null;

  if (typeof itemOrQuality === 'string' && isMastiVideoQuality(itemOrQuality)) {
    targetQuality = itemOrQuality;
  } else if (itemOrQuality && typeof itemOrQuality === 'object') {
    item = itemOrQuality;
    if (preferredQuality && isMastiVideoQuality(preferredQuality)) {
      targetQuality = preferredQuality;
    }
  }

  const videoId = item?.id ? String(item.id) : undefined;
  const policy = evaluateNetworkQualityPolicy(videoId);
  const originalUrl = item?.videoUrl || item?.url || item?.mediaUrl || '';
  if (!item) {
    return {
      quality: targetQuality === 'auto' ? policy.targetQuality : targetQuality,
      url: originalUrl,
      source: 'original',
      policy,
    };
  }

  const isPendingStatus = String(item?.qualityStatus || '').trim().toLowerCase() === 'pending';

  const findHlsUrl = (): string | null => {
    const rawCandidates = [
      item.hlsMasterUrl,
      item.hlsUrl,
      item.hls_url,
      isHlsStreamUrl(item.adaptiveStreamUrl) ? item.adaptiveStreamUrl : null,
      item.qualityUrls && typeof item.qualityUrls === 'object' && isHlsStreamUrl(item.qualityUrls.auto)
        ? item.qualityUrls.auto
        : null,
    ];
    for (const c of rawCandidates) {
      if (typeof c === 'string' && c.trim() && isHlsStreamUrl(c)) {
        const normalized = normalizeLocalServerMediaUrl(c);
        if (normalized) return appendNetworkQueryParamsToHlsUrl(normalized);
      }
    }
    return null;
  };

  const findRenditionUrl = (qKey: MastiVideoQuality): string | null => {
    const lookupKeys =
      qKey === 'auto'
        ? ['auto']
        : QUALITY_KEY_ALIASES[normalizeConcreteVideoQuality(qKey)] || [qKey];

    for (const aliasKey of lookupKeys) {
      if (item.qualityUrls && typeof item.qualityUrls === 'object') {
        const directUrl = item.qualityUrls[aliasKey];
        if (directUrl && typeof directUrl === 'string') {
          if (aliasKey !== 'auto' && isPendingStatus && directUrl === originalUrl) {
            continue;
          }
          const normalized = normalizeLocalServerMediaUrl(directUrl);
          if (normalized) return normalized;
        }
      }
      const renditionList = Array.isArray(item.qualities) ? item.qualities : [];
      if (renditionList.length > 0) {
        const match = renditionList.find(
          (q: any) =>
            typeof q === 'string'
              ? q.trim().toLowerCase() === aliasKey.toLowerCase()
              : String(q?.quality || '').toLowerCase() === aliasKey.toLowerCase() ||
                String(q?.id || '').toLowerCase() === aliasKey.toLowerCase() ||
                String(q?.label || '').toLowerCase() === aliasKey.toLowerCase(),
        );
        if (match && typeof match === 'object' && match?.url) {
          if (aliasKey !== 'auto' && isPendingStatus && String(match.url) === originalUrl) {
            continue;
          }
          const normalized = normalizeLocalServerMediaUrl(String(match.url));
          if (normalized) return normalized;
        }
      }
    }
    return null;
  };

  const getLiteStreamUrl = (_qKey: ConcreteVideoQuality): string | null => {
    // Never invoke local /api/media/stream-lite ffmpeg fallback; use MastiBase HLS / qualityUrls / stream directly
    return null;
  };

  const explicitConcrete =
    targetQuality !== 'auto' ? normalizeConcreteVideoQuality(targetQuality) : null;
  const hasPersistedExplicit = Boolean(explicitConcrete && findRenditionUrl(explicitConcrete));
  // Respect Data Saver & network upper bound in Auto mode (or when requested manual quality isn't persisted)
  const requestedConcrete =
    targetQuality === 'auto'
      ? policy.targetQuality
      : policy.dataSaver && qualityToHeightPx(targetQuality) > policy.maxHeightPx
        ? policy.targetQuality
        : hasPersistedExplicit
          ? explicitConcrete!
          : qualityToHeightPx(targetQuality) > policy.maxHeightPx
            ? policy.targetQuality
            : explicitConcrete!;

  // 1. Auto mode:
  //    a) If Data Saver mode is ON, load item.dataSaverUrl directly when available
  //    b) Prefer true Adaptive Bitrate HLS (item.hlsMasterUrl / .m3u8) when real HLS segments exist
  //    c) Otherwise fall back to adaptive MP4 renditions or qualityUrls.auto / videoUrl
  if (targetQuality === 'auto') {
    if (policy.dataSaver && typeof item.dataSaverUrl === 'string' && item.dataSaverUrl.trim()) {
      const normalizedSaverUrl = normalizeLocalServerMediaUrl(item.dataSaverUrl.trim());
      if (normalizedSaverUrl) {
        return {
          quality: '240p',
          url: normalizedSaverUrl,
          source: 'transcode',
          policy,
        };
      }
    }

    const hlsUrl = findHlsUrl();
    if (hlsUrl && supportsHlsPlayback()) {
      return {
        quality: policy.targetQuality,
        url: hlsUrl,
        source: 'hls',
        policy,
      };
    }

    const adaptiveCfg =
      item.adaptiveConfig && typeof item.adaptiveConfig === 'object' ? item.adaptiveConfig : null;
    const cfgMin =
      adaptiveCfg?.minQuality && isMastiVideoQuality(adaptiveCfg.minQuality) && adaptiveCfg.minQuality !== 'auto'
        ? normalizeConcreteVideoQuality(adaptiveCfg.minQuality)
        : policy.minQuality;
    const cfgMax =
      adaptiveCfg?.maxQuality && isMastiVideoQuality(adaptiveCfg.maxQuality) && adaptiveCfg.maxQuality !== 'auto'
        ? normalizeConcreteVideoQuality(adaptiveCfg.maxQuality)
        : policy.maxQuality;

    const hasAnyResolutionVariant = ORDERED_QUALITIES.some((qKey) => Boolean(findRenditionUrl(qKey)));
    if (hasAnyResolutionVariant) {
      const policyMinIdx = ORDERED_QUALITIES.indexOf(policy.minQuality);
      const policyMaxIdx = ORDERED_QUALITIES.indexOf(policy.maxQuality);
      const minIdx = Math.max(policyMinIdx, ORDERED_QUALITIES.indexOf(cfgMin));
      const maxIdx = Math.min(policyMaxIdx, ORDERED_QUALITIES.indexOf(cfgMax));
      const effectiveMinIdx = minIdx <= maxIdx ? minIdx : policyMinIdx;
      const effectiveMaxIdx = minIdx <= maxIdx ? maxIdx : policyMaxIdx;
      const targetIdx = Math.max(
        effectiveMinIdx,
        Math.min(effectiveMaxIdx, ORDERED_QUALITIES.indexOf(policy.targetQuality)),
      );

      // Build preference order strictly prioritizing the allowed network band [minQuality..maxQuality] first
      const inBandDown: ConcreteVideoQuality[] = [];
      const inBandUp: ConcreteVideoQuality[] = [];
      for (let i = targetIdx; i >= effectiveMinIdx; i--) inBandDown.push(ORDERED_QUALITIES[i]);
      for (let i = targetIdx + 1; i <= effectiveMaxIdx; i++) inBandUp.push(ORDERED_QUALITIES[i]);
      const belowBand = ORDERED_QUALITIES.slice(0, effectiveMinIdx).reverse();
      const aboveBand = ORDERED_QUALITIES.slice(effectiveMaxIdx + 1);
      // Under Data Saver, Low Quality, or 4G/2G/3G, avoid jumping above maxQuality if stream-lite compression can serve the capped tier
      const candidateOrder =
        policy.dataSaver ||
        policy.mode === 'low_quality' ||
        policy.mode === '4g' ||
        policy.mode === '3g' ||
        policy.mode === '2g'
          ? [...inBandDown, ...inBandUp, ...belowBand]
          : [...inBandDown, ...inBandUp, ...belowBand, ...aboveBand];

      for (const qKey of candidateOrder) {
        const candidateUrl = findRenditionUrl(qKey);
        if (candidateUrl) {
          return { quality: qKey, url: candidateUrl, source: 'transcode', policy };
        }
      }
    }

    // No server renditions yet: when Data Saver / Low Quality is ON, on 4G/3G/2G, or Weak 5G,
    // use compressed stream-lite proxy at exact policy.targetQuality to save MB & prevent buffering
    if (
      policy.dataSaver ||
      policy.mode === 'low_quality' ||
      (policy.mode !== '5g' && policy.mode !== 'wifi' && policy.mode !== 'high_quality') ||
      policy.weak5GFallback
    ) {
      const liteUrl = getLiteStreamUrl(policy.targetQuality);
      if (liteUrl) {
        return { quality: policy.targetQuality, url: liteUrl, source: 'transcode', policy };
      }
    }

    const autoUrl = findRenditionUrl('auto') || originalUrl;
    return { quality: policy.targetQuality, url: autoUrl, source: 'original', policy };
  }

  // Explicit manual quality or internal step-down
  const directMatch = findRenditionUrl(requestedConcrete);
  if (directMatch) {
    return { quality: requestedConcrete, url: directMatch, source: 'transcode', policy };
  }

  const targetIdx = ORDERED_QUALITIES.indexOf(requestedConcrete);
  const maxIdx = ORDERED_QUALITIES.indexOf(policy.maxQuality);
  const boundedMaxIdx = maxIdx >= 0 ? maxIdx : ORDERED_QUALITIES.length - 1;
  const fallbackOrder =
    targetIdx >= 0
      ? [
          ...ORDERED_QUALITIES.slice(0, Math.min(targetIdx, boundedMaxIdx) + 1).reverse(),
          ...ORDERED_QUALITIES.slice(targetIdx + 1, boundedMaxIdx + 1),
        ]
      : ORDERED_QUALITIES.slice(0, boundedMaxIdx + 1).reverse();

  for (const qKey of fallbackOrder) {
    const candidateUrl = findRenditionUrl(qKey);
    if (candidateUrl) {
      return { quality: qKey, url: candidateUrl, source: 'transcode', policy };
    }
  }

  const directLiteUrl = getLiteStreamUrl(requestedConcrete);
  if (directLiteUrl) {
    return { quality: requestedConcrete, url: directLiteUrl, source: 'transcode', policy };
  }

  return {
    quality: requestedConcrete,
    url: findRenditionUrl('auto') || '',
    source: 'transcode',
    policy,
  };
};

export const getMastiBashQualityStreamUrl = (
  itemOrUrl: any,
  quality: MastiVideoQuality = 'auto',
): string => {
  if (!itemOrUrl) return '';
  if (typeof itemOrUrl === 'string') return itemOrUrl;
  return resolveMastiVideoQuality(itemOrUrl, quality).url;
};

if (typeof window !== 'undefined') {
  (window as any).__mastiVideoDebug = {
    getLogs: getVideoDebugLogs,
    clearLogs: clearVideoDebugLogs,
    getNetwork: getNetworkTelemetry,
    getQualityPolicy: evaluateNetworkQualityPolicy,
    setDataSaver: setAppDataSaverEnabled,
    isDataSaver: isDataSaverEnabled,
    setQualityMode: setVideoQualityMode,
    getQualityMode: getVideoQualityModeSync,
  };
}
