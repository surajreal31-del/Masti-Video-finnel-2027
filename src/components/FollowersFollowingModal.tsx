import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  Image,
  Modal,
  PanResponder,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import PullToRefreshIndicator from './PullToRefreshIndicator';
import VerifiedBadge from './VerifiedBadge';

export type FollowModalTab = 'followers' | 'following' | 'forYou';
const TAB_ORDER: FollowModalTab[] = ['followers', 'following', 'forYou'];

interface FollowersFollowingModalProps {
  visible: boolean;
  initialTab: 'followers' | 'following';
  onClose: () => void;
  onActiveTabChange?: (tab: FollowModalTab) => void;
  headerUserId: string;
  followersCount: number;
  followingCount: number;
  followerUsers: any[];
  followingUsers: any[];
  forYouUsers: any[];
  isOwnProfile: boolean;
  initialLoading: boolean;
  isNetworkOffline?: boolean;
  ptr: {
    phase: any;
    progress: number;
    refreshing: boolean;
    pullHandlers: any;
    onScroll: any;
    onRefresh: () => void;
  };
  isUserFollowing: (target: any) => boolean;
  isUserFollowerOfMe: (target: any) => boolean;
  isSelfUser: (target: any) => boolean;
  isCreatorVerified: (target: any) => boolean;
  hasActiveRing?: (target: any) => boolean;
  cleanDisplayName: (value: any, fallback?: string) => string;
  onToggleFollow: (target: any) => void;
  onPressUser: (target: any) => void;
  onRemoteSearch?: (query: string) => Promise<any[]>;
}

const USE_NATIVE_DRIVER = Platform.OS !== 'web';
const BG_COLOR = '#000000';
const SKELETON_FILL = '#131317';

const SkeletonRows: React.FC<{ count?: number }> = ({ count = 10 }) => {
  const pulse = useRef(new Animated.Value(0.6)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 750,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(pulse, {
          toValue: 0.58,
          duration: 750,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [pulse]);

  return (
    <Animated.View style={[styles.skeletonListWrap, { opacity: pulse }]}>
      {Array.from({ length: count }).map((_, idx) => (
        <View key={`sk-${idx}`} style={styles.skeletonRow}>
          <View style={styles.skeletonAvatar} />
          <View style={styles.skeletonTextCol}>
            <View style={styles.skeletonLinePrimary} />
            <View style={styles.skeletonLineSecondary} />
          </View>
          <View style={styles.skeletonButton} />
        </View>
      ))}
    </Animated.View>
  );
};

export const FollowersFollowingModal: React.FC<FollowersFollowingModalProps> = ({
  visible,
  initialTab,
  onClose,
  onActiveTabChange,
  headerUserId,
  followersCount,
  followingCount,
  followerUsers,
  followingUsers,
  forYouUsers,
  isOwnProfile,
  initialLoading,
  isNetworkOffline = false,
  ptr,
  isUserFollowing,
  isUserFollowerOfMe,
  isSelfUser,
  isCreatorVerified,
  hasActiveRing,
  cleanDisplayName,
  onToggleFollow,
  onPressUser,
  onRemoteSearch,
}) => {
  const insets = useSafeAreaInsets();
  const [measuredWidth, setMeasuredWidth] = useState<number>(
    () => Math.max(1, Dimensions.get('window')?.width || 360),
  );
  const pageWidth = Math.max(1, measuredWidth || 360);
  const pageWidthRef = useRef(pageWidth);
  pageWidthRef.current = pageWidth;

  const [activeTab, setActiveTab] = useState<FollowModalTab>(initialTab);
  const activeTabRef = useRef<FollowModalTab>(activeTab);
  activeTabRef.current = activeTab;

  const [searchQuery, setSearchQuery] = useState('');
  const [searchLoading, setSearchLoading] = useState(false);
  const [remoteSearchUsers, setRemoteSearchUsers] = useState<any[]>([]);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pagerOffsetX = useRef(
    new Animated.Value((TAB_ORDER.indexOf(initialTab) || 0) * pageWidth),
  ).current;
  const currentOffsetRef = useRef((TAB_ORDER.indexOf(initialTab) || 0) * pageWidth);
  const dragStartOffsetRef = useRef(0);
  const isDraggingRef = useRef(false);
  const lastWheelSwipeRef = useRef(0);
  const pagerRef = useRef<any>(null);

  const tabLayoutsRef = useRef<Partial<Record<FollowModalTab, { x: number; width: number }>>>({});
  const [tabLayoutVersion, setTabLayoutVersion] = useState(0);

  // Track exact synchronous offset without async stopAnimation delay
  useEffect(() => {
    const id = pagerOffsetX.addListener(({ value }) => {
      currentOffsetRef.current = value;
    });
    return () => {
      pagerOffsetX.removeListener(id);
    };
  }, [pagerOffsetX]);

  const animateToTab = useCallback(
    (tab: FollowModalTab, animated = true) => {
      const idx = Math.max(0, TAB_ORDER.indexOf(tab));
      const targetX = idx * pageWidthRef.current;
      activeTabRef.current = tab;
      if (!animated) {
        pagerOffsetX.stopAnimation();
        pagerOffsetX.setValue(targetX);
        currentOffsetRef.current = targetX;
        setActiveTab(tab);
        return;
      }
      pagerOffsetX.stopAnimation();
      Animated.timing(pagerOffsetX, {
        toValue: targetX,
        duration: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start(({ finished }) => {
        if (finished) {
          currentOffsetRef.current = targetX;
        }
        setActiveTab(tab);
      });
    },
    [pagerOffsetX],
  );

  // Keep pager offset aligned when viewport resizes while idle
  useEffect(() => {
    if (!visible || isDraggingRef.current) return;
    const idx = Math.max(0, TAB_ORDER.indexOf(activeTabRef.current));
    const targetX = idx * pageWidth;
    pagerOffsetX.setValue(targetX);
    currentOffsetRef.current = targetX;
  }, [pageWidth, visible, pagerOffsetX]);

  useEffect(() => {
    if (visible) {
      const startIdx = Math.max(0, TAB_ORDER.indexOf(initialTab));
      const startOffset = startIdx * pageWidthRef.current;
      activeTabRef.current = initialTab;
      setActiveTab(initialTab);
      pagerOffsetX.stopAnimation();
      pagerOffsetX.setValue(startOffset);
      currentOffsetRef.current = startOffset;
      setSearchQuery('');
      setSearchLoading(false);
      setRemoteSearchUsers([]);
    } else if (searchTimerRef.current) {
      clearTimeout(searchTimerRef.current);
      searchTimerRef.current = null;
    }
  }, [visible, initialTab, pagerOffsetX]);

  const onActiveTabChangeRef = useRef(onActiveTabChange);
  onActiveTabChangeRef.current = onActiveTabChange;

  useEffect(() => {
    onActiveTabChangeRef.current?.(activeTab);
  }, [activeTab]);

  const handleSelectTab = useCallback(
    (tab: FollowModalTab) => {
      if (tab === activeTabRef.current) return;
      animateToTab(tab, true);
    },
    [animateToTab],
  );

  // Zero React state updates during finger drag — pure Animated.Value updates at 60/120fps
  const startHorizontalDrag = useCallback(() => {
    isDraggingRef.current = true;
    pagerOffsetX.stopAnimation();
    dragStartOffsetRef.current = currentOffsetRef.current;
  }, [pagerOffsetX]);

  const moveHorizontalDrag = useCallback(
    (dx: number) => {
      const w = pageWidthRef.current;
      const maxOffset = w * (TAB_ORDER.length - 1);
      const rawOffset = dragStartOffsetRef.current - dx;
      let nextOffset = rawOffset;
      if (rawOffset < 0) {
        nextOffset = rawOffset * 0.22;
      } else if (rawOffset > maxOffset) {
        nextOffset = maxOffset + (rawOffset - maxOffset) * 0.22;
      }
      pagerOffsetX.setValue(nextOffset);
    },
    [pagerOffsetX],
  );

  const finishHorizontalDrag = useCallback(
    (dx: number, vx: number) => {
      isDraggingRef.current = false;
      const w = pageWidthRef.current;
      const maxOffset = w * (TAB_ORDER.length - 1);
      const currentOffset = Math.max(
        0,
        Math.min(maxOffset, dragStartOffsetRef.current - dx),
      );
      const startIdx = Math.max(
        0,
        Math.min(TAB_ORDER.length - 1, Math.round(dragStartOffsetRef.current / w)),
      );
      let targetIdx = Math.round(currentOffset / w);
      if (vx < -0.25 || dx < -w * 0.18) {
        targetIdx = Math.min(TAB_ORDER.length - 1, startIdx + 1);
      } else if (vx > 0.25 || dx > w * 0.18) {
        targetIdx = Math.max(0, startIdx - 1);
      }
      animateToTab(TAB_ORDER[targetIdx] || 'followers', true);
    },
    [animateToTab],
  );

  // Native PanResponder for non-web builds
  const nativePanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onStartShouldSetPanResponderCapture: () => false,
        onMoveShouldSetPanResponder: (_evt, g) =>
          Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.25,
        onMoveShouldSetPanResponderCapture: (_evt, g) =>
          Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.35,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          startHorizontalDrag();
        },
        onPanResponderMove: (_evt, g) => {
          moveHorizontalDrag(g.dx);
        },
        onPanResponderRelease: (_evt, g) => {
          finishHorizontalDrag(g.dx, g.vx);
        },
        onPanResponderTerminate: (_evt, g) => {
          finishHorizontalDrag(g.dx, g.vx);
        },
      }),
    [startHorizontalDrag, moveHorizontalDrag, finishHorizontalDrag],
  );

  // Direct DOM touch + mouse swipe for Web / Capacitor Android WebView
  useEffect(() => {
    const node = pagerRef.current;
    if (
      Platform.OS !== 'web' ||
      !visible ||
      !node ||
      typeof node.addEventListener !== 'function'
    ) {
      return;
    }

    let activeTouchId: number | null = null;
    let startX = 0;
    let startY = 0;
    let lastX = 0;
    let lastTime = 0;
    let vx = 0;
    let axis: 'horizontal' | 'vertical' | null = null;
    let trackingMouse = false;

    const findTouch = (list: TouchList, id: number | null) => {
      if (id === null) return null;
      for (let i = 0; i < list.length; i += 1) {
        if (list[i].identifier === id) return list[i];
      }
      return null;
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        activeTouchId = null;
        axis = null;
        return;
      }
      const touch = e.touches[0];
      activeTouchId = touch.identifier;
      startX = touch.clientX;
      startY = touch.clientY;
      lastX = touch.clientX;
      lastTime = performance.now();
      vx = 0;
      axis = null;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (activeTouchId === null) return;
      const touch = findTouch(e.touches, activeTouchId);
      if (!touch) return;
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;

      if (axis === null) {
        if (Math.abs(dy) > 9 && Math.abs(dy) >= Math.abs(dx)) {
          axis = 'vertical';
          activeTouchId = null;
          return;
        }
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) {
          axis = 'horizontal';
          startHorizontalDrag();
        } else {
          return;
        }
      }

      if (axis === 'horizontal') {
        if (e.cancelable) e.preventDefault();
        const now = performance.now();
        const dt = Math.max(1, now - lastTime);
        vx = (touch.clientX - lastX) / dt;
        lastX = touch.clientX;
        lastTime = now;
        moveHorizontalDrag(dx);
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (axis === 'horizontal') {
        const touch = findTouch(e.changedTouches, activeTouchId);
        const finalDx = touch ? touch.clientX - startX : lastX - startX;
        finishHorizontalDrag(finalDx, vx);
      }
      activeTouchId = null;
      axis = null;
    };

    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      trackingMouse = true;
      startX = e.clientX;
      startY = e.clientY;
      lastX = e.clientX;
      lastTime = performance.now();
      vx = 0;
      axis = null;
    };

    const onMouseMove = (e: MouseEvent) => {
      if (!trackingMouse) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (axis === null) {
        if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) {
          axis = 'vertical';
          trackingMouse = false;
          return;
        }
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) {
          axis = 'horizontal';
          startHorizontalDrag();
        } else {
          return;
        }
      }
      if (axis === 'horizontal') {
        if (e.cancelable) e.preventDefault();
        const now = performance.now();
        const dt = Math.max(1, now - lastTime);
        vx = (e.clientX - lastX) / dt;
        lastX = e.clientX;
        lastTime = now;
        moveHorizontalDrag(dx);
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (!trackingMouse) return;
      trackingMouse = false;
      if (axis === 'horizontal') {
        finishHorizontalDrag(e.clientX - startX, vx);
      }
      axis = null;
    };

    node.addEventListener('touchstart', onTouchStart, { passive: true });
    node.addEventListener('touchmove', onTouchMove, { passive: false });
    node.addEventListener('touchend', onTouchEnd, { passive: true });
    node.addEventListener('touchcancel', onTouchEnd, { passive: true });
    node.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);

    return () => {
      node.removeEventListener('touchstart', onTouchStart);
      node.removeEventListener('touchmove', onTouchMove);
      node.removeEventListener('touchend', onTouchEnd);
      node.removeEventListener('touchcancel', onTouchEnd);
      node.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [visible, startHorizontalDrag, moveHorizontalDrag, finishHorizontalDrag]);

  const onRemoteSearchRef = useRef(onRemoteSearch);
  onRemoteSearchRef.current = onRemoteSearch;

  useEffect(() => {
    if (!visible) return;
    const trimmed = searchQuery.trim().replace(/^@+/, '');
    if (searchTimerRef.current) {
      clearTimeout(searchTimerRef.current);
      searchTimerRef.current = null;
    }

    if (!trimmed) {
      setSearchLoading(false);
      setRemoteSearchUsers([]);
      return;
    }

    let cancelled = false;
    setSearchLoading(true);

    const browserOffline =
      isNetworkOffline || (typeof navigator !== 'undefined' && navigator.onLine === false);
    if (browserOffline) {
      // Keep grey skeleton visible until connectivity returns
      return () => {
        cancelled = true;
      };
    }

    const minDelayPromise = new Promise<void>((resolve) => {
      searchTimerRef.current = setTimeout(() => {
        searchTimerRef.current = null;
        resolve();
      }, 280);
    });

    const remoteSearchFn = onRemoteSearchRef.current;
    let searchErrored = false;
    const remotePromise =
      activeTab === 'forYou' && remoteSearchFn && trimmed.length >= 2
        ? remoteSearchFn(trimmed).catch(() => {
            searchErrored = true;
            return [];
          })
        : Promise.resolve([]);

    void Promise.all([minDelayPromise, remotePromise]).then(([, remoteResults]) => {
      if (cancelled) return;
      const nowOffline =
        isNetworkOffline || (typeof navigator !== 'undefined' && navigator.onLine === false);
      if (nowOffline || searchErrored) {
        return;
      }
      if (activeTab === 'forYou' && Array.isArray(remoteResults)) {
        setRemoteSearchUsers(remoteResults);
      }
      setSearchLoading(false);
    });

    return () => {
      cancelled = true;
      if (searchTimerRef.current) {
        clearTimeout(searchTimerRef.current);
        searchTimerRef.current = null;
      }
    };
  }, [searchQuery, activeTab, visible, isNetworkOffline]);

  const isInternalFollowModalId = useCallback((val: any) => {
    const clean = String(val ?? '').trim().replace(/^@+/, '');
    return Boolean(clean && /^(usr|fol|med|not|notif|msg|conv|call)_[a-z0-9_-]+$/i.test(clean));
  }, []);

  const isNonActorFollowRowId = useCallback((val: any) => {
    const clean = String(val ?? '').trim().replace(/^@+/, '');
    return Boolean(clean && /^(fol|med|not|notif|msg|conv|call)_[a-z0-9_-]+$/i.test(clean));
  }, []);

  const pickModalHandle = useCallback(
    (item: any, fallback = 'creator') => {
      const candidates = [item?.userId, item?.user, item?.username, item?.id];
      const cleaned = candidates
        .map((c) => String(c ?? '').trim().replace(/^@+/, ''))
        .filter((c) => Boolean(c) && !isNonActorFollowRowId(c));
      const realHandle = cleaned.find((c) => !isInternalFollowModalId(c));
      return realHandle || cleaned[0] || fallback;
    },
    [isInternalFollowModalId, isNonActorFollowRowId],
  );

  const cleanHeaderUserId = useMemo(() => {
    const raw = String(headerUserId || 'Profile').trim().replace(/^@+/, '');
    if (!raw || isNonActorFollowRowId(raw)) return 'Profile';
    return raw;
  }, [headerUserId, isNonActorFollowRowId]);

  const mergedForYouUsers = useMemo(() => {
    if (remoteSearchUsers.length > 0 && searchQuery.trim().length >= 2) {
      const seen = new Set<string>();
      const merged: any[] = [];
      [...forYouUsers, ...remoteSearchUsers].forEach((u) => {
        const key = pickModalHandle(u, '').toLowerCase();
        if (!key || seen.has(key)) return;
        seen.add(key);
        merged.push(u);
      });
      return merged;
    }
    return forYouUsers;
  }, [forYouUsers, remoteSearchUsers, searchQuery, pickModalHandle]);

  const filterListByQuery = useCallback(
    (list: any[]) => {
      const q = searchQuery.trim().replace(/^@+/, '').toLowerCase();
      if (!q) return list;
      return list.filter((item) => {
        const uid = pickModalHandle(item, '').toLowerCase();
        const uname = String(item?.name || '').trim().toLowerCase();
        const email = String(item?.email || '').trim().toLowerCase();
        return uid.includes(q) || uname.includes(q) || email.includes(q);
      });
    },
    [searchQuery, pickModalHandle],
  );

  const filteredFollowers = useMemo(
    () => filterListByQuery(followerUsers),
    [filterListByQuery, followerUsers],
  );
  const filteredFollowing = useMemo(
    () => filterListByQuery(followingUsers),
    [filterListByQuery, followingUsers],
  );
  const filteredForYou = useMemo(
    () => filterListByQuery(mergedForYouUsers),
    [filterListByQuery, mergedForYouUsers],
  );

  const displayFollowersCount = Math.max(0, Number(followersCount) || 0);
  const displayFollowingCount = Math.max(0, Number(followingCount) || 0);

  const isInitialBlankSkeleton = (initialLoading || isNetworkOffline) && searchQuery.trim().length === 0;
  const showListSkeleton = isInitialBlankSkeleton || searchLoading || isNetworkOffline;
  const showSearchBar = !isInitialBlankSkeleton;

  const topInsetPad =
    Platform.OS === 'ios'
      ? Math.max(insets.top + 4, 44)
      : Math.max(insets.top + 6, 12);

  // Match the exact tab width from the photo (`~37%` / `~37%` / `~26%`) using pure GPU translateX + scaleX
  const indicatorMetrics = useMemo(() => {
    const l0 = tabLayoutsRef.current.followers;
    const l1 = tabLayoutsRef.current.following;
    const l2 = tabLayoutsRef.current.forYou;
    const w0 = pageWidth * (1.12 / 3);
    const w1 = pageWidth * (1.12 / 3);
    const w2 = pageWidth * (0.76 / 3);
    const t0 = l0 && l0.width > 0 ? l0 : { x: 0, width: w0 };
    const t1 = l1 && l1.width > 0 ? l1 : { x: w0, width: w1 };
    const t2 = l2 && l2.width > 0 ? l2 : { x: w0 + w1, width: w2 };
    return {
      centers: [
        t0.x + t0.width / 2 - 0.5,
        t1.x + t1.width / 2 - 0.5,
        t2.x + t2.width / 2 - 0.5,
      ],
      widths: [t0.width, t1.width, t2.width],
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageWidth, tabLayoutVersion]);

  const indicatorTranslateX = pagerOffsetX.interpolate({
    inputRange: [0, pageWidth, pageWidth * 2],
    outputRange: indicatorMetrics.centers,
    extrapolate: 'clamp',
  });

  const indicatorScaleX = pagerOffsetX.interpolate({
    inputRange: [0, pageWidth, pageWidth * 2],
    outputRange: indicatorMetrics.widths,
    extrapolate: 'clamp',
  });

  const tab0Opacity = pagerOffsetX.interpolate({
    inputRange: [0, pageWidth, pageWidth * 2],
    outputRange: [1, 0.58, 0.58],
    extrapolate: 'clamp',
  });
  const tab1Opacity = pagerOffsetX.interpolate({
    inputRange: [0, pageWidth, pageWidth * 2],
    outputRange: [0.58, 1, 0.58],
    extrapolate: 'clamp',
  });
  const tab2Opacity = pagerOffsetX.interpolate({
    inputRange: [0, pageWidth, pageWidth * 2],
    outputRange: [0.58, 0.58, 1],
    extrapolate: 'clamp',
  });

  const renderUserRow = (item: any, tabKey: FollowModalTab, userIdx: number) => {
    const isFollowing = isUserFollowing(item);
    const isSelf = isSelfUser(item);
    const isFollowerOfMe =
      (isOwnProfile && tabKey === 'followers') || isUserFollowerOfMe(item);

    const fullUserId = pickModalHandle(item, 'creator');

    const cleanedName = cleanDisplayName(item?.name, '');
    const showSubtitle =
      Boolean(cleanedName) &&
      !isInternalFollowModalId(cleanedName) &&
      cleanedName.toLowerCase() !== 'new user' &&
      cleanedName.toLowerCase() !== 'masti creator' &&
      cleanedName.toLowerCase() !== fullUserId.toLowerCase();

    const hasValidAvatar = Boolean(
      item?.profileImage && !String(item.profileImage).includes('pravatar'),
    );
    const showRing = Boolean(hasActiveRing?.(item));
    const verified = isCreatorVerified(item);
    const uniqueKey = `fm-${tabKey}-${fullUserId.toLowerCase() || 'usr'}-${userIdx}`;

    return (
      <View key={uniqueKey} style={styles.userRow}>
        <TouchableOpacity
          style={styles.userLeftTouchable}
          onPress={() => {
            onClose();
            onPressUser(item);
          }}
          activeOpacity={0.75}
        >
          {showRing ? (
            <LinearGradient
              colors={['#FEDA75', '#FA7E1E', '#D62976', '#962FBF', '#4F5BD5']}
              style={styles.avatarRingOuter}
            >
              <View style={styles.avatarRingInner}>
                {hasValidAvatar ? (
                  <Image
                    source={{ uri: item.profileImage }}
                    style={styles.avatarImgInner}
                  />
                ) : (
                  <View style={styles.avatarPlaceholderInner}>
                    <Ionicons name="person" size={22} color="#8E959E" />
                  </View>
                )}
              </View>
            </LinearGradient>
          ) : hasValidAvatar ? (
            <Image
              source={{ uri: item.profileImage }}
              style={styles.avatarImg}
            />
          ) : (
            <View style={styles.avatarPlaceholder}>
              <Ionicons name="person" size={24} color="#8E959E" />
            </View>
          )}

          <View style={styles.userTextCol}>
            <View style={styles.userIdRow}>
              <Text style={styles.userIdText}>{fullUserId || 'creator'}</Text>
              {verified && <VerifiedBadge size={14} />}
            </View>
            {showSubtitle && (
              <Text style={styles.displayNameText} numberOfLines={1}>
                {cleanedName}
              </Text>
            )}
          </View>
        </TouchableOpacity>

        {!isSelf && (
          <TouchableOpacity
            style={[
              styles.actionBtn,
              isFollowing ? styles.actionBtnFollowing : styles.actionBtnFollow,
            ]}
            onPress={() => onToggleFollow(item)}
            activeOpacity={0.8}
          >
            <Text style={styles.actionBtnText} numberOfLines={1}>
              {isFollowing
                ? 'Following'
                : isFollowerOfMe
                  ? 'Follow back'
                  : 'Follow'}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  const renderTabPage = (tabKey: FollowModalTab, usersList: any[]) => (
    <View
      key={`page-${tabKey}`}
      style={[styles.pagePane, { width: pageWidth }]}
      {...ptr.pullHandlers}
    >
      <PullToRefreshIndicator
        phase={ptr.phase}
        progress={ptr.progress}
        top={18}
      />
      <ScrollView
        style={[
          styles.scrollView,
          ptr.refreshing && { opacity: 0.45 },
          Platform.OS === 'web' && ({ touchAction: 'pan-y', WebkitOverflowScrolling: 'touch' } as any),
        ]}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled
        showsVerticalScrollIndicator={false}
        alwaysBounceVertical
        overScrollMode="always"
        onScroll={ptr.onScroll}
        scrollEventThrottle={16}
        refreshControl={
          <RefreshControl
            refreshing={ptr.refreshing}
            onRefresh={ptr.onRefresh}
            tintColor="#ffffff"
            colors={['#ffffff']}
            progressBackgroundColor="#171717"
          />
        }
      >
        {showListSkeleton ? (
          <SkeletonRows count={10} />
        ) : usersList.length === 0 ? (
          <View style={styles.emptyWrap}>
            <Ionicons
              name={
                searchQuery.trim()
                  ? 'search-outline'
                  : tabKey === 'followers'
                    ? 'people-outline'
                    : 'person-add-outline'
              }
              size={52}
              color="#3F454D"
            />
            <Text style={styles.emptyTitle}>
              {searchQuery.trim()
                ? 'No users found'
                : tabKey === 'followers'
                  ? 'No followers yet'
                  : tabKey === 'following'
                    ? 'Not following anyone yet'
                    : 'No suggestions right now'}
            </Text>
            <Text style={styles.emptySubtitle}>
              {searchQuery.trim()
                ? `"${searchQuery.trim()}" se milta hua koi user nahi mila.`
                : tabKey === 'followers'
                  ? 'Jab real users is account ko follow karenge, wo yahan dikhenge.'
                  : tabKey === 'following'
                    ? 'Dusre creators ko follow karein, wo yahan show honge.'
                    : 'Naye creators discover karne ke liye search karein.'}
            </Text>
          </View>
        ) : (
          usersList.map((item, idx) => renderUserRow(item, tabKey, idx))
        )}
      </ScrollView>
    </View>
  );

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View
        style={styles.screen}
        onLayout={(e: any) => {
          const w = Number(e?.nativeEvent?.layout?.width || 0);
          if (w > 0 && Math.abs(w - pageWidthRef.current) > 0.5) {
            setMeasuredWidth(w);
          }
        }}
      >
        {/* Top Header */}
        <View style={[styles.header, { paddingTop: Math.max(12, topInsetPad) }]}>
          <TouchableOpacity
            onPress={onClose}
            style={styles.backBtn}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
          </TouchableOpacity>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {cleanHeaderUserId}
          </Text>
        </View>

        {/* Tabs Row matching reference screenshot proportions */}
        <View style={styles.tabsRow}>
          <TouchableOpacity
            style={styles.tabItem}
            onPress={() => handleSelectTab('followers')}
            onLayout={(e) => {
              const { x, width } = e.nativeEvent.layout;
              const prev = tabLayoutsRef.current.followers;
              if (!prev || Math.abs(prev.x - x) > 0.5 || Math.abs(prev.width - width) > 0.5) {
                tabLayoutsRef.current.followers = { x, width };
                setTabLayoutVersion((v) => v + 1);
              }
            }}
            activeOpacity={0.75}
          >
            <Animated.Text
              style={[styles.tabText, { opacity: tab0Opacity }]}
              numberOfLines={1}
            >
              {displayFollowersCount.toLocaleString()} followers
            </Animated.Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.tabItem}
            onPress={() => handleSelectTab('following')}
            onLayout={(e) => {
              const { x, width } = e.nativeEvent.layout;
              const prev = tabLayoutsRef.current.following;
              if (!prev || Math.abs(prev.x - x) > 0.5 || Math.abs(prev.width - width) > 0.5) {
                tabLayoutsRef.current.following = { x, width };
                setTabLayoutVersion((v) => v + 1);
              }
            }}
            activeOpacity={0.75}
          >
            <Animated.Text
              style={[styles.tabText, { opacity: tab1Opacity }]}
              numberOfLines={1}
            >
              {displayFollowingCount.toLocaleString()} following
            </Animated.Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabItem, styles.tabItemForYou]}
            onPress={() => handleSelectTab('forYou')}
            onLayout={(e) => {
              const { x, width } = e.nativeEvent.layout;
              const prev = tabLayoutsRef.current.forYou;
              if (!prev || Math.abs(prev.x - x) > 0.5 || Math.abs(prev.width - width) > 0.5) {
                tabLayoutsRef.current.forYou = { x, width };
                setTabLayoutVersion((v) => v + 1);
              }
            }}
            activeOpacity={0.75}
          >
            <Animated.Text
              style={[styles.tabText, { opacity: tab2Opacity }]}
              numberOfLines={1}
            >
              For You
            </Animated.Text>
          </TouchableOpacity>

          {/* Full-tab-width GPU-animated white line matching screenshot */}
          <Animated.View
            pointerEvents="none"
            style={[
              styles.slidingTabIndicator,
              {
                transform: [
                  { translateX: indicatorTranslateX },
                  { scaleX: indicatorScaleX },
                ],
              },
            ]}
          />
        </View>

        {/* Search Bar */}
        {showSearchBar && (
          <View style={styles.searchContainer}>
            <View style={styles.searchBox}>
              <Ionicons name="search" size={17} color="#8E959E" />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search"
                placeholderTextColor="#8E959E"
                style={styles.searchInput}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="search"
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity
                  onPress={() => setSearchQuery('')}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="close-circle" size={18} color="#8E959E" />
                </TouchableOpacity>
              )}
            </View>
          </View>
        )}

        {/* GPU-driven 3-Screen Horizontal Pager */}
        <View
          ref={pagerRef}
          style={styles.pagerViewport}
          {...(Platform.OS === 'web' ? {} : nativePanResponder.panHandlers)}
          // @ts-ignore web horizontal trackpad swipe support
          onWheel={
            Platform.OS === 'web'
              ? (e: any) => {
                  const dx = Number(e?.nativeEvent?.deltaX ?? e?.deltaX ?? 0);
                  const dy = Number(e?.nativeEvent?.deltaY ?? e?.deltaY ?? 0);
                  if (Math.abs(dx) > 22 && Math.abs(dx) > Math.abs(dy) * 1.35) {
                    const now = Date.now();
                    if (now - lastWheelSwipeRef.current > 380) {
                      lastWheelSwipeRef.current = now;
                      const currentIdx = Math.max(0, TAB_ORDER.indexOf(activeTabRef.current));
                      const nextIdx =
                        dx > 0
                          ? Math.min(TAB_ORDER.length - 1, currentIdx + 1)
                          : Math.max(0, currentIdx - 1);
                      if (nextIdx !== currentIdx) {
                        handleSelectTab(TAB_ORDER[nextIdx]);
                      }
                    }
                  }
                }
              : undefined
          }
        >
          <Animated.View
            style={[
              styles.pagerTrack,
              {
                width: pageWidth * TAB_ORDER.length,
                transform: [
                  {
                    translateX: Animated.multiply(pagerOffsetX, -1),
                  },
                ],
              },
            ]}
          >
            {renderTabPage('followers', filteredFollowers)}
            {renderTabPage('following', filteredFollowing)}
            {renderTabPage('forYou', filteredForYou)}
          </Animated.View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: BG_COLOR,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 10,
    paddingHorizontal: 16,
    backgroundColor: BG_COLOR,
  },
  backBtn: {
    paddingRight: 4,
    paddingVertical: 2,
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '700',
    marginLeft: 20,
    flex: 1,
    flexShrink: 1,
    lineHeight: 24,
  },
  tabsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#1E2329',
    backgroundColor: BG_COLOR,
    position: 'relative',
  },
  tabItem: {
    flex: 1.12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    paddingHorizontal: 4,
  },
  tabItemForYou: {
    flex: 0.76,
  },
  tabText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  slidingTabIndicator: {
    position: 'absolute',
    left: 0,
    bottom: -1,
    width: 1,
    height: 2,
    backgroundColor: '#FFFFFF',
  },
  searchContainer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 6,
    backgroundColor: BG_COLOR,
  },
  searchBox: {
    height: 38,
    borderRadius: 10,
    backgroundColor: '#22262B',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  searchInput: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 15,
    marginLeft: 8,
    paddingVertical: 0,
  },
  pagerViewport: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: BG_COLOR,
  },
  pagerTrack: {
    flex: 1,
    height: '100%',
    flexDirection: 'row',
  },
  pagePane: {
    flex: 1,
    height: '100%',
    position: 'relative',
    backgroundColor: BG_COLOR,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 4,
    paddingBottom: 28,
  },
  skeletonListWrap: {
    paddingTop: 4,
  },
  skeletonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  skeletonAvatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: SKELETON_FILL,
  },
  skeletonTextCol: {
    flex: 1,
    marginLeft: 14,
    marginRight: 16,
  },
  skeletonLinePrimary: {
    height: 12,
    width: '70%',
    borderRadius: 6,
    backgroundColor: SKELETON_FILL,
  },
  skeletonLineSecondary: {
    height: 12,
    width: '52%',
    borderRadius: 6,
    backgroundColor: SKELETON_FILL,
    marginTop: 8,
  },
  skeletonButton: {
    width: 102,
    height: 33,
    borderRadius: 8,
    backgroundColor: SKELETON_FILL,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  userLeftTouchable: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 10,
  },
  avatarImg: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#1D2127',
  },
  avatarPlaceholder: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#1D2127',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarRingOuter: {
    width: 54,
    height: 54,
    borderRadius: 27,
    padding: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarRingInner: {
    width: 50,
    height: 50,
    borderRadius: 25,
    padding: 2,
    backgroundColor: BG_COLOR,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImgInner: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#1D2127',
  },
  avatarPlaceholderInner: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#1D2127',
    alignItems: 'center',
    justifyContent: 'center',
  },
  userTextCol: {
    flex: 1,
    marginLeft: 14,
    justifyContent: 'center',
  },
  userIdRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  userIdText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '700',
    lineHeight: 19,
    flexShrink: 1,
  },
  displayNameText: {
    color: '#9BA1A8',
    fontSize: 13.5,
    lineHeight: 17,
    marginTop: 1,
  },
  actionBtn: {
    minWidth: 100,
    height: 33,
    paddingHorizontal: 14,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  actionBtnFollow: {
    backgroundColor: '#4A5DF9',
  },
  actionBtnFollowing: {
    backgroundColor: '#262A30',
  },
  actionBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '600',
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 72,
    paddingHorizontal: 32,
  },
  emptyTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
    marginTop: 14,
  },
  emptySubtitle: {
    color: '#8E959E',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
});

export default FollowersFollowingModal;
