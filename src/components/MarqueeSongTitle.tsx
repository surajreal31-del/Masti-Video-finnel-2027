import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { View, Text, Animated, StyleSheet, Easing, Platform } from 'react-native';

export interface MarqueeSongTitleProps {
  text: string;
  style?: any;
  textStyle?: any;
  alwaysScroll?: boolean;
  gap?: number;
  speedPxPerSec?: number;
}

export const MarqueeSongTitle: React.FC<MarqueeSongTitleProps> = ({
  text,
  style,
  textStyle,
  alwaysScroll = false,
  gap = 36,
  speedPxPerSec = 36,
}) => {
  const translateX = useRef(new Animated.Value(0)).current;
  const containerRef = useRef<any>(null);
  const domTrackRef = useRef<any>(null);
  const measurerRef = useRef<any>(null);
  const [textWidth, setTextWidth] = useState(0);
  const [containerWidth, setContainerWidth] = useState(0);

  const isWeb = Platform.OS === 'web';
  const shouldScroll =
    textWidth > 0 && containerWidth > 0 && (alwaysScroll || textWidth > containerWidth);
  // Keep copy 2 cleanly outside the visible clip at t=0, while close enough to avoid any empty blank gap.
  const effectiveGap = shouldScroll
    ? Math.max(gap, containerWidth - textWidth + 24)
    : gap;
  const cycleWidth = textWidth + effectiveGap;

  useLayoutEffect(() => {
    if (!isWeb) return;
    let rafId = 0;
    const measure = () => {
      const cNode = containerRef.current;
      const mNode = measurerRef.current;
      if (cNode && typeof cNode.getBoundingClientRect === 'function') {
        const w = Math.round(cNode.getBoundingClientRect().width);
        if (w > 0) {
          setContainerWidth((prev) => (Math.abs(prev - w) >= 1 ? w : prev));
        }
      }
      if (mNode) {
        const rectW = typeof mNode.getBoundingClientRect === 'function'
          ? mNode.getBoundingClientRect().width
          : 0;
        const scrollW = typeof mNode.scrollWidth === 'number' ? mNode.scrollWidth : 0;
        const tw = Math.ceil(Math.max(rectW, scrollW));
        if (tw > 0) {
          setTextWidth((prev) => (Math.abs(prev - tw) >= 1 ? tw : prev));
        }
      }
    };

    measure();
    rafId = requestAnimationFrame(measure);
    if (typeof document !== 'undefined' && (document as any).fonts?.ready) {
      (document as any).fonts.ready.then(() => {
        measure();
      }).catch(() => {});
    }

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => measure());
      if (containerRef.current instanceof Element) ro.observe(containerRef.current);
      if (measurerRef.current instanceof Element) ro.observe(measurerRef.current);
      return () => {
        cancelAnimationFrame(rafId);
        ro.disconnect();
      };
    }

    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [isWeb, text, textStyle]);

  useLayoutEffect(() => {
    if (!isWeb) return;
    const el = domTrackRef.current;
    if (!el || typeof HTMLElement === 'undefined' || !(el instanceof HTMLElement)) {
      return;
    }

    if (!shouldScroll || cycleWidth <= 0 || textWidth <= 0) {
      el.style.transform = 'translate3d(0px, 0px, 0px)';
      return;
    }

    let rafId = 0;
    let lastNow = performance.now();
    let offset = 0;

    el.style.willChange = 'transform';
    el.style.transform = 'translate3d(0px, 0px, 0px)';

    const tick = (now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - lastNow) / 1000));
      lastNow = now;
      offset = (offset + dt * speedPxPerSec) % cycleWidth;
      el.style.transform = `translate3d(${(-offset).toFixed(2)}px, 0px, 0px)`;
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [isWeb, shouldScroll, cycleWidth, textWidth, speedPxPerSec, text]);

  useEffect(() => {
    if (isWeb) return;

    if (!shouldScroll || cycleWidth <= 0 || textWidth <= 0) {
      translateX.setValue(0);
      return;
    }

    const durationMs = Math.max(3000, Math.round((cycleWidth / speedPxPerSec) * 1000));
    translateX.setValue(0);

    const anim = Animated.loop(
      Animated.timing(translateX, {
        toValue: -cycleWidth,
        duration: durationMs,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    anim.start();

    return () => {
      anim.stop();
    };
  }, [isWeb, shouldScroll, cycleWidth, textWidth, speedPxPerSec, text, translateX]);

  const itemWebNoClipStyle = isWeb
    ? ({
        maxWidth: 'none',
        overflow: 'visible',
        textOverflow: 'clip',
        whiteSpace: 'nowrap',
      } as any)
    : null;

  const trackContent = (
    <>
      <Text
        style={[
          styles.text,
          textStyle,
          itemWebNoClipStyle,
          {
            width: textWidth + 6,
            marginRight: effectiveGap - 6,
            flexShrink: 0,
          },
        ]}
        numberOfLines={isWeb ? undefined : 1}
      >
        {text}
      </Text>
      <Text
        style={[
          styles.text,
          textStyle,
          itemWebNoClipStyle,
          {
            width: textWidth + 6,
            marginRight: effectiveGap - 6,
            flexShrink: 0,
          },
        ]}
        numberOfLines={isWeb ? undefined : 1}
      >
        {text}
      </Text>
    </>
  );

  return (
    <View
      ref={containerRef}
      style={[styles.container, style]}
      onLayout={(e) => {
        const nextWidth = Math.round(e.nativeEvent.layout.width);
        if (nextWidth > 0) {
          setContainerWidth((prev) => (Math.abs(prev - nextWidth) >= 1 ? nextWidth : prev));
        }
      }}
    >
      <View style={styles.scrollingWrap}>
        {shouldScroll ? (
          isWeb ? (
            <View
              ref={domTrackRef}
              style={[
                styles.track,
                {
                  width: cycleWidth * 2,
                },
              ]}
            >
              {trackContent}
            </View>
          ) : (
            <Animated.View
              style={[
                styles.track,
                {
                  width: cycleWidth * 2,
                  transform: [{ translateX }],
                },
              ]}
            >
              {trackContent}
            </Animated.View>
          )
        ) : (
          <Text style={[styles.text, textStyle]} numberOfLines={1}>
            {text}
          </Text>
        )}
      </View>

      {/* Invisible single-line measurer (never clamped by numberOfLines on web) */}
      <Text
        ref={measurerRef}
        style={[styles.text, textStyle, styles.measurer]}
        numberOfLines={isWeb ? undefined : 1}
        pointerEvents="none"
        onLayout={(e) => {
          const nextWidth = Math.ceil(e.nativeEvent.layout.width);
          if (nextWidth > 0) {
            setTextWidth((prev) => (Math.abs(prev - nextWidth) >= 1 ? nextWidth : prev));
          }
        }}
      >
        {text}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    height: 22,
    justifyContent: 'center',
    width: '100%',
    position: 'relative',
  },
  scrollingWrap: {
    flex: 1,
    width: '100%',
    height: '100%',
    position: 'relative',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  track: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'nowrap',
  },
  text: {
    color: 'white',
    fontSize: 13,
    textAlign: 'left',
    whiteSpace: 'nowrap',
  } as any,
  measurer: {
    position: 'absolute',
    opacity: 0,
    pointerEvents: 'none',
    zIndex: -99,
    left: -9999,
    top: -9999,
    width: 'max-content',
    maxWidth: 'none',
    flexShrink: 0,
    whiteSpace: 'nowrap',
    overflow: 'visible',
  } as any,
});

export default MarqueeSongTitle;
