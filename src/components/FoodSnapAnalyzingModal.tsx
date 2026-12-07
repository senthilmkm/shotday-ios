import * as Haptics from 'expo-haptics';
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Image,
  Modal,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from './Button';
import { useTheme } from '../theme/ThemeProvider';
import { palette } from '../theme/theme';

const SCAN_PHASES = [
  'Looking at your plate',
  'Finding the foods',
  'Estimating the portion',
  'Adding up the calories',
] as const;

type Props = {
  visible: boolean;
  imageUri: string | null;
  onCancel: () => void;
};

/**
 * CalSnap-inspired analyzing HUD — meal photo + scan beam + phase status.
 * Shotday teal. Cancel always available so a hung network never traps.
 */
export function FoodSnapAnalyzingModal({
  visible,
  imageUri,
  onCancel,
}: Props): React.ReactElement {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const scanAnim = useRef(new Animated.Value(0)).current;
  const [phaseIndex, setPhaseIndex] = useState(0);
  const photoHeight = Math.min(Math.max(windowHeight * 0.5, 260), 380);

  useEffect(() => {
    let animLoop: Animated.CompositeAnimation | null = null;
    let intervalId: ReturnType<typeof setInterval> | null = null;

    if (visible) {
      setPhaseIndex(0);
      scanAnim.setValue(0);
      animLoop = Animated.loop(
        Animated.sequence([
          Animated.timing(scanAnim, {
            toValue: 1,
            duration: 1200,
            useNativeDriver: true,
          }),
          Animated.timing(scanAnim, {
            toValue: 0,
            duration: 1200,
            useNativeDriver: true,
          }),
        ]),
      );
      animLoop.start();

      intervalId = setInterval(() => {
        setPhaseIndex((prev) => {
          const next = (prev + 1) % SCAN_PHASES.length;
          Haptics.selectionAsync().catch(() => {});
          return next;
        });
      }, 700);
    } else {
      scanAnim.setValue(0);
      setPhaseIndex(0);
    }

    return () => {
      animLoop?.stop();
      if (intervalId) clearInterval(intervalId);
    };
  }, [visible, scanAnim]);

  const laserTranslateY = scanAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [8, Math.max(photoHeight - 16, 120)],
  });

  const phase = SCAN_PHASES[phaseIndex] ?? SCAN_PHASES[0];
  const accent = theme.colors.primary;

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onCancel}>
      <GestureHandlerRootView style={styles.root}>
      <View
        style={[
          styles.root,
          {
            backgroundColor: theme.colors.bg,
            paddingTop: insets.top + 12,
            paddingBottom: insets.bottom + 16,
          },
        ]}
      >
        <Text style={[theme.typography.captionMedium, { color: accent, marginBottom: 8 }]}>
          FOOD SNAP
        </Text>
        <Text style={[theme.typography.title, { color: theme.colors.text, marginBottom: 16 }]}>
          Estimating meal
        </Text>

        <View
          style={[
            styles.photoFrame,
            {
              height: photoHeight,
              backgroundColor: theme.colors.surfaceMuted,
              borderRadius: theme.radii.xl,
              borderColor: theme.colors.border,
            },
          ]}
        >
          {imageUri ? (
            <Image source={{ uri: imageUri }} style={styles.photo} resizeMode="contain" />
          ) : (
            <View style={[styles.photo, styles.photoPlaceholder]}>
              <Text style={[theme.typography.caption, { color: theme.colors.textMuted }]}>
                Reading your meal photo…
              </Text>
            </View>
          )}

          <View style={styles.overlay} pointerEvents="none">
            <Animated.View
              style={[
                styles.laserBeam,
                {
                  backgroundColor: accent,
                  shadowColor: accent,
                  transform: [{ translateY: laserTranslateY }],
                },
              ]}
            />

            <View style={styles.hudFrame}>
              <View style={[styles.bracket, styles.topLeft, { borderColor: accent }]} />
              <View style={[styles.bracket, styles.topRight, { borderColor: accent }]} />
              <View style={[styles.bracket, styles.bottomLeft, { borderColor: accent }]} />
              <View style={[styles.bracket, styles.bottomRight, { borderColor: accent }]} />
            </View>

            <View
              style={[
                styles.statusCard,
                {
                  backgroundColor: 'rgba(15, 23, 42, 0.88)',
                  borderColor: accent + '66',
                },
              ]}
            >
              <View style={styles.statusHeader}>
                <View style={[styles.liveDot, { backgroundColor: accent }]} />
                <Text style={[styles.statusBadge, { color: accent }]}>WORKING</Text>
              </View>
              <Text style={styles.phaseText}>{phase}</Text>
              <View style={styles.dotsRow}>
                {SCAN_PHASES.map((label, idx) => (
                  <View
                    key={label}
                    style={[
                      styles.dot,
                      idx <= phaseIndex && { backgroundColor: accent + '99' },
                      idx === phaseIndex && [styles.dotCurrent, { backgroundColor: accent }],
                    ]}
                  />
                ))}
              </View>
            </View>
          </View>
        </View>

        <Text
          style={[
            theme.typography.caption,
            {
              color: theme.colors.textMuted,
              textAlign: 'center',
              marginTop: 16,
              lineHeight: 18,
              paddingHorizontal: 12,
            },
          ]}
        >
          You can edit calories and macros before saving.
        </Text>

        <Button
          label="Cancel"
          variant="secondary"
          fullWidth
          size="lg"
          haptic={false}
          onPress={onCancel}
          style={{ marginTop: 16 }}
        />
        <Text
          style={[
            theme.typography.caption,
            {
              color: theme.colors.textMuted,
              textAlign: 'center',
              marginTop: 8,
            },
          ]}
        >
          Or log protein by hand anytime on Fuel.
        </Text>
      </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    paddingHorizontal: 20,
  },
  photoFrame: {
    width: '100%',
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
  photo: {
    width: '100%',
    height: '100%',
  },
  photoPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.42)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  laserBeam: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: 2,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.85,
    shadowRadius: 8,
    elevation: 6,
    zIndex: 10,
  },
  hudFrame: {
    position: 'absolute',
    top: 14,
    bottom: 14,
    left: 14,
    right: 14,
  },
  bracket: {
    position: 'absolute',
    width: 24,
    height: 24,
  },
  topLeft: {
    top: 0,
    left: 0,
    borderTopWidth: 3,
    borderLeftWidth: 3,
    borderTopLeftRadius: 6,
  },
  topRight: {
    top: 0,
    right: 0,
    borderTopWidth: 3,
    borderRightWidth: 3,
    borderTopRightRadius: 6,
  },
  bottomLeft: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 3,
    borderLeftWidth: 3,
    borderBottomLeftRadius: 6,
  },
  bottomRight: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 3,
    borderRightWidth: 3,
    borderBottomRightRadius: 6,
  },
  statusCard: {
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 18,
    alignItems: 'center',
    borderWidth: 1,
    maxWidth: '92%',
    zIndex: 20,
  },
  statusHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 6,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusBadge: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  phaseText: {
    fontSize: 15,
    fontWeight: '700',
    color: palette.white,
    textAlign: 'center',
    lineHeight: 20,
    minHeight: 40,
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 10,
  },
  dot: {
    width: 14,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: palette.grey700,
  },
  dotCurrent: {
    width: 22,
  },
});
