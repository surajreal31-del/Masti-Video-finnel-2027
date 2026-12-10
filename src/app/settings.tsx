
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Directory, File, Paths } from 'expo-file-system';
import {
  View,
  Text as NativeText,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  ScrollView,
  FlatList,
  Alert,
  Modal,
  Switch,
  ActivityIndicator,
  Image,
  Platform,
  RefreshControl,
  StatusBar,
  Linking,
  BackHandler,
  AppState,
  Animated,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as NavigationBar from 'expo-navigation-bar';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Path as SvgPath, Rect } from 'react-native-svg';
import { useSuccessToast } from '../components/SuccessToastProvider';
import VerifiedBadge from '../components/VerifiedBadge';
import { openPermissionsGuide } from '../components/SequentialPermissionsModal';
import PrivacyPolicyView from '../components/PrivacyPolicyView';
import PullToRefreshIndicator from '../components/PullToRefreshIndicator';
import { usePullToRefresh } from '../hooks/usePullToRefresh';
import {
  appAuth,
  deleteCurrentUserAccount,
  forgotPassword,
  onAuthStateChanged,
  signOutUser,
} from '../lib/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  blockMastiBaseCreator,
  checkMastiBaseReachable,
  getMastiBaseAdsConfig,
  getMastiBaseCreatorChallenges,
  getMastiBaseMonetization,
  getMastiBasePayoutSetup,
  getMastiBaseProfile,
  getMastiBaseWalletTransactions,
  extractMastiBasePayoutStatus,
  parseMastiBaseMonetizationFlag,
  parseMastiBaseVerifiedFlag,
  requestMastiBasePayout,
  resolveOwnMastiBaseProfile,
  saveMastiBasePayoutSetup,
  verifyMastiBaseChallenge,
  isMasterCreatorAdminIdentity,
  MASTER_CREATOR_ADMIN_DISPLAY_NAME,
  MASTER_CREATOR_ADMIN_EMAIL,
  MASTER_CREATOR_ADMIN_HANDLE,
  MASTER_CREATOR_ADMIN_LEGACY_ALIASES,
  MASTER_CREATOR_ADMIN_MASTIBASE_ID,
  MASTER_CREATOR_ADMIN_USERNAME,
  uploadSupportBugReportPhotoToMastiBash,
  type MastiBaseCreatorChallenge,
  type MastiBaseWalletTransaction,
} from '../lib/mastiBase';
import {
  deliverChallengeNotice,
  deliverPayoutStatusNotice,
} from '../lib/notifications';
import InstagramPayoutSetup, {
  EMPTY_PAYOUT_SETUP,
  isPayoutSetupComplete,
  maskAccountNumber,
  maskPanNumber,
  type PayoutSetupData,
} from '../components/InstagramPayoutSetup';
import TotalEarningsCard from '../components/TotalEarningsCard';
import {
  getSupportConversation,
  getSupportIdentity,
  sendSupportChatMessage,
  submitSupportBugReport,
  type SupportChatMessage,
  type SupportIdentity,
} from '../lib/mastiSupport';
import {
  clearAllVideoCache,
  getVideoCacheStats,
  initVideoCache,
} from '../lib/videoCache';
import {
  evaluateNetworkQualityPolicy,
  getAppDataSaverSync,
  getVideoQualityModeSync,
  setAppDataSaverEnabled,
  setVideoQualityMode,
  subscribeNetworkQualityChange,
  type VideoQualityMode,
} from '../lib/videoDelivery';
import {
  LANGUAGE_OPTIONS,
  LocalizedText as Text,
  LocalizedTextInput as TextInput,
  translateText,
  useAppLanguage,
} from '../lib/i18n';

const OFFICIAL_PRIVACY_POLICY_URL = 'https://masti-video.lovable.app/privacy-policy';

function MonetizationSkeletonView() {
  const pulse = useRef(new Animated.Value(0.55)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 750,
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(pulse, {
          toValue: 0.55,
          duration: 750,
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [pulse]);

  return (
    <Animated.View style={[styles.monetizeSkeletonWrap, { opacity: pulse }]}>
      <View style={styles.monetizeSkeletonTopCard}>
        <View style={styles.monetizeSkeletonSquare} />
        <View style={styles.monetizeSkeletonTopLines}>
          <View style={[styles.monetizeSkeletonBar, { width: '88%', height: 14 }]} />
          <View style={[styles.monetizeSkeletonBar, { width: '60%', height: 14 }]} />
        </View>
      </View>

      <View style={styles.monetizeSkeletonPayoutCard}>
        <View style={[styles.monetizeSkeletonBar, { width: '44%', height: 14 }]} />
        <Ionicons name="chevron-forward" size={18} color="#52525b" />
      </View>

      <View style={styles.monetizeSkeletonSectionBar} />

      {[0, 1, 2, 3, 4].map((idx) => (
        <View key={idx} style={styles.monetizeSkeletonRowCard}>
          <View style={styles.monetizeSkeletonIconBox} />
          <View style={styles.monetizeSkeletonRowLines}>
            <View style={[styles.monetizeSkeletonBar, { width: '52%', height: 13 }]} />
            <View style={[styles.monetizeSkeletonBar, { width: '72%', height: 10 }]} />
          </View>
          <View style={styles.monetizeSkeletonPill} />
          <Ionicons name="chevron-forward" size={18} color="#52525b" />
        </View>
      ))}
    </Animated.View>
  );
}

function SettingsSkeletonView() {
  const pulse = useRef(new Animated.Value(0.55)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 750,
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(pulse, {
          toValue: 0.55,
          duration: 750,
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [pulse]);

  return (
    <Animated.View style={[styles.settingsSkeletonWrap, { opacity: pulse }]}>
      <View style={styles.settingsSkeletonCard}>
        <View style={styles.settingsSkeletonTopHeader}>
          <View style={styles.settingsSkeletonTopLines}>
            <View style={[styles.settingsSkeletonBar, { width: '54%', height: 15 }]} />
            <View style={[styles.settingsSkeletonBar, { width: '74%', height: 12 }]} />
          </View>
          <View style={styles.settingsSkeletonCircle} />
        </View>

        <View style={styles.settingsDivider} />

        {[
          { titleW: '32%', subW: '45%', hasRadio: true },
          { titleW: '32%', subW: '52%', hasRadio: true },
          { titleW: '30%', subW: '44%', hasRadio: false },
        ].map((row, idx) => (
          <React.Fragment key={idx}>
            {idx > 0 && <View style={styles.settingsDivider} />}
            <View style={styles.settingsSkeletonOptionRow}>
              <View style={styles.settingsSkeletonIconSquare} />
              <View style={styles.settingsSkeletonRowLines}>
                <View style={[styles.settingsSkeletonBar, { width: row.titleW as any, height: 12 }]} />
                <View style={[styles.settingsSkeletonBar, { width: row.subW as any, height: 10 }]} />
              </View>
              {row.hasRadio ? <View style={styles.settingsSkeletonRadio} /> : null}
            </View>
          </React.Fragment>
        ))}
      </View>

      <View style={styles.settingsSkeletonSectionPill} />

      <View style={styles.settingsSkeletonListCard}>
        {[0, 1, 2, 3, 4, 5, 6, 7].map((idx) => (
          <React.Fragment key={idx}>
            {idx > 0 && <View style={styles.settingsDivider} />}
            <View style={styles.settingsSkeletonListRow}>
              <View style={styles.settingsSkeletonIconSquare} />
              <View style={styles.settingsSkeletonRowLines}>
                <View
                  style={[
                    styles.settingsSkeletonBar,
                    { width: idx % 2 === 0 ? '38%' : '35%', height: 12 },
                  ]}
                />
                <View
                  style={[
                    styles.settingsSkeletonBar,
                    { width: idx % 2 === 0 ? '56%' : '52%', height: 10 },
                  ]}
                />
              </View>
              <Ionicons name="chevron-forward" size={18} color="#52525b" />
            </View>
          </React.Fragment>
        ))}
      </View>
    </Animated.View>
  );
}

const openOfficialPrivacyPolicy = () => {
  try {
    const nativeBridge =
      typeof window !== 'undefined' ? (window as any).AndroidBridge : undefined;
    if (nativeBridge && typeof nativeBridge.openExternalUrl === 'function') {
      if (nativeBridge.openExternalUrl(OFFICIAL_PRIVACY_POLICY_URL)) return;
    }
  } catch {}
  void Linking.openURL(OFFICIAL_PRIVACY_POLICY_URL).catch(() => {});
};

const getDirectorySizeBytes = (directory: Directory): number => {
  if (!directory.exists) return 0;

  return directory.list().reduce((total, entry) => {
    if (entry instanceof Directory) {
      return total + getDirectorySizeBytes(entry);
    }
    return total + (entry instanceof File ? entry.size : 0);
  }, 0);
};

const TEMP_LS_CACHE_KEYS = [
  '@masti_video_cache_index_v1',
  '@masti_media_videos_v3',
  '@masti_directory_users_cache_v1',
];

const getLocalStorageCacheBytes = (): number => {
  let bytes = 0;
  try {
    if (typeof localStorage === 'undefined') return 0;
    for (const key of TEMP_LS_CACHE_KEYS) {
      const val = localStorage.getItem(key);
      if (val) {
        bytes += val.length * 2;
      }
    }
  } catch {}
  return bytes;
};

const getWebCacheStorageBytes = async (): Promise<number> => {
  try {
    if (typeof window === 'undefined' || !('caches' in window)) return 0;
    const keys = await window.caches.keys();
    let total = 0;
    for (const cacheName of keys) {
      if (cacheName === 'masti-video-cache-v1') continue;
      const cache = await window.caches.open(cacheName);
      const reqs = await cache.keys();
      for (const req of reqs) {
        try {
          const res = await cache.match(req);
          if (!res) continue;
          const cl = Number(res.headers.get('content-length') || 0);
          if (cl > 0) {
            total += cl;
          } else {
            const blob = await res.clone().blob();
            total += blob.size || 0;
          }
        } catch {}
      }
    }
    return total;
  } catch {
    return 0;
  }
};

const getAppCacheSizeBytesAsync = async (): Promise<number> => {
  let totalBytes = 0;
  try {
    await initVideoCache();
    const stats = await getVideoCacheStats();
    totalBytes += stats.totalBytes || 0;
  } catch {}
  totalBytes += await getWebCacheStorageBytes();
  totalBytes += getLocalStorageCacheBytes();
  if (Platform.OS !== 'web') {
    try {
      totalBytes += getDirectorySizeBytes(Paths.cache);
    } catch {}
  }
  return Math.max(0, totalBytes);
};

const clearAppCacheFilesAsync = async (): Promise<number> => {
  await clearAllVideoCache();

  try {
    if (typeof window !== 'undefined' && 'caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((k) => window.caches.delete(k).catch(() => false)));
    }
  } catch {}

  try {
    if (typeof localStorage !== 'undefined') {
      for (const key of TEMP_LS_CACHE_KEYS) {
        localStorage.removeItem(key);
      }
    }
  } catch {}

  if (Platform.OS !== 'web') {
    try {
      const cacheDirectory = Paths.cache;
      if (cacheDirectory.exists) {
        for (const entry of cacheDirectory.list()) {
          try {
            entry.delete();
          } catch {}
        }
      }
    } catch {}
  }

  return getAppCacheSizeBytesAsync();
};

const formatCacheSize = (bytes: number | null): string => {
  if (bytes === null) return 'Calculating…';
  if (bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb < 0.01) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${mb.toFixed(2)} MB`;
};

type BlockedAccount = {
  id: string;
  blockedId: string;
  blockedName?: string;
  blockedHandle?: string;
  blockedUsername?: string;
  blockedAvatar?: string;
};

const displayBlockedHandle = (account: BlockedAccount) => {
  const value = String(
    account.blockedHandle || account.blockedUsername || account.blockedId || '',
  ).trim();
  if (!value) return '';
  return value.startsWith('@') ? value : `@${value}`;
};

function MonetizeOutlineIcon({
  size = 24,
  color = '#FFFFFF',
}: {
  size?: number;
  color?: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 30 30" fill="none">
      <SvgPath
        d="M13.33 22.46 A9.5 9.5 0 1 1 21.43 9.75"
        stroke={color}
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <SvgPath
        d="M12.5 7.2 V18.8"
        stroke={color}
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <SvgPath
        d="M15.1 9.9 C14.6 8.9, 13.5 8.6, 12.4 8.6 C10.7 8.6, 9.8 9.6, 9.8 10.7 C9.8 12.0, 11.1 12.5, 12.5 12.9 C13.9 13.3, 15.3 13.9, 15.3 15.3 C15.3 16.5, 14.2 17.4, 12.5 17.4 C11.2 17.4, 10.2 17.0, 9.7 16.1"
        stroke={color}
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <SvgPath
        d="M16.2 19.2 L26.0 11.7"
        stroke={color}
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <SvgPath
        d="M22.2 11.3 L26.2 11.5 L25.6 15.4"
        stroke={color}
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <SvgPath
        d="M17.2 26.5 V23.6 M21.4 26.5 V21.2 M25.6 26.5 V18.8"
        stroke={color}
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

type MonetizationCardIconKind = 'view_rewards' | 'bonus' | 'gifts' | 'subscriptions' | 'badges';

function MonetizationCardIcon({
  kind,
  size = 24,
  color = '#FFFFFF',
}: {
  kind: MonetizationCardIconKind;
  size?: number;
  color?: string;
}) {
  if (kind === 'bonus') {
    const white = '#FFFFFF';
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        {/* Symmetrical bow */}
        <SvgPath
          d="M10 6.7H6.9C5.7 6.7 4.8 5.8 4.8 4.65C4.8 3.5 5.7 2.6 6.85 2.6C8.6 2.6 10 5 10 6.7Z"
          stroke={white}
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <SvgPath
          d="M10 6.7H13.1C14.3 6.7 15.2 5.8 15.2 4.65C15.2 3.5 14.3 2.6 13.15 2.6C11.4 2.6 10 5 10 6.7Z"
          stroke={white}
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Gift box lid */}
        <Rect
          x="2.4"
          y="6.7"
          width="15.2"
          height="3.2"
          rx="1.1"
          stroke={white}
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        {/* Vertical center ribbon */}
        <SvgPath
          d="M10 6.7V19.6"
          stroke={white}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        {/* Gift box body trimmed cleanly around the overlapping reward coin */}
        <SvgPath
          d="M3.8 9.9V18C3.8 18.88 4.52 19.6 5.4 19.6H11.2"
          stroke={white}
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <SvgPath
          d="M16.2 9.9V10.65"
          stroke={white}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        {/* Overlapping circular reward coin */}
        <Circle
          cx="17.1"
          cy="17"
          r="4.4"
          stroke={white}
          strokeWidth="1.8"
        />
        {/* Five-point star inside reward coin */}
        <SvgPath
          d="M17.1 14.6L17.72 16.2L19.43 16.29L18.1 17.37L18.54 19.03L17.1 18.1L15.66 19.03L16.1 17.37L14.77 16.29L16.48 16.2L17.1 14.6Z"
          stroke={white}
          strokeWidth="1.35"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Two small sparkles on upper-right */}
        <SvgPath
          d="M18.9 2.4Q18.9 4.1 20.6 4.1Q18.9 4.1 18.9 5.8Q18.9 4.1 17.2 4.1Q18.9 4.1 18.9 2.4Z"
          stroke={white}
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <SvgPath
          d="M21.1 7V9.2M20 8.1H22.2"
          stroke={white}
          strokeWidth="1.45"
          strokeLinecap="round"
        />
      </Svg>
    );
  }
  if (kind === 'view_rewards') {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Rect x="3" y="4" width="18" height="16" rx="3.2" stroke={color} strokeWidth="1.9" />
        <SvgPath d="M3 9.2H21" stroke={color} strokeWidth="1.8" />
        <SvgPath d="M8 4L10.2 9.2" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
        <SvgPath d="M13.8 4L16 9.2" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
        <SvgPath
          d="M10.4 12.1L15.1 14.7L10.4 17.3V12.1Z"
          stroke={color}
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
      </Svg>
    );
  }
  if (kind === 'gifts') {
    const white = '#FFFFFF';
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        {/* Small heart floating above the present */}
        <SvgPath
          d="M12 5.2C12 5.2 9.2 3.7 9.2 2.5C9.2 1.85 9.75 1.4 10.45 1.4C11.1 1.4 11.7 1.78 12 2.32C12.3 1.78 12.9 1.4 13.55 1.4C14.25 1.4 14.8 1.85 14.8 2.5C14.8 3.7 12 5.2 12 5.2Z"
          stroke={white}
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Present box lid */}
        <Rect
          x="6.9"
          y="7.7"
          width="10.2"
          height="2.3"
          rx="0.9"
          stroke={white}
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        {/* Present box body */}
        <SvgPath
          d="M7.9 10V13.8C7.9 14.4 8.4 14.9 9 14.9H15C15.6 14.9 16.1 14.4 16.1 13.8V10"
          stroke={white}
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Present center ribbon */}
        <SvgPath
          d="M12 7.7V14.9"
          stroke={white}
          strokeWidth="1.7"
          strokeLinecap="round"
        />
        {/* Left elegant hand cradling the present */}
        <SvgPath
          d="M2.3 15.3L4.3 12.9C4.9 12.1 5.9 12.5 5.9 13.4V15.6C5.9 16.4 6.5 17 7.3 17H10.1C10.9 17 11.3 18 10.6 18.6L7.4 20.9C6.3 21.7 4.8 21.7 3.6 20.9L2.3 19.9V15.3Z"
          stroke={white}
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Right elegant hand cradling the present */}
        <SvgPath
          d="M21.7 15.3L19.7 12.9C19.1 12.1 18.1 12.5 18.1 13.4V15.6C18.1 16.4 17.5 17 16.7 17H13.9C13.1 17 12.7 18 13.4 18.6L16.6 20.9C17.7 21.7 19.2 21.7 20.4 20.9L21.7 19.9V15.3Z"
          stroke={white}
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    );
  }
  if (kind === 'subscriptions') {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <SvgPath
          d="M3.5 8.5L7.5 12.2L12 5.5L16.5 12.2L20.5 8.5L18.5 19H5.5L3.5 8.5Z"
          stroke={color}
          strokeWidth="1.9"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </Svg>
    );
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="8.5" r="5.5" stroke={color} strokeWidth="1.9" />
      <Circle cx="12" cy="8.5" r="2.2" stroke={color} strokeWidth="1.6" />
      <SvgPath
        d="M8.5 13.5L7 21.5L12 19L17 21.5L15.5 13.5"
        stroke={color}
        strokeWidth="1.9"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </Svg>
  );
}

type MonetizationOptionProps = {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  customIcon?: MonetizationCardIconKind;
  title: string;
  description: string;
  rightValue?: string;
  locked?: boolean;
  active?: boolean;
  inactive?: boolean;
  onPress?: () => void;
};

const MONETIZATION_CRITERIA = {
  badges: {
    kind: 'followers' as const,
    icon: 'ribbon-outline' as const,
    customIcon: 'badges' as const,
    title: 'Badges',
    threshold: 10000,
    description: 'Earn money when your fans send you badges on live.',
  },
  subscriptions: {
    kind: 'followers' as const,
    icon: 'people-outline' as const,
    customIcon: 'subscriptions' as const,
    title: 'Subscriptions',
    threshold: 10000,
    description: 'Earn recurring income from fans who subscribe.',
  },
  gifts: {
    kind: 'followers' as const,
    icon: 'gift-outline' as const,
    customIcon: 'gifts' as const,
    title: 'Gifts',
    threshold: 500,
    description: 'Receive gifts from your fans.',
  },
};

type MonetizationCriteria = (typeof MONETIZATION_CRITERIA)[keyof typeof MONETIZATION_CRITERIA];

const VIEWFUND_DETAILS = {
  kind: 'views' as const,
  icon: 'film-outline' as const,
  customIcon: 'view_rewards' as const,
  title: 'Reel Play Rewards',
  description: 'Earn money based on the views your reels get.',
  descriptionHindi: 'अपने reels पर मिलने वाले views से कमाई करें।',
};

type MonetizationDetail = MonetizationCriteria | typeof VIEWFUND_DETAILS;

type MonetizationEarningRecord = {
  id: string;
  videoId: string;
  title: string;
  thumbnail?: string;
  views: number;
  amount: number;
  currency: string;
  earnedAt: number;
  status: string;
};

type MonetizationBonusRecord = {
  id: string;
  title: string;
  reason?: string;
  amount: number;
  currency: string;
  awardedAt: number;
  status: string;
};

function MonetizationOption({
  icon,
  customIcon,
  title,
  description,
  rightValue,
  locked = false,
  active = false,
  onPress,
}: MonetizationOptionProps) {
  return (
    <TouchableOpacity
      style={styles.monetizationOption}
      activeOpacity={0.7}
      onPress={onPress}
      disabled={!onPress}
    >
      <View style={styles.listIconBox}>
        {customIcon ? (
          <MonetizationCardIcon kind={customIcon} size={24} color="#ffffff" />
        ) : (
          <Ionicons name={icon} size={23} color="#ffffff" />
        )}
      </View>
      <View style={styles.monetizationOptionCopy}>
        <Text style={styles.monetizationOptionTitle}>{title}</Text>
        <Text style={styles.monetizationOptionDescription}>{description}</Text>
      </View>
      <View style={styles.monetizationOptionRight}>
        {rightValue ? (
          <Text style={styles.monetizationOptionRightValue}>{rightValue}</Text>
        ) : null}
        {locked && (
          <Ionicons name="lock-closed" size={17} color="#8e8e93" />
        )}
        <Ionicons name="chevron-forward" size={18} color="#8e8e93" />
      </View>
    </TouchableOpacity>
  );
}

function MonetizationCriteriaDetails({
  criteria,
  followerCount,
  viewfundEnabled,
  viewfundRate,
  currency,
  monetizationEnabled = true,
  monetizationStatusMessage = '',
}: {
  criteria: MonetizationDetail;
  followerCount: number;
  viewfundEnabled: boolean;
  viewfundRate: number | null;
  currency: string;
  monetizationEnabled?: boolean;
  monetizationStatusMessage?: string;
}) {
  const isViewfund = criteria.kind === 'views';
  const eligible = monetizationEnabled && (isViewfund ? viewfundEnabled : followerCount >= criteria.threshold);
  const requiredFollowers = !isViewfund
    ? criteria.threshold.toLocaleString('en-IN')
    : '';
  const currentFollowers = followerCount.toLocaleString('en-IN');

  return (
    <ScrollView
      style={styles.monetizationScroll}
      contentContainerStyle={styles.criteriaContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.criteriaHero}>
        <View style={styles.criteriaIcon}>
          {criteria.customIcon ? (
            <MonetizationCardIcon kind={criteria.customIcon} size={28} color="#f5f5f5" />
          ) : (
            <Ionicons name={criteria.icon} size={28} color="#f5f5f5" />
          )}
        </View>
        <Text style={styles.criteriaTitle}>{criteria.title}</Text>
        <Text style={styles.criteriaDescription}>{criteria.description}</Text>
        {isViewfund ? (
          <Text style={styles.criteriaDescriptionHindi}>{criteria.descriptionHindi}</Text>
        ) : null}
        <View style={[styles.criteriaStatus, eligible ? styles.criteriaStatusActive : styles.criteriaStatusInactive]}>
          {!eligible ? <Ionicons name="lock-closed" size={14} color="#c4c4c4" /> : null}
          <Text style={[styles.criteriaStatusText, eligible && styles.criteriaStatusActiveText]}>
            {eligible ? 'Active' : 'Inactive'}
          </Text>
        </View>
      </View>

      <View style={styles.criteriaCard}>
        <Text style={styles.criteriaCardTitle}>
          {isViewfund
            ? 'How Reel Play Rewards works / Reel Play Rewards कैसे काम करता है'
            : 'Eligibility criteria / पात्रता की शर्तें'}
        </Text>
        {isViewfund ? (
          <>
            <View style={styles.criteriaRow}>
              <Text style={styles.criteriaRowLabel}>Content type / Content का प्रकार</Text>
              <Text style={styles.criteriaRowValue}>Original content</Text>
            </View>
            <View style={styles.criteriaDivider} />
            <View style={styles.criteriaRow}>
              <Text style={styles.criteriaRowLabel}>Earning basis / कमाई का आधार</Text>
              <Text style={styles.criteriaRowValue}>Eligible views</Text>
            </View>
            <View style={styles.criteriaDivider} />
            <View style={styles.criteriaRow}>
              <Text style={styles.criteriaRowLabel}>Rate / दर</Text>
              <Text style={styles.criteriaRowValue}>
                {viewfundRate !== null
                  ? `${formatMonetizationAmount(viewfundRate, currency)} / 1,000 views`
                  : 'As applicable'}
              </Text>
            </View>
            <View style={styles.criteriaDivider} />
            <View style={styles.criteriaRow}>
              <Text style={styles.criteriaRowLabel}>Access / पहुंच</Text>
              <Text style={styles.criteriaRowValue}>Invite only</Text>
            </View>
            <View style={styles.criteriaDivider} />
            <View style={styles.criteriaRow}>
              <Text style={styles.criteriaRowLabel}>Content quality / Content की गुणवत्ता</Text>
              <Text style={styles.criteriaRowValue}>Quality videos</Text>
            </View>
            <View style={styles.criteriaDivider} />
            <View style={styles.criteriaRow}>
              <Text style={styles.criteriaRowLabel}>Posting / पोस्ट करने की नियमितता</Text>
              <Text style={styles.criteriaRowValue}>Regular videos</Text>
            </View>
          </>
        ) : (
          <>
            <View style={styles.criteriaRow}>
              <Text style={styles.criteriaRowLabel}>Required followers</Text>
              <Text style={styles.criteriaRowValue}>{requiredFollowers}</Text>
            </View>
            <View style={styles.criteriaDivider} />
            <View style={styles.criteriaRow}>
              <Text style={styles.criteriaRowLabel}>Your followers</Text>
              <Text style={styles.criteriaRowValue}>{currentFollowers}</Text>
            </View>
          </>
        )}
      </View>

      <View style={styles.criteriaInfoBox}>
        <Ionicons
          name={eligible && monetizationEnabled ? 'checkmark-circle-outline' : 'information-circle-outline'}
          size={21}
          color={eligible && monetizationEnabled ? '#86efac' : '#c4c4c4'}
        />
        <Text style={styles.criteriaInfoText}>
          {isViewfund
            ? eligible && monetizationEnabled
              ? 'English: Reel Play Rewards is active. Earnings are calculated from eligible views on your reels.\nहिंदी: Reel Play Rewards active है। कमाई आपके reels पर मिलने वाले eligible views के आधार पर होगी।'
              : 'English: Reel Play Rewards is currently inactive. It is invite only; quality content and regular reels may help you receive an invite.\nहिंदी: Reel Play Rewards अभी inactive है। Quality content और regular reels अपलोड करने पर आपको invite मिल सकता है।'
            : !eligible
              ? `${criteria.title} will unlock automatically when you reach ${requiredFollowers} followers.`
              : monetizationEnabled
                ? `${criteria.title} is active because you meet the follower requirement.`
                : `${criteria.title} is currently inactive for your account.`}
        </Text>
      </View>
    </ScrollView>
  );
}

const formatMonetizationAmount = (amount: number, currency: string) =>
  currency.toUpperCase() === 'INR'
    ? `₹${amount.toFixed(2)}`
    : `${currency} ${amount.toFixed(2)}`;

const PAYOUT_LOCK_DURATION_MS = 72 * 60 * 60 * 1000;
const payoutLockStorageKey = (uid: string) => `@masti_payout_lock_${uid}`;
const payoutResolutionStorageKey = (uid: string) => `@masti_payout_resolution_${uid}`;
const payoutDismissedKeysStorageKey = (uid: string) => `@masti_payout_dismissed_keys_${uid}`;
const payoutSetupStorageKey = (uid: string) => `@masti_payout_setup_${uid}`;
const payoutHistoryStorageKey = (uid: string) => `@masti_payout_history_${uid}`;
const bonusHistoryStorageKey = (uid: string) => `@masti_bonus_history_${uid}`;

type PayoutTransactionItem = {
  id: string;
  amount: number;
  currency: string;
  method: 'upi' | 'phonepe' | 'bank_transfer' | 'bank';
  destination: string;
  status: 'pending' | 'approved' | 'rejected';
  reason?: string;
  submittedAt: number;
  resolvedAt?: number;
};
const formatPayoutRemaining = (remainingMs: number) => {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;
};

const parsePayoutTimestamp = (value: unknown) => {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value < 1_000_000_000_000 ? value * 1000 : value;
  }
  if (typeof value === 'string' && value.trim()) {
    const numericValue = Number(value);
    if (Number.isFinite(numericValue)) {
      return numericValue < 1_000_000_000_000 ? numericValue * 1000 : numericValue;
    }
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
};

const getRemotePayoutLock = (data: Record<string, any>) => {
  const nestedData =
    data.data && typeof data.data === 'object' && !Array.isArray(data.data)
      ? data.data
      : {};
  const payoutCandidates = [
    data.pendingPayout,
    data.pendingPayoutRequest,
    data.latestPayout,
    data.lastPayout,
    data.payoutRequest,
    data.payout,
    ...(Array.isArray(data.payouts) ? data.payouts : []),
    ...(Array.isArray(data.payoutRequests) ? data.payoutRequests : []),
    nestedData.pendingPayout,
    nestedData.pendingPayoutRequest,
    nestedData.latestPayout,
    nestedData.lastPayout,
    nestedData.payoutRequest,
    nestedData.payout,
    ...(Array.isArray(nestedData.payouts) ? nestedData.payouts : []),
    ...(Array.isArray(nestedData.payoutRequests) ? nestedData.payoutRequests : []),
  ].filter((value) => value && typeof value === 'object' && !Array.isArray(value));

  let bestLock: { submittedAt: number; processAfter: number; amount: number } | null = null;
  for (const payout of payoutCandidates) {
    const status = String(
      payout.status ?? payout.state ?? payout.payoutStatus ?? payout.approvalStatus ?? '',
    ).trim().toLowerCase();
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
        'rejected',
        'cancelled',
        'canceled',
        'failed',
        'declined',
        'denied',
        'reversed',
      ].includes(status)
    ) {
      continue;
    }
    const submittedAtValue = parsePayoutTimestamp(
      payout.requestedAt ??
        payout.submittedAt ??
        payout.createdAt ??
        payout.requested_at ??
        data.payoutRequestedAt ??
        data.payoutSubmittedAt ??
        data.payout_requested_at,
    );
    const processAfterValue = parsePayoutTimestamp(
      payout.processAfter ??
        payout.holdUntil ??
        payout.process_at ??
        payout.processBy ??
        data.payoutProcessAfter ??
        data.payoutHoldUntil,
    );
    const submittedAt =
      submittedAtValue ||
      (processAfterValue
        ? Math.max(0, processAfterValue - PAYOUT_LOCK_DURATION_MS)
        : 0);
    if (!submittedAt) continue;
    const processAfter =
      processAfterValue || submittedAt + PAYOUT_LOCK_DURATION_MS;
    const amount = Number(
      payout.amount ??
        payout.requestedAmount ??
        data.payoutRequestedAmount ??
        0,
    );
    const candidateLock = {
      submittedAt,
      processAfter,
      amount: Number.isFinite(amount) && amount > 0 ? amount : 0,
    };
    if (!bestLock || candidateLock.processAfter > bestLock.processAfter) {
      bestLock = candidateLock;
    }
  }

  if (bestLock) return bestLock;

  const topRawStatus = String(
    data.payoutStatus ??
      nestedData.payoutStatus ??
      '',
  ).trim().toLowerCase();
  if (
    topRawStatus &&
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
      'rejected',
      'cancelled',
      'canceled',
      'failed',
      'declined',
      'denied',
      'reversed',
    ].includes(topRawStatus)
  ) {
    return null;
  }

  const topSubmittedAt = parsePayoutTimestamp(
    data.payoutRequestedAt ??
      data.payoutSubmittedAt ??
      data.payout_requested_at,
  );
  const topProcessAfter = parsePayoutTimestamp(
    data.payoutProcessAfter ?? data.payoutHoldUntil,
  );
  const fallbackSubmittedAt =
    topSubmittedAt ||
    (topProcessAfter ? Math.max(0, topProcessAfter - PAYOUT_LOCK_DURATION_MS) : 0);
  if (!fallbackSubmittedAt) return null;
  const fallbackProcessAfter =
    topProcessAfter || fallbackSubmittedAt + PAYOUT_LOCK_DURATION_MS;
  const fallbackAmount = Number(data.payoutRequestedAmount ?? 0);
  return {
    submittedAt: fallbackSubmittedAt,
    processAfter: fallbackProcessAfter,
    amount: Number.isFinite(fallbackAmount) && fallbackAmount > 0 ? fallbackAmount : 0,
  };
};

const extractPayoutHistoryRecords = (
  data: Record<string, any>,
  defaultCurrency = 'INR',
): PayoutTransactionItem[] => {
  if (!data || typeof data !== 'object') return [];
  const nestedData =
    data.data && typeof data.data === 'object' && !Array.isArray(data.data)
      ? data.data
      : {};
  const monObj =
    data.monetization && typeof data.monetization === 'object' && !Array.isArray(data.monetization)
      ? data.monetization
      : {};

  const rawItems = [
    ...(Array.isArray(data.payouts) ? data.payouts : []),
    ...(Array.isArray(data.payoutRequests) ? data.payoutRequests : []),
    ...(Array.isArray(data.withdrawals) ? data.withdrawals : []),
    ...(Array.isArray(data.withdrawalRequests) ? data.withdrawalRequests : []),
    ...(Array.isArray(data.payoutHistory) ? data.payoutHistory : []),
    ...(Array.isArray(nestedData.payouts) ? nestedData.payouts : []),
    ...(Array.isArray(nestedData.payoutRequests) ? nestedData.payoutRequests : []),
    ...(Array.isArray(nestedData.withdrawals) ? nestedData.withdrawals : []),
    ...(Array.isArray(nestedData.withdrawalRequests) ? nestedData.withdrawalRequests : []),
    ...(Array.isArray(nestedData.payoutHistory) ? nestedData.payoutHistory : []),
    ...(Array.isArray(monObj.payouts) ? monObj.payouts : []),
    ...(Array.isArray(monObj.payoutRequests) ? monObj.payoutRequests : []),
    data.pendingPayout,
    data.pendingPayoutRequest,
    data.latestPayout,
    data.lastPayout,
    data.payoutRequest,
    data.payout,
    nestedData.pendingPayout,
    nestedData.latestPayout,
    monObj.pendingPayout,
    monObj.latestPayout,
  ].filter((item) => item && typeof item === 'object' && !Array.isArray(item));

  const map = new Map<string, PayoutTransactionItem>();
  for (const item of rawItems) {
    const rawStatus = String(
      item.status ?? item.state ?? item.payoutStatus ?? item.approvalStatus ?? '',
    ).trim().toLowerCase();
    const status: 'pending' | 'approved' | 'rejected' =
      ['approved', 'paid', 'completed', 'complete', 'success', 'successful', 'settled', 'processed', 'disbursed', 'accepted'].includes(rawStatus)
        ? 'approved'
        : ['rejected', 'declined', 'failed', 'cancelled', 'canceled', 'denied', 'reversed'].includes(rawStatus)
          ? 'rejected'
          : 'pending';

    const submittedAt =
      parsePayoutTimestamp(
        item.requestedAt ?? item.submittedAt ?? item.createdAt ?? item.requested_at ?? item.date,
      ) || 0;
    const resolvedAt =
      parsePayoutTimestamp(
        item.approvedAt ?? item.paidAt ?? item.completedAt ?? item.rejectedAt ?? item.processedAt ?? item.updatedAt,
      ) || 0;
    const amount = Number(
      item.amount ?? item.requestedAmount ?? item.payoutAmount ?? 0,
    );
    if (!Number.isFinite(amount) || amount <= 0) continue;

    const rawMethod = String(item.method ?? item.payoutMethod ?? '').trim().toLowerCase();
    const upi = String(item.upiId ?? item.phonepeUpiId ?? item.upi ?? item.vpa ?? '').trim();
    const acc = String(item.accountNumber ?? item.bankAccountNumber ?? item.bankDetails?.accountNumber ?? '').trim();
    const bank = String(item.bankName ?? item.bankDetails?.bankName ?? '').trim();
    const method: 'upi' | 'phonepe' | 'bank_transfer' =
      rawMethod === 'phonepe'
        ? 'phonepe'
        : rawMethod === 'bank' || rawMethod === 'bank_transfer' || (!rawMethod && Boolean(acc))
          ? 'bank_transfer'
          : 'upi';

    const rawAccountInfoStr = String(item.accountInfo ?? '').trim();
    const shortInfoHead = rawAccountInfoStr
      .split(/\s*\|\s*(?:PAN Name|PAN|DOB|Phone|Email|Address):/i)[0]
      .trim();
    const cleanedUpiInfo = shortInfoHead.replace(/^UPI:\s*/i, '').split('|')[0].trim();
    const destination =
      method === 'upi' || method === 'phonepe'
        ? (upi || cleanedUpiInfo || (method === 'phonepe' ? 'PhonePe' : 'UPI ID'))
        : (bank
            ? `${bank}${acc ? ` (${maskAccountNumber(acc)})` : ''}`
            : (shortInfoHead || 'Bank Account'));

    const reason = String(
      item.rejectionReason ?? item.rejectReason ?? item.declineReason ?? item.failureReason ?? item.reason ?? item.adminNote ?? '',
    ).trim();

    const ts = submittedAt || resolvedAt || Date.now();
    const explicitId = String(item.id ?? item.payoutId ?? item._id ?? item.requestId ?? '').trim();
    const id = explicitId || `${ts}_${Math.round(amount * 100)}_${method}`;

    const existing = map.get(id);
    if (!existing || (existing.status === 'pending' && status !== 'pending')) {
      map.set(id, {
        id,
        amount,
        currency: String(item.currency ?? defaultCurrency ?? 'INR'),
        method,
        destination,
        status,
        reason: reason || undefined,
        submittedAt: ts,
        resolvedAt: resolvedAt || undefined,
      });
    }
  }

  return Array.from(map.values()).sort((a, b) => b.submittedAt - a.submittedAt);
};

const mergePayoutHistory = (
  remoteList: PayoutTransactionItem[],
  localList: PayoutTransactionItem[],
): PayoutTransactionItem[] => {
  const merged = new Map<string, PayoutTransactionItem>();
  const upsert = (item: PayoutTransactionItem) => {
    const fuzzyKey = `${Math.round(item.amount * 100)}_${item.method}_${Math.floor(item.submittedAt / 60000)}`;
    const existingById = merged.get(item.id);
    const existingFuzzy = Array.from(merged.values()).find(
      (x) => `${Math.round(x.amount * 100)}_${x.method}_${Math.floor(x.submittedAt / 60000)}` === fuzzyKey,
    );
    const prev = existingById || existingFuzzy;
    if (!prev) {
      merged.set(item.id, item);
    } else {
      const nextStatus = prev.status === 'pending' && item.status !== 'pending' ? item.status : prev.status !== 'pending' ? prev.status : item.status;
      merged.set(prev.id, {
        ...prev,
        ...item,
        id: prev.id,
        status: nextStatus,
        reason: item.reason || prev.reason,
        resolvedAt: item.resolvedAt || prev.resolvedAt,
      });
    }
  };
  remoteList.forEach(upsert);
  localList.forEach(upsert);
  return Array.from(merged.values()).sort((a, b) => b.submittedAt - a.submittedAt).slice(0, 60);
};

const formatPayoutTxDate = (ts: number) => {
  if (!ts || !Number.isFinite(ts)) return '—';
  try {
    return new Date(ts).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return new Date(ts).toISOString().slice(0, 16).replace('T', ' ');
  }
};

const getViewfundEnabled = (data: Record<string, any>) => {
  const viewfundFlag =
    data.viewfundEnabled ??
    data.viewFundEnabled ??
    data.viewfund?.enabled ??
    data.viewfund?.isEnabled ??
    data.viewFund?.enabled ??
    data.viewFund?.isEnabled;

  if (typeof viewfundFlag === 'boolean') return viewfundFlag;
  if (typeof viewfundFlag === 'string') {
    return ['true', '1', 'enabled', 'active'].includes(viewfundFlag.trim().toLowerCase());
  }
  if (typeof viewfundFlag === 'number') return viewfundFlag === 1;

  if (typeof data.isEnabled === 'boolean') return data.isEnabled;
  const status = String(
    data.monetizationStatus ?? data.status ?? data.appSyncStatus ?? '',
  ).trim().toLowerCase();
  return ['active', 'enabled', 'monetized_active', 'monetized-active'].includes(status);
};

const asEarningRecordArray = (value: unknown): any[] => {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value as Record<string, any>).map(([key, item]) => ({
    ...(item && typeof item === 'object' ? item : { amount: item }),
    id: item?.id ?? key,
  }));
};

const getViewRewardRecords = (data: Record<string, any>): MonetizationEarningRecord[] => {
  const nestedData =
    data.data && typeof data.data === 'object' && !Array.isArray(data.data)
      ? data.data
      : {};
  const earningSources = [
    data.viewRewards,
    data.viewRewardEarnings,
    data.viewRewardsEarnings,
    data.viewfundEarnings,
    data.viewFundEarnings,
    data.viewfund?.earnings,
    data.viewfund?.transactions,
    data.viewFund?.earnings,
    data.viewFund?.transactions,
    data.earningHistory,
    data.earningsHistory,
    data.videoEarnings,
    data.videoBreakdown,
    data.earningsByVideo,
    data.earnings,
    data.transactions,
    nestedData.viewRewards,
    nestedData.viewRewardEarnings,
    nestedData.viewfundEarnings,
    nestedData.viewFundEarnings,
    nestedData.earningHistory,
    nestedData.earningsHistory,
    nestedData.videoEarnings,
    nestedData.videoBreakdown,
    nestedData.earningsByVideo,
    nestedData.earnings,
    nestedData.transactions,
  ];

  const records = earningSources.flatMap((source) => {
    if (source && typeof source === 'object' && !Array.isArray(source)) {
      return asEarningRecordArray(
        source.records ??
          source.items ??
          source.history ??
          source.entries ??
          source.videos ??
          source.transactions ??
          source.earnings,
      );
    }
    return asEarningRecordArray(source);
  });

  const seen = new Set<string>();
  return records
    .filter((item) => {
      const kindStr = String(
        item?.type ?? item?.category ?? item?.source ?? item?.kind ?? item?.rewardType ?? '',
      ).trim().toLowerCase();
      const hasVideoRef = Boolean(
        item?.videoId ?? item?.contentId ?? item?.postId ?? item?.video?.id ?? item?.content?.id,
      );
      if (!hasVideoRef && /bonus|admin_credit|extra_reward/.test(kindStr)) {
        return false;
      }
      return true;
    })
    .map((item, index) => {
      const video = item?.video ?? item?.content ?? {};
      const videoId = String(
        item?.videoId ??
          item?.contentId ??
          item?.postId ??
          video?.id ??
          '',
      ).trim();
      const earnedAt = parsePayoutTimestamp(
        item?.earnedAt ??
          item?.createdAt ??
          item?.date ??
          item?.timestamp ??
          item?.updatedAt ??
          video?.createdAt,
      );
      const amount = Number(
        item?.amount ??
          item?.earnedAmount ??
          item?.earned ??
          item?.earning ??
          item?.reward ??
          item?.payout ??
          item?.revenue ??
          0,
      );
      const views = Number(
        item?.eligibleViews ??
          item?.views ??
          item?.viewCount ??
          item?.totalViews ??
          video?.views ??
          0,
      );
      const title = String(
        item?.videoTitle ??
          item?.contentTitle ??
          item?.videoName ??
          item?.title ??
          item?.name ??
          video?.title ??
          video?.name ??
          (videoId ? `Video ${videoId.slice(0, 10)}` : `Video ${index + 1}`),
      ).trim();
      const thumbnail = String(
        item?.thumbnailUrl ??
          item?.thumbnail ??
          item?.coverImage ??
          video?.thumbnailUrl ??
          video?.thumbnail ??
          video?.coverImage ??
          '',
      ).trim();
      const status = String(
        item?.status ?? item?.state ?? item?.payoutStatus ?? 'earned',
      ).trim().toLowerCase() || 'earned';
      const id = String(item?.id ?? `${videoId}:${earnedAt}:${amount}:${index}`);
      return {
        id,
        videoId,
        title,
        thumbnail: thumbnail || undefined,
        views: Number.isFinite(views) && views >= 0 ? views : 0,
        amount: Number.isFinite(amount) && amount >= 0 ? amount : 0,
        currency: String(item?.currency ?? data.currency ?? 'INR'),
        earnedAt,
        status,
      };
    })
    .filter((record) => {
      const key = record.id || `${record.videoId}:${record.earnedAt}:${record.amount}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => b.earnedAt - a.earnedAt);
};

const getBonusRecords = (data: Record<string, any>): MonetizationBonusRecord[] => {
  const nestedData =
    data.data && typeof data.data === 'object' && !Array.isArray(data.data)
      ? data.data
      : {};
  const monObj =
    data.monetization && typeof data.monetization === 'object' && !Array.isArray(data.monetization)
      ? data.monetization
      : {};

  const dedicatedSources = [
    data.bonusHistory,
    data.bonuses,
    data.bonusRecords,
    data.adminBonuses,
    data.bonusTransactions,
    data.extraBonuses,
    data.bonusLogs,
    data.bonusEntries,
    data.adminCredits,
    data.manualCredits,
    data.creditHistory,
    data.walletHistory,
    data.walletTransactions,
    data.bonus?.history,
    data.bonus?.records,
    data.bonus?.items,
    nestedData.bonusHistory,
    nestedData.bonuses,
    nestedData.bonusRecords,
    nestedData.adminBonuses,
    nestedData.bonusTransactions,
    nestedData.extraBonuses,
    nestedData.bonusLogs,
    nestedData.bonusEntries,
    nestedData.adminCredits,
    nestedData.manualCredits,
    nestedData.creditHistory,
    nestedData.walletHistory,
    nestedData.walletTransactions,
    nestedData.bonus?.history,
    nestedData.bonus?.records,
    nestedData.bonus?.items,
    monObj.bonusHistory,
    monObj.bonuses,
    monObj.bonusRecords,
    monObj.adminBonuses,
    monObj.bonusTransactions,
    monObj.extraBonuses,
    monObj.bonusLogs,
    monObj.bonusEntries,
    monObj.adminCredits,
    monObj.manualCredits,
    monObj.creditHistory,
  ];

  const txSources = [
    data.transactions,
    data.earningHistory,
    data.earningsHistory,
    nestedData.transactions,
    nestedData.earningHistory,
    nestedData.earningsHistory,
  ];

  const dedicatedItems = dedicatedSources.flatMap((source) => {
    if (source && typeof source === 'object' && !Array.isArray(source)) {
      return asEarningRecordArray(
        source.records ?? source.items ?? source.history ?? source.entries ?? source.transactions,
      );
    }
    return asEarningRecordArray(source);
  });

  const bonusTxItems = txSources
    .flatMap((source) => {
      if (source && typeof source === 'object' && !Array.isArray(source)) {
        return asEarningRecordArray(
          source.records ?? source.items ?? source.history ?? source.entries ?? source.transactions,
        );
      }
      return asEarningRecordArray(source);
    })
    .filter((item) => {
      const kindStr = String(
        item?.type ??
          item?.category ??
          item?.source ??
          item?.kind ??
          item?.rewardType ??
          item?.title ??
          item?.label ??
          item?.description ??
          item?.note ??
          item?.reason ??
          '',
      ).trim().toLowerCase();
      return /bonus|admin_credit|admin_bonus|extra_reward|manual_credit|reward_bonus|challenge/.test(kindStr);
    });

  const seen = new Set<string>();
  return [...dedicatedItems, ...bonusTxItems]
    .map((item, index) => {
      const amount = Number(
        item?.amount ??
          item?.bonusAmount ??
          item?.extraBonus ??
          item?.adminBonus ??
          item?.credit ??
          item?.value ??
          item?.reward ??
          0,
      );
      const awardedAt = parsePayoutTimestamp(
        item?.awardedAt ??
          item?.awarded_at ??
          item?.creditedAt ??
          item?.credited_at ??
          item?.earnedAt ??
          item?.earned_at ??
          item?.createdAt ??
          item?.created_at ??
          item?.date ??
          item?.timestamp ??
          item?.time ??
          item?.updatedAt ??
          item?.updated_at,
      );
      const title = String(
        item?.title ??
          item?.label ??
          item?.name ??
          item?.bonusTitle ??
          'Admin Extra Bonus',
      ).trim();
      const reason = String(
        item?.reason ??
          item?.note ??
          item?.description ??
          item?.message ??
          item?.adminNote ??
          'Credited by Masti Video Admin',
      ).trim();
      const status = String(
        item?.status ?? item?.state ?? 'credited',
      ).trim().toLowerCase() || 'credited';
      const id = String(item?.id ?? item?._id ?? item?.txId ?? `bonus:${awardedAt}:${amount}:${index}`);
      return {
        id,
        title: title || 'Admin Extra Bonus',
        reason,
        amount: Number.isFinite(amount) && amount > 0 ? amount : 0,
        currency: String(item?.currency ?? data.currency ?? 'INR'),
        awardedAt,
        status,
      };
    })
    .filter((record) => {
      if (record.amount <= 0) return false;
      const key = record.id || `${record.awardedAt}:${record.amount}:${record.title}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => b.awardedAt - a.awardedAt);
};

const mergeBonusHistory = (
  remoteList: MonetizationBonusRecord[],
  localList: MonetizationBonusRecord[],
): MonetizationBonusRecord[] => {
  const merged = new Map<string, MonetizationBonusRecord>();
  const upsert = (item: MonetizationBonusRecord) => {
    if (!item || !Number.isFinite(Number(item.amount)) || Number(item.amount) <= 0) return;
    const key = item.id || `${item.awardedAt}:${item.amount}:${item.title}`;
    const existing = merged.get(key);
    if (!existing) {
      merged.set(key, item);
    } else {
      merged.set(key, {
        ...existing,
        ...item,
        awardedAt: item.awardedAt || existing.awardedAt,
        reason: item.reason || existing.reason,
        title: item.title || existing.title,
      });
    }
  };
  localList.forEach(upsert);
  remoteList.forEach(upsert);
  return Array.from(merged.values())
    .sort((a, b) => (b.awardedAt || 0) - (a.awardedAt || 0))
    .slice(0, 100);
};

const formatBonusDateOnly = (timestamp: number) => {
  if (!timestamp) return 'Date unavailable';
  try {
    return new Date(timestamp).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return new Date(timestamp).toISOString().slice(0, 10);
  }
};

const formatBonusTimeOnly = (timestamp: number) => {
  if (!timestamp) return '';
  try {
    return new Date(timestamp).toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return '';
  }
};

const formatEarningDateTime = (timestamp: number) => {
  if (!timestamp) return 'Date/time not available';
  return new Date(timestamp).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

function ViewRewardsDetails({
  records,
  totalEarned,
  availableBalance,
  monetizedViews = 0,
  totalViewsCount = 0,
  rewardViewsTarget = 0,
  rewardAmount = 0,
  perViewEarning = 0,
  currency,
  enabled,
}: {
  records: MonetizationEarningRecord[];
  totalEarned: number;
  availableBalance: number;
  monetizedViews?: number;
  totalViewsCount?: number;
  rewardViewsTarget?: number;
  rewardAmount?: number;
  perViewEarning?: number;
  currency: string;
  enabled: boolean;
}) {
  const displayRecords = enabled ? records : [];
  const displayTotalEarned = enabled ? totalEarned : 0;
  const displayAvailable = enabled ? availableBalance : 0;
  const recordsViewsSum = displayRecords.reduce((sum, record) => sum + record.views, 0);
  const totalViews = enabled ? Math.max(recordsViewsSum, monetizedViews || 0, totalViewsCount || 0) : 0;
  const hasRewardRate = enabled && ((rewardAmount > 0 && rewardViewsTarget > 0) || perViewEarning > 0);
  const statusLabel = (status: string) => {
    if (['paid', 'completed', 'processed'].includes(status)) return 'Paid';
    if (['pending', 'processing', 'under_review'].includes(status)) return 'Pending';
    if (['rejected', 'failed', 'cancelled', 'canceled'].includes(status)) return 'Rejected';
    return 'Earned';
  };

  return (
    <ScrollView
      style={styles.monetizationScroll}
      contentContainerStyle={styles.viewRewardsContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.viewRewardsHero}>
        <View style={styles.viewRewardsIcon}>
          <MonetizationCardIcon kind="view_rewards" size={30} color="#ffffff" />
        </View>
        <Text style={styles.viewRewardsTitle}>Reel Play Rewards</Text>
        <Text style={styles.viewRewardsDescription}>
          Reel-wise earnings from eligible views
        </Text>
        <Text style={styles.viewRewardsDescriptionHindi}>
          हर eligible reel से कितनी कमाई हुई, यहाँ देखें।
        </Text>
        <View style={[styles.criteriaStatus, enabled ? styles.criteriaStatusActive : styles.criteriaStatusInactive]}>
          {!enabled ? <Ionicons name="lock-closed" size={14} color="#c4c4c4" /> : null}
          <Text style={[styles.criteriaStatusText, enabled && styles.criteriaStatusActiveText]}>
            {enabled ? 'Active' : 'Inactive'}
          </Text>
        </View>
        {hasRewardRate ? (
          <View style={styles.rewardRatePill}>
            <Ionicons name="trending-up" size={14} color="#86efac" />
            <Text style={styles.rewardRatePillText}>
              {rewardAmount > 0 && rewardViewsTarget > 0
                ? `${formatMonetizationAmount(rewardAmount, currency)} per ${rewardViewsTarget.toLocaleString('en-IN')} views`
                : `${currency.toUpperCase() === 'INR' ? '₹' : `${currency} `}${perViewEarning.toFixed(4)} per view`}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.viewRewardsSummaryCard}>
        <View style={styles.viewRewardsSummaryItem}>
          <Text style={styles.viewRewardsSummaryLabel}>Total earned</Text>
          <Text style={styles.viewRewardsSummaryAmount}>
            {formatMonetizationAmount(displayTotalEarned, currency)}
          </Text>
        </View>
        <View style={styles.viewRewardsSummaryDivider} />
        <View style={styles.viewRewardsSummaryItem}>
          <Text style={styles.viewRewardsSummaryLabel}>Available</Text>
          <Text style={styles.viewRewardsSummaryAmount}>
            {formatMonetizationAmount(displayAvailable, currency)}
          </Text>
        </View>
        <View style={styles.viewRewardsSummaryDivider} />
        <View style={styles.viewRewardsSummaryItem}>
          <Text style={styles.viewRewardsSummaryLabel}>Eligible views</Text>
          <Text style={styles.viewRewardsSummaryAmount}>{totalViews.toLocaleString('en-IN')}</Text>
        </View>
      </View>

      <View style={styles.viewRewardsSectionHeader}>
        <Text style={styles.viewRewardsSectionTitle}>Video earnings</Text>
        <Text style={styles.viewRewardsSectionCount}>{displayRecords.length} videos</Text>
      </View>

      {displayRecords.length > 0 ? (
        <View style={styles.viewRewardsRecordsCard}>
          {displayRecords.map((record, index) => (
            <View
              key={record.id}
              style={[
                styles.viewRewardsRecord,
                index < records.length - 1 && styles.viewRewardsRecordBorder,
              ]}
            >
              {record.thumbnail ? (
                <Image source={{ uri: record.thumbnail }} style={styles.viewRewardsThumbnail} />
              ) : (
                <View style={styles.viewRewardsThumbnailPlaceholder}>
                  <Ionicons name="videocam-outline" size={23} color="#bdbdbd" />
                </View>
              )}
              <View style={styles.viewRewardsRecordCopy}>
                <Text style={styles.viewRewardsRecordTitle} numberOfLines={2}>
                  {record.title}
                </Text>
                <Text style={styles.viewRewardsRecordMeta}>
                  {record.views.toLocaleString('en-IN')} eligible views
                </Text>
                <Text style={styles.viewRewardsRecordDate}>
                  {formatEarningDateTime(record.earnedAt)}
                </Text>
              </View>
              <View style={styles.viewRewardsRecordAmount}>
                <Text style={styles.viewRewardsRecordValue}>
                  {formatMonetizationAmount(record.amount, record.currency || currency)}
                </Text>
                <View style={styles.viewRewardsStatusPill}>
                  <Text style={styles.viewRewardsStatusText}>{statusLabel(record.status)}</Text>
                </View>
              </View>
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.viewRewardsEmpty}>
          <View style={styles.viewRewardsEmptyIcon}>
            <Ionicons name="videocam-outline" size={30} color="#a3a3a3" />
          </View>
          <Text style={styles.viewRewardsEmptyTitle}>No video earnings yet</Text>
          <Text style={styles.viewRewardsEmptyText}>
            जब आपके original videos पर eligible views मिलेंगे, उनकी कमाई और date/time यहाँ दिखाई देगी।
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

function BonusDetails({
  records,
  walletTransactions = [],
  challenges = [],
  verifyingChallengeId = null,
  onVerifyChallenge,
  bonusTotal,
  availableBalance,
  bonusNote,
  lastBonusAt,
  currency,
  enabled,
  monetizationActive,
}: {
  records: MonetizationBonusRecord[];
  walletTransactions?: MastiBaseWalletTransaction[];
  challenges?: MastiBaseCreatorChallenge[];
  verifyingChallengeId?: string | null;
  onVerifyChallenge?: (challengeId: string) => void;
  bonusTotal: number;
  availableBalance: number;
  bonusNote?: string;
  lastBonusAt?: number;
  currency: string;
  enabled: boolean;
  monetizationActive?: boolean;
}) {
  const [selectedChallengeId, setSelectedChallengeId] = useState<string | null>(null);
  const insets = useSafeAreaInsets();
  const isAccountMonetized = monetizationActive ?? enabled;

  const walletBonusRecords: MonetizationBonusRecord[] = walletTransactions
    .filter((tx) => Number(tx.amount) > 0)
    .map((tx) => ({
      id: tx.id,
      title:
        tx.type.includes('challenge') || /challenge/i.test(tx.title || tx.reason)
          ? tx.title || 'Creator Challenge Bonus'
          : tx.title || 'Wallet Credit',
      reason: tx.reason || (tx.challengeId ? 'Creator Challenge Bonus' : 'Credited to wallet'),
      amount: Number(tx.amount) || 0,
      currency: tx.currency || currency,
      awardedAt: tx.createdAt || 0,
      status: tx.status || 'credited',
    }));

  const baseRecords = enabled ? mergeBonusHistory(walletBonusRecords, records) : [];
  const recordsSum = baseRecords.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const displayBonusTotal = enabled ? Math.max(bonusTotal, recordsSum) : 0;
  const displayAvailable = enabled ? availableBalance : 0;

  const displayRecords: MonetizationBonusRecord[] = [...baseRecords];
  if (enabled && displayBonusTotal > recordsSum + 0.009) {
    displayRecords.unshift({
      id: 'admin-extra-bonus-live',
      title: baseRecords.length > 0 ? 'Additional Admin Bonus' : 'Admin Extra Bonus',
      reason: bonusNote || 'Extra bonus awarded from Masti Video Admin',
      amount: Number((displayBonusTotal - recordsSum).toFixed(2)),
      currency,
      awardedAt: lastBonusAt || 0,
      status: 'credited',
    });
  }

  const statusLabel = (status: string) => {
    if (['paid', 'completed', 'processed'].includes(status)) return 'Paid';
    if (['pending', 'processing', 'under_review'].includes(status)) return 'Pending';
    if (['rejected', 'failed', 'cancelled', 'canceled'].includes(status)) return 'Rejected';
    return 'Credited';
  };

  const formatChallengeTimestamp = (raw?: string) => {
    if (!raw) return '—';
    const ts = parsePayoutTimestamp(raw);
    if (!ts) return '—';
    return `${formatBonusDateOnly(ts)} • ${formatBonusTimeOnly(ts)}`;
  };

  const formatShortMonthDay = (raw?: string) => {
    if (!raw) return '';
    const ts = parsePayoutTimestamp(raw);
    if (!ts) return '';
    return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  const formatChallengeDateRange = (startAt?: string, expiresAt?: string) => {
    const startStr = formatShortMonthDay(startAt);
    const endStr = formatShortMonthDay(expiresAt);
    if (startStr && endStr) return `${startStr} - ${endStr}`;
    if (endStr) return `Ends ${endStr}`;
    if (startStr) return `Started ${startStr}`;
    return '';
  };

  const formatCompactChallengeMoney = (amount: number, curr: string) => {
    const code = (curr || 'INR').toUpperCase();
    const prefix = code === 'INR' ? '₹' : `${code} `;
    const clean =
      Math.round(amount * 100) % 100 === 0
        ? String(Math.round(amount))
        : amount.toFixed(2);
    return `${prefix}${clean}`;
  };

  const buildChallengeSummaryDescription = (c: MastiBaseCreatorChallenge) => {
    if (c.description && c.description.trim().length > 0) {
      return c.description.trim();
    }
    const videosTarget = Math.max(1, c.originalVideosTarget || 1);
    if (c.viewsPerVideoTarget > 0) {
      return `Create ${videosTarget} ${videosTarget === 1 ? 'reel' : 'reels'} and reach ${c.viewsPerVideoTarget.toLocaleString('en-IN')} qualified views on at least 1.`;
    }
    if (c.totalViewsTarget > 0) {
      return `Create ${videosTarget} ${videosTarget === 1 ? 'reel' : 'reels'} and reach ${c.totalViewsTarget.toLocaleString('en-IN')} total qualified views.`;
    }
    return `Create ${videosTarget} original ${videosTarget === 1 ? 'reel' : 'reels'} to unlock this bonus.`;
  };

  const activeChallengesCount = challenges.filter(
    (c) => !c.bonusCredited && c.status !== 'expired',
  ).length;
  const selectedChallenge = selectedChallengeId
    ? challenges.find((c) => c.id === selectedChallengeId) || null
    : null;

  return (
    <>
    <ScrollView
      style={styles.monetizationScroll}
      contentContainerStyle={styles.viewRewardsContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.viewRewardsHero}>
        <View style={styles.viewRewardsIcon}>
          <MonetizationCardIcon kind="bonus" size={30} color="#ffffff" />
        </View>
        <Text style={styles.viewRewardsTitle}>Bonus & Challenges</Text>
        <Text style={styles.viewRewardsDescription}>
          Creator challenges & extra bonus earnings from Masti Video
        </Text>
        <Text style={styles.viewRewardsDescriptionHindi}>
          Active Creator Challenges पूरा करें और Extra Bonus पाएं।
        </Text>
        <View style={[styles.criteriaStatus, isAccountMonetized ? styles.criteriaStatusActive : styles.criteriaStatusInactive]}>
          {!isAccountMonetized ? <Ionicons name="lock-closed" size={14} color="#c4c4c4" /> : null}
          <Text style={[styles.criteriaStatusText, isAccountMonetized && styles.criteriaStatusActiveText]}>
            {isAccountMonetized ? 'Active' : 'Inactive'}
          </Text>
        </View>
      </View>

      {!enabled ? (
        <>
          <View style={styles.criteriaCard}>
            <Text style={styles.criteriaCardTitle}>
              How Bonus & Challenges works / Bonus & Challenges कैसे काम करता है
            </Text>
            <View style={styles.criteriaRow}>
              <Text style={styles.criteriaRowLabel}>Eligibility / पात्रता</Text>
              <Text style={styles.criteriaRowValue}>Active monetization</Text>
            </View>
            <View style={styles.criteriaDivider} />
            <View style={styles.criteriaRow}>
              <Text style={styles.criteriaRowLabel}>Earning basis / कमाई का आधार</Text>
              <Text style={styles.criteriaRowValue}>Creator challenges & bonuses</Text>
            </View>
            <View style={styles.criteriaDivider} />
            <View style={styles.criteriaRow}>
              <Text style={styles.criteriaRowLabel}>Reward type / रिवॉर्ड का प्रकार</Text>
              <Text style={styles.criteriaRowValue}>Instant wallet bonus</Text>
            </View>
            <View style={styles.criteriaDivider} />
            <View style={styles.criteriaRow}>
              <Text style={styles.criteriaRowLabel}>Access / पहुंच</Text>
              <Text style={styles.criteriaRowValue}>Monetized creators</Text>
            </View>
          </View>

          <View style={styles.criteriaInfoBox}>
            <Ionicons name="information-circle-outline" size={21} color="#c4c4c4" />
            <Text style={styles.criteriaInfoText}>
              {
                'English: Bonus & Challenges is currently inactive. When monetization is active on your account, creator challenges and bonus history will appear here.\nहिंदी: Bonus & Challenges अभी inactive है। जब आपके account पर monetization on होगा, तब creator challenges और bonus की पूरी जानकारी यहाँ दिखेगी।'
              }
            </Text>
          </View>
        </>
      ) : (
        <>
      <View style={styles.viewRewardsSummaryCard}>
        <View style={styles.viewRewardsSummaryItem}>
          <Text style={styles.viewRewardsSummaryLabel}>Total bonus</Text>
          <Text style={styles.viewRewardsSummaryAmount}>
            {formatMonetizationAmount(displayBonusTotal, currency)}
          </Text>
        </View>
        <View style={styles.viewRewardsSummaryDivider} />
        <View style={styles.viewRewardsSummaryItem}>
          <Text style={styles.viewRewardsSummaryLabel}>Wallet balance</Text>
          <Text style={styles.viewRewardsSummaryAmount}>
            {formatMonetizationAmount(displayAvailable, currency)}
          </Text>
        </View>
        <View style={styles.viewRewardsSummaryDivider} />
        <View style={styles.viewRewardsSummaryItem}>
          <Text style={styles.viewRewardsSummaryLabel}>Challenges</Text>
          <Text style={styles.viewRewardsSummaryAmount}>{challenges.length}</Text>
        </View>
      </View>

      <View style={styles.viewRewardsSectionHeader}>
        <Text style={styles.viewRewardsSectionTitle}>Creator Challenges</Text>
        <Text style={styles.viewRewardsSectionCount}>
          {activeChallengesCount} active {activeChallengesCount === 1 ? 'challenge' : 'challenges'}
        </Text>
      </View>

      {challenges.length > 0 ? (
        <View style={styles.challengeListWrap}>
          {challenges.map((challenge) => {
            const cCurrency = challenge.currency || currency;
            const isExpired = !challenge.bonusCredited && challenge.status === 'expired';
            const isCompleted = challenge.bonusCredited;
            const dateRange = formatChallengeDateRange(challenge.startAt, challenge.expiresAt);
            const cardTitle = isCompleted
              ? `${formatCompactChallengeMoney(challenge.bonusAmount, cCurrency)} earned`
              : `Earn ${formatCompactChallengeMoney(challenge.bonusAmount, cCurrency)} bonus`;
            const statusText = isCompleted
              ? `Completed${dateRange ? ` • ${dateRange}` : ''}`
              : isExpired
                ? `Expired${dateRange ? ` • ${dateRange}` : ''}`
                : `${challenge.isEligible ? 'Target Completed' : 'Active'}${dateRange ? ` • ${dateRange}` : ''}`;

            return (
              <View key={challenge.id} style={styles.challengeCompactCard}>
                <View style={styles.challengeCompactRow}>
                  <View style={styles.challengeCompactIconWrap}>
                    {isCompleted ? (
                      <View style={styles.challengeCompletedCircle}>
                        <Ionicons name="checkmark" size={21} color="#ffffff" />
                      </View>
                    ) : (
                      <Svg width={38} height={38} viewBox="0 0 38 38">
                        <Circle cx="19" cy="19" r="18" fill="#d97706" />
                        <Circle cx="19" cy="19" r="16.2" fill="#facc15" />
                        <Circle cx="19" cy="19" r="13.2" stroke="#eab308" strokeWidth="1.5" fill="none" />
                        <SvgPath
                          d="M19 9.8 L21.47 15.6 L27.75 16.16 L22.99 20.3 L24.41 26.44 L19 23.2 L13.59 26.44 L15.01 20.3 L10.25 16.16 L16.53 15.6 Z"
                          fill="#fef08a"
                          stroke="#ca8a04"
                          strokeWidth="1.2"
                          strokeLinejoin="round"
                        />
                      </Svg>
                    )}
                  </View>

                  <View style={styles.challengeCompactCopy}>
                    <Text style={styles.challengeCompactTitle} numberOfLines={1}>
                      {cardTitle}
                    </Text>
                    <Text style={styles.challengeCompactDesc} numberOfLines={3}>
                      {buildChallengeSummaryDescription(challenge)}
                    </Text>
                    <View style={styles.challengeCompactMetaRow}>
                      <Ionicons
                        name={isCompleted ? 'checkmark-circle' : 'time-outline'}
                        size={14}
                        color="#8e8e93"
                      />
                      <Text style={styles.challengeCompactMetaText} numberOfLines={1}>
                        {statusText}
                      </Text>
                    </View>
                  </View>
                </View>

                <TouchableOpacity
                  style={styles.challengeCompactViewBtn}
                  activeOpacity={0.8}
                  onPress={() => setSelectedChallengeId(challenge.id)}
                >
                  <Text style={styles.challengeCompactViewBtnText}>View details</Text>
                </TouchableOpacity>
              </View>
            );
          })}
        </View>
      ) : (
        <View style={[styles.viewRewardsEmpty, { marginBottom: 20 }]}>
          <View style={styles.viewRewardsEmptyIcon}>
            <Ionicons name="trophy-outline" size={28} color="#a3a3a3" />
          </View>
          <Text style={styles.viewRewardsEmptyTitle}>No active challenges right now</Text>
          <Text style={styles.viewRewardsEmptyText}>
            जब Masti Video की तरफ से नया Creator Challenge start होगा, तो target और ₹ bonus यहाँ दिखेगा।
          </Text>
        </View>
      )}

      {displayRecords.length > 0 ? (
        <>
          <View style={styles.viewRewardsSectionHeader}>
            <View>
              <Text style={styles.viewRewardsSectionTitle}>Bonus & Wallet History</Text>
              <Text style={styles.bonusSectionSub}>Date, time & bonus amount list</Text>
            </View>
            <Text style={styles.viewRewardsSectionCount}>
              {displayRecords.length} {displayRecords.length === 1 ? 'credit' : 'credits'}
            </Text>
          </View>

          <View style={styles.viewRewardsRecordsCard}>
            {displayRecords.map((record, index) => {
              const dateStr = record.awardedAt ? formatBonusDateOnly(record.awardedAt) : 'Today';
              const timeStr = record.awardedAt ? formatBonusTimeOnly(record.awardedAt) : '';
              return (
                <View
                  key={record.id}
                  style={[
                    styles.viewRewardsRecord,
                    index < displayRecords.length - 1 && styles.viewRewardsRecordBorder,
                  ]}
                >
                  <View style={styles.bonusRecordIconBox}>
                    <MonetizationCardIcon kind="bonus" size={24} color="#86efac" />
                  </View>
                  <View style={styles.viewRewardsRecordCopy}>
                    <Text style={styles.viewRewardsRecordTitle} numberOfLines={2}>
                      {record.title}
                    </Text>
                    {record.reason ? (
                      <Text style={styles.viewRewardsRecordMeta} numberOfLines={2}>
                        {record.reason}
                      </Text>
                    ) : null}
                    <View style={styles.bonusDateRow}>
                      <Ionicons name="calendar-outline" size={12} color="#9ca3af" />
                      <Text style={styles.bonusDateText}>
                        {dateStr}
                        {timeStr ? ` • ${timeStr}` : ''}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.viewRewardsRecordAmount}>
                    <Text style={styles.viewRewardsRecordValue}>
                      +{formatMonetizationAmount(record.amount, record.currency || currency)}
                    </Text>
                    <View style={styles.viewRewardsStatusPill}>
                      <Text style={styles.viewRewardsStatusText}>{statusLabel(record.status)}</Text>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        </>
      ) : null}
        </>
      )}
    </ScrollView>

    <Modal
      visible={Boolean(selectedChallenge)}
      animationType="slide"
      transparent={false}
      presentationStyle="fullScreen"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => setSelectedChallengeId(null)}
    >
      {selectedChallenge ? (() => {
        const cCurrency = selectedChallenge.currency || currency;
        const videosTarget = Math.max(1, selectedChallenge.originalVideosTarget || 1);
        const videosRatio = Math.min(1, selectedChallenge.validOriginalVideosCount / videosTarget);
        const totalViewsTarget = selectedChallenge.totalViewsTarget || 0;
        const totalViewsRatio =
          totalViewsTarget > 0 ? Math.min(1, selectedChallenge.totalValidViews / totalViewsTarget) : 1;
        const isVerifying = verifyingChallengeId === selectedChallenge.id;
        const isExpired = !selectedChallenge.bonusCredited && selectedChallenge.status === 'expired';

        return (
          <View style={styles.monetizationScreen}>
            <View style={[styles.header, { paddingTop: Math.max(14, insets.top + 8) }]}>
              <View style={styles.settingsHeaderRow}>
                <Pressable
                  style={styles.settingsCleanBackBtn}
                  onPress={() => setSelectedChallengeId(null)}
                  hitSlop={10}
                  accessibilityLabel="Close challenge details"
                >
                  <Ionicons name="arrow-back" size={24} color="#ffffff" />
                </Pressable>
                <Text style={[styles.settingsCleanHeaderTitle, { flex: 1 }]} numberOfLines={1}>
                  {selectedChallenge.challengeName || 'Challenge Details'}
                </Text>
              </View>
            </View>
            <ScrollView
              style={styles.monetizationScroll}
              contentContainerStyle={styles.viewRewardsContent}
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.challengeCard}>
                <View style={styles.challengeCardHeader}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.challengeTitle}>
                      {selectedChallenge.bonusCredited
                        ? `${formatCompactChallengeMoney(selectedChallenge.bonusAmount, cCurrency)} earned`
                        : `Earn ${formatCompactChallengeMoney(selectedChallenge.bonusAmount, cCurrency)} bonus`}
                    </Text>
                    <Text style={styles.challengeDescription}>
                      {buildChallengeSummaryDescription(selectedChallenge)}
                    </Text>
                  </View>
                  <View style={styles.challengeRewardBadge}>
                    <Text style={styles.challengeRewardText}>
                      +{formatMonetizationAmount(selectedChallenge.bonusAmount, cCurrency)}
                    </Text>
                  </View>
                </View>

                <View style={styles.challengeMetaGrid}>
                  {selectedChallenge.startAt ? (
                    <Text style={styles.challengeMetaText}>
                      Start: {formatChallengeTimestamp(selectedChallenge.startAt)}
                    </Text>
                  ) : null}
                  {selectedChallenge.expiresAt ? (
                    <Text style={styles.challengeMetaText}>
                      Expires: {formatChallengeTimestamp(selectedChallenge.expiresAt)}
                    </Text>
                  ) : null}
                </View>

                <View style={styles.challengeProgressBlock}>
                  <View style={styles.challengeProgressRow}>
                    <Text style={styles.challengeProgressLabel}>Valid Original Videos</Text>
                    <Text style={styles.challengeProgressValue}>
                      {selectedChallenge.validOriginalVideosCount} / {videosTarget}
                    </Text>
                  </View>
                  <View style={styles.challengeProgressTrack}>
                    <View style={[styles.challengeProgressFill, { width: `${Math.round(videosRatio * 100)}%` }]} />
                  </View>

                  {selectedChallenge.viewsPerVideoTarget > 0 ? (
                    <View style={[styles.challengeProgressRow, { marginTop: 10 }]}>
                      <Text style={styles.challengeProgressLabel}>
                        Videos with {selectedChallenge.viewsPerVideoTarget.toLocaleString('en-IN')}+ views
                      </Text>
                      <Text style={styles.challengeProgressValue}>
                        {selectedChallenge.qualifyingVideosCount} / {videosTarget}
                      </Text>
                    </View>
                  ) : null}

                  {totalViewsTarget > 0 ? (
                    <>
                      <View style={[styles.challengeProgressRow, { marginTop: 10 }]}>
                        <Text style={styles.challengeProgressLabel}>Total Valid Views</Text>
                        <Text style={styles.challengeProgressValue}>
                          {selectedChallenge.totalValidViews.toLocaleString('en-IN')} / {totalViewsTarget.toLocaleString('en-IN')}
                        </Text>
                      </View>
                      <View style={styles.challengeProgressTrack}>
                        <View style={[styles.challengeProgressFill, { width: `${Math.round(totalViewsRatio * 100)}%` }]} />
                      </View>
                    </>
                  ) : null}
                </View>

                <View style={styles.challengeFooterRow}>
                  <View
                    style={[
                      styles.challengeStatusPill,
                      selectedChallenge.bonusCredited
                        ? styles.challengeStatusCredited
                        : selectedChallenge.isEligible
                          ? styles.challengeStatusEligible
                          : isExpired
                            ? styles.challengeStatusExpired
                            : styles.challengeStatusActive,
                    ]}
                  >
                    <Text style={styles.challengeStatusPillText}>
                      {selectedChallenge.bonusCredited
                        ? 'Bonus Credited'
                        : selectedChallenge.isEligible
                          ? 'Target Completed'
                          : isExpired
                            ? 'Expired'
                            : 'Active'}
                    </Text>
                  </View>

                  {selectedChallenge.bonusCredited ? (
                    <Text style={styles.challengeClaimedNote}>
                      {selectedChallenge.claimedAt
                        ? `Credited ${formatChallengeTimestamp(selectedChallenge.claimedAt)}`
                        : 'Added to wallet'}
                    </Text>
                  ) : (
                    <TouchableOpacity
                      style={[
                        styles.challengeVerifyButton,
                        selectedChallenge.isEligible && styles.challengeVerifyButtonEligible,
                        (isVerifying || isExpired) && { opacity: 0.6 },
                      ]}
                      disabled={isVerifying || isExpired}
                      onPress={() => onVerifyChallenge?.(selectedChallenge.id)}
                      activeOpacity={0.85}
                    >
                      <Text style={styles.challengeVerifyButtonText}>
                        {isVerifying
                          ? 'Checking…'
                          : selectedChallenge.isEligible
                            ? 'Claim Bonus'
                            : 'Verify Progress'}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            </ScrollView>
          </View>
        );
      })() : null}
    </Modal>
    </>
  );
}

const getFollowerCountForUser = async (email: string) => {
  const uid = appAuth.currentUser?.uid;
  if (!uid && !email) return 0;

  try {
    const profile = await getMastiBaseProfile(email || uid || '');
    const remoteCount = Number(profile.followersCount);
    return Number.isFinite(remoteCount) && remoteCount >= 0 ? remoteCount : 0;
  } catch {
    return 0;
  }
};

export default function SettingsScreen() {
  const { showSuccessToast } = useSuccessToast();
  const router = useRouter();

  const handleHardwareBackRef = useRef<() => boolean>(() => false);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      return handleHardwareBackRef.current();
    });
    return () => sub.remove();
  }, []);
  const insets = useSafeAreaInsets();
  const { language: selectedLang, setLanguage: setSelectedLang } = useAppLanguage();
  const modalTopInset = Math.max(
    16,
    insets.top > 0
      ? insets.top + 8
      : Platform.OS === 'android'
        ? (StatusBar.currentHeight ?? 24) + 8
        : 16,
  );
  const monetizationHeaderTopInset = Math.max(insets.top, 8);
  const [dataUsage, setDataUsage] = useState(1); // 0 = Wi-Fi Only, 1 = Mobile Data & Wi-Fi
  const [dataSaverEnabled, setDataSaverEnabled] = useState<boolean>(() => getAppDataSaverSync());
  const [videoQualityMode, setVideoQualityModeState] = useState<VideoQualityMode>(() => getVideoQualityModeSync());
  const [videoQualityModal, setVideoQualityModal] = useState(false);
  const [networkPolicy, setNetworkPolicy] = useState(() => evaluateNetworkQualityPolicy());
  const [cacheSizeBytes, setCacheSizeBytes] = useState<number | null>(null);
  const [cacheSizeLoaded, setCacheSizeLoaded] = useState(false);
  const [isClearingCache, setIsClearingCache] = useState(false);
  const [privacyModal, setPrivacyModal] = useState(false);
  const [currentAccountId, setCurrentAccountId] = useState<string | null>(
    appAuth.currentUser?.uid ?? null,
  );
  const [blockedAccountsModal, setBlockedAccountsModal] = useState(false);
  const [blockedAccounts, setBlockedAccounts] = useState<BlockedAccount[]>([]);
  const [blockedAccountsLoading, setBlockedAccountsLoading] = useState(false);
  const [blockedAccountsError, setBlockedAccountsError] = useState('');
  const [languageModal, setLanguageModal] = useState(false);
  const [languageSearchQuery, setLanguageSearchQuery] = useState('');
  const [aboutModal, setAboutModal] = useState(false);
  const [legalDocType, setLegalDocType] = useState<'privacy' | 'terms' | 'licenses' | null>(null);
  const [faqModal, setFaqModal] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [accountModal, setAccountModal] = useState(false);
  const [helpModal, setHelpModal] = useState(false);
  const [supportChatVisible, setSupportChatVisible] = useState(false);
  const [supportIdentity, setSupportIdentity] = useState<SupportIdentity | null>(null);
  const [supportChatMessages, setSupportChatMessages] = useState<SupportChatMessage[]>([]);
  const [supportChatDraft, setSupportChatDraft] = useState('');
  const [supportChatLoading, setSupportChatLoading] = useState(false);
  const [supportChatSending, setSupportChatSending] = useState(false);
  const [supportChatError, setSupportChatError] = useState('');
  const [bugReportVisible, setBugReportVisible] = useState(false);
  const [bugReportDraft, setBugReportDraft] = useState('');
  const [bugReportPhoto, setBugReportPhoto] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [bugReportPhotoUrl, setBugReportPhotoUrl] = useState('');
  const [bugReportSending, setBugReportSending] = useState(false);
  const [bugReportError, setBugReportError] = useState('');
  const [bugReportTicketDelivered, setBugReportTicketDelivered] = useState(false);
  const [bugReportHistorySynced, setBugReportHistorySynced] = useState(false);
  const [communityModal, setCommunityModal] = useState(false);
  const [monetizeModal, setMonetizeModal] = useState(false);
  const [payoutScreen, setPayoutScreen] = useState(false);
  const [payoutScreenMode, setPayoutScreenMode] = useState<'details' | 'withdraw'>('details');
  const [payoutSetupScreen, setPayoutSetupScreen] = useState(false);
  const [payoutSetupStep, setPayoutSetupStep] = useState<1 | 2 | 3>(1);
  const [payoutSetup, setPayoutSetup] = useState<PayoutSetupData>(EMPTY_PAYOUT_SETUP);
  const [payoutHistory, setPayoutHistory] = useState<PayoutTransactionItem[]>([]);
  const [monetization, setMonetization] = useState({
    loaded: false,
    isEnabled: false,
    monetizationStatus: 'disabled',
    statusMessage: '',
    isAdMobOnly: false,
    minPayoutAmount: 500,
    available: 0,
    total: 0,
    pending: 0,
    bonusAmount: 0,
    bonusNote: '',
    lastBonusAt: 0,
    currency: 'INR',
    totalViews: 0,
    monetizedViews: 0,
    rewardViewsTarget: 0,
    rewardAmount: 0,
    perViewEarning: 0,
    viewfundEnabled: false,
    viewfundRate: null as number | null,
    globalMonetizationEnabled: true,
    virtualGiftingEnabled: true,
    subscriptionsEnabled: true,
    badgesEnabled: true,
  });
  const [monetizationLoading, setMonetizationLoading] = useState(false);
  const [monetizationError, setMonetizationError] = useState('');
  const monetizationLoadedRef = useRef(monetization.loaded);
  monetizationLoadedRef.current = monetization.loaded;
  const monetizationSkeletonSeqRef = useRef(0);
  const monetizationSkeletonTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wasMonetizationOfflineRef = useRef(false);
  const [followerCount, setFollowerCount] = useState(0);
  const [criteriaTool, setCriteriaTool] = useState<MonetizationDetail | null>(null);
  const [viewRewardsScreen, setViewRewardsScreen] = useState(false);
  const [bonusScreen, setBonusScreen] = useState(false);
  const [subScreenLoading, setSubScreenLoading] = useState(false);
  const subScreenOpenSeqRef = useRef(0);

  const openMonetizationSubScreen = (openScreen: () => void) => {
    const seq = ++subScreenOpenSeqRef.current;
    setSubScreenLoading(true);
    openScreen();
    const minSpinner = new Promise<void>((resolve) => setTimeout(resolve, 340));
    const reachCheck = checkMastiBaseReachable()
      .then((reachable) => {
        if (!reachable && subScreenOpenSeqRef.current === seq) {
          setIsNetworkOffline(true);
        }
      })
      .catch(() => {});
    const refreshPromise = Promise.race([
      loadMonetization(false),
      new Promise<void>((resolve) => setTimeout(resolve, 1500)),
    ]);
    void Promise.all([refreshPromise, minSpinner, reachCheck]).finally(() => {
      if (subScreenOpenSeqRef.current === seq) {
        setSubScreenLoading(false);
      }
    });
  };

  const closeMonetizationSubScreen = (closeFn: () => void) => {
    subScreenOpenSeqRef.current += 1;
    setSubScreenLoading(false);
    closeFn();
  };
  const [earningRecords, setEarningRecords] = useState<MonetizationEarningRecord[]>([]);
  const [bonusRecords, setBonusRecords] = useState<MonetizationBonusRecord[]>([]);
  const [creatorChallenges, setCreatorChallenges] = useState<MastiBaseCreatorChallenge[]>([]);
  const [walletTransactions, setWalletTransactions] = useState<MastiBaseWalletTransaction[]>([]);
  const [verifyingChallengeId, setVerifyingChallengeId] = useState<string | null>(null);
  const [payoutAmount, setPayoutAmount] = useState('');
  const [payoutMethod, setPayoutMethod] = useState<'upi' | 'phonepe' | 'bank_transfer' | 'bank'>('upi');
  const [upiId, setUpiId] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountHolderName, setAccountHolderName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [payoutSubmitting, setPayoutSubmitting] = useState(false);
  const [payoutSubmitted, setPayoutSubmitted] = useState(false);
  const [payoutSubmittedAt, setPayoutSubmittedAt] = useState<number | null>(null);
  const [payoutProcessAfter, setPayoutProcessAfter] = useState<number | null>(null);
  const [payoutSubmittedAmount, setPayoutSubmittedAmount] = useState(0);
  const [payoutRemainingMs, setPayoutRemainingMs] = useState(0);
  const [payoutResolution, setPayoutResolution] = useState<{
    status: 'approved' | 'rejected';
    amount: number;
    reason: string;
    payoutKey: string;
    resolvedAt: number;
    submittedAt: number;
  } | null>(null);
  const [accountVerified, setAccountVerified] = useState(false);
  const [verificationEnabled, setVerificationEnabled] = useState(true);

  useEffect(() => {
    if (Platform.OS !== 'android') return;

    NavigationBar.setStyle('dark');
  }, [
    aboutModal,
    accountModal,
    blockedAccountsModal,
    communityModal,
    criteriaTool,
    helpModal,
    languageModal,
    monetizeModal,
    privacyModal,
    videoQualityModal,
    viewRewardsScreen,
    bonusScreen,
  ]);

  // Privacy toggles
  const [privateAccount, setPrivateAccount] = useState(false);
  const [allowComments, setAllowComments] = useState(true);
  const [showActivity, setShowActivity] = useState(true);

  const languages = LANGUAGE_OPTIONS;
  const currentLanguageOption =
    languages.find((opt) => opt.value === selectedLang) ?? languages[0];
  const filteredLanguages = useMemo(() => {
    const q = languageSearchQuery.trim().toLowerCase();
    if (!q) return languages;
    return languages.filter((opt) => {
      const matchLabel = opt.label.toLowerCase().includes(q);
      const matchNative = opt.nativeLabel.toLowerCase().includes(q);
      const matchCode = opt.code.toLowerCase().includes(q);
      const matchHint = (opt.hint || '').toLowerCase().includes(q);
      return matchLabel || matchNative || matchCode || matchHint;
    });
  }, [languages, languageSearchQuery]);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [settingsInitialLoading, setSettingsInitialLoading] = useState(true);
  const [isNetworkOffline, setIsNetworkOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' && navigator.onLine === false,
  );
  const isNetworkOfflineRef = useRef(isNetworkOffline);
  isNetworkOfflineRef.current = isNetworkOffline;
  const settingsProbeInFlightRef = useRef(false);
  const initialReachPromiseRef = useRef<Promise<boolean> | null>(null);

  useEffect(() => {
    let active = true;
    const probeConnectivity = async (): Promise<boolean> => {
      if (settingsProbeInFlightRef.current) {
        return !isNetworkOfflineRef.current;
      }
      settingsProbeInFlightRef.current = true;
      try {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          if (active) setIsNetworkOffline(true);
          return false;
        }
        const reachable = await checkMastiBaseReachable();
        if (active) {
          setIsNetworkOffline(!reachable);
        }
        return reachable;
      } catch {
        if (active && typeof navigator !== 'undefined' && navigator.onLine === false) {
          setIsNetworkOffline(true);
          return false;
        }
        return !isNetworkOfflineRef.current;
      } finally {
        settingsProbeInFlightRef.current = false;
      }
    };

    const handleOffline = () => {
      if (active) setIsNetworkOffline(true);
    };
    const handleOnline = () => {
      if (active) setIsNetworkOffline(false);
      void probeConnectivity();
    };
    const handleConnectionChange = () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        handleOffline();
      } else {
        void probeConnectivity();
      }
    };
    const handleForeground = () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        handleOffline();
      } else {
        void probeConnectivity();
      }
    };

    initialReachPromiseRef.current = probeConnectivity();

    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);
      window.addEventListener('focus', handleForeground);
    }
    const navConn =
      typeof navigator !== 'undefined'
        ? ((navigator as any).connection ||
            (navigator as any).mozConnection ||
            (navigator as any).webkitConnection)
        : null;
    if (navConn && typeof navConn.addEventListener === 'function') {
      navConn.addEventListener('change', handleConnectionChange);
    }
    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        handleForeground();
      }
    });
    const retryInterval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (isNetworkOfflineRef.current && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
        void probeConnectivity();
      }
    }, 1500);

    return () => {
      active = false;
      clearInterval(retryInterval);
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
        window.removeEventListener('focus', handleForeground);
      }
      if (navConn && typeof navConn.removeEventListener === 'function') {
        navConn.removeEventListener('change', handleConnectionChange);
      }
      appStateSub.remove();
    };
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      const size = await getAppCacheSizeBytesAsync();
      if (!active) return;
      setCacheSizeBytes(size);
      setCacheSizeLoaded(true);
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(
    () =>
      onAuthStateChanged(appAuth, (user) => {
        setCurrentAccountId(user?.uid ?? null);
        if (!user?.email) {
          setAccountVerified(false);
        }
      }),
    [],
  );

  const getOwnMastiBaseIdentity = () => {
    const uid = String(appAuth.currentUser?.uid || '').trim();
    const email = String(appAuth.currentUser?.email || '').trim().toLowerCase();
    let mastiBaseUserId = '';
    let storedEmail = '';
    let storedHandle = '';
    try {
      if (uid && typeof localStorage !== 'undefined') {
        const coreRaw = localStorage.getItem(`@masti_profile_core_${uid}`);
        if (coreRaw) {
          const core = JSON.parse(coreRaw);
          if (core?.mastiBaseUserId) mastiBaseUserId = String(core.mastiBaseUserId).trim();
          if (core?.email) storedEmail = String(core.email).trim().toLowerCase();
          if (core?.userId || core?.username) storedHandle = String(core.userId || core.username).trim();
        }
        if (!mastiBaseUserId) {
          const profRaw = localStorage.getItem(`@masti_profile_${uid}`);
          if (profRaw) {
            const prof = JSON.parse(profRaw);
            if (prof?.mastiBaseUserId) mastiBaseUserId = String(prof.mastiBaseUserId).trim();
            if (!storedEmail && prof?.email) storedEmail = String(prof.email).trim().toLowerCase();
            if (!storedHandle && (prof?.userId || prof?.username)) {
              storedHandle = String(prof.userId || prof.username).trim();
            }
          }
        }
      }
      if (!mastiBaseUserId && typeof localStorage !== 'undefined') {
        const curRaw = localStorage.getItem('@masti_current_user');
        if (curRaw) {
          const cur = JSON.parse(curRaw);
          if (!uid || cur?.uid === uid) {
            if (cur?.mastiBaseUserId) mastiBaseUserId = String(cur.mastiBaseUserId).trim();
            if (!storedEmail && cur?.email) storedEmail = String(cur.email).trim().toLowerCase();
          }
        }
      }
    } catch {}
    const effectiveEmail = email || storedEmail;
    const isMasterAdmin = isMasterCreatorAdminIdentity(uid, effectiveEmail, mastiBaseUserId, storedHandle);
    const effectiveMbId = isMasterAdmin ? MASTER_CREATOR_ADMIN_MASTIBASE_ID : mastiBaseUserId;
    const effectiveHandle = isMasterAdmin ? MASTER_CREATOR_ADMIN_HANDLE : storedHandle;
    const candidates = Array.from(
      new Set(
        [effectiveMbId, effectiveEmail, uid, ...(isMasterAdmin ? MASTER_CREATOR_ADMIN_LEGACY_ALIASES : [])].filter(
          (v) => Boolean(v) && !String(v).endsWith('@mastiapp.io'),
        ),
      ),
    );
    return { uid, email: isMasterAdmin ? MASTER_CREATOR_ADMIN_EMAIL : effectiveEmail, mastiBaseUserId: effectiveMbId, handle: effectiveHandle, candidates };
  };

  const readLocalAccountProfile = (uidValue?: string | null) => {
    const resolvedUid = String(uidValue || appAuth.currentUser?.uid || '').trim();
    let name = String(appAuth.currentUser?.displayName || '').trim();
    let username = '';
    let email = String(appAuth.currentUser?.email || '').trim().toLowerCase();
    let mastiBaseUserId = '';
    try {
      if (typeof localStorage !== 'undefined') {
        const keys = [
          ...(resolvedUid ? [`@masti_profile_core_${resolvedUid}`, `@masti_profile_${resolvedUid}`] : []),
          '@masti_current_user',
        ];
        for (const key of keys) {
          const raw = localStorage.getItem(key);
          if (!raw) continue;
          const parsed = JSON.parse(raw);
          if (!parsed || typeof parsed !== 'object') continue;
          if (key === '@masti_current_user' && resolvedUid && parsed.uid && parsed.uid !== resolvedUid) continue;
          if (!name && (parsed.name || parsed.displayName)) {
            name = String(parsed.name || parsed.displayName).trim();
          }
          if (!username && (parsed.userId || parsed.username)) {
            username = String(parsed.userId || parsed.username).trim().replace(/^@+/, '');
          }
          if (!email && parsed.email) {
            email = String(parsed.email).trim().toLowerCase();
          }
          if (!mastiBaseUserId && (parsed.mastiBaseUserId || parsed.mastiBaseId)) {
            mastiBaseUserId = String(parsed.mastiBaseUserId || parsed.mastiBaseId).trim();
          }
        }
      }
    } catch {}
    return { name, username, email, mastiBaseUserId };
  };

  useEffect(() => {
    let disposed = false;
    const loadVerificationStatus = async () => {
      try {
        const adsCfg = await getMastiBaseAdsConfig();
        if (!disposed) {
          setVerificationEnabled(adsCfg.isVerificationEnabled !== false);
        }
      } catch {}
      const ownId = getOwnMastiBaseIdentity();
      if (!ownId.uid && !ownId.email && !ownId.mastiBaseUserId) return;
      if (isMasterCreatorAdminIdentity(ownId.uid, ownId.email, ownId.mastiBaseUserId, ownId.handle)) {
        if (!disposed) setAccountVerified(true);
        return;
      }
      try {
        const profile: any = await resolveOwnMastiBaseProfile({
          mastiBaseUserId: ownId.mastiBaseUserId || undefined,
          email: ownId.email || undefined,
          firebaseUid: ownId.uid || undefined,
          userId: ownId.handle || undefined,
        });
        if (!disposed && profile && !profile.lookupFailed) {
          setAccountVerified(parseMastiBaseVerifiedFlag(profile.isVerified));
        }
      } catch {}
    };
    void loadVerificationStatus();
    const appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void loadVerificationStatus();
    });
    const onWindowFocus = () => { void loadVerificationStatus(); };
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', onWindowFocus);
    }
    return () => {
      disposed = true;
      appStateSub.remove();
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', onWindowFocus);
      }
    };
  }, [accountModal, currentAccountId]);

  useEffect(() => {
    let active = true;
    const uid = appAuth.currentUser?.uid;
    const minWait = new Promise<void>((resolve) => setTimeout(resolve, 340));
    const reachWait = (initialReachPromiseRef.current || checkMastiBaseReachable()).catch(() => false);
    const loadSettings = uid
      ? AsyncStorage.getItem(`@masti_settings_${uid}`)
          .then((raw) => {
            if (!active) return;
            let saved: any = null;
            try {
              saved = raw ? JSON.parse(raw) : null;
            } catch {
              saved = null;
            }
            if (!saved || typeof saved !== 'object') return;
            if (typeof saved.dataUsage === 'number') setDataUsage(saved.dataUsage);
            if (typeof saved.dataSaverEnabled === 'boolean') {
              setDataSaverEnabled(saved.dataSaverEnabled);
              setAppDataSaverEnabled(saved.dataSaverEnabled);
            }
            if (saved.videoQualityMode === 'high' || saved.videoQualityMode === 'low' || saved.videoQualityMode === 'auto') {
              setVideoQualityModeState(saved.videoQualityMode);
              setVideoQualityMode(saved.videoQualityMode);
            }
            if (typeof saved.privateAccount === 'boolean') setPrivateAccount(saved.privateAccount);
            if (typeof saved.allowComments === 'boolean') setAllowComments(saved.allowComments);
            if (typeof saved.showActivity === 'boolean') setShowActivity(saved.showActivity);
          })
          .catch(() => {})
      : Promise.resolve();

    void Promise.all([loadSettings, minWait, reachWait]).finally(() => {
      if (!active) return;
      setSettingsLoaded(true);
      setSettingsInitialLoading(false);
    });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const syncPolicy = () => {
      setNetworkPolicy(evaluateNetworkQualityPolicy());
      setVideoQualityModeState(getVideoQualityModeSync());
      setDataSaverEnabled(getAppDataSaverSync());
    };
    syncPolicy();
    return subscribeNetworkQualityChange(syncPolicy);
  }, []);

  useEffect(() => {
    if (!supportChatVisible || !supportIdentity) return;
    let disposed = false;
    let firstLoad = true;

    const refreshSupportMessages = async () => {
      try {
        const messages = await getSupportConversation(supportIdentity);
        if (!disposed) {
          setSupportChatMessages(current => {
            const localOnly = current.filter(message => message.id.startsWith('local_'));
            const unseenLocal = localOnly.filter(localMessage =>
              !messages.some(remoteMessage =>
                remoteMessage.isMine === localMessage.isMine &&
                remoteMessage.senderId === localMessage.senderId &&
                remoteMessage.text === localMessage.text &&
                Math.abs(
                  (Date.parse(remoteMessage.createdAt) || 0) -
                  (Date.parse(localMessage.createdAt) || 0),
                ) < 60000,
              ),
            );
            return [...messages, ...unseenLocal].sort(
              (a, b) =>
                (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0),
            );
          });
          setSupportChatError('');
        }
      } catch (error: any) {
        if (!disposed) {
          setSupportChatError(
            error?.message || 'Could not load support messages.',
          );
        }
      } finally {
        if (!disposed && firstLoad) {
          setSupportChatLoading(false);
          firstLoad = false;
        }
      }
    };

    void refreshSupportMessages();
    const interval = setInterval(() => void refreshSupportMessages(), 5000);
    return () => {
      disposed = true;
      clearInterval(interval);
    };
  }, [supportChatVisible, supportIdentity]);

  useEffect(() => {
    const uid = appAuth.currentUser?.uid;
    if (!uid || !settingsLoaded) return;

    AsyncStorage.setItem(`@masti_settings_${uid}`, JSON.stringify({
      dataUsage,
      dataSaverEnabled,
      videoQualityMode,
      privateAccount,
      allowComments,
      showActivity,
    })).catch(() => {});
  }, [dataUsage, dataSaverEnabled, videoQualityMode, privateAccount, allowComments, showActivity, settingsLoaded]);

  const loadBlockedAccounts = async () => {
    const uid = appAuth.currentUser?.uid;
    if (!uid) {
      setBlockedAccounts([]);
      setBlockedAccountsError('Block list dekhne ke liye pehle login karein.');
      return;
    }

    setBlockedAccountsLoading(true);
    setBlockedAccountsError('');
    try {
      const raw = await AsyncStorage.getItem(`@masti_blocked_users_${uid}`);
      const parsed = raw ? JSON.parse(raw) : {};
      const entries = parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? Object.entries(parsed)
        : [];
      const accounts = entries.reduce<BlockedAccount[]>((result, [key, rawData]) => {
        const data = (rawData || {}) as Record<string, any>;
        const blockedId = String(data.blockedId || key || '').trim();
        if (!blockedId) return result;
        result.push({
          id: `${uid}__${blockedId}`,
          blockedId,
          blockedName: typeof data.blockedName === 'string' ? data.blockedName : '',
          blockedHandle: typeof data.blockedHandle === 'string' ? data.blockedHandle : '',
          blockedUsername: typeof data.blockedUsername === 'string' ? data.blockedUsername : '',
          blockedAvatar: typeof data.blockedAvatar === 'string' ? data.blockedAvatar : '',
        });
        return result;
      }, []);
      setBlockedAccounts(accounts);
    } catch (error: any) {
      setBlockedAccountsError(
        error?.message || 'Blocked accounts load nahi ho sake. Dobara try karein.',
      );
    } finally {
      setBlockedAccountsLoading(false);
    }
  };

  const confirmUnblockAccount = (account: BlockedAccount) => {
    const title = account.blockedName || displayBlockedHandle(account) || 'this account';
    Alert.alert(
      'Unblock account?',
      `${title} ko unblock karne ke baad aap unki profile aur videos dobara dekh sakenge.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Unblock',
          onPress: async () => {
            const uid = appAuth.currentUser?.uid;
            if (!uid) return;
            try {
              void blockMastiBaseCreator(account.blockedId, false).catch(() => {});
              const raw = await AsyncStorage.getItem(`@masti_blocked_users_${uid}`);
              const parsed = raw ? JSON.parse(raw) : {};
              if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                delete parsed[account.blockedId];
                await AsyncStorage.setItem(`@masti_blocked_users_${uid}`, JSON.stringify(parsed));
              }
              setBlockedAccounts((previous) =>
                previous.filter((item) => item.blockedId !== account.blockedId),
              );
            } catch {
              Alert.alert('Error', 'Account unblock nahi ho saka. Dobara try karein.');
            }
          },
        },
      ],
    );
  };

  const loadMonetization = async (showLoadingState = true) => {
    const ownId = getOwnMastiBaseIdentity();
    const candidates = ownId.candidates;
    if (candidates.length === 0) {
      if (showLoadingState) {
        setMonetizationError('Please sign in first to view monetization details.');
      }
      return;
    }

    const offlineNow =
      isNetworkOfflineRef.current ||
      (typeof navigator !== 'undefined' && navigator.onLine === false);
    if (offlineNow) {
      setIsNetworkOffline(true);
      setMonetizationError('');
      if (showLoadingState) {
        setMonetizationLoading(true);
      }
      return;
    }

    // Initial open gets the dark skeleton loading state. Pull-to-refresh or background
    // refreshes keep the existing content visible without showing a loader.
    const loadStartedAt = Date.now();
    if (showLoadingState) {
      setMonetizationLoading(true);
    }
    setMonetizationError('');
    try {
      const [response, adsCfg, currentFollowerCount, challengesList, walletTxList] = await Promise.all([
        getMastiBaseMonetization(candidates) as Promise<any>,
        getMastiBaseAdsConfig().catch(() => null),
        getFollowerCountForUser(ownId.email || candidates[0] || ''),
        getMastiBaseCreatorChallenges(candidates).catch(() => [] as MastiBaseCreatorChallenge[]),
        getMastiBaseWalletTransactions(candidates).catch(() => [] as MastiBaseWalletTransaction[]),
      ]);
      setFollowerCount(currentFollowerCount);
      setCreatorChallenges(challengesList);
      const data = response?.data ?? response ?? {};
      const parsedUserEnabledEarly =
        parseMastiBaseMonetizationFlag(response) ??
        parseMastiBaseMonetizationFlag(data) ??
        false;
      const globalMonEnabledEarly = adsCfg?.isMonetizationEnabled !== false;
      const effectiveEnabledEarly = parsedUserEnabledEarly && globalMonEnabledEarly;
      setEarningRecords(effectiveEnabledEarly ? getViewRewardRecords(data) : []);
      const responseWalletTx: MastiBaseWalletTransaction[] = Array.isArray(response?.walletTransactions)
        ? response.walletTransactions.map((t: any, idx: number) => ({
            id: String(t.id ?? t._id ?? `rtx_${idx}`),
            type: String(t.type ?? t.category ?? 'credit').trim().toLowerCase(),
            title: String(t.title ?? t.label ?? t.category ?? 'Wallet Credit').trim(),
            reason: String(t.reason ?? t.description ?? t.note ?? t.title ?? '').trim(),
            amount: Number(t.amount ?? t.bonusAmount ?? 0) || 0,
            currency: String(t.currency ?? response?.currency ?? 'INR'),
            status: String(t.status ?? 'credited').trim().toLowerCase(),
            createdAt: parsePayoutTimestamp(t.createdAt ?? t.creditedAt ?? t.date) || Date.now(),
            challengeId: t.challengeId ? String(t.challengeId) : undefined,
          }))
        : [];
      const mergedWalletTx = walletTxList.length > 0 ? walletTxList : responseWalletTx;
      setWalletTransactions(mergedWalletTx);

      const challengeRecipient = ownId.email || ownId.mastiBaseUserId || ownId.uid || candidates[0];
      if (challengeRecipient && challengesList.length > 0) {
        for (const ch of challengesList) {
          const phase = ch.bonusCredited
            ? 'credited'
            : ch.isEligible
              ? 'eligible'
              : ch.status === 'active'
                ? 'active'
                : null;
          if (phase) {
            void deliverChallengeNotice({
              recipientId: challengeRecipient,
              recipientAliases: candidates,
              challengeId: ch.id,
              challengeName: ch.challengeName,
              bonusAmount: ch.bonusAmount,
              currency: ch.currency || String(response?.currency ?? 'INR'),
              phase,
            });
          }
        }
      }
      const remotePayout = extractMastiBasePayoutStatus(data);
      const localPendingLock = readStoredPayoutLockSync();
      const responseCurrency = String(response?.currency ?? data.currency ?? 'INR');
      const remoteHistory = extractPayoutHistoryRecords(data, responseCurrency);
      const mergedHistory = mergePayoutHistory(remoteHistory, readStoredPayoutHistorySync());
      if (remotePayout && mergedHistory.length > 0 && (remotePayout.status === 'approved' || remotePayout.status === 'rejected')) {
        const latestIdx = mergedHistory.findIndex((tx) => tx.status === 'pending');
        if (
          latestIdx >= 0 &&
          !isPayoutKeyDismissedSync(remotePayout.payoutKey) &&
          Math.max(remotePayout.resolvedAt, remotePayout.submittedAt) >= mergedHistory[latestIdx].submittedAt - 5000
        ) {
          mergedHistory[latestIdx] = {
            ...mergedHistory[latestIdx],
            status: remotePayout.status,
            reason: remotePayout.reason || mergedHistory[latestIdx].reason,
            resolvedAt: remotePayout.resolvedAt || Date.now(),
          };
        }
      }
      setPayoutHistory((prev) => {
        const combined = mergePayoutHistory(mergedHistory, prev);
        void persistPayoutHistory(combined);
        return combined;
      });

      if (remotePayout && (remotePayout.status === 'approved' || remotePayout.status === 'rejected')) {
        const remoteAlreadyDismissed = isPayoutKeyDismissedSync(remotePayout.payoutKey);
        const latestRemoteTime = Math.max(remotePayout.resolvedAt, remotePayout.submittedAt);
        const hasActiveLocalPending = Boolean(
          localPendingLock && localPendingLock.processAfter > Date.now(),
        );
        const remoteResolvesActiveLock = Boolean(
          hasActiveLocalPending &&
            !remoteAlreadyDismissed &&
            (remotePayout.resolvedAt > (localPendingLock?.submittedAt || 0) + 10000 ||
              remotePayout.submittedAt >= (localPendingLock?.submittedAt || 0) - 5000) &&
            latestRemoteTime > (localPendingLock?.submittedAt || 0),
        );
        const shouldKeepLocalPending = Boolean(
          hasActiveLocalPending && (remoteAlreadyDismissed || !remoteResolvesActiveLock),
        );
        if (!shouldKeepLocalPending) {
          void clearStoredPayoutLock();
          if (!remoteAlreadyDismissed) {
            const nextResolution = {
              status: remotePayout.status,
              amount: remotePayout.amount || localPendingLock?.amount || payoutSubmittedAmount || 0,
              reason: remotePayout.reason,
              payoutKey: remotePayout.payoutKey,
              resolvedAt: remotePayout.resolvedAt || Date.now(),
              submittedAt: remotePayout.submittedAt || localPendingLock?.submittedAt || 0,
            };
            setPayoutResolution(nextResolution);
            void persistPayoutResolution(nextResolution);
          }
          const targetRecipient = ownId.email || ownId.mastiBaseUserId || ownId.uid || candidates[0];
          if (targetRecipient && !remoteAlreadyDismissed) {
            void deliverPayoutStatusNotice({
              recipientId: targetRecipient,
              recipientAliases: candidates,
              status: remotePayout.status,
              amount: remotePayout.amount || localPendingLock?.amount || payoutSubmittedAmount || 0,
              currency: responseCurrency,
              reason: remotePayout.reason,
              payoutKey: remotePayout.payoutKey,
            });
          }
        } else if (localPendingLock) {
          applyPayoutLock(localPendingLock);
        }
      } else {
        const remotePayoutLock = getRemotePayoutLock(data);
        if (remotePayoutLock && remotePayoutLock.processAfter > Date.now()) {
          if (
            payoutResolution &&
            remotePayoutLock.submittedAt > Math.max(payoutResolution.resolvedAt, payoutResolution.submittedAt) + 5000
          ) {
            void clearStoredPayoutResolution();
          }
          applyPayoutLock(remotePayoutLock);
          void persistPayoutLock(remotePayoutLock);
        } else if (localPendingLock && localPendingLock.processAfter > Date.now()) {
          applyPayoutLock(localPendingLock);
        }
      }
      const savedUpiId = String(
        data.bankDetails?.phonepeUpiId ?? data.bankDetails?.upiId ?? data.phonepeUpiId ?? data.upiId ?? '',
      ).trim();
      if (savedUpiId) {
        setUpiId(savedUpiId);
      }
      const savedBankDetails = data.bankDetails ?? data.bankAccount ?? {};
      const savedAccountHolder = String(
        savedBankDetails.accountHolderName ??
          savedBankDetails.accountName ??
          savedBankDetails.holderName ??
          data.accountHolderName ??
          '',
      ).trim();
      const savedBankName = String(
        savedBankDetails.bankName ??
          savedBankDetails.bank ??
          data.bankName ??
          '',
      ).trim();
      const savedAccountNumber = String(
        savedBankDetails.accountNumber ??
          savedBankDetails.bankAccountNumber ??
          data.accountNumber ??
          '',
      ).trim();
      const savedIfscCode = String(
        savedBankDetails.ifscCode ??
          savedBankDetails.ifsc ??
          data.ifscCode ??
          '',
      ).trim().toUpperCase();
      const fallbackProfileName = readLocalAccountProfile(ownId.uid).name;
      if (savedAccountHolder) {
        setAccountHolderName(savedAccountHolder);
      } else if (fallbackProfileName) {
        setAccountHolderName((prev) => (prev.trim() ? prev : fallbackProfileName));
      }
      if (savedBankName) setBankName(savedBankName);
      if (savedAccountNumber) setAccountNumber(savedAccountNumber);
      if (savedIfscCode) setIfscCode(savedIfscCode);
      const rawServerMethod = String(data.payoutMethod ?? savedBankDetails.method ?? '').trim().toLowerCase();
      if (rawServerMethod === 'bank' || rawServerMethod === 'bank_transfer') {
        setPayoutMethod('bank_transfer');
      } else if (rawServerMethod === 'phonepe') {
        setPayoutMethod('phonepe');
      } else if (rawServerMethod === 'upi') {
        setPayoutMethod('upi');
      }

      const parsedUserEnabled =
        parseMastiBaseMonetizationFlag(response) ??
        parseMastiBaseMonetizationFlag(data) ??
        false;
      const globalMonEnabled = adsCfg?.isMonetizationEnabled !== false;
      const effectiveEnabled = parsedUserEnabled && globalMonEnabled;
      const statusLabel = String(
        response?.monetizationStatus ??
          data?.monetizationStatus ??
          data?.appSyncStatus ??
          (effectiveEnabled ? 'active' : 'disabled'),
      ).trim();
      const rawStatusMessage = String(
        response?.statusMessage ?? data?.statusMessage ?? '',
      )
        .replace(/MastiBase\s*/gi, 'Masti Video ')
        .trim();
      const sanitizedStatusMessage =
        /monetization is disabled|payouts are blocked|by admin/i.test(rawStatusMessage)
          ? ''
          : rawStatusMessage;
      const fallbackStatusMessage = !globalMonEnabled
        ? 'Monetization is currently paused.'
        : effectiveEnabled
          ? 'Monetization is active on Masti Video. Views earnings and payouts are enabled.'
          : 'Monetization is currently inactive for your account.';

      const rawViewfundRate =
        data.rpm ??
        data.ratePerThousandViews ??
        data.viewfund?.rpm ??
        data.viewFund?.rpm ??
        adsCfg?.earningRatePer1000Views;
      const parsedViewfundRate = Number(rawViewfundRate);
      const minPayout = Math.max(
        500,
        Number(
          response?.minPayoutAmount ??
            data?.minPayoutAmount ??
            adsCfg?.minWithdrawalAmount ??
            500,
        ) || 500,
      );

      const parsedBonusRecords = effectiveEnabled
        ? getBonusRecords({ ...(response && typeof response === 'object' ? response : {}), ...data })
        : [];
      const bonusRecordsSum = parsedBonusRecords.reduce(
        (sum, record) => sum + (Number(record.amount) || 0),
        0,
      );
      const parsedAvailable = effectiveEnabled
        ? Number(
            response?.walletBalance ??
              response?.availableBalance ??
              data.walletBalance ??
              data.availableBalance ??
              data.available ??
              data.balance ??
              data.earnings ??
              0,
          ) || 0
        : 0;
      const scalarBonusFallback =
        (data.bonus && typeof data.bonus === 'object'
          ? Number(data.bonus.amount ?? data.bonus.total ?? data.bonus.balance ?? data.bonus.value ?? 0)
          : Number(data.bonus || 0)) || 0;
      const extraBonusAmount = effectiveEnabled
        ? Math.max(
            Number(
              response?.extraBonus ||
                data.extraBonus ||
                data.adminBonus ||
                data.bonusAmount ||
                data.bonusBalance ||
                data.bonusEarnings ||
                data.manualBonus ||
                scalarBonusFallback ||
                0,
            ) || 0,
            bonusRecordsSum,
          )
        : 0;
      const bonusNoteText = String(
        response?.bonusNote ??
          data.bonusNote ??
          data.bonusReason ??
          data.bonusMessage ??
          (data.bonus && typeof data.bonus === 'object' ? data.bonus.note ?? data.bonus.reason : '') ??
          '',
      ).trim();
      const lastBonusTimestamp = parsePayoutTimestamp(
        response?.lastBonusAt ??
          data.lastBonusAt ??
          data.bonusAwardedAt ??
          data.bonusUpdatedAt ??
          (data.bonus && typeof data.bonus === 'object'
            ? data.bonus.updatedAt ?? data.bonus.awardedAt ?? data.bonus.createdAt
            : undefined) ??
          parsedBonusRecords[0]?.awardedAt ??
          (extraBonusAmount > 0 ? (data.updatedAt ?? response?.updatedAt) : undefined),
      );

      if (!effectiveEnabled) {
        setBonusRecords([]);
      } else {
        const storedBonusList = readStoredBonusHistorySync();
        let reconciled = mergeBonusHistory(parsedBonusRecords, storedBonusList);

        if (extraBonusAmount <= 0 && parsedBonusRecords.length === 0) {
          reconciled = [];
        } else if (extraBonusAmount > 0) {
          const currentSum = reconciled.reduce((s, r) => s + (Number(r.amount) || 0), 0);
          if (extraBonusAmount > currentSum + 0.009) {
            const delta = Number((extraBonusAmount - currentSum).toFixed(2));
            const creditTs = lastBonusTimestamp || Date.now();
            const deltaRecord: MonetizationBonusRecord = {
              id: `bonus-credit-${creditTs}-${Math.round(delta * 100)}`,
              title: bonusNoteText || 'Admin Extra Bonus',
              reason: bonusNoteText
                ? 'Credited by Masti Video Admin'
                : 'Extra bonus awarded by Masti Video Admin',
              amount: delta,
              currency: responseCurrency,
              awardedAt: creditTs,
              status: 'credited',
            };
            reconciled = mergeBonusHistory([deltaRecord], reconciled);
          } else if (currentSum > extraBonusAmount + 0.009 && parsedBonusRecords.length === 0) {
            const creditTs = lastBonusTimestamp || reconciled[0]?.awardedAt || Date.now();
            reconciled = [
              {
                id: `bonus-credit-${creditTs}-${Math.round(extraBonusAmount * 100)}`,
                title: bonusNoteText || 'Admin Extra Bonus',
                reason: bonusNoteText
                  ? 'Credited by Masti Video Admin'
                  : 'Extra bonus awarded by Masti Video Admin',
                amount: Number(extraBonusAmount.toFixed(2)),
                currency: responseCurrency,
                awardedAt: creditTs,
                status: 'credited',
              },
            ];
          }
        }

        setBonusRecords(reconciled);
        void persistBonusHistory(reconciled);
      }

      // Server is the single source of truth for walletBalance and totalEarnings.
      const serverTotalEarnings = effectiveEnabled
        ? Number(
            response?.totalEarnings ??
              data.totalEarnings ??
              data.totalEarned ??
              data.total ??
              data.lifetimeEarnings ??
              0,
          ) || 0
        : 0;
      const parsedTotal = effectiveEnabled ? (serverTotalEarnings || parsedAvailable) : 0;

      setMonetization({
        loaded: true,
        isEnabled: parsedUserEnabled,
        monetizationStatus: statusLabel,
        statusMessage: sanitizedStatusMessage || fallbackStatusMessage,
        isAdMobOnly: Boolean(response?.isAdMobOnly ?? data?.isAdMobOnly),
        minPayoutAmount: minPayout,
        available: parsedAvailable,
        total: parsedTotal,
        pending: effectiveEnabled
          ? Number(
              response?.pendingBalance ||
                data.pendingBalance ||
                data.pending ||
                0,
            ) || 0
          : 0,
        bonusAmount: extraBonusAmount,
        bonusNote: bonusNoteText,
        lastBonusAt: lastBonusTimestamp,
        currency: String(response?.currency ?? data.currency ?? 'INR'),
        totalViews: effectiveEnabled
          ? Number(response?.totalViews ?? data.totalViews ?? 0) || 0
          : 0,
        monetizedViews: effectiveEnabled
          ? Number(
              response?.monetizedViews ??
                data.monetizedViews ??
                data.eligibleViews ??
                0,
            ) || 0
          : 0,
        rewardViewsTarget: effectiveEnabled ? Number(response?.rewardViewsTarget ?? data.rewardViewsTarget ?? 0) || 0 : 0,
        rewardAmount: effectiveEnabled ? Number(response?.rewardAmount ?? data.rewardAmount ?? 0) || 0 : 0,
        perViewEarning: effectiveEnabled ? Number(response?.perViewEarning ?? data.perViewEarning ?? 0) || 0 : 0,
        viewfundEnabled:
          effectiveEnabled &&
          getViewfundEnabled({ ...response, ...data, isEnabled: effectiveEnabled }),
        viewfundRate:
          Number.isFinite(parsedViewfundRate) && parsedViewfundRate >= 0
            ? parsedViewfundRate
            : null,
        globalMonetizationEnabled: globalMonEnabled,
        virtualGiftingEnabled: adsCfg?.isVirtualGiftingEnabled !== false,
        subscriptionsEnabled: adsCfg?.isSubscriptionsEnabled !== false,
        badgesEnabled: adsCfg?.isBadgesEnabled !== false,
      });
    } catch (error: any) {
      const stillOffline =
        isNetworkOfflineRef.current ||
        (typeof navigator !== 'undefined' && navigator.onLine === false);
      if (stillOffline) {
        setIsNetworkOffline(true);
        setMonetizationError('');
      } else if (showLoadingState) {
        setMonetizationError(
          error?.message || 'Could not load monetization details.',
        );
      }
    } finally {
      const stillOffline =
        isNetworkOfflineRef.current ||
        (typeof navigator !== 'undefined' && navigator.onLine === false);
      if (showLoadingState && !stillOffline) {
        const elapsed = Date.now() - loadStartedAt;
        if (elapsed < 340) {
          await new Promise<void>((resolve) => setTimeout(resolve, 340 - elapsed));
        }
        setMonetizationLoading(false);
      }
    }
  };

  const openMonetizationModal = () => {
    const seq = ++monetizationSkeletonSeqRef.current;
    if (monetizationSkeletonTimerRef.current) {
      clearTimeout(monetizationSkeletonTimerRef.current);
      monetizationSkeletonTimerRef.current = null;
    }
    setMonetizeModal(true);
    setMonetizationError('');
    setMonetizationLoading(true);

    const ownId = getOwnMastiBaseIdentity();
    if (ownId.candidates.length === 0) {
      monetizationSkeletonTimerRef.current = setTimeout(() => {
        monetizationSkeletonTimerRef.current = null;
        if (monetizationSkeletonSeqRef.current !== seq) return;
        setMonetizationLoading(false);
        setMonetizationError('Please sign in first to view monetization details.');
      }, 340);
      return;
    }

    const offlineNow =
      isNetworkOfflineRef.current ||
      (typeof navigator !== 'undefined' && navigator.onLine === false);
    if (offlineNow) {
      wasMonetizationOfflineRef.current = true;
      setIsNetworkOffline(true);
      return;
    }

    let minElapsed = false;
    let reachConfirmed = false;
    let dataReady = monetizationLoadedRef.current;

    const tryFinish = () => {
      if (monetizationSkeletonSeqRef.current !== seq) return;
      const offlineCheck =
        isNetworkOfflineRef.current ||
        (typeof navigator !== 'undefined' && navigator.onLine === false);
      if (offlineCheck) {
        wasMonetizationOfflineRef.current = true;
        setMonetizationLoading(true);
        return;
      }
      if (minElapsed && reachConfirmed && dataReady) {
        if (monetizationSkeletonTimerRef.current) {
          clearTimeout(monetizationSkeletonTimerRef.current);
          monetizationSkeletonTimerRef.current = null;
        }
        setMonetizationLoading(false);
      }
    };

    monetizationSkeletonTimerRef.current = setTimeout(() => {
      monetizationSkeletonTimerRef.current = null;
      if (monetizationSkeletonSeqRef.current !== seq) return;
      minElapsed = true;
      tryFinish();
    }, 340);

    void checkMastiBaseReachable()
      .then((reachable) => {
        if (monetizationSkeletonSeqRef.current !== seq) return;
        if (!reachable) {
          reachConfirmed = false;
          wasMonetizationOfflineRef.current = true;
          setIsNetworkOffline(true);
          setMonetizationLoading(true);
          return;
        }
        reachConfirmed = true;
        tryFinish();
      })
      .catch(() => {});

    void loadMonetization(false).finally(() => {
      if (monetizationSkeletonSeqRef.current !== seq) return;
      dataReady = true;
      tryFinish();
    });
  };

  const closeMonetizationModal = () => {
    monetizationSkeletonSeqRef.current += 1;
    if (monetizationSkeletonTimerRef.current) {
      clearTimeout(monetizationSkeletonTimerRef.current);
      monetizationSkeletonTimerRef.current = null;
    }
    wasMonetizationOfflineRef.current = false;
    setMonetizationLoading(false);
    setMonetizeModal(false);
  };

  const handleVerifyChallenge = async (challengeId: string) => {
    if (!challengeId || verifyingChallengeId) return;
    setVerifyingChallengeId(challengeId);
    try {
      const result = await verifyMastiBaseChallenge(challengeId);
      if (result.bonusCredited) {
        showSuccessToast(
          result.bonusAmount > 0
            ? `Bonus ${formatMonetizationAmount(result.bonusAmount, monetization.currency)} credited!`
            : 'Challenge bonus credited to your wallet!',
        );
      } else if (result.alreadyClaimed) {
        Alert.alert('Already Claimed', result.message || 'Bonus already credited for this challenge.');
      } else {
        Alert.alert(
          result.eligible ? 'Challenge Eligible' : 'Progress Updated',
          result.message || 'Challenge progress checked with MastiBase.',
        );
      }
      await loadMonetization(false);
    } catch (err: any) {
      Alert.alert('Verification Failed', err?.message || 'Could not verify challenge right now.');
    } finally {
      setVerifyingChallengeId(null);
    }
  };

  useEffect(() => {
    const ownId = getOwnMastiBaseIdentity();
    if (ownId.candidates.length === 0) return;
    void loadMonetization(false);
    const appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void loadMonetization(false);
    });
    const onWindowFocus = () => { void loadMonetization(false); };
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', onWindowFocus);
    }
    return () => {
      appStateSub.remove();
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', onWindowFocus);
      }
    };
  }, [currentAccountId]);

  useEffect(() => {
    if (!monetizeModal && !viewRewardsScreen && !bonusScreen && !payoutScreen) return;
    if (isNetworkOffline) {
      wasMonetizationOfflineRef.current = true;
      return;
    }
    if (wasMonetizationOfflineRef.current) {
      wasMonetizationOfflineRef.current = false;
      void loadMonetization(false).finally(() => {
        if (!isNetworkOfflineRef.current) {
          setMonetizationLoading(false);
        }
      });
    } else if (!monetizeModal) {
      void loadMonetization(!monetization.loaded);
    }
    const timer = setInterval(() => {
      if (!isNetworkOfflineRef.current) {
        void loadMonetization(false);
      }
    }, 2500);
    return () => clearInterval(timer);
  }, [monetizeModal, viewRewardsScreen, bonusScreen, payoutScreen, currentAccountId, isNetworkOffline]);

  const monetizationPTR = usePullToRefresh(async () => {
    await loadMonetization(false);
  });
  const monetizationRefreshing = monetizationPTR.refreshing;
  const refreshMonetization = monetizationPTR.onRefresh;

  const getPayoutAccountIds = () => {
    const ownId = getOwnMastiBaseIdentity();
    const rawIds = [
      appAuth.currentUser?.uid,
      ownId.uid,
      ownId.email,
      ownId.mastiBaseUserId,
    ]
      .map((value) => String(value ?? '').trim().toLowerCase())
      .filter(Boolean);
    return Array.from(new Set(rawIds));
  };

  const getPayoutLockStorageKeys = () => {
    return getPayoutAccountIds().map((id) => payoutLockStorageKey(id));
  };

  const getPayoutResolutionStorageKeys = () => {
    return getPayoutAccountIds().map((id) => payoutResolutionStorageKey(id));
  };

  const getPayoutDismissedKeysStorageKeys = () => {
    return getPayoutAccountIds().map((id) => payoutDismissedKeysStorageKey(id));
  };

  const getPayoutSetupStorageKeys = () => {
    return getPayoutAccountIds().map((id) => payoutSetupStorageKey(id));
  };

  const getPayoutHistoryStorageKeys = () => {
    return getPayoutAccountIds().map((id) => payoutHistoryStorageKey(id));
  };

  const readStoredPayoutHistorySync = (): PayoutTransactionItem[] => {
    if (typeof localStorage === 'undefined') return [];
    const keys = getPayoutHistoryStorageKeys();
    let collected: PayoutTransactionItem[] = [];
    for (const key of keys) {
      try {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          collected = mergePayoutHistory(collected, parsed);
        }
      } catch {}
    }
    return collected;
  };

  const persistPayoutHistory = async (items: PayoutTransactionItem[]) => {
    const keys = getPayoutHistoryStorageKeys();
    const serialized = JSON.stringify(items.slice(0, 60));
    for (const key of keys) {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(key, serialized);
        }
      } catch {}
      try {
        await AsyncStorage.setItem(key, serialized);
      } catch {}
    }
  };

  const appendPayoutHistoryItem = async (item: PayoutTransactionItem) => {
    const next = mergePayoutHistory([item], payoutHistory.length > 0 ? payoutHistory : readStoredPayoutHistorySync());
    setPayoutHistory(next);
    await persistPayoutHistory(next);
  };

  const restorePayoutHistory = async () => {
    const syncList = readStoredPayoutHistorySync();
    if (syncList.length > 0) {
      setPayoutHistory(syncList);
      return syncList;
    }
    const keys = getPayoutHistoryStorageKeys();
    for (const key of keys) {
      try {
        const raw = await AsyncStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const sorted = mergePayoutHistory(parsed, []);
          setPayoutHistory(sorted);
          return sorted;
        }
      } catch {}
    }
    return [];
  };

  const getBonusHistoryStorageKeys = () => {
    return getPayoutAccountIds().map((id) => bonusHistoryStorageKey(id));
  };

  const readStoredBonusHistorySync = (): MonetizationBonusRecord[] => {
    if (typeof localStorage === 'undefined') return [];
    const keys = getBonusHistoryStorageKeys();
    let collected: MonetizationBonusRecord[] = [];
    for (const key of keys) {
      try {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          collected = mergeBonusHistory(collected, parsed);
        }
      } catch {}
    }
    return collected;
  };

  const persistBonusHistory = async (items: MonetizationBonusRecord[]) => {
    const keys = getBonusHistoryStorageKeys();
    const serialized = JSON.stringify(items.slice(0, 100));
    for (const key of keys) {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(key, serialized);
        }
      } catch {}
      try {
        await AsyncStorage.setItem(key, serialized);
      } catch {}
    }
  };

  const restoreBonusHistory = async () => {
    const syncList = readStoredBonusHistorySync();
    if (syncList.length > 0) {
      setBonusRecords(syncList);
      return syncList;
    }
    const keys = getBonusHistoryStorageKeys();
    for (const key of keys) {
      try {
        const raw = await AsyncStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const sorted = mergeBonusHistory(parsed, []);
          setBonusRecords(sorted);
          return sorted;
        }
      } catch {}
    }
    return [];
  };

  const applyPayoutSetupFields = (setup: PayoutSetupData) => {
    setPayoutSetup(setup);
    setPayoutMethod(
      setup.method === 'bank' || setup.method === 'bank_transfer'
        ? 'bank_transfer'
        : setup.method === 'phonepe'
          ? 'phonepe'
          : 'upi',
    );
    setUpiId(setup.upiId || '');
    setBankName(setup.bankName || '');
    setAccountHolderName(setup.accountHolderName || setup.panName || '');
    setAccountNumber(setup.accountNumber || '');
    setIfscCode(setup.ifscCode || '');
  };

  const readStoredPayoutSetupSync = (): PayoutSetupData | null => {
    if (typeof localStorage === 'undefined') return null;
    const keys = getPayoutSetupStorageKeys();
    for (const key of keys) {
      try {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return {
            ...EMPTY_PAYOUT_SETUP,
            ...parsed,
            email: parsed.email || appAuth.currentUser?.email || '',
          };
        }
      } catch {}
    }
    return null;
  };

  const persistPayoutSetup = async (setup: PayoutSetupData) => {
    const keys = getPayoutSetupStorageKeys();
    const serialized = JSON.stringify(setup);
    for (const key of keys) {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(key, serialized);
        }
      } catch {}
      try {
        await AsyncStorage.setItem(key, serialized);
      } catch {}
    }
    applyPayoutSetupFields(setup);
  };

  const restorePayoutSetup = async () => {
    const syncSetup = readStoredPayoutSetupSync();
    let localSetup: PayoutSetupData | null = syncSetup;
    if (syncSetup) {
      applyPayoutSetupFields(syncSetup);
    } else {
      const keys = getPayoutSetupStorageKeys();
      for (const key of keys) {
        try {
          const raw = await AsyncStorage.getItem(key);
          if (!raw) continue;
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            const normalized: PayoutSetupData = {
              ...EMPTY_PAYOUT_SETUP,
              ...parsed,
              email: parsed.email || appAuth.currentUser?.email || '',
            };
            applyPayoutSetupFields(normalized);
            localSetup = normalized;
            break;
          }
        } catch {}
      }
    }

    // Hydrate saved payout setup from live MastiBase backend if available
    try {
      const serverSetup = await getMastiBasePayoutSetup(
        appAuth.currentUser?.email || currentAccountId,
      );
      if (
        serverSetup &&
        (serverSetup.upiId || serverSetup.accountNumber || serverSetup.panNumber)
      ) {
        const mergedSetup: PayoutSetupData = {
          ...EMPTY_PAYOUT_SETUP,
          ...(localSetup || {}),
          ...serverSetup,
          email:
            serverSetup.gmailAddress ||
            localSetup?.email ||
            appAuth.currentUser?.email ||
            '',
        };
        if (isPayoutSetupComplete(mergedSetup)) {
          await persistPayoutSetup(mergedSetup);
          return mergedSetup;
        }
        applyPayoutSetupFields(mergedSetup);
        return mergedSetup;
      }
    } catch {}

    if (localSetup) return localSetup;

    const fallbackSetup: PayoutSetupData = {
      ...EMPTY_PAYOUT_SETUP,
      email: appAuth.currentUser?.email || '',
    };
    setPayoutSetup(fallbackSetup);
    return null;
  };

  const isPayoutKeyDismissedSync = (payoutKey: string): boolean => {
    if (!payoutKey || typeof localStorage === 'undefined') return false;
    const keys = getPayoutDismissedKeysStorageKeys();
    for (const key of keys) {
      try {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.includes(payoutKey)) {
          return true;
        }
      } catch {}
    }
    return false;
  };

  const persistPayoutResolution = async (resolution: {
    status: 'approved' | 'rejected';
    amount: number;
    reason: string;
    payoutKey: string;
    resolvedAt: number;
    submittedAt: number;
  }) => {
    const keys = getPayoutResolutionStorageKeys();
    const serialized = JSON.stringify(resolution);
    for (const key of keys) {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(key, serialized);
        }
      } catch {}
      try {
        await AsyncStorage.setItem(key, serialized);
      } catch {}
    }
  };

  const clearStoredPayoutResolution = async () => {
    const keys = getPayoutResolutionStorageKeys();
    for (const key of keys) {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.removeItem(key);
        }
      } catch {}
      try {
        await AsyncStorage.removeItem(key);
      } catch {}
    }
    setPayoutResolution(null);
  };

  const readStoredPayoutResolutionSync = () => {
    if (typeof localStorage === 'undefined') return null;
    const keys = getPayoutResolutionStorageKeys();
    for (const key of keys) {
      try {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const saved = JSON.parse(raw);
        if (
          saved &&
          (saved.status === 'approved' || saved.status === 'rejected') &&
          saved.payoutKey &&
          !isPayoutKeyDismissedSync(String(saved.payoutKey))
        ) {
          return {
            status: saved.status as 'approved' | 'rejected',
            amount: Number(saved.amount) || 0,
            reason: String(saved.reason ?? ''),
            payoutKey: String(saved.payoutKey),
            resolvedAt: Number(saved.resolvedAt) || Date.now(),
            submittedAt: Number(saved.submittedAt) || 0,
          };
        }
      } catch {}
    }
    return null;
  };

  const dismissResolvedPayout = async () => {
    const keyToDismiss = payoutResolution?.payoutKey;
    if (keyToDismiss) {
      const dismissedKeys = getPayoutDismissedKeysStorageKeys();
      for (const storageKey of dismissedKeys) {
        try {
          const existingRaw =
            typeof localStorage !== 'undefined'
              ? localStorage.getItem(storageKey)
              : await AsyncStorage.getItem(storageKey);
          const existingList = existingRaw ? JSON.parse(existingRaw) : [];
          const nextList = Array.from(
            new Set([...(Array.isArray(existingList) ? existingList : []), keyToDismiss]),
          ).slice(-50);
          const serialized = JSON.stringify(nextList);
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem(storageKey, serialized);
          }
          await AsyncStorage.setItem(storageKey, serialized);
        } catch {}
      }
    }
    await clearStoredPayoutResolution();
    await clearStoredPayoutLock();
  };

  const applyPayoutLock = (lock: {
    submittedAt: number;
    processAfter: number;
    amount: number;
  }) => {
    const remaining = Math.max(0, lock.processAfter - Date.now());
    setPayoutSubmittedAmount(
      Number.isFinite(lock.amount) && lock.amount > 0 ? lock.amount : 0,
    );
    setPayoutSubmittedAt(lock.submittedAt);
    setPayoutProcessAfter(lock.processAfter);
    setPayoutRemainingMs(remaining);
    setPayoutSubmitted(remaining > 0);
  };

  const persistPayoutLock = async (lock: {
    submittedAt: number;
    processAfter: number;
    amount: number;
    method?: string;
  }) => {
    const keys = getPayoutLockStorageKeys();
    const serialized = JSON.stringify(lock);
    for (const key of keys) {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(key, serialized);
        }
      } catch {}
      try {
        await AsyncStorage.setItem(key, serialized);
      } catch {}
    }
  };

  const clearStoredPayoutLock = async () => {
    const keys = getPayoutLockStorageKeys();
    for (const key of keys) {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.removeItem(key);
        }
      } catch {}
      try {
        await AsyncStorage.removeItem(key);
      } catch {}
    }
    setPayoutSubmitted(false);
    setPayoutSubmittedAt(null);
    setPayoutProcessAfter(null);
    setPayoutRemainingMs(0);
  };

  const parseStoredPayoutLock = (raw: string | null) => {
    if (!raw) return null;
    try {
      const saved = JSON.parse(raw);
      const submittedAt = Number(saved?.submittedAt);
      const amount = Number(saved?.amount);
      const processAfter =
        Number(saved?.processAfter) ||
        submittedAt + PAYOUT_LOCK_DURATION_MS;
      const remaining = processAfter - Date.now();
      if (!Number.isFinite(submittedAt) || remaining <= 0) {
        return 'expired' as const;
      }
      return {
        submittedAt,
        processAfter,
        amount: Number.isFinite(amount) && amount > 0 ? amount : 0,
      };
    } catch {
      return null;
    }
  };

  const readStoredPayoutLockSync = () => {
    if (typeof localStorage === 'undefined') return null;
    const keys = getPayoutLockStorageKeys();
    let activeLock: { submittedAt: number; processAfter: number; amount: number } | null = null;
    for (const key of keys) {
      try {
        const parsed = parseStoredPayoutLock(localStorage.getItem(key));
        if (parsed === 'expired') {
          localStorage.removeItem(key);
        } else if (parsed && (!activeLock || parsed.processAfter > activeLock.processAfter)) {
          activeLock = parsed;
        }
      } catch {}
    }
    return activeLock;
  };

  const restorePayoutLock = async () => {
    const syncResolution = readStoredPayoutResolutionSync();
    if (syncResolution) {
      setPayoutResolution(syncResolution);
    } else {
      const resKeys = getPayoutResolutionStorageKeys();
      for (const key of resKeys) {
        try {
          const rawRes = await AsyncStorage.getItem(key);
          if (!rawRes) continue;
          const saved = JSON.parse(rawRes);
          if (
            saved &&
            (saved.status === 'approved' || saved.status === 'rejected') &&
            saved.payoutKey &&
            !isPayoutKeyDismissedSync(String(saved.payoutKey))
          ) {
            setPayoutResolution({
              status: saved.status,
              amount: Number(saved.amount) || 0,
              reason: String(saved.reason ?? ''),
              payoutKey: String(saved.payoutKey),
              resolvedAt: Number(saved.resolvedAt) || Date.now(),
              submittedAt: Number(saved.submittedAt) || 0,
            });
            break;
          }
        } catch {}
      }
    }

    const syncLock = readStoredPayoutLockSync();
    if (syncLock && syncLock.processAfter > Date.now()) {
      applyPayoutLock(syncLock);
      return syncLock;
    }

    const keys = getPayoutLockStorageKeys();
    let activeLock: { submittedAt: number; processAfter: number; amount: number } | null = null;
    for (const key of keys) {
      try {
        const raw = await AsyncStorage.getItem(key);
        const parsed = parseStoredPayoutLock(raw);
        if (parsed === 'expired') {
          await AsyncStorage.removeItem(key).catch(() => {});
        } else if (parsed && (!activeLock || parsed.processAfter > activeLock.processAfter)) {
          activeLock = parsed;
        }
      } catch {}
    }

    if (activeLock && activeLock.processAfter > Date.now()) {
      applyPayoutLock(activeLock);
      return activeLock;
    }

    const memoryLockUntil =
      payoutProcessAfter ??
      (payoutSubmittedAt ? payoutSubmittedAt + PAYOUT_LOCK_DURATION_MS : 0);
    if (memoryLockUntil > Date.now() && payoutSubmittedAt) {
      setPayoutRemainingMs(memoryLockUntil - Date.now());
      setPayoutSubmitted(true);
      return {
        submittedAt: payoutSubmittedAt,
        processAfter: memoryLockUntil,
        amount: payoutSubmittedAmount,
      };
    }

    setPayoutSubmitted(false);
    setPayoutSubmittedAt(null);
    setPayoutProcessAfter(null);
    setPayoutRemainingMs(0);
    return null;
  };

  useEffect(() => {
    if (!monetizeModal && !bonusScreen && !payoutScreen && !payoutSetupScreen) return;
    void restorePayoutLock();
    void restorePayoutSetup();
    void restorePayoutHistory();
    void restoreBonusHistory();
  }, [monetizeModal, bonusScreen, payoutScreen, payoutSetupScreen, currentAccountId]);

  useEffect(() => {
    if (!payoutSubmittedAt) return;

    const updateRemaining = () => {
      const lockUntil =
        payoutProcessAfter ?? payoutSubmittedAt + PAYOUT_LOCK_DURATION_MS;
      const remaining = lockUntil - Date.now();
      if (remaining <= 0) {
        void clearStoredPayoutLock();
        return;
      }
      setPayoutRemainingMs(remaining);
    };

    updateRemaining();
    const timer = setInterval(updateRemaining, 1000);
    return () => clearInterval(timer);
  }, [payoutSubmittedAt, payoutProcessAfter]);

  const submitPayout = async () => {
    const ownId = getOwnMastiBaseIdentity();
    const email = ownId.email || appAuth.currentUser?.email?.trim().toLowerCase();
    const uid = appAuth.currentUser?.uid;

    const amount = Number(payoutAmount);
    if (!email && ownId.candidates.length === 0) {
      Alert.alert('Sign in required', 'Please sign in before requesting a payout.');
      return;
    }

    if (!monetization.isEnabled || !monetization.globalMonetizationEnabled) {
      Alert.alert(
        'Monetization Inactive',
        monetization.statusMessage ||
          'Monetization is currently inactive for your account. Payouts are unavailable right now.',
      );
      return;
    }

    const currentLockUntil =
      payoutProcessAfter ??
      (payoutSubmittedAt ? payoutSubmittedAt + PAYOUT_LOCK_DURATION_MS : 0);
    if (payoutSubmittedAt && currentLockUntil > Date.now()) {
      setPayoutRemainingMs(currentLockUntil - Date.now());
      setPayoutSubmitted(true);
      return;
    }

    // Live check before submitting payout so an OFF toggle or existing
    // pending 72-hour payout takes effect immediately.
    try {
      const [liveMon, liveAds] = await Promise.all([
        getMastiBaseMonetization(ownId.candidates) as Promise<any>,
        getMastiBaseAdsConfig().catch(() => null),
      ]);
      const liveUserOn = parseMastiBaseMonetizationFlag(liveMon) === true;
      const liveGlobalOn = liveAds?.isMonetizationEnabled !== false;
      if (!liveUserOn || !liveGlobalOn) {
        const rawLiveMsg = String(liveMon?.statusMessage || '')
          .replace(/MastiBase\s*/gi, 'Masti Video ')
          .trim();
        const blockMsg =
          (!/monetization is disabled|payouts are blocked|by admin/i.test(rawLiveMsg) && rawLiveMsg) ||
          (!liveGlobalOn
            ? 'Monetization is currently paused. Payouts are unavailable right now.'
            : 'Monetization is currently inactive for your account. Payouts are unavailable right now.');
        setMonetization((prev) => ({
          ...prev,
          isEnabled: liveUserOn,
          globalMonetizationEnabled: liveGlobalOn,
          viewfundEnabled: false,
          statusMessage: blockMsg,
        }));
        Alert.alert('Monetization Off', blockMsg);
        return;
      }
      const liveData = liveMon?.data ?? liveMon ?? {};
      const liveRemoteLock = getRemotePayoutLock(liveData);
      if (liveRemoteLock && liveRemoteLock.processAfter > Date.now()) {
        applyPayoutLock(liveRemoteLock);
        void persistPayoutLock(liveRemoteLock);
        return;
      }
    } catch {}

    // Keep the 72-hour cooldown enforced even if the payout screen is reopened
    // before the async restore effect has finished.
    const existingLock = await restorePayoutLock();
    if (existingLock && existingLock.processAfter > Date.now()) {
      applyPayoutLock(existingLock);
      return;
    }

    const minRequiredBalance = Math.max(500, monetization.minPayoutAmount || 0);
    if (monetization.available < minRequiredBalance) {
      Alert.alert(
        'Minimum Balance Required',
        `Your available balance is ${formatMonetizationAmount(monetization.available, monetization.currency)}. You cannot send a withdrawal request until your balance reaches ${formatMonetizationAmount(minRequiredBalance, monetization.currency)} or above.`,
      );
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      Alert.alert('Invalid amount', 'Enter a valid payout amount.');
      return;
    }
    if (amount < minRequiredBalance) {
      Alert.alert(
        'Minimum payout not met',
        `Minimum withdrawal amount is ${formatMonetizationAmount(minRequiredBalance, monetization.currency)}.`,
      );
      return;
    }
    if (amount > monetization.available) {
      Alert.alert(
        'Insufficient balance',
        `You can request up to ${formatMonetizationAmount(monetization.available, monetization.currency)}.`,
      );
      return;
    }
    const activeSetup = isPayoutSetupComplete(payoutSetup)
      ? payoutSetup
      : (readStoredPayoutSetupSync() || payoutSetup);
    if (!isPayoutSetupComplete(activeSetup)) {
      Alert.alert(
        'Complete Payout Setup',
        'Please complete your payout & PAN setup before requesting a withdrawal.',
      );
      setPayoutSetupStep(1);
      setPayoutSetupScreen(true);
      return;
    }
    const effectivePayoutMethod: 'upi' | 'phonepe' | 'bank_transfer' =
      activeSetup.method === 'bank' || activeSetup.method === 'bank_transfer'
        ? 'bank_transfer'
        : activeSetup.method === 'phonepe'
          ? 'phonepe'
          : 'upi';
    const trimmedUpiId = (upiId || activeSetup.upiId).trim().toLowerCase();
    const trimmedBankName = (bankName || activeSetup.bankName).trim();
    const trimmedHolderName = (accountHolderName || activeSetup.accountHolderName || activeSetup.panName).trim();
    const trimmedAccountNumber = (accountNumber || activeSetup.accountNumber).replace(/\s/g, '');
    const trimmedIfscCode = (ifscCode || activeSetup.ifscCode).trim().toUpperCase();
    if (effectivePayoutMethod === 'upi' || effectivePayoutMethod === 'phonepe') {
      if (trimmedHolderName.length < 2) {
        Alert.alert('Name required', 'Enter your full name for the payout request.');
        return;
      }
      if (!trimmedUpiId || !/^[\w.-]{2,}@[a-z0-9.-]{2,}$/i.test(trimmedUpiId)) {
        Alert.alert('Invalid UPI ID', 'Enter a valid UPI ID, for example name@bank.');
        return;
      }
    }
    if (effectivePayoutMethod === 'bank_transfer') {
      if (trimmedBankName.length < 2) {
        Alert.alert('Bank name required', 'Enter the name of your bank.');
        return;
      }
      if (trimmedHolderName.length < 2) {
        Alert.alert('Account holder required', 'Enter the bank account holder name.');
        return;
      }
      if (!/^\d{9,18}$/.test(trimmedAccountNumber)) {
        Alert.alert('Invalid account number', 'Enter a valid 9–18 digit bank account number.');
        return;
      }
      if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(trimmedIfscCode)) {
        Alert.alert('Invalid IFSC code', 'Enter a valid 11-character IFSC code, for example SBIN0001234.');
        return;
      }
    }
    setPayoutSubmitting(true);
    const submittedAt = Date.now();
    const processAfter = new Date(
      submittedAt + PAYOUT_LOCK_DURATION_MS,
    ).toISOString();
    const bankDetails =
      effectivePayoutMethod === 'bank_transfer'
        ? {
            bankName: trimmedBankName,
            accountHolderName: trimmedHolderName,
            accountName: trimmedHolderName,
            holderName: trimmedHolderName,
            accountNumber: trimmedAccountNumber,
            bankAccountNumber: trimmedAccountNumber,
            ifscCode: trimmedIfscCode,
            ifsc: trimmedIfscCode,
            panName: activeSetup.panName,
            panNumber: activeSetup.panNumber,
            dateOfBirth: activeSetup.dateOfBirth,
            phoneNumber: activeSetup.phoneNumber,
            email: activeSetup.email,
            address: activeSetup.address,
            district: activeSetup.district || activeSetup.postOffice,
            postOffice: activeSetup.postOffice,
            state: activeSetup.state,
            country: activeSetup.country,
            zipCode: activeSetup.zipCode,
          }
        : undefined;
    try {
      const localProfile = readLocalAccountProfile(uid);
      const effectiveEmail = email || localProfile.email;
      const isMasterAdminPayout = isMasterCreatorAdminIdentity(
        uid,
        effectiveEmail,
        localProfile.mastiBaseUserId,
        localProfile.username,
        ownId.handle,
      );
      const profileUsername = isMasterAdminPayout
        ? MASTER_CREATOR_ADMIN_USERNAME
        : String(localProfile.username ?? ownId.handle ?? '')
            .trim()
            .replace(/^@+/, '');
      const profileName = isMasterAdminPayout
        ? MASTER_CREATOR_ADMIN_DISPLAY_NAME
        : String(
            localProfile.name ??
              appAuth.currentUser?.displayName ??
              trimmedHolderName ??
              '',
          ).trim();
      const mastiBaseProfileId = isMasterAdminPayout
        ? MASTER_CREATOR_ADMIN_MASTIBASE_ID
        : String(localProfile.mastiBaseUserId ?? ownId.mastiBaseUserId ?? '').trim();
      const effectiveName = trimmedHolderName || activeSetup.panName || profileName;

      const payoutResponse = await requestMastiBasePayout({
        userId: effectiveEmail || mastiBaseProfileId || uid,
        email: effectiveEmail || undefined,
        userEmail: effectiveEmail || undefined,
        firebaseUid: uid || undefined,
        mastiBaseUserId: mastiBaseProfileId || undefined,
        name: effectiveName || undefined,
        creatorName: profileName || effectiveName || undefined,
        accountHolderName: effectiveName || undefined,
        holderName: effectiveName || undefined,
        accountName: effectiveName || undefined,
        userName: profileUsername ? `@${profileUsername}` : undefined,
        username: profileUsername || undefined,
        amount,
        requestedAmount: amount,
        currency: monetization.currency || 'INR',
        method: effectivePayoutMethod,
        payoutMethod: effectivePayoutMethod,
        ...(effectivePayoutMethod === 'upi' || effectivePayoutMethod === 'phonepe'
          ? {
              upiId: trimmedUpiId,
              phonepeUpiId: effectivePayoutMethod === 'phonepe' ? trimmedUpiId : undefined,
              upi: trimmedUpiId,
              vpa: trimmedUpiId,
              accountInfo: {
                method: effectivePayoutMethod,
                upiId: trimmedUpiId,
                accountHolderName: effectiveName,
              },
            }
          : {
              bankName: trimmedBankName,
              accountNumber: trimmedAccountNumber,
              bankAccountNumber: trimmedAccountNumber,
              ifscCode: trimmedIfscCode,
              ifsc: trimmedIfscCode,
              bankDetails,
              accountInfo: bankDetails,
            }),
        requestedAt: new Date(submittedAt).toISOString(),
        processAfter,
        holdUntil: processAfter,
        status: 'pending',
        holdHours: 72,
        panName: activeSetup.panName,
        panNumber: activeSetup.panNumber,
        dateOfBirth: activeSetup.dateOfBirth,
        phoneNumber: activeSetup.phoneNumber,
        payoutEmail: activeSetup.email || effectiveEmail || '',
        contactEmail: activeSetup.email || effectiveEmail || '',
        address: activeSetup.address,
        district: activeSetup.district || activeSetup.postOffice,
        postOffice: activeSetup.postOffice,
        city: activeSetup.postOffice,
        state: activeSetup.state,
        country: activeSetup.country,
        zipCode: activeSetup.zipCode,
        pincode: activeSetup.zipCode,
        postalCode: activeSetup.zipCode,
        payoutSetupCompletedAt: activeSetup.completedAt,
        payoutSetup: activeSetup,
      });
      const payoutResponseRecord =
        payoutResponse && typeof payoutResponse === 'object'
          ? payoutResponse as Record<string, any>
          : {};
      const confirmedPayout = getRemotePayoutLock(payoutResponseRecord);
      const rawConfirmedSubmittedAt = confirmedPayout?.submittedAt ?? 0;
      const confirmedSubmittedAt =
        rawConfirmedSubmittedAt > submittedAt - 60_000 &&
        rawConfirmedSubmittedAt <= Date.now() + 60_000
          ? rawConfirmedSubmittedAt
          : submittedAt;
      const rawConfirmedProcessAfter = confirmedPayout?.processAfter ?? 0;
      const confirmedProcessAfter = Math.max(
        rawConfirmedProcessAfter > Date.now() + 60_000 ? rawConfirmedProcessAfter : 0,
        confirmedSubmittedAt + PAYOUT_LOCK_DURATION_MS,
      );
      const confirmedAmount = confirmedPayout?.amount || amount;
      setPayoutAmount('');
      await clearStoredPayoutResolution();
      const confirmedLock = {
        submittedAt: confirmedSubmittedAt,
        processAfter: confirmedProcessAfter,
        amount: confirmedAmount,
        method: effectivePayoutMethod,
      };
      await persistPayoutLock(confirmedLock);
      applyPayoutLock(confirmedLock);
      await appendPayoutHistoryItem({
        id: String(payoutResponseRecord?.id ?? payoutResponseRecord?.payoutId ?? `tx_${confirmedSubmittedAt}`),
        amount: confirmedAmount,
        currency: monetization.currency || 'INR',
        method: effectivePayoutMethod,
        destination:
          effectivePayoutMethod === 'upi' || effectivePayoutMethod === 'phonepe'
            ? trimmedUpiId
            : `${trimmedBankName} (${maskAccountNumber(trimmedAccountNumber)})`,
        status: 'pending',
        submittedAt: confirmedSubmittedAt,
      });
      void loadMonetization(false);
    } catch (error: any) {
      Alert.alert(
        'Payout failed',
        error?.message || 'Could not process the payout request.',
      );
    } finally {
      setPayoutSubmitting(false);
    }
  };

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  };

  handleHardwareBackRef.current = () => {
    if (bugReportVisible) {
      setBugReportVisible(false);
      return true;
    }
    if (supportChatVisible) {
      setSupportChatVisible(false);
      return true;
    }
    if (bonusScreen) {
      closeMonetizationSubScreen(() => setBonusScreen(false));
      return true;
    }
    if (viewRewardsScreen) {
      closeMonetizationSubScreen(() => setViewRewardsScreen(false));
      return true;
    }
    if (criteriaTool !== null) {
      closeMonetizationSubScreen(() => setCriteriaTool(null));
      return true;
    }
    if (helpModal) {
      setHelpModal(false);
      return true;
    }
    if (payoutSetupScreen) {
      if (payoutSetupStep > 1) {
        setPayoutSetupStep((payoutSetupStep - 1) as 1 | 2 | 3);
      } else {
        setPayoutSetupScreen(false);
        if (!isPayoutSetupComplete(payoutSetup)) {
          setPayoutScreen(false);
        }
      }
      return true;
    }
    if (payoutScreen) {
      setPayoutScreen(false);
      return true;
    }
    if (monetizeModal) {
      setMonetizeModal(false);
      return true;
    }
    if (blockedAccountsModal) {
      setBlockedAccountsModal(false);
      return true;
    }
    if (videoQualityModal) {
      setVideoQualityModal(false);
      return true;
    }
    if (privacyModal) {
      setPrivacyModal(false);
      return true;
    }
    if (languageModal) {
      setLanguageModal(false);
      return true;
    }
    if (accountModal) {
      setAccountModal(false);
      return true;
    }
    if (communityModal) {
      setCommunityModal(false);
      return true;
    }
    if (faqModal) {
      setFaqModal(false);
      return true;
    }
    if (legalDocType !== null) {
      setLegalDocType(null);
      return true;
    }
    if (aboutModal) {
      setAboutModal(false);
      return true;
    }
    handleBack();
    return true;
  };

  const handleLogOut = () => {
    Alert.alert('Log Out', 'Are you sure you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log Out',
        style: 'destructive',
        onPress: async () => {
          const result = await signOutUser();
          if (!result.success) {
            Alert.alert('Log Out Failed', (result as any).error || 'Please try again.');
            return;
          }
          // The home screen's auth listener opens the Login sheet after this
          // route change because the signed-out state is global.
          router.replace('/');
        },
      },
    ]);
  };

  const handleClearCache = async () => {
    if (isClearingCache) return;

    const currentSize =
      cacheSizeBytes !== null ? cacheSizeBytes : await getAppCacheSizeBytesAsync();
    const sizeLabel = currentSize > 0 ? formatCacheSize(currentSize) : '0 MB';

    Alert.alert(
      'Clear Cache',
      currentSize > 0
        ? `Clear ${sizeLabel} of temporary app cache? Cached videos and temporary files will be removed to free storage. Your account, profile, chats, likes, and posted videos will remain safe.`
        : 'Clean temporary app cache now? Your account, profile, chats, likes, and posted videos will remain safe.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear',
          style: 'destructive',
          onPress: async () => {
            setIsClearingCache(true);
            try {
              const remainingBytes = await clearAppCacheFilesAsync();
              setCacheSizeBytes(remainingBytes);
              setCacheSizeLoaded(true);
              showSuccessToast('Cache cleared! App storage is now clean.');
            } catch (error) {
              const latestSize = await getAppCacheSizeBytesAsync();
              setCacheSizeBytes(latestSize);
              Alert.alert(
                'Cache could not be fully cleared',
                error instanceof Error
                  ? error.message
                  : 'Some temporary files could not be removed. Please try again.',
              );
            } finally {
              setIsClearingCache(false);
            }
          },
        },
      ],
    );
  };

  const handleDeleteAccount = () => {
    const activeUser = appAuth.currentUser;
    if (!activeUser?.uid) {
      Alert.alert(
        'Login required',
        'Account delete karne ke liye pehle Masti Video account mein login karein.',
      );
      return;
    }
    if (isDeletingAccount) return;

    Alert.alert(
      'Delete Account',
      'Kya aap apna Masti Video account permanently delete karna chahte hain? Isse aapka login session aur app data remove ho jayega. Yeh action wapas nahi ho sakta.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Permanently',
          style: 'destructive',
          onPress: async () => {
            setIsDeletingAccount(true);
            try {
              const uid = String(activeUser.uid || '').trim();
              const res = await deleteCurrentUserAccount();
              if (!res.success) {
                Alert.alert(
                  'Account Delete',
                  res.error || 'Account delete nahi ho saka. Dobara try karein.',
                );
                return;
              }
              try {
                if (uid) {
                  await AsyncStorage.removeItem(`@masti_blocked_users_${uid}`);
                }
              } catch {}
              showSuccessToast('Aapka account permanently delete kar diya gaya hai.');
              router.replace('/');
            } finally {
              setIsDeletingAccount(false);
            }
          },
        },
      ],
    );
  };

  const openSupportChat = async () => {
    setHelpModal(false);
    setSupportChatVisible(true);
    setSupportChatLoading(true);
    setSupportChatError('');
    setSupportChatMessages([]);
    try {
      const identity = await getSupportIdentity();
      setSupportIdentity(identity);
    } catch (error: any) {
      setSupportIdentity(null);
      setSupportChatLoading(false);
      setSupportChatError(error?.message || 'Sign in to contact Support.');
    }
  };

  const openBugReport = async () => {
    setHelpModal(false);
    setBugReportVisible(true);
    setBugReportError('');
    try {
      setSupportIdentity(await getSupportIdentity());
    } catch (error: any) {
      setSupportIdentity(null);
      setBugReportError(error?.message || 'Sign in to report a bug.');
    }
  };

  const handleSendSupportChatMessage = async () => {
    const text = supportChatDraft.trim();
    if (!text || supportChatSending) return;

    setSupportChatSending(true);
    try {
      const identity = supportIdentity || await getSupportIdentity();
      if (!supportIdentity) setSupportIdentity(identity);
      const result = await sendSupportChatMessage(identity, text);
      const localMessage: SupportChatMessage = {
        id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        senderId: identity?.senderId || 'user',
        senderName: identity?.senderName || 'User',
        text,
        createdAt: new Date().toISOString(),
        isMine: true,
      };
      setSupportChatDraft('');
      setSupportChatError('');

      if (result.historySynced) {
        try {
          const messages = await getSupportConversation(identity);
          const mirrored = messages.some(message =>
            message.isMine &&
            message.senderId === identity.senderId &&
            message.text === text,
          );
          setSupportChatMessages(mirrored ? messages : [...messages, localMessage]);
        } catch {
          setSupportChatMessages(current => [...current, localMessage]);
        }
      } else {
        setSupportChatMessages(current => [...current, localMessage]);
        Alert.alert(
          'Message sent',
          'Support received your message, but your chat copy could not be synced.',
        );
      }
    } catch (error: any) {
      Alert.alert(
        'Message not sent',
        error?.message || 'Could not send your message to Support.',
      );
    } finally {
      setSupportChatSending(false);
    }
  };

  const handleSubmitBugReport = async () => {
    const description = bugReportDraft.trim();
    if (!description || bugReportSending) return;

    setBugReportSending(true);
    setBugReportError('');
    try {
      const identity = await getSupportIdentity();
      let attachedPhotoUrl = bugReportPhotoUrl;
      if (bugReportPhoto && !attachedPhotoUrl) {
        const email = appAuth.currentUser?.email?.trim().toLowerCase();
        if (!email) {
          throw new Error('Add an email address to your account before attaching a photo.');
        }
        const uploaded = await uploadSupportBugReportPhotoToMastiBash(
          bugReportPhoto.uri,
          email,
          bugReportPhoto.mimeType,
        );
        attachedPhotoUrl = uploaded.secure_url.trim();
        if (!attachedPhotoUrl) {
          throw new Error('The photo upload did not return an attachment link. Please try again.');
        }
        setBugReportPhotoUrl(attachedPhotoUrl);
      }
      const report = attachedPhotoUrl
        ? `${description}\n\nPhoto attachment: ${attachedPhotoUrl}`
        : description;
      const result = await submitSupportBugReport(identity, report, {
        ticketAlreadyDelivered: bugReportTicketDelivered,
        historyAlreadySynced: bugReportHistorySynced,
      });
      setBugReportTicketDelivered(result.ticketDelivered);
      setBugReportHistorySynced(result.historySynced);
      if (!result.directChatSynced) {
        setBugReportError(
          'The Help & Support ticket was sent, but Direct Chat delivery failed. Tap "Retry Direct Chat" to retry without creating another ticket.',
        );
        return;
      }

      setBugReportDraft('');
      setBugReportPhoto(null);
      setBugReportPhotoUrl('');
      setBugReportTicketDelivered(false);
      setBugReportHistorySynced(false);
      setBugReportVisible(false);
      const historyMessage = result.historySynced
        ? ''
        : ' Your Masti Video Inbox copy could not be synced.';
      Alert.alert(
        'Report sent',
        `Help & Support and Direct Chat received your report.${historyMessage}${attachedPhotoUrl ? ' The photo was attached.' : ''}`,
      );
    } catch (error: any) {
      const message =
        error?.message || 'Could not send your bug report to Support.';
      setBugReportError(message);
      Alert.alert('Report not sent', message);
    } finally {
      setBugReportSending(false);
    }
  };

  const handlePickBugReportPhoto = async () => {
    if (bugReportSending) return;
    setBugReportError('');
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
      });
      if (!result.canceled && result.assets[0]) {
        setBugReportPhoto(result.assets[0]);
        setBugReportPhotoUrl('');
        setBugReportTicketDelivered(false);
        setBugReportHistorySynced(false);
      }
    } catch (error) {
      setBugReportError(
        error instanceof Error ? error.message : 'Could not open your photo library.',
      );
    }
  };

  const userMonetizationActive =
    monetization.isEnabled && monetization.globalMonetizationEnabled;
  const payoutLockUntil =
    payoutProcessAfter ??
    (payoutSubmittedAt ? payoutSubmittedAt + PAYOUT_LOCK_DURATION_MS : 0);
  const payoutLockActive = Boolean(
    payoutSubmittedAt && payoutLockUntil > Date.now() && payoutRemainingMs > 0,
  );
  const activePayoutScreenState: 'approved' | 'rejected' | 'pending' | null =
    payoutResolution
      ? payoutResolution.status
      : payoutLockActive || payoutSubmitted
        ? 'pending'
        : null;
  const showPayoutStatusScreen =
    payoutScreen && payoutScreenMode === 'withdraw' && activePayoutScreenState !== null;
  const starsEligible =
    userMonetizationActive && monetization.virtualGiftingEnabled && followerCount >= 500;
  const subscriptionsEligible =
    userMonetizationActive && monetization.subscriptionsEnabled && followerCount >= 10000;
  const badgesEligible =
    userMonetizationActive && monetization.badgesEnabled && followerCount >= 10000;

  const settingsItems = [
    {
      id: 'privacy',
      icon: 'shield-checkmark-outline' as const,
      label: 'Privacy',
      subtitle: 'Manage your privacy settings',
      onPress: () => setPrivacyModal(true),
    },
    {
      id: 'permissions',
      icon: 'camera-outline' as const,
      label: 'App Permissions',
      subtitle: 'Camera, Microphone, Photos & Videos, Notifications',
      onPress: () => openPermissionsGuide(appAuth.currentUser?.uid || undefined),
    },
    {
      id: 'videoQuality',
      icon: 'videocam-outline' as const,
      label: 'Video Quality',
      subtitle: 'Choose quality for videos with available renditions',
      rightText:
        videoQualityMode === 'high'
          ? 'High'
          : videoQualityMode === 'low'
            ? '260p'
            : 'Auto',
      onPress: () => setVideoQualityModal(true),
    },
    {
      id: 'blockedAccounts',
      icon: 'ban-outline' as const,
      label: 'Blocked Accounts',
      subtitle: "See and manage people you've blocked",
      onPress: () => {
        setBlockedAccountsModal(true);
        void loadBlockedAccounts();
      },
    },
    {
      id: 'language',
      icon: 'globe-outline' as const,
      label: 'Language',
      subtitle: 'Choose your preferred language',
      onPress: () => {
        setLanguageSearchQuery('');
        setLanguageModal(true);
      },
    },
    {
      id: 'account',
      icon: 'person-outline' as const,
      label: 'Account Management',
      subtitle: 'Manage account, security & details',
      onPress: () => setAccountModal(true),
    },
    {
      id: 'monetize',
      icon: 'server-outline' as const,
      label: 'Monetize',
      subtitle: '',
      rightText: monetization.loaded
        ? userMonetizationActive
          ? 'Active'
          : 'Off'
        : 'Off',
      onPress: () => {
        openMonetizationModal();
      },
    },
    {
      id: 'help',
      icon: 'headset-outline' as const,
      label: 'Help & Support',
      subtitle: 'Get help and support',
      onPress: () => setHelpModal(true),
    },
    {
      id: 'community',
      icon: 'people-outline' as const,
      label: 'Community',
      subtitle: 'Join our community',
      onPress: () => setCommunityModal(true),
    },
    {
      id: 'cache',
      icon: 'trash-outline' as const,
      label: 'Clear Cache',
      subtitle: 'Free up storage space',
      rightText: isClearingCache
        ? 'Clearing…'
        : cacheSizeLoaded
          ? formatCacheSize(cacheSizeBytes)
          : 'Calculating…',
      onPress: handleClearCache,
    },
    {
      id: 'about',
      icon: 'information-circle-outline' as const,
      label: 'About Us',
      subtitle: 'App info and legal details',
      onPress: () => setAboutModal(true),
    },
    {
      id: 'delete',
      icon: 'person-remove-outline' as const,
      label: 'Delete Account',
      subtitle: 'Permanently delete your account',
      onPress: handleDeleteAccount,
    },
  ];

  return (
    <View style={styles.container}>
      {/* Clean Top Header */}
      <View style={[styles.header, { paddingTop: Math.max(14, insets.top + 8) }]}>
        <View style={styles.settingsHeaderRow}>
          <Pressable onPress={handleBack} style={styles.settingsCleanBackBtn} hitSlop={10}>
            <Ionicons name="chevron-back" size={24} color="#ffffff" />
          </Pressable>
          <Text style={styles.settingsCleanHeaderTitle}>Settings</Text>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {settingsInitialLoading || isNetworkOffline ? (
          <SettingsSkeletonView />
        ) : (
          <>
            {/* ── Data Usage Card ── */}
            <View style={styles.settingsCard}>
              <View style={styles.dataUsageHeader}>
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <Text style={styles.dataUsageTitle}>Data Usage</Text>
                  <Text style={styles.dataUsageSub}>
                    Choose how to use data for videos
                  </Text>
                </View>
                <View style={styles.dataUsagePurpleCircle}>
                  <Ionicons name="swap-vertical" size={19} color="#ffffff" />
                </View>
              </View>

              <View style={styles.settingsDivider} />

              {/* Wi-Fi Only */}
              <TouchableOpacity
                style={styles.dataOption}
                activeOpacity={0.7}
                onPress={() => setDataUsage(0)}
              >
                <View style={styles.dataOptionIcon}>
                  <Ionicons name="wifi" size={23} color="#ffffff" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.dataOptionLabel}>Wi-Fi Only</Text>
                  <Text style={styles.dataOptionSub}>Use Wi-Fi for better experience</Text>
                </View>
                <View style={[styles.settingsRadio, dataUsage === 0 && styles.settingsRadioSelected]}>
                  {dataUsage === 0 && <View style={styles.settingsRadioDot} />}
                </View>
              </TouchableOpacity>

              <View style={styles.settingsDivider} />

              {/* Mobile Data & Wi-Fi */}
              <TouchableOpacity
                style={styles.dataOption}
                activeOpacity={0.7}
                onPress={() => setDataUsage(1)}
              >
                <View style={styles.dataOptionIcon}>
                  <Ionicons name="cellular" size={23} color="#ffffff" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.dataOptionLabel}>Mobile Data &amp; Wi-Fi</Text>
                  <Text style={styles.dataOptionSub}>
                    Use mobile data when Wi-Fi is not available
                  </Text>
                </View>
                <View style={[styles.settingsRadio, dataUsage === 1 && styles.settingsRadioSelected]}>
                  {dataUsage === 1 && <View style={styles.settingsRadioDot} />}
                </View>
              </TouchableOpacity>
            </View>

            {/* ── General Section ── */}
            <Text style={styles.sectionLabel}>General</Text>

            <View style={styles.settingsListCard}>
              {settingsItems.map((item, index) => (
                <TouchableOpacity
                  key={item.id}
                  style={[
                    styles.settingsListItem,
                    index < settingsItems.length - 1 && styles.settingsListItemBorder,
                  ]}
                  activeOpacity={0.6}
                  disabled={item.id === 'cache' && isClearingCache}
                  onPress={item.onPress}
                >
                  <View style={styles.listIconBox}>
                    {item.id === 'monetize' ? (
                      <MonetizeOutlineIcon size={26} color="#FFFFFF" />
                    ) : (
                      <Ionicons name={item.icon} size={23} color="#ffffff" />
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.listLabel}>{item.label}</Text>
                    {item.subtitle ? (
                      <Text style={styles.listSub}>{item.subtitle}</Text>
                    ) : null}
                  </View>
                  {item.rightText ? (
                    <Text
                      style={[
                        styles.rightText,
                        (item.id === 'videoQuality' || item.id === 'monetize') && styles.rightTextBlue,
                      ]}
                    >
                      {item.rightText}
                    </Text>
                  ) : null}
                  <Ionicons name="chevron-forward" size={18} color="#8e8e93" />
                </TouchableOpacity>
              ))}
            </View>

            {/* ── Log Out Button ── */}
            <TouchableOpacity
              style={[styles.logoutBtn, styles.settingsLogoutBtn]}
              onPress={handleLogOut}
              activeOpacity={0.8}
            >
              <Ionicons name="log-out-outline" size={20} color="#ef4444" style={{ marginRight: 8 }} />
              <Text style={styles.logoutText}>Log Out</Text>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>

      {/* ── Monetize Modal ── */}
      <Modal
        visible={monetizeModal}
        animationType="slide"
        transparent={false}
        presentationStyle="fullScreen"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => {
          if (payoutSetupScreen) {
            if (payoutSetupStep > 1) {
              setPayoutSetupStep((payoutSetupStep - 1) as 1 | 2 | 3);
            } else {
              setPayoutSetupScreen(false);
              if (!isPayoutSetupComplete(payoutSetup)) {
                setPayoutScreen(false);
              }
            }
          } else if (payoutScreen) {
            setPayoutScreen(false);
          } else {
            closeMonetizationModal();
          }
        }}
      >
        <View style={styles.monetizationScreen}>
          <View style={[styles.header, { paddingTop: Math.max(14, insets.top + 8), paddingBottom: 10 }]}>
            <View style={[styles.settingsHeaderRow, { justifyContent: 'space-between' }]}>
              <Pressable
                onPress={() => {
                  if (payoutSetupScreen) {
                    if (payoutSetupStep > 1) {
                      setPayoutSetupStep((payoutSetupStep - 1) as 1 | 2 | 3);
                    } else {
                      setPayoutSetupScreen(false);
                      if (!isPayoutSetupComplete(payoutSetup)) {
                        setPayoutScreen(false);
                      }
                    }
                  } else if (payoutScreen) {
                    setPayoutScreen(false);
                  } else {
                    closeMonetizationModal();
                  }
                }}
                style={[styles.settingsCleanBackBtn, { width: 40, minWidth: 40, marginRight: 0 }]}
                hitSlop={10}
                accessibilityLabel={
                  payoutSetupScreen
                    ? 'Back in payout setup'
                    : payoutScreen
                      ? 'Back to monetization'
                      : 'Close monetization'
                }
              >
                <Ionicons name="arrow-back" size={24} color="#ffffff" />
              </Pressable>
              <Text
                style={[
                  styles.settingsCleanHeaderTitle,
                  {
                    flex: 1,
                    textAlign: 'center',
                    fontSize: 20,
                    fontWeight: '700',
                    color: '#ffffff',
                  },
                ]}
                numberOfLines={1}
              >
                {payoutSetupScreen
                  ? 'Payout Setup'
                  : activePayoutScreenState === 'approved' && showPayoutStatusScreen
                    ? 'Payment Successful'
                    : activePayoutScreenState === 'rejected' && showPayoutStatusScreen
                      ? 'Payment Rejected'
                      : showPayoutStatusScreen
                        ? 'Payout Submitted'
                        : payoutScreen && payoutScreenMode === 'details'
                          ? 'Payout Details'
                          : payoutScreen
                            ? 'Withdrawal'
                            : 'Monetization'}
              </Text>
              <Pressable
                onPress={() => Alert.alert(
                  'Monetization',
                  'Earn through View Rewards, Gifts, Subscriptions and Badges. Your available earnings can be requested through UPI or a bank account.',
                )}
                style={[styles.cleanHeaderRightBtn, { width: 40, marginLeft: 0, alignItems: 'flex-end' }]}
                hitSlop={10}
                accessibilityLabel="About monetization"
              >
                <Ionicons name="information-circle-outline" size={25} color="#ffffff" />
              </Pressable>
            </View>
          </View>

          <View style={{ flex: 1, position: 'relative' }} {...monetizationPTR.pullHandlers}>
            <PullToRefreshIndicator phase={monetizationPTR.phase} progress={monetizationPTR.progress} top={26} />
            <ScrollView
              style={styles.monetizationScroll}
              contentContainerStyle={[
                styles.monetizationContent,
                (monetizationRefreshing || !!monetizationError) &&
                  styles.monetizationStateContent,
                {
                  paddingBottom: monetizationRefreshing || !!monetizationError
                    ? 0
                    : Math.max(insets.bottom + 32, 56),
                },
              ]}
              showsVerticalScrollIndicator={false}
              onScroll={monetizationPTR.onScroll}
              scrollEventThrottle={16}
              refreshControl={
                <RefreshControl
                  refreshing={monetizationRefreshing}
                  onRefresh={refreshMonetization}
                  tintColor="#ffffff"
                  colors={['#ffffff']}
                  progressBackgroundColor="#1c1c1e"
                />
              }
            >
            {monetizationRefreshing ? (
              <View style={styles.monetizationState} />
            ) : monetizationLoading || isNetworkOffline ? (
              <MonetizationSkeletonView />
            ) : monetizationError ? (
              <View style={styles.monetizationState}>
                <Ionicons name="alert-circle-outline" size={34} color="#fca5a5" />
                <Text style={styles.monetizationError}>{monetizationError}</Text>
                <TouchableOpacity style={styles.secondaryBtn} onPress={() => { void loadMonetization(); }}>
                  <Text style={styles.secondaryBtnText}>Try Again</Text>
                </TouchableOpacity>
              </View>
            ) : showPayoutStatusScreen ? (
              activePayoutScreenState === 'approved' && payoutResolution ? (
                <View style={styles.payoutSubmittedContent}>
                  <View style={styles.payoutSuccessIcon}>
                    <Ionicons name="checkmark-done" size={78} color="#43f27b" />
                  </View>
                  <Text style={styles.payoutSuccessTitle}>Payment Successful</Text>
                  <Text style={styles.payoutSuccessDescription}>
                    Aapka payment approve aur successfully process kar diya gaya hai.
                  </Text>
                  {payoutResolution.amount > 0 ? (
                    <Text style={styles.payoutSuccessAmount}>
                      {formatMonetizationAmount(payoutResolution.amount, monetization.currency)} paid
                    </Text>
                  ) : null}
                  <View style={styles.payoutInfoCard}>
                    <Ionicons name="checkmark-circle-outline" size={26} color="#43f27b" />
                    <Text style={styles.payoutInfoText}>
                      {payoutResolution.reason
                        ? payoutResolution.reason
                        : 'Payment aapke selected UPI ID / Bank account mein bhej diya gaya hai.'}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.payoutBackButton}
                    onPress={() => {
                      void dismissResolvedPayout();
                      setPayoutScreen(false);
                    }}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.payoutBackButtonText}>Close</Text>
                  </TouchableOpacity>
                </View>
              ) : activePayoutScreenState === 'rejected' && payoutResolution ? (
                <View style={styles.payoutSubmittedContent}>
                  <View style={styles.payoutRejectedIcon}>
                    <Ionicons name="close" size={82} color="#f87171" />
                  </View>
                  <Text style={styles.payoutSuccessTitle}>Payment Rejected</Text>
                  <Text style={styles.payoutSuccessDescription}>
                    Aapka payout request reject kar diya gaya hai.
                  </Text>
                  {payoutResolution.amount > 0 ? (
                    <Text style={styles.payoutRejectedAmount}>
                      {formatMonetizationAmount(payoutResolution.amount, monetization.currency)} rejected
                    </Text>
                  ) : null}
                  <View style={styles.payoutRejectedReasonCard}>
                    <View style={styles.payoutRejectedReasonHeader}>
                      <Ionicons name="alert-circle-outline" size={22} color="#f87171" />
                      <Text style={styles.payoutRejectedReasonTitle}>Rejection Reason (Admin)</Text>
                    </View>
                    <Text style={styles.payoutRejectedReasonText}>
                      {payoutResolution.reason ||
                        'Payment details verify nahi ho sake. Kripya sahi details ke saath dobara try karein.'}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.payoutBackButton}
                    onPress={() => {
                      void dismissResolvedPayout();
                      setPayoutScreen(false);
                    }}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.payoutBackButtonText}>Close</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={styles.payoutSubmittedContent}>
                  <View style={styles.payoutSuccessIcon}>
                    <Ionicons name="checkmark" size={82} color="#43f27b" />
                  </View>
                  <Text style={styles.payoutSuccessTitle}>Payout Submitted</Text>
                  <Text style={styles.payoutSuccessDescription}>
                    Your payout request has been submitted successfully.
                  </Text>
                  {payoutSubmittedAmount > 0 ? (
                    <Text style={styles.payoutSuccessAmount}>
                      {formatMonetizationAmount(payoutSubmittedAmount, monetization.currency)} requested
                    </Text>
                  ) : null}
                  <View style={styles.payoutWaitCard}>
                    <Ionicons name="time-outline" size={38} color="#43f27b" />
                    <View>
                      <Text style={styles.payoutWaitLabel}>Please wait up to</Text>
                      <Text style={styles.payoutWaitAmount}>72 hours</Text>
                      <Text style={styles.payoutCountdown}>
                        Time remaining: {formatPayoutRemaining(payoutRemainingMs)}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.payoutInfoCard}>
                    <Ionicons name="information-circle-outline" size={28} color="#f1f1f1" />
                    <Text style={styles.payoutInfoText}>
                      Aap 72 hours complete hone ke baad hi dobara payout request kar sakte hain. Tab tak aapka payment processing mein rahega.
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.payoutBackButton}
                    onPress={() => {
                      setPayoutScreen(false);
                    }}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.payoutBackButtonText}>Back to Monetization</Text>
                  </TouchableOpacity>
                </View>
              )
            ) : payoutSetupScreen ? (
              <InstagramPayoutSetup
                initialData={payoutSetup}
                defaultEmail={appAuth.currentUser?.email || ''}
                step={payoutSetupStep}
                onStepChange={setPayoutSetupStep}
                onSaveComplete={async (savedData) => {
                  try {
                    const normalizedMethod =
                      savedData.method === 'bank' || savedData.method === 'bank_transfer'
                        ? 'bank_transfer'
                        : savedData.method === 'phonepe'
                          ? 'phonepe'
                          : 'upi';
                    await saveMastiBasePayoutSetup({
                      method: normalizedMethod,
                      originalName: savedData.panName,
                      accountHolderName: savedData.accountHolderName || savedData.panName,
                      upiId: savedData.upiId,
                      phonepeUpiId: normalizedMethod === 'phonepe' ? savedData.upiId : undefined,
                      bankName: savedData.bankName,
                      accountNumber: savedData.accountNumber,
                      ifsc: savedData.ifscCode,
                      panNumber: savedData.panNumber,
                      mobileNumber: savedData.phoneNumber,
                      gmailAddress: savedData.email,
                      country: savedData.country,
                      state: savedData.state,
                      district: savedData.district || savedData.postOffice,
                      post: savedData.postOffice,
                      zipCode: savedData.zipCode,
                    });
                    await persistPayoutSetup(savedData);
                    setPayoutSetupScreen(false);
                    setPayoutSetupStep(1);
                    setPayoutScreen(true);
                    void loadMonetization(false);
                    showSuccessToast('Payout account saved! Now you can request withdrawal.');
                  } catch (err: any) {
                    Alert.alert(
                      'Payout Setup Error',
                      err?.message || 'Could not save payout setup to MastiBase. Please try again.',
                    );
                  }
                }}
              />
            ) : payoutScreen && payoutScreenMode === 'details' ? (
              <>
                <Text style={styles.payoutDetailsSectionTitle}>Payout Details</Text>

                {isPayoutSetupComplete(payoutSetup) ? (
                  <View style={styles.payoutAccountCard}>
                    <View style={styles.payoutAccountHeader}>
                      <View style={styles.payoutAccountBadgeRow}>
                        <View style={styles.payoutAccountIcon}>
                          <Ionicons
                            name={
                              payoutSetup.method === 'upi' || payoutSetup.method === 'phonepe'
                                ? 'phone-portrait-outline'
                                : 'business-outline'
                            }
                            size={23}
                            color="#ffffff"
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.payoutAccountTitle}>
                            {payoutSetup.method === 'phonepe'
                              ? 'PhonePe'
                              : payoutSetup.method === 'upi'
                                ? 'UPI ID'
                                : payoutSetup.bankName || 'Bank Account'}
                          </Text>
                          <Text style={styles.payoutAccountSub}>
                            {payoutSetup.method === 'upi' || payoutSetup.method === 'phonepe'
                              ? payoutSetup.upiId
                              : `${maskAccountNumber(payoutSetup.accountNumber)} • ${payoutSetup.ifscCode}`}
                          </Text>
                        </View>
                      </View>
                      <TouchableOpacity
                        onPress={() => {
                          setPayoutSetupStep(2);
                          setPayoutSetupScreen(true);
                        }}
                        hitSlop={8}
                        style={styles.payoutAccountEditBtn}
                      >
                        <Text style={styles.payoutAccountEditText}>Change</Text>
                      </TouchableOpacity>
                    </View>

                    <View style={styles.payoutAccountMetaRow}>
                      <View style={styles.payoutAccountVerifiedPill}>
                        <Ionicons name="shield-checkmark" size={13} color="#4ade80" />
                        <Text style={styles.payoutAccountVerifiedText}>
                          PAN: {maskPanNumber(payoutSetup.panNumber)}
                        </Text>
                      </View>
                      <TouchableOpacity
                        onPress={() => {
                          setPayoutSetupStep(1);
                          setPayoutSetupScreen(true);
                        }}
                        hitSlop={8}
                      >
                        <Text style={styles.payoutAccountEditInfoLink}>
                          Edit PAN &amp; Address
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ) : (
                  <View style={styles.payoutSetupEmptyCard}>
                    <Ionicons name="wallet-outline" size={32} color="#60a5fa" />
                    <Text style={styles.payoutSetupEmptyTitle}>No payout details added</Text>
                    <Text style={styles.payoutSetupEmptySub}>
                      Set up your PAN card, address, and PhonePe / UPI ID or Bank Account to view your payout details.
                    </Text>
                    <TouchableOpacity
                      style={styles.payoutSetupEmptyBtn}
                      onPress={() => {
                        setPayoutSetupStep(1);
                        setPayoutSetupScreen(true);
                      }}
                      activeOpacity={0.85}
                    >
                      <Text style={styles.payoutSetupEmptyBtnText}>Set Up Payout Account</Text>
                    </TouchableOpacity>
                  </View>
                )}

                <Text style={[styles.payoutDetailsSectionTitle, { marginTop: 8 }]}>
                  Transaction History
                </Text>

                {payoutHistory.length > 0 ? (
                  <View style={styles.payoutHistoryCard}>
                    {payoutHistory.map((tx, idx) => {
                      const isApproved = tx.status === 'approved';
                      const isRejected = tx.status === 'rejected';
                      const statusColor = isApproved
                        ? '#4ade80'
                        : isRejected
                          ? '#f87171'
                          : '#60a5fa';
                      const statusBg = isApproved
                        ? 'rgba(74, 222, 128, 0.14)'
                        : isRejected
                          ? 'rgba(248, 113, 113, 0.14)'
                          : 'rgba(96, 165, 250, 0.14)';
                      const statusText = isApproved
                        ? 'Approved'
                        : isRejected
                          ? 'Rejected'
                          : 'Pending';

                      return (
                        <View
                          key={tx.id}
                          style={[
                            styles.payoutHistoryRow,
                            idx < payoutHistory.length - 1 && styles.payoutHistoryRowBorder,
                          ]}
                        >
                          <View style={[styles.payoutHistoryIcon, { backgroundColor: statusBg }]}>
                            <Ionicons
                              name={
                                isApproved
                                  ? 'checkmark-circle'
                                  : isRejected
                                    ? 'close-circle'
                                    : 'time'
                              }
                              size={20}
                              color={statusColor}
                            />
                          </View>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <View style={styles.payoutHistoryTopLine}>
                              <Text style={styles.payoutHistoryAmount}>
                                {formatMonetizationAmount(tx.amount, tx.currency || monetization.currency)}
                              </Text>
                              <View style={[styles.payoutStatusBadge, { backgroundColor: statusBg }]}>
                                <Text style={[styles.payoutStatusBadgeText, { color: statusColor }]}>
                                  {statusText}
                                </Text>
                              </View>
                            </View>
                            <Text style={styles.payoutHistoryDest} numberOfLines={1}>
                              {tx.method === 'phonepe' ? 'PhonePe' : tx.method === 'upi' ? 'UPI ID' : 'Bank Account'} • {tx.destination}
                            </Text>
                            <Text style={styles.payoutHistoryDate}>
                              {formatPayoutTxDate(tx.submittedAt)}
                            </Text>
                            {isRejected && tx.reason ? (
                              <Text style={styles.payoutHistoryReason}>
                                Reason: {tx.reason}
                              </Text>
                            ) : null}
                          </View>
                        </View>
                      );
                    })}
                  </View>
                ) : (
                  <View style={styles.payoutHistoryEmptyCard}>
                    <Ionicons name="receipt-outline" size={30} color="#71717a" />
                    <Text style={styles.payoutHistoryEmptyTitle}>No transactions yet</Text>
                    <Text style={styles.payoutHistoryEmptySub}>
                      Your payout and withdrawal transactions will appear here.
                    </Text>
                  </View>
                )}
              </>
            ) : payoutScreen ? (
              <>
                <Text style={styles.payoutScreenIntro}>
                  Withdraw your available balance using your verified payout account.
                </Text>

                {/* Saved Instagram-style Payout Account Card */}
                <View style={styles.payoutAccountCard}>
                  <View style={styles.payoutAccountHeader}>
                    <View style={styles.payoutAccountBadgeRow}>
                      <View style={styles.payoutAccountIcon}>
                        <Ionicons
                          name={
                            payoutMethod === 'upi' || payoutMethod === 'phonepe'
                              ? 'phone-portrait-outline'
                              : 'business-outline'
                          }
                          size={23}
                          color="#ffffff"
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.payoutAccountTitle}>
                          {payoutMethod === 'phonepe'
                            ? 'PhonePe'
                            : payoutMethod === 'upi'
                              ? 'UPI ID'
                              : payoutSetup.bankName || bankName || 'Bank Account'}
                        </Text>
                        <Text style={styles.payoutAccountSub}>
                          {payoutMethod === 'upi' || payoutMethod === 'phonepe'
                            ? upiId || payoutSetup.upiId
                            : `${maskAccountNumber(accountNumber || payoutSetup.accountNumber)} • ${ifscCode || payoutSetup.ifscCode}`}
                        </Text>
                      </View>
                    </View>
                    <TouchableOpacity
                      onPress={() => {
                        setPayoutSetupStep(2);
                        setPayoutSetupScreen(true);
                      }}
                      hitSlop={8}
                      style={styles.payoutAccountEditBtn}
                    >
                      <Text style={styles.payoutAccountEditText}>Change</Text>
                    </TouchableOpacity>
                  </View>
                  <View style={styles.payoutAccountMetaRow}>
                    <View style={styles.payoutAccountVerifiedPill}>
                      <Ionicons name="shield-checkmark" size={13} color="#4ade80" />
                      <Text style={styles.payoutAccountVerifiedText}>
                        PAN: {maskPanNumber(payoutSetup.panNumber)}
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => {
                        setPayoutSetupStep(1);
                        setPayoutSetupScreen(true);
                      }}
                      hitSlop={8}
                    >
                      <Text style={styles.payoutAccountEditInfoLink}>
                        Edit PAN &amp; Address
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {(() => {
                  const minRequiredBalance = Math.max(500, monetization.minPayoutAmount || 0);
                  const isBalanceEligible = monetization.available >= minRequiredBalance;
                  return (
                    <>
                      <View style={styles.payoutBalanceCard}>
                        <Text style={styles.payoutBalanceLabel}>Available balance</Text>
                        <Text style={styles.payoutBalanceAmount}>
                          {formatMonetizationAmount(monetization.available, monetization.currency)}
                        </Text>
                      </View>

                      {!isBalanceEligible ? (
                        <View style={styles.payoutThresholdBanner}>
                          <Ionicons name="lock-closed" size={18} color="#f59e0b" style={{ marginTop: 1 }} />
                          <View style={{ flex: 1 }}>
                            <Text style={styles.payoutThresholdTitle}>
                              Minimum {formatMonetizationAmount(minRequiredBalance, monetization.currency)} Required
                            </Text>
                            <Text style={styles.payoutThresholdSub}>
                              Abhi balance {formatMonetizationAmount(minRequiredBalance, monetization.currency)} se kam hai. Jab tak balance {formatMonetizationAmount(minRequiredBalance, monetization.currency)} ya usse upar nahi hoga, aap payout request nahi bhej sakte.
                            </Text>
                          </View>
                        </View>
                      ) : null}

                      <Text style={styles.fieldLabel}>Payout amount</Text>
                      <TextInput
                        value={isBalanceEligible ? payoutAmount : ''}
                        onChangeText={setPayoutAmount}
                        placeholder={
                          isBalanceEligible
                            ? 'Enter amount'
                            : `Minimum ${formatMonetizationAmount(minRequiredBalance, monetization.currency)} required`
                        }
                        placeholderTextColor="#777"
                        keyboardType="decimal-pad"
                        editable={isBalanceEligible}
                        style={[styles.input, !isBalanceEligible && styles.payoutInputDisabled]}
                      />
                      <Text style={styles.payoutHint}>
                        Minimum withdrawal:{' '}
                        {formatMonetizationAmount(minRequiredBalance, monetization.currency)}
                      </Text>
                      <TouchableOpacity
                        style={[
                          styles.payoutRequestButton,
                          (payoutSubmitting || !isBalanceEligible) && styles.payoutRequestButtonDisabled,
                        ]}
                        onPress={submitPayout}
                        disabled={payoutSubmitting || !isBalanceEligible}
                      >
                        <Text
                          style={[
                            styles.payoutRequestButtonText,
                            !isBalanceEligible && styles.payoutRequestButtonTextDisabled,
                          ]}
                        >
                          {payoutSubmitting
                            ? 'Sending Request…'
                            : !isBalanceEligible
                              ? `Minimum ${formatMonetizationAmount(minRequiredBalance, monetization.currency)} Required`
                              : payoutMethod === 'phonepe'
                                ? 'Request PhonePe Payout'
                                : payoutMethod === 'upi'
                                  ? 'Request UPI Payout'
                                  : 'Request Bank Payout'}
                        </Text>
                      </TouchableOpacity>
                    </>
                  );
                })()}
              </>
            ) : (
              <>
                {(() => {
                  const openWithdrawFlow = () => {
                    setPayoutScreenMode('withdraw');
                    const syncResolution = readStoredPayoutResolutionSync();
                    if (syncResolution) {
                      setPayoutResolution(syncResolution);
                      setPayoutSetupScreen(false);
                      setPayoutScreen(true);
                      return;
                    }
                    if (payoutResolution) {
                      setPayoutSetupScreen(false);
                      setPayoutScreen(true);
                      return;
                    }
                    const syncLock = readStoredPayoutLockSync();
                    if (syncLock && syncLock.processAfter > Date.now()) {
                      applyPayoutLock(syncLock);
                      setPayoutSetupScreen(false);
                      setPayoutScreen(true);
                      return;
                    }
                    if (payoutLockActive) {
                      setPayoutSetupScreen(false);
                      setPayoutScreen(true);
                      return;
                    }
                    if (!userMonetizationActive) {
                      Alert.alert(
                        'Monetization Off',
                        monetization.statusMessage ||
                          'Monetization is currently turned OFF for your account. Payouts are currently blocked.',
                      );
                      return;
                    }
                    const latestSetup = isPayoutSetupComplete(payoutSetup)
                      ? payoutSetup
                      : readStoredPayoutSetupSync();
                    if (!isPayoutSetupComplete(latestSetup)) {
                      setPayoutSetupStep(1);
                      setPayoutSetupScreen(true);
                      setPayoutScreen(true);
                      return;
                    }
                    applyPayoutSetupFields(latestSetup);
                    setPayoutSetupScreen(false);
                    setPayoutScreen(true);
                  };

                  const openPayoutDetailsFlow = () => {
                    if (!userMonetizationActive && !payoutLockActive && !payoutResolution) {
                      Alert.alert(
                        'Monetization Off',
                        monetization.statusMessage ||
                          'Monetization is currently turned OFF for your account. Payouts are currently blocked.',
                      );
                      return;
                    }
                    const latestSetup = isPayoutSetupComplete(payoutSetup)
                      ? payoutSetup
                      : readStoredPayoutSetupSync();
                    if (!isPayoutSetupComplete(latestSetup)) {
                      setPayoutScreenMode('details');
                      setPayoutSetupStep(1);
                      setPayoutSetupScreen(true);
                      setPayoutScreen(true);
                      return;
                    }
                    applyPayoutSetupFields(latestSetup);
                    setPayoutScreenMode('details');
                    setPayoutSetupScreen(false);
                    setPayoutScreen(true);
                    void loadMonetization(false);
                  };

                  return (
                    <>
                      {userMonetizationActive ? (() => {
                        const liveEarningsAmount = Math.max(monetization.total, monetization.available);
                        return (
                          <TotalEarningsCard
                            formattedAmount={formatMonetizationAmount(
                              liveEarningsAmount,
                              monetization.currency,
                            )}
                            amountValue={liveEarningsAmount}
                            currency={monetization.currency}
                            onPressWithdraw={openWithdrawFlow}
                          />
                        );
                      })() : (
                        <View style={styles.monetizationLockedBannerCard}>
                          <View style={styles.monetizationLockedIconWrap}>
                            <Ionicons name="lock-closed" size={22} color="#f87171" />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.monetizationLockedTitle}>Monetization Disabled</Text>
                            <Text style={styles.monetizationLockedSub}>
                              Jab tak aapka monetization enable nahi hota, tab tak balance aur earning count nahi dikhega. Monetization ON hote hi earning count shuru ho jayega.
                            </Text>
                          </View>
                        </View>
                      )}

                      <View style={[styles.listCard, { marginBottom: 18 }]}>
                        <TouchableOpacity
                          style={styles.earningsSummaryRow}
                          onPress={openPayoutDetailsFlow}
                          activeOpacity={0.7}
                        >
                          <View style={styles.earningsSummaryRowLeft}>
                            <Text style={styles.earningsSummaryRowLabel}>Payouts</Text>
                            {payoutResolution?.status === 'approved' ? (
                              <Text style={[styles.earningsSummaryStatus, styles.earningsSummaryStatusActive]}>
                                Payment Successful
                              </Text>
                            ) : payoutResolution?.status === 'rejected' ? (
                              <Text style={[styles.earningsSummaryStatus, { color: '#f87171' }]}>
                                Payment Rejected
                              </Text>
                            ) : payoutLockActive ? (
                              <Text style={[styles.earningsSummaryStatus, styles.earningsSummaryStatusActive]}>
                                72h wait • {formatPayoutRemaining(payoutRemainingMs)}
                              </Text>
                            ) : null}
                          </View>
                          <View style={styles.earningsSummaryRowRight}>
                            <Text
                              style={[
                                styles.earningsSummaryRowStatusRight,
                                (userMonetizationActive || payoutLockActive || payoutResolution?.status === 'approved') &&
                                  styles.earningsSummaryStatusActive,
                                ((!userMonetizationActive && !payoutLockActive) ||
                                  payoutResolution?.status === 'rejected') && { color: '#f87171' },
                              ]}
                            >
                              {payoutResolution?.status === 'approved'
                                ? 'Paid'
                                : payoutResolution?.status === 'rejected'
                                  ? 'Rejected'
                                  : payoutLockActive
                                    ? 'Pending'
                                    : userMonetizationActive
                                      ? (isPayoutSetupComplete(payoutSetup) ? 'Active' : 'Set up')
                                      : 'Off'}
                            </Text>
                            {!userMonetizationActive && !payoutLockActive && !payoutResolution ? (
                              <Ionicons name="lock-closed" size={17} color="#f87171" />
                            ) : null}
                            <Ionicons name="chevron-forward" size={19} color="#9ca3af" />
                          </View>
                        </TouchableOpacity>
                      </View>
                    </>
                  );
                })()}

                <Text style={styles.monetizationGroupTitle}>Ways you can earn</Text>
                <View style={styles.listCard}>
                  <MonetizationOption
                    icon="film-outline"
                    customIcon="view_rewards"
                    title="Reel Play Rewards"
                    description="Earn money based on the views your reels get."
                    active={monetization.viewfundEnabled}
                    locked={!monetization.viewfundEnabled}
                    onPress={() => {
                      if (monetization.viewfundEnabled) {
                        openMonetizationSubScreen(() => setViewRewardsScreen(true));
                      } else {
                        openMonetizationSubScreen(() => setCriteriaTool(VIEWFUND_DETAILS));
                      }
                    }}
                  />
                  <View style={styles.dividerFull} />

                  <MonetizationOption
                    icon="sparkles-outline"
                    customIcon="bonus"
                    title="Bonus & Challenges"
                    description={
                      creatorChallenges.length > 0
                        ? `${creatorChallenges.length} creator challenge${creatorChallenges.length === 1 ? '' : 's'} & extra bonuses.`
                        : 'Extra bonus rewards & creator challenges.'
                    }
                    rightValue={
                      userMonetizationActive && monetization.bonusAmount > 0
                        ? `+${formatMonetizationAmount(monetization.bonusAmount, monetization.currency)}`
                        : creatorChallenges.length > 0
                          ? `${creatorChallenges.length} ${creatorChallenges.length === 1 ? 'Challenge' : 'Challenges'}`
                          : undefined
                    }
                    active={userMonetizationActive || creatorChallenges.length > 0}
                    locked={!userMonetizationActive && monetization.bonusAmount <= 0 && creatorChallenges.length === 0}
                    onPress={() => openMonetizationSubScreen(() => setBonusScreen(true))}
                  />
                  <View style={styles.dividerFull} />

                  <MonetizationOption
                    icon="gift-outline"
                    customIcon="gifts"
                    title="Gifts"
                    description="Receive gifts from your fans."
                    active={starsEligible}
                    locked={!starsEligible}
                    onPress={() => openMonetizationSubScreen(() => setCriteriaTool(MONETIZATION_CRITERIA.gifts))}
                  />
                  <View style={styles.dividerFull} />

                  <MonetizationOption
                    icon="ribbon-outline"
                    customIcon="subscriptions"
                    title="Subscriptions"
                    description="Earn recurring income from fans who subscribe."
                    active={subscriptionsEligible}
                    locked={!subscriptionsEligible}
                    onPress={() => openMonetizationSubScreen(() => setCriteriaTool(MONETIZATION_CRITERIA.subscriptions))}
                  />
                  <View style={styles.dividerFull} />

                  <MonetizationOption
                    icon="medal-outline"
                    customIcon="badges"
                    title="Badges"
                    description="Earn money when your fans send you badges on live."
                    active={badgesEligible}
                    locked={!badgesEligible}
                    onPress={() => openMonetizationSubScreen(() => setCriteriaTool(MONETIZATION_CRITERIA.badges))}
                  />
                </View>
              </>
            )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ── View Rewards earnings screen ── */}
      <Modal
        visible={viewRewardsScreen}
        animationType="slide"
        transparent={false}
        presentationStyle="fullScreen"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => closeMonetizationSubScreen(() => setViewRewardsScreen(false))}
      >
        <View style={styles.monetizationScreen}>
          <View style={[styles.header, { paddingTop: Math.max(14, insets.top + 8) }]}>
            <View style={styles.settingsHeaderRow}>
              <Pressable
                style={styles.settingsCleanBackBtn}
                onPress={() => closeMonetizationSubScreen(() => setViewRewardsScreen(false))}
                hitSlop={10}
                accessibilityLabel="Back to monetization"
              >
                <Ionicons name="arrow-back" size={24} color="#ffffff" />
              </Pressable>
              <Text style={[styles.settingsCleanHeaderTitle, { flex: 1 }]} numberOfLines={1}>
                Reel Play Rewards
              </Text>
              <Pressable
                style={styles.cleanHeaderRightBtn}
                onPress={() =>
                  Alert.alert(
                    'Reel Play Rewards',
                    'हर reel की eligible views के आधार पर मिलने वाली earning, date/time और status यहाँ दिखाई देते हैं।',
                  )
                }
                hitSlop={10}
                accessibilityLabel="About Reel Play Rewards"
              >
                <Ionicons name="information-circle-outline" size={24} color="#ffffff" />
              </Pressable>
            </View>
          </View>
          {subScreenLoading ? (
            <View style={styles.monetizationState}>
              <ActivityIndicator size="large" color="#ffffff" />
            </View>
          ) : (
            <ViewRewardsDetails
              records={earningRecords}
              totalEarned={monetization.total}
              availableBalance={monetization.available}
              monetizedViews={monetization.monetizedViews}
              totalViewsCount={monetization.totalViews}
              rewardViewsTarget={monetization.rewardViewsTarget}
              rewardAmount={monetization.rewardAmount}
              perViewEarning={monetization.perViewEarning}
              currency={monetization.currency}
              enabled={monetization.viewfundEnabled}
            />
          )}
        </View>
      </Modal>

      {/* ── Bonus earnings screen ── */}
      <Modal
        visible={bonusScreen}
        animationType="slide"
        transparent={false}
        presentationStyle="fullScreen"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => closeMonetizationSubScreen(() => setBonusScreen(false))}
      >
        <View style={styles.monetizationScreen}>
          <View style={[styles.header, { paddingTop: Math.max(14, insets.top + 8) }]}>
            <View style={styles.settingsHeaderRow}>
              <Pressable
                style={styles.settingsCleanBackBtn}
                onPress={() => closeMonetizationSubScreen(() => setBonusScreen(false))}
                hitSlop={10}
                accessibilityLabel="Back to monetization"
              >
                <Ionicons name="arrow-back" size={24} color="#ffffff" />
              </Pressable>
              <Text style={[styles.settingsCleanHeaderTitle, { flex: 1 }]} numberOfLines={1}>
                Bonus & Challenges
              </Text>
              <Pressable
                style={styles.cleanHeaderRightBtn}
                onPress={() =>
                  Alert.alert(
                    'Bonus & Challenges',
                    'Creator challenges, verification status और Masti Video admin द्वारा मिला bonus इतिहास यहाँ दिखाई देता है।',
                  )
                }
                hitSlop={10}
                accessibilityLabel="About Bonus"
              >
                <Ionicons name="information-circle-outline" size={24} color="#ffffff" />
              </Pressable>
            </View>
          </View>
          {subScreenLoading ? (
            <View style={styles.monetizationState}>
              <ActivityIndicator size="large" color="#ffffff" />
            </View>
          ) : (
            <BonusDetails
              records={bonusRecords}
              walletTransactions={walletTransactions}
              challenges={creatorChallenges}
              verifyingChallengeId={verifyingChallengeId}
              onVerifyChallenge={(cid) => { void handleVerifyChallenge(cid); }}
              bonusTotal={monetization.bonusAmount}
              availableBalance={monetization.available}
              bonusNote={monetization.bonusNote}
              lastBonusAt={monetization.lastBonusAt}
              currency={monetization.currency}
              enabled={userMonetizationActive || monetization.bonusAmount > 0 || creatorChallenges.length > 0}
              monetizationActive={userMonetizationActive}
            />
          )}
        </View>
      </Modal>

      {/* ── Monetization Criteria Modal ── */}
      <Modal
        visible={criteriaTool !== null}
        animationType="slide"
        transparent={false}
        presentationStyle="fullScreen"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => closeMonetizationSubScreen(() => setCriteriaTool(null))}
      >
        <View style={styles.monetizationScreen}>
          <View style={[styles.header, { paddingTop: Math.max(14, insets.top + 8) }]}>
            <View style={styles.settingsHeaderRow}>
              <Pressable
                style={styles.settingsCleanBackBtn}
                onPress={() => closeMonetizationSubScreen(() => setCriteriaTool(null))}
                hitSlop={10}
              >
                <Ionicons name="chevron-back" size={24} color="#ffffff" />
              </Pressable>
              <Text style={[styles.settingsCleanHeaderTitle, { flex: 1 }]} numberOfLines={1}>
                {criteriaTool?.title ?? 'Eligibility'}
              </Text>
            </View>
          </View>
          {subScreenLoading ? (
            <View style={styles.monetizationState}>
              <ActivityIndicator size="large" color="#ffffff" />
            </View>
          ) : criteriaTool ? (
            <MonetizationCriteriaDetails
              criteria={criteriaTool}
              followerCount={followerCount}
              viewfundEnabled={monetization.viewfundEnabled}
              viewfundRate={monetization.viewfundRate}
              currency={monetization.currency}
              monetizationEnabled={userMonetizationActive}
              monetizationStatusMessage={monetization.statusMessage}
            />
          ) : null}
        </View>
      </Modal>

      {/* ── Privacy Modal ── */}
      <Modal
        visible={privacyModal}
        animationType="slide"
        transparent={false}
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setPrivacyModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalSheet, { paddingTop: modalTopInset }]}>
            <View style={styles.settingsHeaderRow}>
              <Pressable onPress={() => setPrivacyModal(false)} style={styles.settingsCleanBackBtn} hitSlop={10}>
                <Ionicons name="chevron-back" size={24} color="#ffffff" />
              </Pressable>
              <Text style={[styles.settingsCleanHeaderTitle, { flex: 1 }]}>Privacy</Text>
            </View>
            <Text style={[styles.modalSub, { marginTop: 12 }]}>Control who can see your content</Text>

            <View style={styles.listCard}>
              <View style={[styles.toggleRow, { paddingHorizontal: 16 }]}>
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <Text style={styles.toggleLabel}>Private Account</Text>
                  <Text style={styles.toggleSub}>Only followers can see your videos</Text>
                </View>
                <Switch
                  value={privateAccount}
                  onValueChange={setPrivateAccount}
                  trackColor={{ false: '#333', true: '#7c3aed' }}
                  thumbColor="#fff"
                />
              </View>
              <View style={styles.dividerFull} />
              <View style={[styles.toggleRow, { paddingHorizontal: 16 }]}>
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <Text style={styles.toggleLabel}>Allow Comments</Text>
                  <Text style={styles.toggleSub}>Let others comment on your videos</Text>
                </View>
                <Switch
                  value={allowComments}
                  onValueChange={setAllowComments}
                  trackColor={{ false: '#333', true: '#7c3aed' }}
                  thumbColor="#fff"
                />
              </View>
              <View style={styles.dividerFull} />
              <View style={[styles.toggleRow, { paddingHorizontal: 16 }]}>
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <Text style={styles.toggleLabel}>Show Activity Status</Text>
                  <Text style={styles.toggleSub}>Let others see when you're active</Text>
                </View>
                <Switch
                  value={showActivity}
                  onValueChange={setShowActivity}
                  trackColor={{ false: '#333', true: '#7c3aed' }}
                  thumbColor="#fff"
                />
              </View>
              <View style={styles.dividerFull} />
              <TouchableOpacity
                style={[styles.toggleRow, { paddingHorizontal: 16, paddingVertical: 15 }]}
                onPress={openOfficialPrivacyPolicy}
                activeOpacity={0.75}
              >
                <View style={{ flex: 1, paddingRight: 10 }}>
                  <Text style={styles.toggleLabel}>Privacy Policy</Text>
                  <Text style={[styles.toggleSub, { color: '#2585f4' }]} numberOfLines={1}>
                    {OFFICIAL_PRIVACY_POLICY_URL}
                  </Text>
                </View>
                <Ionicons name="open-outline" size={18} color="#2585f4" />
              </TouchableOpacity>
            </View>
            <TouchableOpacity
              style={styles.modalSaveBtn}
              onPress={() => {
                setPrivacyModal(false);
                showSuccessToast('Privacy settings updated!');
              }}
            >
              <Text style={styles.modalSaveTxt}>Save Changes</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── Video Quality Modal ── */}
      <Modal
        visible={videoQualityModal}
        animationType="slide"
        transparent={false}
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setVideoQualityModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalSheet, { paddingTop: modalTopInset }]}>
            <View style={styles.settingsHeaderRow}>
              <Pressable
                onPress={() => setVideoQualityModal(false)}
                hitSlop={10}
                style={styles.settingsCleanBackBtn}
              >
                <Ionicons name="chevron-back" size={24} color="#ffffff" />
              </Pressable>
              <Text style={[styles.settingsCleanHeaderTitle, { flex: 1 }]}>Video Quality</Text>
            </View>
            <Text style={[styles.modalSub, { marginTop: 12 }]}>
              Select video playback quality preference for your feed
            </Text>

            <View style={styles.card}>
              {(
                [
                  {
                    mode: 'high' as VideoQualityMode,
                    title: 'High Quality',
                    subtitle: '720p – 1080p Full HD • Sabse clear quality (zyada data use hoga)',
                    icon: 'sparkles-outline' as const,
                  },
                  {
                    mode: 'low' as VideoQualityMode,
                    title: 'Low Quality',
                    subtitle: '240p – 360p • Kam MB kharch aur fast loading',
                    icon: 'speedometer-outline' as const,
                  },
                  {
                    mode: 'auto' as VideoQualityMode,
                    title: 'Auto (Recommended)',
                    subtitle: '4G: 360p–480p • 5G: 720p–1080p (Network ke hisab se)',
                    icon: 'flash-outline' as const,
                  },
                ]
              ).map((opt, idx, arr) => {
                const selected = videoQualityMode === opt.mode;
                return (
                  <React.Fragment key={opt.mode}>
                    <TouchableOpacity
                      style={styles.dataOption}
                      activeOpacity={0.75}
                      onPress={() => {
                        setVideoQualityModeState(opt.mode);
                        setVideoQualityMode(opt.mode);
                        if (opt.mode === 'high') {
                          setDataSaverEnabled(false);
                        }
                        showSuccessToast(`Video Quality set to ${opt.title}`);
                      }}
                    >
                      <View style={styles.dataOptionIcon}>
                        <Ionicons name={opt.icon} size={23} color="#ffffff" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.dataOptionLabel}>{opt.title}</Text>
                        <Text style={styles.dataOptionSub}>{opt.subtitle}</Text>
                      </View>
                      <View style={[styles.settingsRadio, selected && styles.settingsRadioSelected]}>
                        {selected && <View style={styles.settingsRadioDot} />}
                      </View>
                    </TouchableOpacity>
                    {idx < arr.length - 1 && <View style={styles.divider} />}
                  </React.Fragment>
                );
              })}

              <View style={styles.dataPolicyNote}>
                <Text style={styles.dataPolicyNoteText}>
                  {`Current Network: ${networkPolicy.networkGeneration.toUpperCase()} • Playing in ${networkPolicy.targetQuality} (${networkPolicy.minQuality}–${networkPolicy.maxQuality})`}
                </Text>
              </View>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Blocked Accounts Modal ── */}
      <Modal
        visible={blockedAccountsModal}
        animationType="slide"
        transparent={false}
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setBlockedAccountsModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.blockedAccountsSheet, { paddingTop: modalTopInset }]}>
            <View style={styles.settingsHeaderRow}>
              <Pressable
                onPress={() => setBlockedAccountsModal(false)}
                hitSlop={10}
                style={styles.settingsCleanBackBtn}
              >
                <Ionicons name="chevron-back" size={24} color="#ffffff" />
              </Pressable>
              <Text style={[styles.settingsCleanHeaderTitle, { flex: 1 }]}>Blocked Accounts</Text>
            </View>
            <Text style={[styles.modalSub, { marginTop: 12 }]}>
              Accounts you block won't be able to interact with you.
            </Text>

            {blockedAccountsLoading ? (
              <View style={[styles.card, styles.blockedAccountsState]}>
                <ActivityIndicator color="#a855f7" />
                <Text style={styles.blockedAccountsStateText}>Loading blocked accounts…</Text>
              </View>
            ) : blockedAccountsError ? (
              <View style={[styles.card, styles.blockedAccountsState]}>
                <Ionicons name="alert-circle-outline" size={34} color="#ff6b6b" />
                <Text style={styles.blockedAccountsStateText}>{blockedAccountsError}</Text>
                <TouchableOpacity
                  style={styles.secondaryBtn}
                  onPress={() => void loadBlockedAccounts()}
                >
                  <Text style={styles.secondaryBtnText}>Try Again</Text>
                </TouchableOpacity>
              </View>
            ) : blockedAccounts.length === 0 ? (
              <View style={[styles.card, styles.blockedAccountsState]}>
                <Ionicons name="ban-outline" size={42} color="#71717a" />
                <Text style={styles.blockedAccountsEmptyTitle}>No blocked accounts</Text>
                <Text style={styles.blockedAccountsStateText}>
                  Aapne abhi kisi account ko block nahi kiya hai.
                </Text>
              </View>
            ) : (
              <ScrollView
                style={styles.blockedAccountsScroll}
                showsVerticalScrollIndicator={false}
              >
                <View style={styles.listCard}>
                  {blockedAccounts.map((account, index) => {
                    const name =
                      account.blockedName || displayBlockedHandle(account) || 'Masti Video user';
                    const handle = displayBlockedHandle(account);
                    return (
                      <View
                        key={account.id}
                        style={[
                          styles.blockedAccountRow,
                          { paddingHorizontal: 14 },
                          index < blockedAccounts.length - 1 && styles.listItemBorder,
                        ]}
                      >
                        {account.blockedAvatar ? (
                          <Image
                            source={{ uri: account.blockedAvatar }}
                            style={styles.blockedAccountAvatar}
                          />
                        ) : (
                          <View style={styles.blockedAccountAvatarFallback}>
                            <Ionicons name="person" size={20} color="#ffffff" />
                          </View>
                        )}
                        <View style={styles.blockedAccountInfo}>
                          <Text style={styles.blockedAccountName} numberOfLines={1}>
                            {name}
                          </Text>
                          {handle ? (
                            <Text style={styles.blockedAccountHandle} numberOfLines={1}>
                              {handle}
                            </Text>
                          ) : null}
                        </View>
                        <TouchableOpacity
                          style={styles.unblockButton}
                          activeOpacity={0.75}
                          onPress={() => confirmUnblockAccount(account)}
                        >
                          <Text style={styles.unblockButtonText}>Unblock</Text>
                        </TouchableOpacity>
                      </View>
                    );
                  })}
                </View>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* ── Language Modal ── */}
      <Modal
        visible={languageModal}
        animationType="slide"
        transparent={false}
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setLanguageModal(false)}
      >
        <View style={styles.languageScreenContainer}>
          {/* Clean Borderless Header */}
          <View style={[styles.header, { paddingTop: Math.max(14, insets.top + 8) }]}>
            <View style={styles.settingsHeaderRow}>
              <Pressable
                style={styles.settingsCleanBackBtn}
                onPress={() => setLanguageModal(false)}
                hitSlop={12}
                accessibilityLabel="Back"
              >
                <Ionicons name="chevron-back" size={24} color="#ffffff" />
              </Pressable>
              <View style={{ flex: 1 }}>
                <Text style={styles.settingsCleanHeaderTitle}>Language / भाषा</Text>
                <Text style={styles.languageHeaderSubTitle}>Choose your preferred language</Text>
              </View>
            </View>
          </View>

          {/* Search Bar */}
          <View style={styles.languageSearchSection}>
            <View style={styles.languageSearchBox}>
              <Ionicons name="search" size={18} color="#9ca3af" style={{ marginRight: 8 }} />
              <TextInput
                value={languageSearchQuery}
                onChangeText={setLanguageSearchQuery}
                placeholder="Search language / भाषा खोजें..."
                placeholderTextColor="#71717a"
                style={styles.languageSearchInputField}
                autoCorrect={false}
                clearButtonMode="while-editing"
              />
              {languageSearchQuery ? (
                <Pressable onPress={() => setLanguageSearchQuery('')} hitSlop={10}>
                  <Ionicons name="close-circle" size={18} color="#9ca3af" />
                </Pressable>
              ) : null}
            </View>
          </View>

          {/* Scrollable Language List */}
          <ScrollView
            style={styles.languageScrollView}
            contentContainerStyle={[
              styles.languageScrollContentContainer,
              { paddingBottom: Math.max(insets.bottom + 36, 52) },
            ]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Active / Current Selection Highlight Card */}
            {!languageSearchQuery.trim() && currentLanguageOption ? (
              <View style={styles.languageCurrentCard}>
                <View style={styles.languageCurrentPill}>
                  <Ionicons name="checkmark-circle" size={14} color="#4ade80" />
                  <Text style={styles.languageCurrentPillText}>Currently Selected / वर्तमान भाषा</Text>
                </View>
                <View style={styles.languageCurrentRow}>
                  <View style={styles.languageCurrentBadge}>
                    <Text style={styles.languageCurrentBadgeText}>
                      {currentLanguageOption.nativeLabel.slice(0, 2)}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.languageCurrentNativeName}>{currentLanguageOption.nativeLabel}</Text>
                    <Text style={styles.languageCurrentEngName}>
                      {currentLanguageOption.label}
                      {currentLanguageOption.hint ? ` • ${currentLanguageOption.hint}` : ''}
                    </Text>
                  </View>
                  <View style={styles.languageActiveTag}>
                    <Ionicons name="checkmark" size={14} color="#c084fc" />
                    <Text style={styles.languageActiveTagText}>Active</Text>
                  </View>
                </View>
              </View>
            ) : null}

            {/* Section Header */}
            <View style={styles.languageSectionHeader}>
              <Text style={styles.languageSectionHeading}>
                {languageSearchQuery.trim()
                  ? `Results (${filteredLanguages.length})`
                  : 'All Available Languages / सभी भाषाएँ'}
              </Text>
            </View>

            {/* Language Options Card */}
            <View style={styles.languageOptionsCard}>
              {filteredLanguages.map((option, index) => {
                const isSelected = selectedLang === option.value;
                return (
                  <TouchableOpacity
                    key={option.value}
                    testID={`language-option-${option.value.toLowerCase()}`}
                    activeOpacity={0.72}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    onPress={() => {
                      void setSelectedLang(option.value)
                        .then(() => {
                          setLanguageModal(false);
                          showSuccessToast(
                            `Language changed to ${option.nativeLabel} (${option.label})`,
                          );
                        })
                        .catch(() => {
                          Alert.alert('Language', 'Could not save your language choice. Please try again.');
                        });
                    }}
                    style={[
                      styles.languageOptionRow,
                      index < filteredLanguages.length - 1 && styles.languageOptionRowBorder,
                      isSelected && styles.languageOptionRowSelected,
                    ]}
                  >
                    {/* Native Script Avatar Badge */}
                    <View
                      style={[
                        styles.languageOptionAvatar,
                        isSelected && styles.languageOptionAvatarSelected,
                      ]}
                    >
                      <Text
                        style={[
                          styles.languageOptionAvatarText,
                          isSelected && styles.languageOptionAvatarTextSelected,
                        ]}
                      >
                        {option.nativeLabel.slice(0, 2)}
                      </Text>
                    </View>

                    {/* Titles */}
                    <View style={styles.languageOptionInfo}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                        <Text
                          style={[
                            styles.languageOptionNative,
                            isSelected && styles.languageOptionNativeSelected,
                          ]}
                        >
                          {option.nativeLabel}
                        </Text>
                        <Text style={styles.languageOptionLabel}>({option.label})</Text>
                      </View>
                      {option.hint ? (
                        <Text style={styles.languageOptionHint}>{option.hint}</Text>
                      ) : null}
                    </View>

                    {/* Radio/Check indicator */}
                    <View style={styles.languageRadioWrapper}>
                      {isSelected ? (
                        <View style={styles.languageRadioChecked}>
                          <Ionicons name="checkmark" size={15} color="#ffffff" />
                        </View>
                      ) : (
                        <View style={styles.languageRadioUnchecked} />
                      )}
                    </View>
                  </TouchableOpacity>
                );
              })}

              {filteredLanguages.length === 0 ? (
                <View style={styles.languageEmptyBox}>
                  <Ionicons name="search-outline" size={32} color="#71717a" />
                  <Text style={styles.languageEmptyTitle}>No language found</Text>
                  <Text style={styles.languageEmptySubtitle}>
                    "{languageSearchQuery}" se match hone wali koi bhasha nahi mili. Dusra naam search karein.
                  </Text>
                </View>
              ) : null}
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* ── Account Management Modal ── */}
      <Modal
        visible={accountModal}
        animationType="slide"
        transparent={false}
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setAccountModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalSheet, { paddingTop: modalTopInset }]}>
            <View style={styles.settingsHeaderRow}>
              <Pressable onPress={() => setAccountModal(false)} style={styles.settingsCleanBackBtn} hitSlop={10}>
                <Ionicons name="chevron-back" size={24} color="#ffffff" />
              </Pressable>
              <Text style={[styles.settingsCleanHeaderTitle, { flex: 1 }]}>Account Management</Text>
            </View>
            <Text style={[styles.modalSub, { marginTop: 12 }]}>
              {appAuth.currentUser?.email
                ? `Signed in as ${appAuth.currentUser.email}`
                : appAuth.currentUser?.phoneNumber
                  ? `Signed in with ${appAuth.currentUser.phoneNumber}`
                  : 'Manage your account and security'}
            </Text>
            <View style={styles.listCard}>
              {[
                {
                  icon: 'person-outline' as const,
                  label: 'Edit Profile',
                  sub: 'Change name, bio, DP & social links on Profile tab',
                  action: () => {
                    setAccountModal(false);
                    handleBack();
                  },
                },
                {
                  icon: 'lock-closed-outline' as const,
                  label: 'Reset Password',
                  sub: appAuth.currentUser?.email
                    ? `Send password reset link to ${appAuth.currentUser.email}`
                    : 'Sign in with email to reset password',
                  action: async () => {
                    const email = String(appAuth.currentUser?.email || '').trim();
                    if (!email || email.endsWith('@phone.firebase.masti.in')) {
                      Alert.alert(
                        'Password Reset',
                        'Password reset sirf email accounts ke liye available hai.',
                      );
                      return;
                    }
                    const res = await forgotPassword(email);
                    setAccountModal(false);
                    if (res.success) {
                      showSuccessToast(`Password reset email ${email} par bhej diya gaya hai.`);
                    } else {
                      Alert.alert('Password Reset', res.error || 'Email nahi bheja ja saka.');
                    }
                  },
                },
                {
                  icon: 'log-out-outline' as const,
                  label: 'Log Out',
                  sub: 'Sign out from this device',
                  action: () => {
                    setAccountModal(false);
                    if (!appAuth.currentUser) {
                      Alert.alert('Log Out', 'Aap abhi logged in nahi hain.');
                      return;
                    }
                    Alert.alert('Log Out', 'Kya aap logout karna chahte hain?', [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Log Out',
                        style: 'destructive',
                        onPress: async () => {
                          await signOutUser();
                          showSuccessToast('Logged out successfully.');
                          router.replace('/');
                        },
                      },
                    ]);
                  },
                },
                {
                  icon: 'person-remove-outline' as const,
                  label: 'Delete Account',
                  sub: 'Permanently delete your account & local session',
                  action: () => {
                    setAccountModal(false);
                    handleDeleteAccount();
                  },
                },
              ].map((opt, i, arr) => (
                <TouchableOpacity
                  key={opt.label}
                  style={[
                    styles.listItem,
                    (i < arr.length - 1 || verificationEnabled) && styles.listItemBorder,
                  ]}
                  onPress={() => {
                    void opt.action();
                  }}
                >
                  <View style={styles.listIconBox}>
                    <Ionicons name={opt.icon} size={23} color="#ffffff" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.listLabel}>{opt.label}</Text>
                    <Text style={styles.listSub}>{opt.sub}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#8e8e93" />
                </TouchableOpacity>
              ))}
              {verificationEnabled && (
                <View style={styles.listItem}>
                  <View style={styles.listIconBox}>
                    <Ionicons name="shield-checkmark-outline" size={23} color="#ffffff" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <Text style={styles.listLabel}>Verification (Blue Tick)</Text>
                      {accountVerified && <VerifiedBadge size={16} />}
                    </View>
                    <Text style={styles.listSub}>
                      {accountVerified ? 'Verified' : 'Not Verified'}
                    </Text>
                  </View>
                </View>
              )}
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Help & Support Modal ── */}
      <Modal
        visible={helpModal}
        animationType="slide"
        transparent={false}
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setHelpModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalSheet, { paddingTop: modalTopInset }]}>
            <View style={styles.settingsHeaderRow}>
              <Pressable onPress={() => setHelpModal(false)} style={styles.settingsCleanBackBtn} hitSlop={10}>
                <Ionicons name="chevron-back" size={24} color="#ffffff" />
              </Pressable>
              <Text style={[styles.settingsCleanHeaderTitle, { flex: 1 }]}>Help &amp; Support</Text>
            </View>
            <Text style={[styles.modalSub, { marginTop: 12 }]}>We're here to help you</Text>
            <View style={styles.listCard}>
              {[
                { icon: 'chatbubble-ellipses-outline' as const, label: 'Chat with Support', sub: 'Talk to our support team' },
                { icon: 'document-text-outline' as const, label: 'FAQs', sub: 'Frequently asked questions' },
                { icon: 'bug-outline' as const, label: 'Report a Bug', sub: 'Help us improve the app' },
                { icon: 'star-outline' as const, label: 'Rate the App', sub: 'Share your feedback on Google Play' },
              ].map((opt, i, arr) => (
                <TouchableOpacity
                  key={opt.label}
                  style={[styles.listItem, i < arr.length - 1 && styles.listItemBorder]}
                  onPress={() => {
                    if (opt.label === 'Chat with Support') {
                      void openSupportChat();
                      return;
                    }
                    if (opt.label === 'Report a Bug') {
                      void openBugReport();
                      return;
                    }
                    if (opt.label === 'FAQs') {
                      setHelpModal(false);
                      setFaqModal(true);
                      return;
                    }
                    setHelpModal(false);
                    void Linking.openURL('https://play.google.com/store/apps/details?id=com.mastivideo.app2')
                      .catch(() => {
                        showSuccessToast('Shukriya! Play Store par Masti Video ko rate zaroor karein.');
                      });
                  }}
                >
                  <View style={styles.listIconBox}>
                    <Ionicons name={opt.icon} size={23} color="#ffffff" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.listLabel}>{opt.label}</Text>
                    <Text style={styles.listSub}>{opt.sub}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#8e8e93" />
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Support Chat Modal ── */}
      <Modal
        visible={supportChatVisible}
        animationType="slide"
        transparent={false}
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setSupportChatVisible(false)}
      >
        <KeyboardAvoidingView
          style={{ flex: 1, backgroundColor: '#000' }}
          behavior="padding"
          keyboardVerticalOffset={0}
        >
          <View style={[styles.modalSheet, { paddingTop: modalTopInset, paddingBottom: 0 }]}>
            <View style={styles.settingsHeaderRow}>
              <Pressable onPress={() => setSupportChatVisible(false)} style={styles.settingsCleanBackBtn} hitSlop={10}>
                <Ionicons name="chevron-back" size={24} color="#ffffff" />
              </Pressable>
              <Text style={[styles.settingsCleanHeaderTitle, { flex: 1 }]}>Chat with Support</Text>
            </View>
            <Text style={[styles.modalSub, { marginTop: 12, marginBottom: 8 }]}>
              Messages are saved to support. Replies appear here and in Inbox.
            </Text>
            {supportIdentity?.appUserId ? (
              <Text
                selectable
                style={{ color: '#777', fontSize: 11, marginBottom: 8 }}
              >
                Your Masti Video ID: {supportIdentity.appUserId}
              </Text>
            ) : null}
            {supportChatError ? (
              <Text style={{ color: '#ff7676', fontSize: 12, marginBottom: 8 }}>
                {supportChatError}
              </Text>
            ) : null}
            {supportChatLoading && supportChatMessages.length === 0 ? (
              <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                <ActivityIndicator color="#fff" />
              </View>
            ) : (
              <FlatList
                data={[...supportChatMessages].reverse()}
                inverted
                keyExtractor={item => item.id}
                style={{ flex: 1 }}
                contentContainerStyle={{ paddingVertical: 12 }}
                keyboardDismissMode="interactive"
                keyboardShouldPersistTaps="handled"
                renderItem={({ item }) => (
                  <View
                    style={{
                      alignItems: item.isMine ? 'flex-end' : 'flex-start',
                      marginBottom: 12,
                    }}
                  >
                    <Text
                      selectable
                      style={{
                        color: '#85858d',
                        fontSize: 10,
                        marginBottom: 4,
                        maxWidth: '92%',
                        textAlign: item.isMine ? 'right' : 'left',
                      }}
                    >
                      {item.isMine ? 'You' : item.senderName}
                      {item.senderId ? ` · ID: ${item.senderId}` : ''}
                    </Text>
                    <View
                      style={{
                        maxWidth: '88%',
                        borderRadius: 14,
                        paddingHorizontal: 13,
                        paddingVertical: 10,
                        backgroundColor: item.isMine ? '#5b21b6' : '#131317',
                        borderWidth: item.isMine ? 0 : 1,
                        borderColor: 'rgba(255, 255, 255, 0.06)',
                      }}
                    >
                      <Text style={{ color: '#fff', fontSize: 14, lineHeight: 20 }}>
                        {item.text}
                      </Text>
                    </View>
                  </View>
                )}
                ListEmptyComponent={
                  <View
                    style={{
                      minHeight: 240,
                      alignItems: 'center',
                      justifyContent: 'center',
                      transform: [{ scaleY: -1 }],
                    }}
                  >
                    <Ionicons name="chatbubble-ellipses-outline" size={34} color="#666" />
                    <Text style={{ color: '#aaa', fontSize: 14, fontWeight: '600', marginTop: 12 }}>
                      Start a conversation
                    </Text>
                    <Text style={{ color: '#777', fontSize: 12, marginTop: 5, textAlign: 'center' }}>
                      Send a message and Support will see your user ID with it.
                    </Text>
                  </View>
                }
              />
            )}
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'flex-end',
                gap: 10,
                paddingTop: 10,
                paddingBottom: Math.max(insets.bottom, 12),
                borderTopWidth: 1,
                borderTopColor: 'rgba(255, 255, 255, 0.08)',
              }}
            >
              <TextInput
                testID="support-chat-input"
                value={supportChatDraft}
                onChangeText={setSupportChatDraft}
                placeholder="Write a message..."
                placeholderTextColor="#777"
                multiline
                maxLength={1500}
                editable={!supportChatSending}
                style={{
                  flex: 1,
                  maxHeight: 120,
                  minHeight: 44,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: 'rgba(255, 255, 255, 0.08)',
                  backgroundColor: '#131317',
                  color: '#fff',
                  paddingHorizontal: 14,
                  paddingTop: 12,
                  paddingBottom: 10,
                  fontSize: 14,
                }}
              />
              <TouchableOpacity
                testID="support-chat-send"
                accessibilityLabel="Send message to support"
                onPress={() => void handleSendSupportChatMessage()}
                disabled={!supportChatDraft.trim() || supportChatSending}
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 22,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor:
                    !supportChatDraft.trim() || supportChatSending ? '#27272a' : '#7c3aed',
                }}
              >
                {supportChatSending ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Ionicons name="send" size={18} color="#fff" />
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── Bug Report Modal ── */}
      <Modal
        visible={bugReportVisible}
        animationType="slide"
        transparent={false}
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setBugReportVisible(false)}
      >
        <KeyboardAvoidingView
          style={{ flex: 1, backgroundColor: '#000' }}
          behavior="padding"
          keyboardVerticalOffset={0}
        >
          <View style={[styles.modalSheet, { paddingTop: modalTopInset }]}>
            <View style={styles.settingsHeaderRow}>
              <Pressable onPress={() => setBugReportVisible(false)} style={styles.settingsCleanBackBtn} hitSlop={10}>
                <Ionicons name="chevron-back" size={24} color="#ffffff" />
              </Pressable>
              <Text style={[styles.settingsCleanHeaderTitle, { flex: 1 }]}>Report a Bug</Text>
            </View>
            <Text style={[styles.modalSub, { marginTop: 12 }]}>
              Describe the problem. Your Masti Video user ID will be included in the report.
            </Text>
            <Text selectable style={{ color: '#8e8e93', fontSize: 12, marginBottom: 10 }}>
              Masti Video ID: {supportIdentity?.appUserId || appAuth.currentUser?.uid || 'Sign in required'}
            </Text>
            {bugReportError ? (
              <Text style={{ color: '#ff7676', fontSize: 12, marginBottom: 10 }}>
                {bugReportError}
              </Text>
            ) : null}
            <TextInput
              testID="bug-report-input"
              value={bugReportDraft}
              onChangeText={text => {
                if (text !== bugReportDraft) {
                  setBugReportTicketDelivered(false);
                  setBugReportHistorySynced(false);
                }
                setBugReportDraft(text);
              }}
              placeholder="What happened? Include the steps that caused it."
              placeholderTextColor="#777"
              multiline
              maxLength={3000}
              editable={!bugReportSending}
              textAlignVertical="top"
              style={{
                minHeight: 190,
                borderWidth: 1,
                borderColor: 'rgba(255, 255, 255, 0.08)',
                borderRadius: 16,
                backgroundColor: '#131317',
                color: '#fff',
                padding: 14,
                fontSize: 14,
                lineHeight: 21,
              }}
            />
            <View style={{ marginTop: 12 }}>
              <TouchableOpacity
                testID="bug-report-attach-photo"
                accessibilityRole="button"
                accessibilityLabel={bugReportPhoto ? 'Choose a different photo' : 'Attach a photo'}
                onPress={() => void handlePickBugReportPhoto()}
                disabled={bugReportSending}
                style={{
                  minHeight: 48,
                  paddingHorizontal: 14,
                  backgroundColor: '#131317',
                  borderWidth: 1,
                  borderColor: 'rgba(255, 255, 255, 0.06)',
                  borderRadius: 14,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  opacity: bugReportSending ? 0.55 : 1,
                }}
              >
                <View style={styles.listIconBox}>
                  <Ionicons name="image-outline" size={22} color="#ffffff" />
                </View>
                <Text style={{ color: '#fff', fontSize: 13.5, fontWeight: '600' }}>
                  {bugReportPhoto ? 'Choose a different photo' : 'Attach a photo (optional)'}
                </Text>
              </TouchableOpacity>
              {bugReportPhoto ? (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 10,
                    marginTop: 10,
                    padding: 10,
                    borderRadius: 14,
                    borderWidth: 1,
                    borderColor: 'rgba(255, 255, 255, 0.06)',
                    backgroundColor: '#131317',
                  }}
                >
                  <Image
                    source={{ uri: bugReportPhoto.uri }}
                    style={{ width: 60, height: 60, borderRadius: 10, backgroundColor: '#29292f' }}
                  />
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={{ color: '#fff', fontSize: 12, fontWeight: '600' }}>
                      {bugReportPhoto.fileName || 'Photo attached'}
                    </Text>
                    <Text style={{ color: '#8e8e93', fontSize: 11, marginTop: 4 }}>
                      Included with your bug report
                    </Text>
                  </View>
                  <Pressable
                    testID="bug-report-remove-photo"
                    accessibilityRole="button"
                    accessibilityLabel="Remove attached photo"
                    onPress={() => {
                      setBugReportPhoto(null);
                      setBugReportPhotoUrl('');
                      setBugReportTicketDelivered(false);
                      setBugReportHistorySynced(false);
                    }}
                    disabled={bugReportSending}
                    hitSlop={8}
                  >
                    <Ionicons name="close-circle" size={23} color="#aaa" />
                  </Pressable>
                </View>
              ) : null}
            </View>
            <View style={{ flex: 1 }} />
            <TouchableOpacity
              testID="bug-report-submit"
              onPress={() => void handleSubmitBugReport()}
              disabled={!bugReportDraft.trim() || bugReportSending}
              style={[
                styles.modalSaveBtn,
                (!bugReportDraft.trim() || bugReportSending) && { opacity: 0.55 },
              ]}
            >
              {bugReportSending ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.modalSaveTxt}>
                  {bugReportTicketDelivered ? 'Retry Direct Chat' : 'Send Report'}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── Community Modal ── */}
      <Modal
        visible={communityModal}
        animationType="slide"
        transparent={false}
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setCommunityModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalSheet, { paddingTop: modalTopInset }]}>
            <View style={styles.settingsHeaderRow}>
              <Pressable onPress={() => setCommunityModal(false)} style={styles.settingsCleanBackBtn} hitSlop={10}>
                <Ionicons name="chevron-back" size={24} color="#ffffff" />
              </Pressable>
              <Text style={[styles.settingsCleanHeaderTitle, { flex: 1 }]}>Community</Text>
            </View>
            <Text style={[styles.modalSub, { marginTop: 12 }]}>Connect with Masti Video community &amp; safety</Text>
            <View style={styles.listCard}>
              {[
                {
                  icon: 'shield-checkmark-outline' as const,
                  label: 'Community Guidelines',
                  sub: 'Safety rules, zero-tolerance UGC policy & moderation',
                  action: () => {
                    setCommunityModal(false);
                    setLegalDocType('terms');
                  },
                },
                {
                  icon: 'chatbubble-ellipses-outline' as const,
                  label: 'Official Support Chat',
                  sub: 'Connect directly with Masti Video Official team',
                  action: () => {
                    setCommunityModal(false);
                    void openSupportChat();
                  },
                },
                {
                  icon: 'bug-outline' as const,
                  label: 'Creator Feedback & Bug Report',
                  sub: 'Send suggestions or screenshots to improve Masti Video',
                  action: () => {
                    setCommunityModal(false);
                    void openBugReport();
                  },
                },
              ].map((opt, i, arr) => (
                <TouchableOpacity
                  key={opt.label}
                  style={[styles.listItem, i < arr.length - 1 && styles.listItemBorder]}
                  onPress={opt.action}
                >
                  <View style={styles.listIconBox}>
                    <Ionicons name={opt.icon} size={23} color="#ffffff" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.listLabel}>{opt.label}</Text>
                    <Text style={styles.listSub}>{opt.sub}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#8e8e93" />
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>
      </Modal>

      {/* ── About Us Modal ── */}
      <Modal
        visible={aboutModal}
        animationType="slide"
        transparent={false}
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setAboutModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalSheet, { paddingTop: modalTopInset }]}>
            <View style={styles.aboutHeaderRow}>
              <Text style={styles.settingsCleanHeaderTitle}>About Us</Text>
              <Pressable onPress={() => setAboutModal(false)} style={styles.aboutCloseBtn} hitSlop={10}>
                <Ionicons name="close" size={24} color="#ffffff" />
              </Pressable>
            </View>
            <View style={styles.aboutLogoBox}>
              <View style={styles.aboutLogoWrap}>
                <Image
                  source={{ uri: '/assets/aistudio/20261203_214446_0d449786.png' }}
                  style={styles.aboutLogoImage}
                  resizeMode="contain"
                />
              </View>
              <Text style={styles.aboutAppName}>Masti Video</Text>
              <Text style={styles.aboutVersion}>Version 1.0.4</Text>
            </View>
            <View style={styles.listCard}>
              {[
                {
                  key: 'privacy' as const,
                  label: 'Privacy Policy',
                  sub: OFFICIAL_PRIVACY_POLICY_URL,
                  icon: 'shield-outline' as const,
                },
                { key: 'terms' as const, label: 'Terms of Service', icon: 'document-outline' as const },
                { key: 'licenses' as const, label: 'Licenses', icon: 'code-slash-outline' as const },
              ].map((opt, i, arr) => (
                <TouchableOpacity
                  key={opt.label}
                  style={[styles.listItem, i < arr.length - 1 && styles.listItemBorder]}
                  onPress={() => {
                    setAboutModal(false);
                    setLegalDocType(opt.key);
                  }}
                >
                  <View style={styles.listIconBox}>
                    <Ionicons name={opt.icon} size={23} color="#ffffff" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.listLabel}>{opt.label}</Text>
                    {'sub' in opt && opt.sub ? (
                      <Text style={[styles.listSub, { color: '#2585f4' }]} numberOfLines={1}>
                        {opt.sub}
                      </Text>
                    ) : null}
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#8e8e93" />
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Legal Document Modal (Privacy Policy / Terms / Licenses) ── */}
      <Modal
        visible={legalDocType !== null}
        animationType="slide"
        transparent={false}
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setLegalDocType(null)}
      >
        <View style={styles.modalOverlay}>
          {legalDocType === 'privacy' ? (
            <PrivacyPolicyView
              topInset={modalTopInset}
              bottomInset={insets.bottom}
              officialUrl={OFFICIAL_PRIVACY_POLICY_URL}
              onOpenOfficialUrl={openOfficialPrivacyPolicy}
              onOpenSupportChat={() => {
                setLegalDocType(null);
                void openSupportChat();
              }}
              onClose={() => setLegalDocType(null)}
            />
          ) : (
            <View style={[styles.modalSheet, { paddingTop: modalTopInset }]}>
              <View style={styles.settingsHeaderRow}>
                <Pressable onPress={() => setLegalDocType(null)} style={styles.settingsCleanBackBtn} hitSlop={10}>
                  <Ionicons name="chevron-back" size={24} color="#ffffff" />
                </Pressable>
                <Text style={[styles.settingsCleanHeaderTitle, { flex: 1 }]}>
                  {legalDocType === 'terms'
                    ? 'Terms of Service'
                    : 'Open Source Licenses'}
                </Text>
              </View>
              <ScrollView showsVerticalScrollIndicator={false} style={{ flex: 1, marginTop: 14 }}>
                {legalDocType === 'terms' && (
                  <View style={[styles.card, { paddingBottom: 20, gap: 12 }]}>
                    <Text style={[styles.modalSub, { marginBottom: 4 }]}>
                      Effective Date: November 2026 · Community Safety &amp; Terms
                    </Text>
                    <Text style={{ color: '#e4e4e7', fontSize: 14, lineHeight: 22 }}>
                      By using Masti Video, you agree to follow our Community Guidelines and applicable laws.
                    </Text>
                    <Text style={{ color: '#fff', fontSize: 15, fontWeight: '700', marginTop: 6 }}>
                      1. Zero Tolerance for Objectionable Content
                    </Text>
                    <Text style={{ color: '#d4d4d8', fontSize: 14, lineHeight: 21 }}>
                      Hate speech, harassment, bullying, sexually explicit content, child exploitation, graphic violence, impersonation, and spam are strictly prohibited. Violating accounts and content are removed.
                    </Text>
                    <Text style={{ color: '#fff', fontSize: 15, fontWeight: '700', marginTop: 6 }}>
                      2. Copyright &amp; Creator Ownership
                    </Text>
                    <Text style={{ color: '#d4d4d8', fontSize: 14, lineHeight: 21 }}>
                      Upload only content you own or have permission to share.
                    </Text>
                    <Text style={{ color: '#fff', fontSize: 15, fontWeight: '700', marginTop: 6 }}>
                      3. Reporting, Blocking &amp; Account Deletion
                    </Text>
                    <Text style={{ color: '#d4d4d8', fontSize: 14, lineHeight: 21 }}>
                      Use Report Video, Report Profile, or Block User on any post/profile/chat to filter unwanted content immediately. You may delete your account anytime in Settings.
                    </Text>
                  </View>
                )}
                {legalDocType === 'licenses' && (
                  <View style={[styles.card, { paddingBottom: 20, gap: 10 }]}>
                    <Text style={[styles.modalSub, { marginBottom: 4 }]}>
                      Open Source Software Acknowledgements
                    </Text>
                    <Text style={{ color: '#d4d4d8', fontSize: 14, lineHeight: 22 }}>
                      Masti Video includes open-source packages licensed under MIT and Apache-2.0, including React, Vite, Capacitor, Capacitor Community AdMob, Expo Vector Icons, Firebase JS SDK, and Tailwind CSS.
                    </Text>
                  </View>
                )}
              </ScrollView>
            </View>
          )}
        </View>
      </Modal>

      {/* ── FAQs Modal ── */}
      <Modal
        visible={faqModal}
        animationType="slide"
        transparent={false}
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setFaqModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalSheet, { paddingTop: modalTopInset }]}>
            <View style={styles.settingsHeaderRow}>
              <Pressable onPress={() => setFaqModal(false)} style={styles.settingsCleanBackBtn} hitSlop={10}>
                <Ionicons name="chevron-back" size={24} color="#ffffff" />
              </Pressable>
              <Text style={[styles.settingsCleanHeaderTitle, { flex: 1 }]}>Frequently Asked Questions</Text>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} style={{ flex: 1, marginTop: 14 }}>
              <View style={styles.listCard}>
                {[
                  {
                    q: 'How do I report a video or block a user?',
                    a: 'Tap the Share / Options icon on any video, or open the menu on a profile or chat, and select Report or Block. Blocked creators are hidden immediately from your feed.',
                  },
                  {
                    q: 'How do I get a Blue Tick (Verified Badge)?',
                    a: 'Blue Tick verification is reviewed and granted by Masti Video Official administration. You will receive an Inbox notification once verified.',
                  },
                  {
                    q: 'How do I change my profile DP, name, or bio?',
                    a: 'Go to your Profile tab and tap Edit Profile to update your photo, display name, username, bio, and social links.',
                  },
                  {
                    q: 'How do I permanently delete my account?',
                    a: 'Open Settings → Delete Account and confirm. Your authentication account and local app session will be permanently removed.',
                  },
                ].map((item, idx, arr) => (
                  <View
                    key={item.q}
                    style={[
                      { paddingVertical: 15, paddingHorizontal: 16 },
                      idx < arr.length - 1 && styles.listItemBorder,
                    ]}
                  >
                    <Text style={{ color: '#fff', fontSize: 15, fontWeight: '700', marginBottom: 6 }}>
                      {item.q}
                    </Text>
                    <Text style={{ color: '#cbd5e1', fontSize: 13.5, lineHeight: 20 }}>
                      {item.a}
                    </Text>
                  </View>
                ))}
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000000' },
  header: {
    paddingTop: 14,
    paddingBottom: 12,
    paddingHorizontal: 14,
    backgroundColor: '#000000',
  },
  settingsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  settingsCleanBackBtn: {
    minWidth: 38,
    minHeight: 40,
    alignItems: 'flex-start',
    justifyContent: 'center',
    marginRight: 6,
  },
  cleanHeaderRightBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  aboutHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  aboutCloseBtn: {
    width: 38,
    height: 38,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  settingsCleanHeaderTitle: {
    color: '#ffffff',
    fontSize: 23,
    fontWeight: '600',
    letterSpacing: -0.3,
  },
  headerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: 'rgba(26, 26, 30, 0.9)',
    borderWidth: 1,
    borderColor: '#27272a',
    ...(Platform.OS === 'web'
      ? ({
          backgroundImage:
            'linear-gradient(180deg, rgba(38, 38, 44, 0.88) 0%, rgba(20, 20, 24, 0.94) 100%)',
          backdropFilter: 'blur(24px)',
          WebkitBackdropFilter: 'blur(24px)',
          boxShadow:
            '0 10px 30px rgba(0, 0, 0, 0.72), inset 0 1px 0 rgba(255, 255, 255, 0.16)',
        } as any)
      : {}),
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderWidth: 1,
    borderColor: '#27272a',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  headerTitle: { color: '#ffffff', fontSize: 20, fontWeight: '700', letterSpacing: -0.2 },
  headerRightBtn: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: '#27272a',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
  },
  scroll: { flex: 1, backgroundColor: '#000000' },
  scrollContent: { paddingHorizontal: 14, paddingTop: 4, paddingBottom: 40 },

  /* Data Usage */
  card: {
    backgroundColor: '#131317',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 6,
    marginBottom: 24,
  },
  dataUsageHeader: { flexDirection: 'row', alignItems: 'center', paddingBottom: 14 },
  dataUsageTitle: { color: '#ffffff', fontSize: 16.5, fontWeight: '600' },
  dataUsageSub: { color: '#8e8e93', fontSize: 13.5, marginTop: 2 },
  dataUsageIconBox: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#5b21b6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dataUsagePurpleCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#5b21b6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dataOption: { flexDirection: 'row', alignItems: 'center', paddingVertical: 15, gap: 15 },
  dataOptionIcon: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dataOptionLabel: { color: '#ffffff', fontSize: 16, fontWeight: '500' },
  dataOptionSub: { color: '#8e8e93', fontSize: 13, marginTop: 2, lineHeight: 17 },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioSelected: {
    borderColor: '#7c3aed',
    backgroundColor: '#7c3aed',
  },
  radioDot: { width: 9, height: 9, borderRadius: 4.5, backgroundColor: '#ffffff' },
  settingsRadio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.6,
    borderColor: '#52525b',
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingsRadioSelected: {
    borderColor: '#7c3aed',
    borderWidth: 0,
    backgroundColor: '#7c3aed',
  },
  settingsRadioDot: { width: 9, height: 9, borderRadius: 4.5, backgroundColor: '#ffffff' },
  divider: { height: 1, backgroundColor: 'rgba(255, 255, 255, 0.08)' },
  dividerFull: { height: 1, backgroundColor: 'rgba(255, 255, 255, 0.08)' },
  dataPolicyNote: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
    paddingVertical: 11,
    marginTop: 2,
  },
  dataPolicyNoteText: {
    color: '#8e8e93',
    fontSize: 12,
    fontWeight: '500',
  },

  /* General List */
  sectionLabel: {
    color: '#8e8e93',
    fontSize: 15.5,
    fontWeight: '400',
    marginBottom: 10,
    marginLeft: 4,
  },
  listCard: {
    backgroundColor: '#131317',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    overflow: 'hidden',
    marginBottom: 22,
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 15,
    paddingHorizontal: 16,
    gap: 15,
  },
  listItemBorder: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  listIconBox: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolIconBadge: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#3f1d7a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolIconBadgeSmall: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#3f1d7a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  listLabel: { color: '#ffffff', fontSize: 15.5, fontWeight: '500' },
  listSub: { color: '#8e8e93', fontSize: 13, marginTop: 2, lineHeight: 17 },
  rightText: { color: '#8e8e93', fontSize: 14, marginRight: 6, fontWeight: '500' },
  rightTextBlue: { color: '#2585f4', fontSize: 14, marginRight: 6, fontWeight: '500' },

  /* Log Out */
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(26, 16, 19, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.36)',
    borderRadius: 16,
    paddingVertical: 16,
    marginBottom: 8,
  },
  logoutText: { color: '#ef4444', fontSize: 16, fontWeight: '700' },

  /* Main Settings Screen Card Styling matching reference */
  settingsHeaderBox: {
    borderRadius: 8,
    borderColor: '#27272a',
  },
  settingsBackBtn: {
    borderRadius: 8,
  },
  settingsCard: {
    backgroundColor: '#131317',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    paddingHorizontal: 16,
    paddingTop: 15,
    paddingBottom: 2,
    marginBottom: 22,
  },
  settingsIconSquareBox: {
    borderRadius: 19,
    borderWidth: 0,
    backgroundColor: '#5b21b6',
  },
  settingsDivider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  settingsListCard: {
    backgroundColor: '#131317',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    overflow: 'hidden',
    marginBottom: 22,
  },
  settingsListItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 15,
    paddingHorizontal: 16,
    gap: 15,
    minHeight: 62,
  },
  settingsListItemBorder: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  settingsLogoutBtn: {
    borderRadius: 16,
  },

  /* Modals */
  modalOverlay: {
    flex: 1,
    width: '100%',
    height: '100%',
    minHeight: '100%',
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: '#000',
    zIndex: 9999,
    elevation: 20,
  },
  modalSheet: {
    flex: 1,
    width: '100%',
    minHeight: '100%',
    backgroundColor: '#000000',
    paddingHorizontal: 14,
    paddingTop: 16,
    paddingBottom: 36,
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  modalTitle: { color: '#fff', fontSize: 18, fontWeight: '700' },
  modalSub: { color: '#9ca3af', fontSize: 13, marginBottom: 16, marginLeft: 4 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14 },
  toggleLabel: { color: '#fff', fontSize: 14.5, fontWeight: '600' },
  toggleSub: { color: '#9ca3af', fontSize: 12, marginTop: 2, maxWidth: 230 },
  privacyActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    gap: 12,
  },
  privacyActionIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#3a1c1c',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSaveBtn: {
    backgroundColor: '#7c3aed',
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 20,
  },
  modalSaveTxt: { color: '#fff', fontSize: 15, fontWeight: '600' },
  disabledBtn: { opacity: 0.6 },
  blockedAccountsSheet: {
    flex: 1,
    width: '100%',
    minHeight: '100%',
    backgroundColor: '#000000',
    paddingHorizontal: 14,
    paddingTop: 16,
    paddingBottom: 28,
  },
  blockedAccountsTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  modalBackButton: { marginRight: 7 },
  blockedAccountsScroll: { flex: 1 },
  blockedAccountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    gap: 11,
  },
  blockedAccountAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#2c2c2e',
  },
  blockedAccountAvatarFallback: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#1c1c22',
    alignItems: 'center',
    justifyContent: 'center',
  },
  blockedAccountInfo: { flex: 1, minWidth: 0 },
  blockedAccountName: { color: '#fff', fontSize: 14.5, fontWeight: '600' },
  blockedAccountHandle: { color: '#8e8e93', fontSize: 12.5, marginTop: 2 },
  unblockButton: {
    backgroundColor: 'rgba(124, 58, 237, 0.16)',
    borderWidth: 1,
    borderColor: '#7c3aed',
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  unblockButtonText: { color: '#e9d5ff', fontSize: 12.5, fontWeight: '600' },
  blockedAccountsState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 34,
    paddingHorizontal: 18,
  },
  blockedAccountsStateText: {
    color: '#8e8e93',
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 10,
  },
  blockedAccountsEmptyTitle: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    marginTop: 12,
  },
  monetizationScreen: {
    flex: 1,
    width: '100%',
    height: '100%',
    minHeight: '100%',
    backgroundColor: '#000',
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 9999,
    elevation: 20,
  },
  monetizationHeader: {
    minHeight: 46,
    paddingHorizontal: 14,
    paddingBottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#000',
  },
  monetizationHeaderButton: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monetizationHeaderTitle: {
    color: '#f5f5f5',
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  monetizationScroll: {
    flex: 1,
    backgroundColor: '#000000',
  },
  monetizationContent: {
    paddingHorizontal: 14,
    paddingTop: 4,
  },
  criteriaContent: {
    paddingHorizontal: 16,
    paddingTop: 20,
    paddingBottom: 36,
  },
  criteriaHero: {
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingBottom: 20,
  },
  criteriaIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#131317',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  criteriaIconActive: {
    backgroundColor: '#123b22',
  },
  criteriaTitle: {
    color: '#ffffff',
    fontSize: 21,
    fontWeight: '600',
    letterSpacing: -0.3,
  },
  criteriaDescription: {
    color: '#8e8e93',
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 6,
    maxWidth: 330,
  },
  criteriaDescriptionHindi: {
    color: '#8e8e93',
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 3,
    maxWidth: 330,
  },
  criteriaStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
    marginTop: 12,
  },
  criteriaStatusActive: {
    backgroundColor: '#123b22',
  },
  criteriaStatusInactive: {
    backgroundColor: '#131317',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  criteriaStatusText: {
    color: '#c4c4c4',
    fontSize: 13,
    fontWeight: '600',
  },
  criteriaStatusActiveText: {
    color: '#86efac',
  },
  criteriaCard: {
    backgroundColor: '#131317',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  criteriaCardTitle: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600',
    paddingVertical: 9,
  },
  criteriaRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  criteriaRowLabel: {
    color: '#8e8e93',
    fontSize: 13,
  },
  criteriaRowValue: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
  criteriaDivider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  criteriaInfoBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#131317',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 16,
    padding: 14,
    marginTop: 14,
  },
  criteriaInfoText: {
    flex: 1,
    color: '#cbd5e1',
    fontSize: 12.5,
    lineHeight: 18,
  },
  viewRewardsContent: {
    paddingHorizontal: 14,
    paddingTop: 20,
    paddingBottom: 48,
  },
  viewRewardsHero: {
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 25,
  },
  viewRewardsIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#131317',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  viewRewardsIconActive: {
    backgroundColor: '#123b22',
  },
  viewRewardsTitle: {
    color: '#ffffff',
    fontSize: 23,
    fontWeight: '600',
  },
  viewRewardsDescription: {
    color: '#8e8e93',
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    marginTop: 8,
  },
  viewRewardsDescriptionHindi: {
    color: '#8e8e93',
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    marginTop: 3,
  },
  viewRewardsSummaryCard: {
    backgroundColor: '#131317',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'stretch',
    marginBottom: 24,
  },
  viewRewardsSummaryItem: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  viewRewardsSummaryDivider: {
    width: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  viewRewardsSummaryLabel: {
    color: '#8e8e93',
    fontSize: 12,
    lineHeight: 17,
  },
  viewRewardsSummaryAmount: {
    color: '#ffffff',
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
    marginTop: 4,
  },
  viewRewardsSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  viewRewardsSectionTitle: {
    color: '#ffffff',
    fontSize: 16.5,
    fontWeight: '600',
  },
  viewRewardsSectionCount: {
    color: '#8e8e93',
    fontSize: 13,
  },
  viewRewardsRecordsCard: {
    backgroundColor: '#131317',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 16,
    overflow: 'hidden',
  },
  viewRewardsRecord: {
    minHeight: 106,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 13,
    gap: 10,
  },
  viewRewardsRecordBorder: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  viewRewardsThumbnail: {
    width: 58,
    height: 76,
    borderRadius: 10,
    backgroundColor: '#252525',
  },
  viewRewardsThumbnailPlaceholder: {
    width: 58,
    height: 76,
    borderRadius: 10,
    backgroundColor: '#252525',
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewRewardsRecordCopy: {
    flex: 1,
    minWidth: 0,
    alignSelf: 'stretch',
    justifyContent: 'center',
  },
  viewRewardsRecordTitle: {
    color: '#ffffff',
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '600',
  },
  viewRewardsRecordMeta: {
    color: '#8e8e93',
    fontSize: 12,
    marginTop: 5,
  },
  viewRewardsRecordDate: {
    color: '#71717a',
    fontSize: 11,
    lineHeight: 16,
    marginTop: 3,
  },
  viewRewardsRecordAmount: {
    alignItems: 'flex-end',
    alignSelf: 'stretch',
    justifyContent: 'center',
    minWidth: 76,
  },
  viewRewardsRecordValue: {
    color: '#86efac',
    fontSize: 14,
    fontWeight: '700',
  },
  viewRewardsStatusPill: {
    backgroundColor: '#123b22',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginTop: 7,
  },
  viewRewardsStatusText: {
    color: '#86efac',
    fontSize: 10,
    fontWeight: '700',
  },
  viewRewardsEmpty: {
    backgroundColor: '#131317',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 16,
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 35,
  },
  viewRewardsEmptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#252525',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  viewRewardsEmptyTitle: {
    color: '#f5f5f5',
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
  },
  viewRewardsEmptyText: {
    color: '#a8a8a8',
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    marginTop: 8,
  },
  monetizeControlBanner: {
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 6,
    marginBottom: 8,
  },
  monetizeControlBannerActive: {
    backgroundColor: 'rgba(67, 242, 123, 0.08)',
    borderColor: 'rgba(67, 242, 123, 0.35)',
  },
  monetizeControlBannerDisabled: {
    backgroundColor: 'rgba(248, 113, 113, 0.09)',
    borderColor: 'rgba(248, 113, 113, 0.38)',
  },
  monetizeControlHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  monetizeControlTitle: {
    fontSize: 13,
    fontWeight: '700',
    flex: 1,
  },
  monetizeControlSource: {
    color: '#9ca3af',
    fontSize: 10,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  monetizeControlMessage: {
    color: '#d4d4d8',
    fontSize: 12,
    lineHeight: 17,
  },
  monetizationSectionTitle: {
    color: '#ffffff',
    fontSize: 17,
    fontWeight: '700',
    marginTop: 10,
    marginBottom: 10,
  },
  earningsSummaryBlock: {
    paddingBottom: 4,
  },
  earningsSummaryLabel: {
    color: '#8e8e93',
    fontSize: 13,
    fontWeight: '400',
    marginBottom: 4,
  },
  earningsSummaryAmount: {
    color: '#ffffff',
    fontSize: 32,
    lineHeight: 38,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  nextPayoutText: {
    color: '#8e8e93',
    fontSize: 13,
    fontWeight: '400',
    marginTop: 5,
    marginBottom: 14,
  },
  monetizationDivider: {
    height: 1,
    backgroundColor: '#27272a',
    width: '100%',
  },
  monetizationLockedBannerCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: '#131317',
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.35)',
    borderRadius: 16,
    padding: 16,
    marginTop: 8,
    marginBottom: 16,
  },
  monetizationLockedIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: 'rgba(248, 113, 113, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  monetizationLockedTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  monetizationLockedSub: {
    color: '#8e8e93',
    fontSize: 13,
    lineHeight: 19,
    marginTop: 4,
  },
  earningsSummaryRow: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  earningsSummaryRowLeft: {
    flex: 1,
  },
  earningsSummaryRowLabel: {
    color: '#ffffff',
    fontSize: 17.5,
    fontWeight: '600',
  },
  earningsSummaryStatus: {
    color: '#8e8e93',
    fontSize: 13,
    fontWeight: '400',
    marginTop: 3,
  },
  earningsSummaryStatusActive: {
    color: '#2585f4',
  },
  earningsSummaryRowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  earningsSummaryRowStatusRight: {
    color: '#8e8e93',
    fontSize: 14,
    fontWeight: '600',
  },
  earningsSummaryRowAmount: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '500',
  },
  monetizationGroupTitle: {
    color: '#8e8e93',
    fontSize: 14,
    fontWeight: '500',
    marginTop: 4,
    marginBottom: 10,
    marginLeft: 4,
  },
  monetizationOptionsList: {
    paddingBottom: 28,
  },
  monetizationOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  monetizationOptionIconWrap: {
    width: 30,
    height: 30,
    marginRight: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monetizationOptionCopy: {
    flex: 1,
    minWidth: 0,
    paddingLeft: 14,
    paddingRight: 10,
  },
  monetizationOptionTitle: {
    color: '#ffffff',
    fontSize: 15.5,
    lineHeight: 20,
    fontWeight: '500',
  },
  monetizationOptionDescription: {
    color: '#8e8e93',
    fontSize: 13,
    lineHeight: 17,
    marginTop: 2,
  },
  monetizationOptionRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 6,
  },
  monetizationOptionRightValue: {
    color: '#86efac',
    fontSize: 13.5,
    fontWeight: '700',
  },
  bonusRecordIconBox: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#123b22',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bonusSectionSub: {
    color: '#8e8e93',
    fontSize: 12,
    marginTop: 2,
  },
  bonusDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 5,
  },
  bonusDateText: {
    color: '#9ca3af',
    fontSize: 12,
    fontWeight: '500',
  },
  rewardRatePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(134, 239, 172, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(134, 239, 172, 0.28)',
  },
  rewardRatePillText: {
    color: '#86efac',
    fontSize: 12.5,
    fontWeight: '600',
  },
  challengeListWrap: {
    gap: 12,
    marginBottom: 22,
  },
  challengeCard: {
    backgroundColor: '#131317',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 16,
    padding: 15,
  },
  challengeCardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  challengeTitle: {
    color: '#ffffff',
    fontSize: 15.5,
    fontWeight: '700',
  },
  challengeDescription: {
    color: '#9ca3af',
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 4,
  },
  challengeRewardBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: 'rgba(74, 222, 128, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(74, 222, 128, 0.35)',
  },
  challengeRewardText: {
    color: '#4ade80',
    fontSize: 13.5,
    fontWeight: '700',
  },
  challengeMetaGrid: {
    marginTop: 10,
    gap: 3,
  },
  challengeMetaText: {
    color: '#9ca3af',
    fontSize: 12,
  },
  challengeProgressBlock: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
  },
  challengeProgressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 5,
  },
  challengeProgressLabel: {
    color: '#d4d4d8',
    fontSize: 12.5,
    fontWeight: '500',
  },
  challengeProgressValue: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '700',
  },
  challengeProgressTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: '#27272a',
    overflow: 'hidden',
  },
  challengeProgressFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#7c3aed',
  },
  challengeFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    gap: 10,
  },
  challengeStatusPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  challengeStatusCredited: {
    backgroundColor: 'rgba(74, 222, 128, 0.16)',
  },
  challengeStatusEligible: {
    backgroundColor: 'rgba(34, 197, 94, 0.22)',
  },
  challengeStatusExpired: {
    backgroundColor: 'rgba(248, 113, 113, 0.16)',
  },
  challengeStatusActive: {
    backgroundColor: 'rgba(96, 165, 250, 0.16)',
  },
  challengeStatusPillText: {
    color: '#ffffff',
    fontSize: 11.5,
    fontWeight: '600',
  },
  challengeClaimedNote: {
    color: '#86efac',
    fontSize: 12,
    fontWeight: '600',
  },
  challengeVerifyButton: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#7c3aed',
  },
  challengeVerifyButtonEligible: {
    backgroundColor: '#16a34a',
  },
  challengeVerifyButtonText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '700',
  },
  challengeCompactCard: {
    backgroundColor: '#131317',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 14,
    padding: 14,
    gap: 12,
  },
  challengeCompactRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 13,
  },
  challengeCompactIconWrap: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 2,
  },
  challengeCompletedCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#0095f6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  challengeCompactCopy: {
    flex: 1,
    minWidth: 0,
  },
  challengeCompactTitle: {
    color: '#ffffff',
    fontSize: 16.5,
    fontWeight: '700',
    lineHeight: 22,
  },
  challengeCompactDesc: {
    color: '#a1a1aa',
    fontSize: 13,
    lineHeight: 18,
    marginTop: 4,
  },
  challengeCompactMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 7,
  },
  challengeCompactMetaText: {
    color: '#8e8e93',
    fontSize: 12.5,
    fontWeight: '500',
  },
  challengeCompactViewBtn: {
    backgroundColor: '#26262a',
    borderRadius: 10,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  challengeCompactViewBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
  monetizationState: {
    flex: 1,
    minHeight: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  monetizationStateContent: {
    flexGrow: 1,
    paddingTop: 0,
  },
  settingsSkeletonWrap: {
    paddingTop: 4,
    paddingBottom: 24,
  },
  settingsSkeletonCard: {
    backgroundColor: '#161618',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    overflow: 'hidden',
    marginBottom: 22,
  },
  settingsSkeletonTopHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  settingsSkeletonTopLines: {
    flex: 1,
    paddingRight: 16,
    gap: 10,
  },
  settingsSkeletonCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#2e2e32',
  },
  settingsSkeletonOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 15,
    gap: 14,
  },
  settingsSkeletonIconSquare: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#2e2e32',
  },
  settingsSkeletonRowLines: {
    flex: 1,
    gap: 8,
    paddingRight: 12,
  },
  settingsSkeletonRadio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#2e2e32',
  },
  settingsSkeletonSectionPill: {
    width: 72,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#2e2e32',
    marginBottom: 12,
    marginLeft: 4,
  },
  settingsSkeletonListCard: {
    backgroundColor: '#161618',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    overflow: 'hidden',
    marginBottom: 22,
  },
  settingsSkeletonListRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 15,
    gap: 14,
  },
  settingsSkeletonBar: {
    borderRadius: 7,
    backgroundColor: '#2e2e32',
  },
  monetizeSkeletonWrap: {
    paddingTop: 6,
  },
  monetizeSkeletonTopCard: {
    backgroundColor: '#161618',
    borderRadius: 18,
    padding: 18,
    marginBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  monetizeSkeletonSquare: {
    width: 68,
    height: 68,
    borderRadius: 16,
    backgroundColor: '#2e2e32',
  },
  monetizeSkeletonTopLines: {
    flex: 1,
    gap: 12,
  },
  monetizeSkeletonPayoutCard: {
    backgroundColor: '#161618',
    borderRadius: 18,
    height: 58,
    paddingHorizontal: 18,
    marginBottom: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  monetizeSkeletonSectionBar: {
    width: 112,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#2e2e32',
    marginBottom: 14,
    marginLeft: 4,
  },
  monetizeSkeletonRowCard: {
    backgroundColor: '#161618',
    borderRadius: 18,
    height: 68,
    paddingHorizontal: 16,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  monetizeSkeletonIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#2e2e32',
    marginRight: 14,
  },
  monetizeSkeletonRowLines: {
    flex: 1,
    gap: 8,
    paddingRight: 12,
  },
  monetizeSkeletonPill: {
    width: 44,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#2e2e32',
    marginRight: 10,
  },
  monetizeSkeletonBar: {
    borderRadius: 7,
    backgroundColor: '#2e2e32',
  },
  payoutScreenIntro: {
    color: '#8e8e93',
    fontSize: 14.5,
    lineHeight: 21,
    marginTop: 10,
    marginBottom: 16,
  },
  payoutAccountCard: {
    backgroundColor: '#131317',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
  },
  payoutAccountHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  payoutAccountBadgeRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  payoutAccountIcon: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  payoutAccountTitle: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600',
  },
  payoutAccountSub: {
    color: '#8e8e93',
    fontSize: 12.5,
    marginTop: 2,
  },
  payoutAccountEditBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: 'rgba(124, 58, 237, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(124, 58, 237, 0.35)',
  },
  payoutAccountEditText: {
    color: '#c4b5fd',
    fontSize: 12.5,
    fontWeight: '600',
  },
  payoutAccountMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
  },
  payoutAccountVerifiedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  payoutAccountVerifiedText: {
    color: '#86efac',
    fontSize: 12,
    fontWeight: '600',
  },
  payoutAccountEditInfoLink: {
    color: '#2585f4',
    fontSize: 12.5,
    fontWeight: '600',
  },
  payoutDetailsSectionTitle: {
    color: '#8e8e93',
    fontSize: 14,
    fontWeight: '500',
    marginTop: 10,
    marginBottom: 10,
    marginLeft: 4,
  },
  payoutDetailRows: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
  },
  payoutDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingVertical: 7,
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  payoutDetailLabel: {
    color: '#8e8e93',
    fontSize: 12.5,
    width: 96,
  },
  payoutDetailValue: {
    flex: 1,
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '500',
    textAlign: 'right',
  },
  payoutSetupEmptyCard: {
    backgroundColor: '#131317',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 16,
    padding: 22,
    alignItems: 'center',
    marginBottom: 16,
  },
  payoutSetupEmptyTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
    marginTop: 10,
  },
  payoutSetupEmptySub: {
    color: '#8e8e93',
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 14,
  },
  payoutSetupEmptyBtn: {
    backgroundColor: '#7c3aed',
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 11,
  },
  payoutSetupEmptyBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
  payoutHistoryCard: {
    backgroundColor: '#131317',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 18,
  },
  payoutHistoryRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 16,
  },
  payoutHistoryRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  payoutHistoryIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  payoutHistoryTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  payoutHistoryAmount: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  payoutStatusBadge: {
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  payoutStatusBadgeText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  payoutHistoryDest: {
    color: '#d4d4d8',
    fontSize: 13,
    marginTop: 4,
  },
  payoutHistoryDate: {
    color: '#8e8e93',
    fontSize: 11.5,
    marginTop: 3,
  },
  payoutHistoryReason: {
    color: '#fca5a5',
    fontSize: 12,
    marginTop: 4,
    lineHeight: 17,
  },
  payoutHistoryEmptyCard: {
    backgroundColor: '#131317',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 16,
    padding: 26,
    alignItems: 'center',
    marginBottom: 18,
  },
  payoutHistoryEmptyTitle: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600',
    marginTop: 10,
  },
  payoutHistoryEmptySub: {
    color: '#8e8e93',
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
    marginTop: 4,
  },
  payoutBalanceCard: {
    backgroundColor: '#131317',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 16,
    padding: 18,
    marginBottom: 16,
  },
  payoutThresholdBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.35)',
    borderRadius: 14,
    padding: 13,
    marginBottom: 18,
  },
  payoutThresholdTitle: {
    color: '#fbbf24',
    fontSize: 13.5,
    fontWeight: '600',
  },
  payoutThresholdSub: {
    color: '#e4e4e7',
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 3,
  },
  payoutInputDisabled: {
    opacity: 0.45,
  },
  payoutBalanceLabel: {
    color: '#8e8e93',
    fontSize: 14,
  },
  payoutBalanceAmount: {
    color: '#ffffff',
    fontSize: 32,
    fontWeight: '600',
    marginTop: 6,
  },
  payoutRequestButton: {
    backgroundColor: '#7c3aed',
    borderRadius: 14,
    alignItems: 'center',
    paddingVertical: 15,
    marginTop: 13,
  },
  payoutRequestButtonDisabled: {
    backgroundColor: '#27272a',
    opacity: 0.75,
  },
  payoutRequestButtonText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600',
  },
  payoutRequestButtonTextDisabled: {
    color: '#a1a1aa',
  },
  payoutMethodRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 8,
  },
  payoutMethodButton: {
    flex: 1,
    minHeight: 46,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 12,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  payoutMethodButtonActive: {
    backgroundColor: '#7c3aed',
    borderColor: '#7c3aed',
  },
  payoutMethodButtonText: {
    color: '#ddd',
    fontSize: 12,
    fontWeight: '600',
  },
  payoutMethodButtonTextActive: {
    color: '#ffffff',
  },
  payoutHint: {
    color: '#8e8e93',
    fontSize: 12,
    lineHeight: 17,
    marginTop: -2,
    marginBottom: 10,
  },
  payoutProcessingNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 15,
    padding: 12,
    borderRadius: 14,
    backgroundColor: '#131317',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  payoutProcessingNoteText: {
    flex: 1,
    color: '#8e8e93',
    fontSize: 12,
    lineHeight: 18,
  },
  payoutSubmittedContent: {
    flex: 1,
    alignItems: 'center',
    paddingTop: 48,
    paddingHorizontal: 10,
  },
  payoutSuccessIcon: {
    width: 142,
    height: 142,
    borderRadius: 71,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#061b0e',
    borderWidth: 2,
    borderColor: '#43f27b',
    shadowColor: '#20e968',
    shadowOpacity: 0.5,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 0 },
    elevation: 10,
    marginBottom: 30,
  },
  payoutSuccessTitle: {
    color: '#ffffff',
    fontSize: 28,
    fontWeight: '700',
    textAlign: 'center',
  },
  payoutSuccessDescription: {
    color: '#c8c8c8',
    fontSize: 16,
    lineHeight: 24,
    textAlign: 'center',
    marginTop: 10,
    maxWidth: 320,
  },
  payoutSuccessAmount: {
    color: '#43f27b',
    fontSize: 15,
    fontWeight: '700',
    marginTop: 12,
  },
  payoutRejectedIcon: {
    width: 142,
    height: 142,
    borderRadius: 71,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#220b0e',
    borderWidth: 2,
    borderColor: '#f87171',
    shadowColor: '#ef4444',
    shadowOpacity: 0.45,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 0 },
    elevation: 10,
    marginBottom: 30,
  },
  payoutRejectedAmount: {
    color: '#f87171',
    fontSize: 15,
    fontWeight: '700',
    marginTop: 12,
  },
  payoutRejectedReasonCard: {
    width: '100%',
    backgroundColor: 'rgba(248, 113, 113, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.38)',
    borderRadius: 16,
    padding: 16,
    marginTop: 28,
  },
  payoutRejectedReasonHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  payoutRejectedReasonTitle: {
    color: '#fca5a5',
    fontSize: 14,
    fontWeight: '700',
  },
  payoutRejectedReasonText: {
    color: '#f5f5f5',
    fontSize: 15,
    lineHeight: 22,
  },
  payoutWaitCard: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
    backgroundColor: '#131317',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 16,
    padding: 18,
    marginTop: 30,
  },
  payoutWaitLabel: {
    color: '#c4c4c4',
    fontSize: 15,
  },
  payoutWaitAmount: {
    color: '#43f27b',
    fontSize: 25,
    fontWeight: '700',
    marginTop: 2,
  },
  payoutCountdown: {
    color: '#8e8e93',
    fontSize: 12,
    marginTop: 4,
  },
  payoutInfoCard: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: '#131317',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 16,
    padding: 16,
    marginTop: 24,
  },
  payoutInfoText: {
    flex: 1,
    color: '#c4c4c4',
    fontSize: 15,
    lineHeight: 23,
  },
  payoutBackButton: {
    width: '100%',
    backgroundColor: '#7c3aed',
    borderRadius: 14,
    alignItems: 'center',
    paddingVertical: 16,
    marginTop: 'auto',
    marginBottom: 4,
  },
  payoutBackButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  monetizationMessage: { color: '#aaa', fontSize: 14, paddingVertical: 18 },
  monetizationError: { color: '#fca5a5', fontSize: 13, lineHeight: 19 },
  secondaryBtn: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    backgroundColor: '#131317',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginTop: 14,
  },
  secondaryBtnText: { color: '#fff', fontWeight: '600' },
  earningsCard: {
    backgroundColor: '#241b0b', borderColor: '#8a5a13', borderWidth: 1,
    borderRadius: 16, padding: 16, marginBottom: 18,
  },
  earningsLabel: { color: '#d6b477', fontSize: 12, fontWeight: '600' },
  earningsAmount: { color: '#ffd166', fontSize: 28, fontWeight: '800', marginTop: 6 },
  earningsRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12, gap: 8 },
  earningsMeta: { color: '#a89573', fontSize: 11, flex: 1 },
  fieldLabel: { color: '#ddd', fontSize: 13, fontWeight: '600', marginBottom: 7, marginTop: 5 },
  input: {
    backgroundColor: '#131317', borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 12, color: '#fff', paddingHorizontal: 14, paddingVertical: 12,
    fontSize: 14, marginBottom: 10,
  },
  langRow: {
    width: '100%',
    minHeight: 56,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
  },
  langLabel: {
    flexGrow: 1,
    flexShrink: 0,
    minWidth: 120,
    color: '#fff',
    fontSize: 16,
    lineHeight: 30,
    includeFontPadding: true,
  },
  languageScreenContainer: {
    flex: 1,
    backgroundColor: '#000000',
  },
  languageHeaderBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: '#000000',
  },
  languageHeaderIconButton: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  languageHeaderTitleCol: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 10,
  },
  languageHeaderMainTitle: {
    color: '#ffffff',
    fontSize: 17,
    fontWeight: '600',
  },
  languageHeaderSubTitle: {
    color: '#8e8e93',
    fontSize: 12.5,
    marginTop: 1,
  },
  languageSearchSection: {
    paddingHorizontal: 14,
    paddingTop: 4,
    paddingBottom: 10,
    backgroundColor: '#000000',
  },
  languageSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#131317',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 46,
  },
  languageSearchInputField: {
    flex: 1,
    color: '#ffffff',
    fontSize: 14,
    outlineStyle: 'none',
    outlineWidth: 0,
  } as any,
  languageScrollView: {
    flex: 1,
    backgroundColor: '#000000',
  },
  languageScrollContentContainer: {
    paddingHorizontal: 14,
    paddingTop: 6,
  },
  languageCurrentCard: {
    backgroundColor: '#131317',
    borderWidth: 1,
    borderColor: 'rgba(124, 58, 237, 0.45)',
    borderRadius: 16,
    padding: 16,
    marginBottom: 18,
  },
  languageCurrentPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
  },
  languageCurrentPillText: {
    color: '#4ade80',
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  languageCurrentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  languageCurrentBadge: {
    width: 42,
    height: 42,
    borderRadius: 10,
    backgroundColor: '#3f1d7a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  languageCurrentBadgeText: {
    color: '#ffffff',
    fontSize: 17,
    fontWeight: '700',
  },
  languageCurrentNativeName: {
    color: '#ffffff',
    fontSize: 17,
    fontWeight: '600',
  },
  languageCurrentEngName: {
    color: '#8e8e93',
    fontSize: 12.5,
    marginTop: 2,
  },
  languageActiveTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(124, 58, 237, 0.2)',
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  languageActiveTagText: {
    color: '#c4b5fd',
    fontSize: 12,
    fontWeight: '600',
  },
  languageSectionHeader: {
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  languageSectionHeading: {
    color: '#8e8e93',
    fontSize: 14,
    fontWeight: '500',
  },
  languageOptionsCard: {
    backgroundColor: '#131317',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 22,
  },
  languageOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 14,
  },
  languageOptionRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  languageOptionRowSelected: {
    backgroundColor: 'rgba(124, 58, 237, 0.08)',
  },
  languageOptionAvatar: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#1c1c22',
    alignItems: 'center',
    justifyContent: 'center',
  },
  languageOptionAvatarSelected: {
    backgroundColor: '#3f1d7a',
  },
  languageOptionAvatarText: {
    color: '#e4e4e7',
    fontSize: 15,
    fontWeight: '700',
  },
  languageOptionAvatarTextSelected: {
    color: '#ffffff',
  },
  languageOptionInfo: {
    flex: 1,
    minWidth: 0,
  },
  languageOptionNative: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  languageOptionNativeSelected: {
    color: '#e9d5ff',
  },
  languageOptionLabel: {
    color: '#8e8e93',
    fontSize: 13.5,
    fontWeight: '500',
  },
  languageOptionHint: {
    color: '#71717a',
    fontSize: 11.5,
    marginTop: 2,
  },
  languageRadioWrapper: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  languageRadioChecked: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#7c3aed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  languageRadioUnchecked: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: '#52525b',
  },
  languageEmptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 36,
    paddingHorizontal: 20,
  },
  languageEmptyTitle: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600',
    marginTop: 10,
  },
  languageEmptySubtitle: {
    color: '#8e8e93',
    fontSize: 12.5,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 18,
  },
  aboutLogoBox: {
    alignItems: 'center',
    paddingTop: 56,
    paddingBottom: 28,
    paddingHorizontal: 20,
  },
  aboutLogoWrap: {
    width: 108,
    height: 108,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginBottom: 12,
  },
  aboutLogoImage: {
    width: 174,
    height: 174,
    flexShrink: 0,
    transform: [{ translateY: 7 }],
  },
  aboutAppName: { color: '#ffffff', fontSize: 27, fontWeight: '600', letterSpacing: -0.3 },
  aboutVersion: { color: '#8e8e93', fontSize: 15, marginTop: 4 },
});
