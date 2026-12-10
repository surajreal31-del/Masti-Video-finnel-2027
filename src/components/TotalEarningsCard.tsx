import React, { useEffect, useRef, useState } from 'react';
import { Image, Platform, StyleSheet, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { LocalizedText as Text } from '../lib/i18n';

const EARNINGS_ART_URI = '/assets/aistudio/IMG_20261204_201834_dcf46e26.jpg';

interface TotalEarningsCardProps {
  formattedAmount: string;
  amountValue?: number;
  currency?: string;
  onPressWithdraw?: () => void;
}

const formatLiveCounter = (value: number, currency: string) =>
  currency.toUpperCase() === 'INR'
    ? `₹${value.toFixed(2)}`
    : `${currency} ${value.toFixed(2)}`;

export default function TotalEarningsCard({
  formattedAmount,
  amountValue,
  currency = 'INR',
  onPressWithdraw,
}: TotalEarningsCardProps) {
  const hasNumeric = typeof amountValue === 'number' && Number.isFinite(amountValue);
  const [displayValue, setDisplayValue] = useState<number>(hasNumeric ? amountValue : 0);
  const prevValueRef = useRef<number>(hasNumeric ? amountValue : 0);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (!hasNumeric) return;
    const target = Math.max(0, Number(amountValue) || 0);
    const start = prevValueRef.current;
    if (Math.abs(target - start) < 0.005) {
      prevValueRef.current = target;
      setDisplayValue(target);
      return;
    }

    if (typeof requestAnimationFrame !== 'function') {
      prevValueRef.current = target;
      setDisplayValue(target);
      return;
    }

    const durationMs = 420;
    const startTime = Date.now();
    const step = () => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = start + (target - start) * eased;
      setDisplayValue(current);
      if (progress < 1) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        prevValueRef.current = target;
        setDisplayValue(target);
        rafRef.current = null;
      }
    };
    rafRef.current = requestAnimationFrame(step);

    return () => {
      if (rafRef.current !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [hasNumeric, amountValue]);

  const shownAmountText =
    hasNumeric && Math.abs(displayValue - (Number(amountValue) || 0)) >= 0.005
      ? formatLiveCounter(displayValue, currency)
      : formattedAmount;

  return (
    <LinearGradient
      colors={['#1b023a', '#260450', '#5a0999', '#9c0d92']}
      start={{ x: 0, y: 0.5 }}
      end={{ x: 1, y: 0.5 }}
      style={styles.card}
    >
      {/* Right-side glowing wallet, ₹500 notes, gold ₹ coins & sparkles artwork */}
      <View style={styles.artWrap} pointerEvents="none">
        <Image
          source={{ uri: EARNINGS_ART_URI }}
          resizeMode="stretch"
          style={styles.artImage}
        />
        {Platform.OS !== 'web' ? (
          <LinearGradient
            colors={['rgba(34, 3, 74, 0.95)', 'rgba(34, 3, 74, 0)']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={styles.artLeftFade}
          />
        ) : null}
      </View>

      {/* Left dynamic real earnings in crisp white + glowing Withdraw Now button */}
      <View style={styles.leftCol}>
        <Text style={styles.title}>Total Earnings</Text>

        <Text
          style={styles.amount}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.68}
        >
          {shownAmountText}
        </Text>

        <TouchableOpacity
          onPress={onPressWithdraw}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Withdraw Now"
          style={styles.withdrawTouch}
        >
          <LinearGradient
            colors={['#ff2272', '#d60046']}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={styles.withdrawBtn}
          >
            <Text style={styles.withdrawBtnText}>Withdraw Now</Text>
            <Ionicons name="chevron-forward" size={13} color="#ffffff" style={styles.withdrawChevron} />
          </LinearGradient>
        </TouchableOpacity>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: 'rgba(244, 72, 232, 0.94)',
    paddingLeft: 12,
    paddingRight: 10,
    paddingVertical: 10,
    height: 118,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    overflow: 'hidden',
    position: 'relative',
    marginTop: 8,
    marginBottom: 16,
    ...(Platform.OS === 'web'
      ? ({
          backgroundImage:
            'radial-gradient(circle at 22% 52%, rgba(92, 12, 152, 0.55) 0%, rgba(27, 2, 58, 0) 56%), linear-gradient(90deg, #1b023a 0%, #260450 42%, #5a0999 78%, #9c0d92 100%)',
          boxShadow:
            '0 0 18px rgba(240, 62, 230, 0.45), 0 10px 28px rgba(0, 0, 0, 0.68), inset 0 0 12px rgba(244, 72, 232, 0.25)',
        } as any)
      : {}),
  },
  leftCol: {
    maxWidth: '46%',
    zIndex: 3,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  title: {
    color: '#ffffff',
    fontSize: 14.5,
    fontWeight: '400',
    letterSpacing: 0.1,
    ...(Platform.OS === 'web'
      ? ({ textShadow: '0 1px 4px rgba(0, 0, 0, 0.45)' } as any)
      : {}),
  },
  amount: {
    color: '#ffffff',
    fontSize: 29,
    lineHeight: 34,
    fontWeight: '900',
    letterSpacing: -0.4,
    marginTop: 2,
    ...(Platform.OS === 'web'
      ? ({
          textShadow: '0 2px 10px rgba(0, 0, 0, 0.55)',
        } as any)
      : {}),
  },
  withdrawTouch: {
    marginTop: 6,
    alignSelf: 'flex-start',
  },
  withdrawBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.94)',
    paddingHorizontal: 10,
    paddingVertical: 4.5,
    ...(Platform.OS === 'web'
      ? ({
          backgroundImage: 'linear-gradient(180deg, #ff2272 0%, #d60046 100%)',
          boxShadow: '0 3px 10px rgba(214, 0, 70, 0.45)',
        } as any)
      : {}),
  },
  withdrawBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.1,
  },
  withdrawChevron: {
    marginLeft: 3,
    marginTop: 0.5,
  },
  artWrap: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: 206,
    overflow: 'hidden',
    zIndex: 1,
    ...(Platform.OS === 'web'
      ? ({
          maskImage:
            'linear-gradient(90deg, transparent 0px, rgba(0, 0, 0, 0.72) 8px, #000000 15px, #000000 100%)',
          WebkitMaskImage:
            'linear-gradient(90deg, transparent 0px, rgba(0, 0, 0, 0.72) 8px, #000000 15px, #000000 100%)',
        } as any)
      : {}),
  },
  artImage: {
    position: 'absolute',
    right: -12,
    top: -32,
    width: 418,
    height: 158,
  },
  artLeftFade: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 16,
    zIndex: 2,
  },
});
