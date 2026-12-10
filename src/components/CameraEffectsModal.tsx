import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Keyboard,
  Modal,
  PanResponder,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Svg, {
  Circle as SvgCircle,
  Defs,
  LinearGradient as SvgLinearGradient,
  Path,
  Rect,
  Stop,
} from 'react-native-svg';
import { Camera } from '../shims/react-native-vision-camera';

const SAVED_EFFECTS_STORAGE_KEY = '@masti_saved_camera_effects_v1';

export type CameraEffectTab =
  | 'saved'
  | 'featured'
  | 'trending'
  | 'reels'
  | 'appearance'
  | 'retro';

type EffectsSheetTabKey = 'search' | CameraEffectTab;

const EFFECTS_SHEET_TAB_ORDER: EffectsSheetTabKey[] = [
  'search',
  'saved',
  'featured',
  'trending',
  'reels',
  'appearance',
  'retro',
];

export interface CameraEffectItem {
  id: string;
  name: string;
  label: string;
  titleUppercase: string;
  categories: CameraEffectTab[];
  italic?: boolean;
  isBeautyShortcut?: boolean;
}

export const CAMERA_EFFECT_ITEMS: CameraEffectItem[] = [
  {
    id: 'disposable',
    name: 'Disposable',
    label: 'Disposable',
    titleUppercase: 'DISPOSABLE',
    categories: ['trending', 'reels', 'retro', 'featured'],
    italic: true,
  },
  {
    id: 'super8mm',
    name: 'super 8mm',
    label: 'super 8mm 📽️',
    titleUppercase: 'SUPER 8MM',
    categories: ['trending', 'reels', 'retro', 'featured'],
  },
  {
    id: 'retrotv',
    name: 'Retro TV',
    label: 'Retro TV ™',
    titleUppercase: 'RETRO TV ™',
    categories: ['trending', 'reels', 'retro', 'featured'],
  },
  {
    id: 'vintage_warm',
    name: 'Vintage warm',
    label: 'Vintage warm',
    titleUppercase: 'VINTAGE WARM',
    categories: ['trending', 'reels', 'retro', 'appearance'],
  },
  {
    id: '7x',
    name: '7x',
    label: '7x',
    titleUppercase: '7X',
    categories: ['trending', 'reels', 'appearance'],
  },
  {
    id: 'aesthetic_blue',
    name: 'Aesthetic Blue',
    label: 'AESTHETIC BLUE',
    titleUppercase: 'AESTHETIC BLUE',
    categories: ['trending', 'reels', 'appearance', 'featured'],
  },
  {
    id: 'crying',
    name: 'Crying',
    label: 'Crying',
    titleUppercase: 'CRYING',
    categories: ['trending', 'reels', 'featured'],
  },
  {
    id: 'light',
    name: 'Light',
    label: 'Light',
    titleUppercase: 'LIGHT',
    categories: ['trending', 'appearance', 'featured'],
  },
  {
    id: '4k_quality',
    name: '4K Quality',
    label: '4K Quality',
    titleUppercase: '4K QUALITY',
    categories: ['trending', 'reels', 'appearance', 'featured'],
  },
  {
    id: 'sparkle',
    name: 'Sparkle',
    label: 'Sparkle',
    titleUppercase: 'SPARKLE',
    categories: ['featured', 'reels'],
  },
  {
    id: 'glow',
    name: 'Glow',
    label: 'Glow',
    titleUppercase: 'GLOW',
    categories: ['featured', 'appearance'],
  },
  {
    id: 'blur',
    name: 'Blur',
    label: 'Blur',
    titleUppercase: 'BLUR',
    categories: ['featured', 'reels'],
  },
  {
    id: 'zoom',
    name: 'Zoom',
    label: 'Zoom',
    titleUppercase: 'ZOOM',
    categories: ['reels', 'featured'],
  },
  {
    id: 'shake',
    name: 'Shake',
    label: 'Shake',
    titleUppercase: 'SHAKE',
    categories: ['reels', 'retro'],
  },
  {
    id: 'beauty_sliders',
    name: '__beauty__',
    label: 'Beauty Sliders',
    titleUppercase: 'APPEARANCE',
    categories: ['appearance'],
    isBeautyShortcut: true,
  },
];

const EffectSwatchCircle: React.FC<{ effectName: string; size: number }> = ({
  effectName,
  size,
}) => {
  const half = size / 2;

  switch (effectName) {
    case 'None':
      return (
        <View
          style={{
            width: size,
            height: size,
            borderRadius: half,
            backgroundColor: '#27272A',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="ban-outline" size={Math.round(size * 0.44)} color="#D4D4D8" />
        </View>
      );

    case 'Disposable':
      return (
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Defs>
            <SvgLinearGradient id="dispGlow" x1="15%" y1="90%" x2="85%" y2="10%">
              <Stop offset="0%" stopColor="#FF9234" />
              <Stop offset="40%" stopColor="#D96622" />
              <Stop offset="72%" stopColor="#312E29" />
              <Stop offset="100%" stopColor="#1B1B1B" />
            </SvgLinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100" height="100" fill="url(#dispGlow)" />
        </Svg>
      );

    case 'super 8mm':
      return (
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Defs>
            <SvgLinearGradient id="super8bg" x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#D7D5B8" />
              <Stop offset="58%" stopColor="#6D7254" />
              <Stop offset="100%" stopColor="#2A2D20" />
            </SvgLinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100" height="100" fill="url(#super8bg)" />
          <SvgCircle cx="26" cy="24" r="5" fill="rgba(255,255,240,0.45)" />
          <SvgCircle cx="74" cy="30" r="6" fill="rgba(255,255,240,0.42)" />
          <SvgCircle cx="30" cy="72" r="4.5" fill="rgba(255,255,240,0.35)" />
          <SvgCircle cx="50" cy="56" r="24" fill="#3B3A2E" opacity={0.78} />
          <SvgCircle cx="50" cy="44" r="14" fill="#9E9778" />
          <SvgCircle cx="45" cy="42" r="2.2" fill="#2A2920" />
          <SvgCircle cx="55" cy="42" r="2.2" fill="#2A2920" />
          <Path d="M46 49 Q50 52 54 49" stroke="#2A2920" strokeWidth="2" fill="none" strokeLinecap="round" />
        </Svg>
      );

    case 'Retro TV':
      return (
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Rect x="0" y="0" width="14.5" height="72" fill="#D4D4D4" />
          <Rect x="14.3" y="0" width="14.5" height="72" fill="#E5C826" />
          <Rect x="28.6" y="0" width="14.5" height="72" fill="#34C9D6" />
          <Rect x="42.9" y="0" width="14.5" height="72" fill="#3EC14A" />
          <Rect x="57.2" y="0" width="14.5" height="72" fill="#C941C6" />
          <Rect x="71.5" y="0" width="14.5" height="72" fill="#C82829" />
          <Rect x="85.8" y="0" width="14.5" height="72" fill="#233CC7" />
          <Rect x="0" y="72" width="16.6" height="10" fill="#233CC7" />
          <Rect x="16.6" y="72" width="16.6" height="10" fill="#181818" />
          <Rect x="33.2" y="72" width="16.6" height="10" fill="#C941C6" />
          <Rect x="49.8" y="72" width="16.6" height="10" fill="#181818" />
          <Rect x="66.4" y="72" width="16.6" height="10" fill="#34C9D6" />
          <Rect x="83" y="72" width="17" height="10" fill="#D4D4D4" />
          <Rect x="0" y="82" width="25" height="18" fill="#102759" />
          <Rect x="25" y="82" width="25" height="18" fill="#F2F2F2" />
          <Rect x="50" y="82" width="25" height="18" fill="#321164" />
          <Rect x="75" y="82" width="25" height="18" fill="#111111" />
        </Svg>
      );

    case 'Vintage warm':
      return (
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Defs>
            <SvgLinearGradient id="vwGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#F5A623" />
              <Stop offset="55%" stopColor="#C86D14" />
              <Stop offset="100%" stopColor="#5C2D08" />
            </SvgLinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100" height="100" fill="url(#vwGrad)" />
          <SvgCircle cx="50" cy="40" r="15" fill="#7D4110" opacity={0.7} />
          <Path d="M26 88 C28 64 72 64 74 88 Z" fill="#63320B" opacity={0.8} />
          <SvgCircle cx="74" cy="24" r="14" fill="#FFD36E" opacity={0.35} />
        </Svg>
      );

    case '7x':
      return (
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Defs>
            <SvgLinearGradient id="sky7x" x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor="#3B82F6" />
              <Stop offset="65%" stopColor="#93C5FD" />
              <Stop offset="100%" stopColor="#E0F2FE" />
            </SvgLinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100" height="100" fill="url(#sky7x)" />
          <SvgCircle cx="50" cy="42" r="14" fill="#1E293B" />
          <Path d="M26 94 C30 62 70 62 74 94 Z" fill="#0F172A" />
        </Svg>
      );

    case 'Aesthetic Blue':
      return (
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Defs>
            <SvgLinearGradient id="aesBlue" x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#CBD5F5" />
              <Stop offset="55%" stopColor="#9AA9E8" />
              <Stop offset="100%" stopColor="#4F589C" />
            </SvgLinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100" height="100" fill="url(#aesBlue)" />
          <SvgCircle cx="50" cy="40" r="15" fill="#F1E2DC" />
          <Path d="M26 92 C28 62 72 62 74 92 Z" fill="#2A3268" />
        </Svg>
      );

    case 'Crying':
      return (
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Rect x="0" y="0" width="100" height="100" fill="#EDE9E4" />
          <SvgCircle cx="50" cy="52" r="32" fill="#F6C8A8" />
          <Path d="M18 52 C18 22 82 22 82 52 L82 95 L18 95 Z" fill="#FFFFFF" opacity={0.9} />
          <SvgCircle cx="50" cy="52" r="24" fill="#F4C2A0" />
          <SvgCircle cx="41" cy="47" r="4.5" fill="#2A1D17" />
          <SvgCircle cx="59" cy="47" r="4.5" fill="#2A1D17" />
          <SvgCircle cx="40" cy="45.5" r="1.5" fill="#FFFFFF" />
          <SvgCircle cx="58" cy="45.5" r="1.5" fill="#FFFFFF" />
          <Path d="M36 53 Q37 62 34 64" stroke="#60A5FA" strokeWidth="2.5" strokeLinecap="round" />
          <Path d="M64 53 Q63 62 66 64" stroke="#60A5FA" strokeWidth="2.5" strokeLinecap="round" />
          <Path d="M39 66 Q50 61 61 66" stroke="#B55B54" strokeWidth="3.2" fill="none" strokeLinecap="round" />
        </Svg>
      );

    case 'Light':
      return (
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Defs>
            <SvgLinearGradient id="lightHalo" x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#FFFFFF" />
              <Stop offset="48%" stopColor="#F8FAFC" />
              <Stop offset="78%" stopColor="#BAE6FD" />
              <Stop offset="100%" stopColor="#FED7AA" />
            </SvgLinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100" height="100" fill="url(#lightHalo)" />
          <SvgCircle cx="50" cy="39" r="13" fill="#FBBF24" opacity={0.75} />
          <Path d="M27 88 C30 60 70 60 73 88 Z" fill="#93C5FD" opacity={0.85} />
        </Svg>
      );

    case '4K Quality':
      return (
        <View
          style={{
            width: size,
            height: size,
            borderRadius: half,
            backgroundColor: '#0B0B0D',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <View
            style={{
              width: Math.round(size * 0.68),
              borderRadius: 6,
              borderWidth: 2,
              borderColor: '#E5B842',
              backgroundColor: '#141418',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              paddingTop: 2,
            }}
          >
            <Text
              style={{
                color: '#F4C95D',
                fontSize: Math.max(12, Math.round(size * 0.25)),
                fontWeight: '900',
                lineHeight: Math.max(14, Math.round(size * 0.28)),
              }}
            >
              4K
            </Text>
            <View
              style={{
                width: '100%',
                backgroundColor: '#E5B842',
                paddingVertical: 1.5,
                alignItems: 'center',
              }}
            >
              <Text
                style={{
                  color: '#0B0B0D',
                  fontSize: Math.max(6, Math.round(size * 0.105)),
                  fontWeight: '900',
                  letterSpacing: 0.3,
                }}
              >
                ULTRA HD
              </Text>
            </View>
          </View>
        </View>
      );

    case '__beauty__':
      return (
        <View
          style={{
            width: size,
            height: size,
            borderRadius: half,
            backgroundColor: '#3A1429',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="sparkles" size={Math.round(size * 0.44)} color="#FF6EB4" />
        </View>
      );

    default: {
      const fallbackColors: Record<string, { bg: string; icon: any }> = {
        Sparkle: { bg: '#7C3AED', icon: 'sparkles' },
        Glow: { bg: '#D97706', icon: 'sunny' },
        Blur: { bg: '#2563EB', icon: 'water-outline' },
        Zoom: { bg: '#059669', icon: 'scan-outline' },
        Shake: { bg: '#DC2626', icon: 'pulse' },
      };
      const meta = fallbackColors[effectName] || { bg: '#3F3F46', icon: 'sparkles' };
      return (
        <View
          style={{
            width: size,
            height: size,
            borderRadius: half,
            backgroundColor: meta.bg,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name={meta.icon} size={Math.round(size * 0.44)} color="#FFFFFF" />
        </View>
      );
    }
  }
};

interface CameraEffectsModalProps {
  visible: boolean;
  onClose: () => void;
  selectedEffect: string;
  onSelectEffect: (effectName: string) => void;
  selectedFilter: string;
  beautySmooth: number;
  beautyBright: number;
  cameraDevicePosition: string;
  flash: 'off' | 'on';
  cameraZoom: number;
  audioEnabled: boolean;
  onFlipCamera: () => void;
  onOpenBeautyPanel: () => void;
  onPickMedia: () => void;
  getEffectFilterPresentation: (
    filterName?: string,
    effectName?: string,
  ) => {
    tintColor: string;
    webFilter?: string;
    transforms: any[];
    isActive: boolean;
  };
}

export const CameraEffectsModal: React.FC<CameraEffectsModalProps> = ({
  visible,
  onClose,
  selectedEffect,
  onSelectEffect,
  selectedFilter,
  beautySmooth,
  beautyBright,
  cameraDevicePosition,
  flash,
  cameraZoom,
  audioEnabled,
  onFlipCamera,
  onOpenBeautyPanel,
  onPickMedia,
  getEffectFilterPresentation,
}) => {
  const insets = useSafeAreaInsets();
  const [windowSize, setWindowSize] = useState(() => Dimensions.get('window'));
  const [sheetWidth, setSheetWidth] = useState(0);
  const windowWidth = windowSize.width;
  const height = windowSize.height;
  const width = sheetWidth > 0 ? sheetWidth : windowWidth;

  useEffect(() => {
    const sub = Dimensions.addEventListener?.('change', ({ window }) => {
      if (window) setWindowSize(window);
    });
    return () => {
      sub?.remove?.();
    };
  }, []);

  const [activeTab, setActiveTab] = useState<CameraEffectTab>('trending');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const currentSheetTab: EffectsSheetTabKey = searchOpen ? 'search' : activeTab;

  const tabBarScrollRef = useRef<any>(null);
  const tabBarWidthRef = useRef(0);
  const tabLayoutsRef = useRef<Partial<Record<EffectsSheetTabKey, { x: number; width: number }>>>({});
  const [measuredTabsVersion, setMeasuredTabsVersion] = useState(0);
  const [hasMeasuredActiveTab, setHasMeasuredActiveTab] = useState(false);

  const indicatorX = useRef(new Animated.Value(0)).current;
  const indicatorW = useRef(new Animated.Value(0)).current;
  const gridDragX = useRef(new Animated.Value(0)).current;
  const indicatorInitializedRef = useRef(false);

  const selectSheetTab = useCallback((nextTab: EffectsSheetTabKey, options?: { toggleSearch?: boolean }) => {
    if (nextTab === 'search') {
      setSearchOpen((prev) => (options?.toggleSearch ? !prev : true));
      return;
    }
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const activeEl = document.activeElement as HTMLElement | null;
      if (activeEl && typeof activeEl.blur === 'function' && activeEl.tagName === 'INPUT') {
        activeEl.blur();
      }
    }
    Keyboard?.dismiss?.();
    setSearchOpen(false);
    setSearchQuery('');
    setActiveTab(nextTab);
  }, []);

  const currentTabRef = useRef<EffectsSheetTabKey>(currentSheetTab);
  currentTabRef.current = currentSheetTab;
  const selectSheetTabRef = useRef(selectSheetTab);
  selectSheetTabRef.current = selectSheetTab;

  const syncIndicatorToTab = useCallback((tabKey: EffectsSheetTabKey, animated = true) => {
    const layout = tabLayoutsRef.current[tabKey];
    if (!layout) {
      setHasMeasuredActiveTab(false);
      return;
    }
    setHasMeasuredActiveTab(true);
    if (!indicatorInitializedRef.current || !animated) {
      indicatorInitializedRef.current = true;
      indicatorX.setValue(layout.x);
      indicatorW.setValue(layout.width);
    } else {
      Animated.parallel([
        Animated.spring(indicatorX, {
          toValue: layout.x,
          useNativeDriver: false,
          tension: 180,
          friction: 22,
        }),
        Animated.spring(indicatorW, {
          toValue: layout.width,
          useNativeDriver: false,
          tension: 180,
          friction: 22,
        }),
      ]).start();
    }
    if (tabBarWidthRef.current > 0) {
      const targetScrollX = Math.max(0, layout.x + layout.width / 2 - tabBarWidthRef.current / 2);
      tabBarScrollRef.current?.scrollTo({ x: targetScrollX, animated });
    }
  }, [indicatorW, indicatorX]);

  useEffect(() => {
    if (!visible) {
      indicatorInitializedRef.current = false;
      return;
    }
    syncIndicatorToTab(currentSheetTab, indicatorInitializedRef.current);
  }, [currentSheetTab, measuredTabsVersion, syncIndicatorToTab, visible]);

  const swipePanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onStartShouldSetPanResponderCapture: () => false,
        onMoveShouldSetPanResponder: (_evt, gestureState) =>
          Math.abs(gestureState.dx) > 10 && Math.abs(gestureState.dx) > Math.abs(gestureState.dy) * 1.15,
        onMoveShouldSetPanResponderCapture: (_evt, gestureState) =>
          Math.abs(gestureState.dx) > 14 && Math.abs(gestureState.dx) > Math.abs(gestureState.dy) * 1.25,
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_evt, gestureState) => {
          const currentIdx = EFFECTS_SHEET_TAB_ORDER.indexOf(currentTabRef.current);
          const atLeftEdge = currentIdx <= 0 && gestureState.dx > 0;
          const atRightEdge = currentIdx >= EFFECTS_SHEET_TAB_ORDER.length - 1 && gestureState.dx < 0;
          const damped = atLeftEdge || atRightEdge ? gestureState.dx * 0.25 : gestureState.dx * 0.55;
          const clamped = Math.max(-84, Math.min(84, damped));
          gridDragX.setValue(clamped);
        },
        onPanResponderRelease: (_evt, gestureState) => {
          const currentIdx = EFFECTS_SHEET_TAB_ORDER.indexOf(currentTabRef.current);
          const swipedLeft =
            gestureState.dx < -36 || (gestureState.dx < -14 && gestureState.vx < -0.3);
          const swipedRight =
            gestureState.dx > 36 || (gestureState.dx > 14 && gestureState.vx > 0.3);

          if (swipedLeft && currentIdx < EFFECTS_SHEET_TAB_ORDER.length - 1) {
            const nextTab = EFFECTS_SHEET_TAB_ORDER[currentIdx + 1];
            gridDragX.setValue(26);
            selectSheetTabRef.current(nextTab);
            Animated.spring(gridDragX, {
              toValue: 0,
              useNativeDriver: false,
              tension: 190,
              friction: 22,
            }).start();
            return;
          }

          if (swipedRight && currentIdx > 0) {
            const prevTab = EFFECTS_SHEET_TAB_ORDER[currentIdx - 1];
            gridDragX.setValue(-26);
            selectSheetTabRef.current(prevTab);
            Animated.spring(gridDragX, {
              toValue: 0,
              useNativeDriver: false,
              tension: 190,
              friction: 22,
            }).start();
            return;
          }

          Animated.spring(gridDragX, {
            toValue: 0,
            useNativeDriver: false,
            tension: 200,
            friction: 22,
          }).start();
        },
        onPanResponderTerminate: () => {
          Animated.spring(gridDragX, {
            toValue: 0,
            useNativeDriver: false,
            tension: 200,
            friction: 22,
          }).start();
        },
      }),
    [gridDragX],
  );
  const [savedEffects, setSavedEffects] = useState<string[]>([
    'Disposable',
    'super 8mm',
    'Retro TV',
    'Vintage warm',
    '7x',
    'Aesthetic Blue',
    'Crying',
    'Light',
    '4K Quality',
  ]);

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(SAVED_EFFECTS_STORAGE_KEY)
      .then((raw) => {
        if (!mounted || !raw) return;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setSavedEffects(parsed.filter((v) => typeof v === 'string'));
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const persistSavedEffects = (next: string[]) => {
    setSavedEffects(next);
    void AsyncStorage.setItem(SAVED_EFFECTS_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
  };

  const toggleSaveCurrentEffect = () => {
    if (!selectedEffect || selectedEffect === 'None') return;
    const exists = savedEffects.includes(selectedEffect);
    const next = exists
      ? savedEffects.filter((name) => name !== selectedEffect)
      : [selectedEffect, ...savedEffects];
    persistSavedEffects(next);
  };

  const isCurrentEffectSaved =
    Boolean(selectedEffect && selectedEffect !== 'None') &&
    savedEffects.includes(selectedEffect);

  const selectedMeta = useMemo(
    () => CAMERA_EFFECT_ITEMS.find((item) => item.name === selectedEffect),
    [selectedEffect],
  );

  const activeTitle =
    selectedEffect && selectedEffect !== 'None'
      ? selectedMeta?.titleUppercase || selectedEffect.toUpperCase()
      : 'EFFECTS';

  const visibleEffects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      return CAMERA_EFFECT_ITEMS.filter(
        (item) =>
          !item.isBeautyShortcut &&
          (item.name.toLowerCase().includes(q) || item.label.toLowerCase().includes(q)),
      );
    }
    if (activeTab === 'saved') {
      return CAMERA_EFFECT_ITEMS.filter(
        (item) => !item.isBeautyShortcut && savedEffects.includes(item.name),
      );
    }
    return CAMERA_EFFECT_ITEMS.filter((item) => item.categories.includes(activeTab));
  }, [activeTab, savedEffects, searchQuery]);

  const liveFilter = useMemo(
    () => getEffectFilterPresentation(selectedFilter, selectedEffect),
    [getEffectFilterPresentation, selectedEffect, selectedFilter],
  );

  const beautyBrightness = 1 + (beautyBright - 30) * 0.0025;
  const beautyContrast = 1 - (beautySmooth - 50) * 0.0018;
  const beautySaturate = 1 + (beautyBright - 30) * 0.0015;
  const beautyParts: string[] = [];
  if (Math.abs(beautyBrightness - 1) > 0.01) {
    beautyParts.push(`brightness(${beautyBrightness.toFixed(2)})`);
  }
  if (Math.abs(beautyContrast - 1) > 0.01) {
    beautyParts.push(`contrast(${beautyContrast.toFixed(2)})`);
  }
  if (Math.abs(beautySaturate - 1) > 0.01) {
    beautyParts.push(`saturate(${beautySaturate.toFixed(2)})`);
  }
  const combinedFilterCss =
    [liveFilter.webFilter, ...beautyParts].filter(Boolean).join(' ') || undefined;

  const previewW = Math.min(184, Math.max(148, Math.round(windowWidth * 0.43)));
  const previewH = Math.min(316, Math.max(242, Math.round(height * 0.34)));

  const horizontalPad = 14;
  const gridGap = 10;
  const cardWidth = Math.floor((width - horizontalPad * 2 - gridGap * 2) / 3);
  const circleDiameter = Math.min(72, Math.max(54, Math.floor(cardWidth * 0.68)));

  const effectRows = useMemo(() => {
    const rows: CameraEffectItem[][] = [];
    for (let i = 0; i < visibleEffects.length; i += 3) {
      rows.push(visibleEffects.slice(i, i + 3));
    }
    return rows;
  }, [visibleEffects]);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      onRequestClose={onClose}
    >
      <View style={[styles.root, { paddingTop: Math.max(8, insets.top + 6) }]}>
        {/* Top Preview + Title Section (supports left/right swipe across tabs) */}
        <View
          style={Platform.OS === 'web' ? ({ touchAction: 'pan-y' } as any) : undefined}
          {...swipePanResponder.panHandlers}
        >
        {/* Compact Centered Camera Preview */}
        <View style={styles.previewStage}>
          <TouchableOpacity
            activeOpacity={0.95}
            onPress={onClose}
            accessibilityLabel="Close effects drawer and return to camera"
            style={[
              styles.previewCard,
              {
                width: previewW,
                height: previewH,
              },
            ]}
          >
            {visible && (
              <Camera
                style={[StyleSheet.absoluteFillObject, { borderRadius: 16 }]}
                device={cameraDevicePosition}
                isActive={visible}
                torch={flash}
                flash={flash}
                zoom={cameraZoom}
                filterCss={combinedFilterCss}
                tintColor={liveFilter.tintColor}
                isMirrored={selectedFilter === 'Mirror'}
                isZoomEffect={selectedFilter === 'Zoom' || selectedEffect === 'Zoom'}
                activeEffect={selectedEffect}
                photo={false}
                video={true}
                audio={audioEnabled}
              />
            )}
          </TouchableOpacity>

          {/* Overlapping center effect badge + flip icon */}
          <View style={styles.previewControlsRow}>
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={onClose}
              accessibilityLabel="Use selected effect"
              style={styles.centerBadgeRing}
            >
              <EffectSwatchCircle
                effectName={selectedEffect && selectedEffect !== 'None' ? selectedEffect : 'Disposable'}
                size={46}
              />
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.75}
              onPress={onFlipCamera}
              accessibilityLabel="Flip camera"
              style={styles.flipBtn}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="sync" size={28} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Bookmark + Effect Title + Media/Clear Row */}
        <View style={styles.titleActionRow}>
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={toggleSaveCurrentEffect}
            disabled={!selectedEffect || selectedEffect === 'None'}
            accessibilityLabel={isCurrentEffectSaved ? 'Remove from saved effects' : 'Save effect'}
            style={styles.titleRowIconBtn}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons
              name={isCurrentEffectSaved ? 'bookmark' : 'bookmark-outline'}
              size={22}
              color={selectedEffect && selectedEffect !== 'None' ? '#FFFFFF' : 'rgba(255,255,255,0.45)'}
            />
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => {
              if (selectedEffect !== 'None') {
                onSelectEffect('None');
              } else {
                onClose();
              }
            }}
            style={styles.titleCenterBtn}
          >
            <Text style={styles.effectTitleText} numberOfLines={1}>
              {activeTitle}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.75}
            onPress={onPickMedia}
            accessibilityLabel="Add media from gallery"
            style={styles.titleRowIconBtn}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
              <Rect
                x="5"
                y="3"
                width="15"
                height="15"
                rx="3.5"
                stroke="#FFFFFF"
                strokeWidth="1.9"
              />
              <Path
                d="M12.5 7.5V13.5M9.5 10.5H15.5"
                stroke="#FFFFFF"
                strokeWidth="1.9"
                strokeLinecap="round"
              />
              <Path
                d="M3 8.5V17.5C3 19.433 4.567 21 6.5 21H15.5"
                stroke="#FFFFFF"
                strokeWidth="1.9"
                strokeLinecap="round"
              />
            </Svg>
          </TouchableOpacity>
        </View>
        </View>

        {/* Bottom Drawer Sheet */}
        <View
          style={styles.sheet}
          onLayout={(event) => {
            const nextWidth = Math.floor(event.nativeEvent.layout.width);
            if (nextWidth > 0 && nextWidth !== sheetWidth) {
              setSheetWidth(nextWidth);
            }
          }}
        >
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={onClose}
            style={styles.dragHandleWrap}
            accessibilityLabel="Close effects sheet"
          >
            <View style={styles.dragHandle} />
          </TouchableOpacity>

          {/* Horizontal Category Tabs */}
          <View
            style={styles.tabBarBorder}
            onLayout={(e) => {
              const w = Math.floor(e.nativeEvent.layout.width);
              if (w > 0 && w !== tabBarWidthRef.current) {
                tabBarWidthRef.current = w;
                syncIndicatorToTab(currentSheetTab, false);
              }
            }}
          >
            <ScrollView
              ref={tabBarScrollRef}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.tabBarContent}
            >
              <TouchableOpacity
                activeOpacity={0.75}
                onLayout={(e) => {
                  const { x, width: w } = e.nativeEvent.layout;
                  tabLayoutsRef.current.search = { x, width: w };
                  setMeasuredTabsVersion((v) => v + 1);
                }}
                onPress={() => selectSheetTab('search', { toggleSearch: true })}
                style={[styles.iconTabBtn, searchOpen && !hasMeasuredActiveTab && styles.tabItemActive]}
                accessibilityLabel="Search effects"
              >
                <Ionicons
                  name="search"
                  size={20}
                  color={searchOpen ? '#FFFFFF' : 'rgba(255,255,255,0.6)'}
                />
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.75}
                onLayout={(e) => {
                  const { x, width: w } = e.nativeEvent.layout;
                  tabLayoutsRef.current.saved = { x, width: w };
                  setMeasuredTabsVersion((v) => v + 1);
                }}
                onPress={() => selectSheetTab('saved')}
                style={[styles.iconTabBtn, activeTab === 'saved' && !searchOpen && !hasMeasuredActiveTab && styles.tabItemActive]}
                accessibilityLabel="Saved effects"
              >
                <Ionicons
                  name={activeTab === 'saved' && !searchOpen ? 'bookmark' : 'bookmark-outline'}
                  size={20}
                  color={activeTab === 'saved' && !searchOpen ? '#FFFFFF' : 'rgba(255,255,255,0.6)'}
                />
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.75}
                onLayout={(e) => {
                  const { x, width: w } = e.nativeEvent.layout;
                  tabLayoutsRef.current.featured = { x, width: w };
                  setMeasuredTabsVersion((v) => v + 1);
                }}
                onPress={() => selectSheetTab('featured')}
                style={[styles.iconTabBtn, activeTab === 'featured' && !searchOpen && !hasMeasuredActiveTab && styles.tabItemActive]}
                accessibilityLabel="Featured effects"
              >
                <Ionicons
                  name="sparkles"
                  size={19}
                  color={activeTab === 'featured' && !searchOpen ? '#FFFFFF' : 'rgba(255,255,255,0.6)'}
                />
              </TouchableOpacity>

              {(
                [
                  { key: 'trending', label: 'TRENDING' },
                  { key: 'reels', label: 'REELS' },
                  { key: 'appearance', label: 'APPEARANCE' },
                  { key: 'retro', label: 'RETRO' },
                ] as { key: CameraEffectTab; label: string }[]
              ).map((tab) => {
                const isActive = activeTab === tab.key && !searchOpen;
                return (
                  <TouchableOpacity
                    key={tab.key}
                    activeOpacity={0.75}
                    onLayout={(e) => {
                      const { x, width: w } = e.nativeEvent.layout;
                      tabLayoutsRef.current[tab.key] = { x, width: w };
                      setMeasuredTabsVersion((v) => v + 1);
                    }}
                    onPress={() => selectSheetTab(tab.key)}
                    style={[styles.textTabBtn, isActive && !hasMeasuredActiveTab && styles.tabItemActive]}
                  >
                    <Text
                      style={[
                        styles.textTabLabel,
                        isActive ? styles.textTabLabelActive : null,
                      ]}
                    >
                      {tab.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}

              <Animated.View
                pointerEvents="none"
                style={[
                  styles.activeTabIndicator,
                  {
                    opacity: hasMeasuredActiveTab ? 1 : 0,
                    width: indicatorW,
                    transform: [{ translateX: indicatorX }],
                  },
                ]}
              />
            </ScrollView>
          </View>

          <Animated.View
            style={[
              { flex: 1, transform: [{ translateX: gridDragX }] },
              Platform.OS === 'web' ? ({ touchAction: 'pan-y' } as any) : null,
            ]}
            {...swipePanResponder.panHandlers}
          >
          {searchOpen && (
            <View style={styles.searchInputWrap}>
              <Ionicons name="search" size={16} color="#9CA3AF" />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search effects..."
                placeholderTextColor="#71717A"
                style={styles.searchInput}
                autoFocus
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity onPress={() => setSearchQuery('')}>
                  <Ionicons name="close-circle" size={16} color="#9CA3AF" />
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* 3-Column Effects Grid */}
          <ScrollView
            showsVerticalScrollIndicator={false}
            style={Platform.OS === 'web' ? ({ flex: 1, touchAction: 'pan-y' } as any) : { flex: 1 }}
            contentContainerStyle={[
              styles.gridContainer,
              {
                paddingHorizontal: horizontalPad,
                paddingBottom: Math.max(24, insets.bottom + 16),
                gap: gridGap,
              },
            ]}
          >
            {visibleEffects.length === 0 ? (
              <View style={styles.emptyState}>
                <Ionicons name="sparkles-outline" size={34} color="#52525B" />
                <Text style={styles.emptyStateText}>
                  {activeTab === 'saved'
                    ? 'No saved effects yet. Tap bookmark to save an effect.'
                    : 'No matching effects found.'}
                </Text>
              </View>
            ) : (
              effectRows.map((row, rowIndex) => (
                <View key={`row-${rowIndex}`} style={[styles.gridRow, { gap: gridGap }]}>
                  {row.map((effect) => {
                    const isSelected = selectedEffect === effect.name;
                    return (
                      <TouchableOpacity
                        key={effect.id}
                        activeOpacity={0.82}
                        onPress={() => {
                          if (effect.isBeautyShortcut) {
                            onClose();
                            onOpenBeautyPanel();
                            return;
                          }
                          const nextName = selectedEffect === effect.name ? 'None' : effect.name;
                          onSelectEffect(nextName);
                        }}
                        style={[
                          styles.effectCard,
                          styles.gridCell,
                          isSelected ? styles.effectCardSelected : null,
                        ]}
                      >
                        <View
                          style={[
                            styles.circleFrame,
                            {
                              width: circleDiameter,
                              height: circleDiameter,
                              borderRadius: circleDiameter / 2,
                            },
                          ]}
                        >
                          <EffectSwatchCircle effectName={effect.name} size={circleDiameter - 4} />
                        </View>
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.cardLabel,
                            effect.italic ? { fontStyle: 'italic' } : null,
                          ]}
                        >
                          {effect.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                  {row.length < 3 &&
                    Array.from({ length: 3 - row.length }).map((_, padIdx) => (
                      <View key={`pad-${rowIndex}-${padIdx}`} style={styles.gridCell} />
                    ))}
                </View>
              ))
            )}
          </ScrollView>
          </Animated.View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#000000',
  },
  previewStage: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewCard: {
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#0E0C08',
  },
  previewControlsRow: {
    marginTop: -24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    position: 'relative',
    zIndex: 10,
  },
  centerBadgeRing: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
    backgroundColor: '#18181B',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as any) : null),
  },
  flipBtn: {
    position: 'absolute',
    left: '50%',
    marginLeft: 44,
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as any) : null),
  },
  titleActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    marginTop: 10,
    marginBottom: 14,
  },
  titleRowIconBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleCenterBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  effectTitleText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.7,
    textAlign: 'center',
  },
  sheet: {
    flex: 1,
    backgroundColor: '#1C1C1F',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    overflow: 'hidden',
  },
  dragHandleWrap: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 8,
  },
  dragHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#52525B',
  },
  tabBarBorder: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  tabBarContent: {
    position: 'relative',
    paddingHorizontal: 12,
    alignItems: 'center',
    gap: 6,
  },
  activeTabIndicator: {
    position: 'absolute',
    left: 0,
    bottom: 0,
    height: 2,
    backgroundColor: '#FFFFFF',
  },
  iconTabBtn: {
    paddingHorizontal: 12,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  textTabBtn: {
    paddingHorizontal: 12,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabItemActive: {
    borderBottomColor: '#FFFFFF',
  },
  textTabLabel: {
    color: 'rgba(255,255,255,0.58)',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  textTabLabelActive: {
    color: '#FFFFFF',
  },
  searchInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#27272B',
    marginHorizontal: 14,
    marginTop: 10,
    paddingHorizontal: 12,
    height: 36,
    borderRadius: 10,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 13,
    paddingVertical: 0,
  },
  gridContainer: {
    flexDirection: 'column',
    paddingTop: 14,
  },
  gridRow: {
    flexDirection: 'row',
    width: '100%',
    alignItems: 'stretch',
  },
  gridCell: {
    flex: 1,
    minWidth: 0,
  },
  effectCard: {
    backgroundColor: '#262629',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'transparent',
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as any) : null),
  },
  effectCardSelected: {
    borderColor: '#FFFFFF',
    backgroundColor: '#2E2E33',
  },
  circleFrame: {
    borderWidth: 2,
    borderColor: '#FFFFFF',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#18181B',
  },
  cardLabel: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '600',
    marginTop: 8,
    textAlign: 'center',
    width: '100%',
  },
  emptyState: {
    width: '100%',
    paddingVertical: 48,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  emptyStateText: {
    color: '#9CA3AF',
    fontSize: 13,
    textAlign: 'center',
    paddingHorizontal: 28,
  },
});

export default CameraEffectsModal;
