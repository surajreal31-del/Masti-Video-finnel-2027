import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  Image,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getSavedAccounts, removeSavedAccount, signOutUser, switchToSavedAccount, type SavedAccountEntry } from '../lib/auth';
import { fetchUserNotifications } from '../lib/notifications';
import { getDirectChatConversations } from '../lib/chatApi';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

interface AccountUnreadSummary {
  chats: number;
  notifs: number;
}

interface AccountSwitcherSheetProps {
  visible: boolean;
  onClose: () => void;
  activeAccountUid: string | null | undefined;
  activeHandle?: string;
  activeName?: string;
  activeAvatar?: string;
  onSelectAccount: (uid: string) => Promise<void> | void;
  onRemoveAccount?: (uid: string) => Promise<void> | void;
  onAddAccount: () => void;
  onOpenAccountSettings: () => void;
}

const formatUnreadSummary = (summary?: AccountUnreadSummary): string => {
  if (!summary) return '';
  const chats = Math.max(0, Number(summary.chats) || 0);
  const notifs = Math.max(0, Number(summary.notifs) || 0);
  if (chats > 0 && notifs > 0) {
    return `${chats} ${chats === 1 ? 'chat' : 'chats'} and ${notifs} more`;
  }
  if (chats > 0) {
    return `${chats} ${chats === 1 ? 'chat' : 'chats'}`;
  }
  if (notifs > 0) {
    return `${notifs} ${notifs === 1 ? 'notification' : 'notifications'}`;
  }
  return '';
};

export default function AccountSwitcherSheet({
  visible,
  onClose,
  activeAccountUid,
  activeHandle,
  activeName,
  activeAvatar,
  onSelectAccount,
  onRemoveAccount,
  onAddAccount,
  onOpenAccountSettings,
}: AccountSwitcherSheetProps) {
  const insets = useSafeAreaInsets();
  const slideAnim = useRef(new Animated.Value(SCREEN_HEIGHT)).current;
  const backdropAnim = useRef(new Animated.Value(0)).current;
  const [accounts, setAccounts] = useState<SavedAccountEntry[]>([]);
  const [unreadMap, setUnreadMap] = useState<Record<string, AccountUnreadSummary>>({});
  const [switchingUid, setSwitchingUid] = useState<string | null>(null);
  const [removingUid, setRemovingUid] = useState<string | null>(null);
  const [pendingRemove, setPendingRemove] = useState<{
    uid: string;
    handle: string;
    isActive: boolean;
  } | null>(null);

  useEffect(() => {
    if (visible) {
      const saved = getSavedAccounts();
      setAccounts(saved);
      setSwitchingUid(null);
      setRemovingUid(null);
      setPendingRemove(null);

      Animated.parallel([
        Animated.spring(slideAnim, {
          toValue: 0,
          useNativeDriver: true,
          tension: 68,
          friction: 12,
        }),
        Animated.timing(backdropAnim, {
          toValue: 1,
          duration: 220,
          useNativeDriver: true,
        }),
      ]).start();

      // Load real unread chat + notification counts for inactive saved accounts
      let cancelled = false;
      const otherAccounts = saved.filter((acc) => acc.uid !== activeAccountUid);
      if (otherAccounts.length > 0) {
        void Promise.all(
          otherAccounts.map(async (acc) => {
            const aliases = Array.from(
              new Set(
                [
                  acc.uid,
                  acc.email,
                  acc.mastiBaseUserId,
                  acc.handle,
                  acc.handle ? `@${acc.handle}` : '',
                ]
                  .filter(Boolean)
                  .map((v) => String(v).trim()),
              ),
            );
            const [notifsRes, convsRes] = await Promise.allSettled([
              fetchUserNotifications(aliases),
              getDirectChatConversations(aliases, acc.handle || acc.uid),
            ]);
            const notifsCount =
              notifsRes.status === 'fulfilled' && Array.isArray(notifsRes.value)
                ? notifsRes.value.filter((n: any) => !n?.read && !n?.isRead).length
                : 0;
            const chatsCount =
              convsRes.status === 'fulfilled' && Array.isArray(convsRes.value)
                ? convsRes.value.reduce((sum: number, c: any) => sum + (Number(c?.unreadCount) > 0 ? 1 : 0), 0)
                : 0;
            return { uid: acc.uid, summary: { chats: chatsCount, notifs: notifsCount } };
          }),
        ).then((results) => {
          if (cancelled) return;
          const nextMap: Record<string, AccountUnreadSummary> = {};
          results.forEach(({ uid, summary }) => {
            nextMap[uid] = summary;
          });
          setUnreadMap(nextMap);
        });
      } else {
        setUnreadMap({});
      }

      return () => {
        cancelled = true;
      };
    } else {
      setPendingRemove(null);
      setRemovingUid(null);
      setSwitchingUid(null);
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: SCREEN_HEIGHT,
          duration: 220,
          useNativeDriver: true,
        }),
        Animated.timing(backdropAnim, {
          toValue: 0,
          duration: 180,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible, activeAccountUid, slideAnim, backdropAnim]);

  if (!visible) return null;

  const handleSelect = async (acc: SavedAccountEntry) => {
    if (switchingUid || removingUid) return;
    if (acc.uid === activeAccountUid) {
      onClose();
      return;
    }
    setSwitchingUid(acc.uid);
    try {
      await onSelectAccount(acc.uid);
      onClose();
    } finally {
      setSwitchingUid(null);
    }
  };

  const handleConfirmRemove = async () => {
    if (!pendingRemove || removingUid || switchingUid) return;
    const target = pendingRemove;
    setRemovingUid(target.uid);
    try {
      if (onRemoveAccount) {
        await onRemoveAccount(target.uid);
      } else {
        removeSavedAccount(target.uid);
        if (target.isActive) {
          const remaining = getSavedAccounts().filter((item) => item.uid !== target.uid);
          if (remaining.length > 0) {
            await switchToSavedAccount(remaining[0].uid);
            onClose();
          } else {
            await signOutUser();
            onClose();
          }
        }
      }
      setAccounts(getSavedAccounts().filter((item) => item.uid !== target.uid || item.uid === activeAccountUid));
      setPendingRemove(null);
    } finally {
      setRemovingUid(null);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={() => {
        if (pendingRemove) {
          setPendingRemove(null);
          return;
        }
        onClose();
      }}
    >
      <View style={styles.root}>
        <TouchableWithoutFeedback onPress={onClose}>
          <Animated.View style={[styles.backdrop, { opacity: backdropAnim }]} />
        </TouchableWithoutFeedback>

        <Animated.View
          style={[
            styles.sheet,
            {
              paddingBottom: Math.max(18, insets.bottom + 14),
              transform: [{ translateY: slideAnim }],
            },
          ]}
        >
          {/* Top drag handle */}
          <View style={styles.handle} />

          {/* Main accounts card */}
          <View style={styles.card}>
            {accounts.map((acc) => {
              const isActive = Boolean(activeAccountUid && acc.uid === activeAccountUid);
              const cleanActiveHandle = String(activeHandle || '')
                .trim()
                .replace(/^@+/, '');
              const displayHandle =
                (isActive && cleanActiveHandle && cleanActiveHandle !== 'newuser'
                  ? cleanActiveHandle
                  : acc.handle) ||
                acc.name ||
                (acc.email ? acc.email.split('@')[0] : 'Masti user');
              const avatarUri = (isActive && activeAvatar ? activeAvatar : acc.avatar) || '';
              const unreadText = isActive ? '' : formatUnreadSummary(unreadMap[acc.uid]);
              const isBusy = switchingUid === acc.uid || removingUid === acc.uid;

              return (
                <TouchableOpacity
                  key={acc.uid}
                  style={styles.accountRow}
                  activeOpacity={0.75}
                  onPress={() => void handleSelect(acc)}
                  disabled={Boolean(switchingUid || removingUid)}
                >
                  <View style={styles.avatarWrap}>
                    {avatarUri ? (
                      <Image source={{ uri: avatarUri }} style={styles.avatarImg} resizeMode="cover" />
                    ) : (
                      <View style={styles.avatarFallback}>
                        <Ionicons name="person" size={22} color="#D4D4D8" />
                      </View>
                    )}
                  </View>

                  <View style={styles.accountMeta}>
                    <Text style={styles.accountHandle} numberOfLines={1}>
                      {displayHandle}
                    </Text>
                    {!!unreadText && (
                      <View style={styles.unreadRow}>
                        <View style={styles.unreadDot} />
                        <Text style={styles.unreadText} numberOfLines={1}>
                          {unreadText}
                        </Text>
                      </View>
                    )}
                  </View>

                  {isBusy ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <View style={styles.rowActions}>
                      {isActive && (
                        <View style={styles.activeCheckCircle}>
                          <Ionicons name="checkmark" size={14} color="#fff" />
                        </View>
                      )}
                      <TouchableOpacity
                        style={styles.removeBtn}
                        activeOpacity={0.7}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        accessibilityLabel={`Remove ${displayHandle}`}
                        onPress={(e: any) => {
                          e?.stopPropagation?.();
                          setPendingRemove({
                            uid: acc.uid,
                            handle: displayHandle,
                            isActive,
                          });
                        }}
                      >
                        <Ionicons name="trash-outline" size={15} color="#F87171" />
                      </TouchableOpacity>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}

            {/* Add account row */}
            <TouchableOpacity
              style={styles.accountRow}
              activeOpacity={0.75}
              onPress={() => {
                onClose();
                setTimeout(() => onAddAccount(), 160);
              }}
            >
              <View style={styles.addCircle}>
                <Ionicons name="add" size={24} color="#fff" />
              </View>
              <View style={styles.accountMeta}>
                <Text style={styles.addLabel}>Add Masti account</Text>
              </View>
            </TouchableOpacity>
          </View>

          {/* Go to Account settings pill */}
          <TouchableOpacity
            style={styles.settingsPillBtn}
            activeOpacity={0.8}
            onPress={() => {
              onClose();
              setTimeout(() => onOpenAccountSettings(), 140);
            }}
          >
            <Text style={styles.settingsPillText}>Go to Account settings</Text>
          </TouchableOpacity>

          {/* Subtle Masti Video footer */}
          <View style={styles.footerBrand}>
            <Ionicons name="flame" size={15} color="#FE2C55" />
            <Text style={styles.footerBrandText}>Masti Video</Text>
          </View>
        </Animated.View>

        {pendingRemove && (
          <View style={styles.confirmBackdrop}>
            <View style={styles.confirmCard}>
              <Text style={styles.confirmTitle}>Remove account?</Text>
              <Text style={styles.confirmMessage}>
                {pendingRemove.isActive && accounts.length <= 1
                  ? `@${pendingRemove.handle} will be removed and you will be logged out.`
                  : pendingRemove.isActive
                    ? `@${pendingRemove.handle} will be removed and switched to your next account.`
                    : `@${pendingRemove.handle} will be removed from this list.`}
              </Text>
              <View style={styles.confirmActions}>
                <TouchableOpacity
                  style={[styles.confirmBtn, styles.confirmCancelBtn]}
                  activeOpacity={0.8}
                  disabled={Boolean(removingUid)}
                  onPress={() => setPendingRemove(null)}
                >
                  <Text style={styles.confirmCancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.confirmBtn, styles.confirmRemoveBtn]}
                  activeOpacity={0.8}
                  disabled={Boolean(removingUid)}
                  onPress={() => void handleConfirmRemove()}
                >
                  {removingUid ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <Text style={styles.confirmRemoveText}>Remove</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  sheet: {
    backgroundColor: '#262628',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.45)',
    alignSelf: 'center',
    marginBottom: 18,
  },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    backgroundColor: 'rgba(255, 255, 255, 0.02)',
    overflow: 'hidden',
    paddingVertical: 4,
  },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  avatarWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: '#3A3A3D',
  },
  avatarImg: {
    width: '100%',
    height: '100%',
  },
  avatarFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accountMeta: {
    flex: 1,
    marginLeft: 12,
    justifyContent: 'center',
  },
  accountHandle: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '600',
  },
  unreadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  unreadDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#FE2C55',
    marginRight: 6,
  },
  unreadText: {
    color: '#B3B3B8',
    fontSize: 13,
    fontWeight: '400',
  },
  rowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginLeft: 10,
  },
  activeCheckCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#0095F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addLabel: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '500',
  },
  settingsPillBtn: {
    marginTop: 16,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingsPillText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '600',
  },
  footerBrand: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  footerBrandText: {
    color: '#E4E4E7',
    fontSize: 13,
    fontWeight: '600',
  },
  confirmBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  confirmCard: {
    width: '100%',
    maxWidth: 330,
    backgroundColor: '#1C1C1E',
    borderRadius: 18,
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  confirmTitle: {
    color: '#FFFFFF',
    fontSize: 17.5,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 8,
  },
  confirmMessage: {
    color: '#A1A1AA',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 20,
  },
  confirmActions: {
    flexDirection: 'row',
    gap: 10,
  },
  confirmBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  confirmCancelBtn: {
    backgroundColor: '#2C2C2E',
  },
  confirmRemoveBtn: {
    backgroundColor: '#EF4444',
  },
  confirmCancelText: {
    color: '#E4E4E7',
    fontSize: 14.5,
    fontWeight: '600',
  },
  confirmRemoveText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '700',
  },
});
