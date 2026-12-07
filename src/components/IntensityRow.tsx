import * as Haptics from 'expo-haptics';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from 'react-native-gesture-handler';
import { useTheme } from '../theme/ThemeProvider';

interface IntensityRowProps {
  label: string;
  value: number;
  onChange: (next: number) => void;
}

const INTENSITY_LABELS: Record<number, string> = {
  1: 'None',
  2: 'Mild',
  3: 'Moderate',
  4: 'Strong',
  5: 'Severe',
};

/**
 * 1–5 intensity selector. A row of 5 radios — single-select. Default is 1
 * ("None"). Idle dots use a muted fill + stronger outline so they stay
 * visible on light backgrounds before the user picks a severity.
 */
export function IntensityRow({ label, value, onChange }: IntensityRowProps): React.ReactElement {
  const theme = useTheme();

  const colorFor = (rank: number): string => {
    if (rank === 1) return theme.colors.textMuted;
    if (rank === 2) return theme.colors.success;
    if (rank === 3) return theme.colors.warning;
    if (rank === 4) return theme.colors.warning;
    return theme.colors.danger;
  };

  return (
    <View style={[styles.row, { paddingVertical: 6 }]}>
      <View style={styles.headerRow}>
        <Text style={[theme.typography.captionMedium, { color: theme.colors.text }]}>{label}</Text>
        <Text style={[theme.typography.caption, { color: theme.colors.textMuted, fontSize: 11 }]}>
          {INTENSITY_LABELS[value]}
        </Text>
      </View>
      <View style={styles.dotRow}>
        {[1, 2, 3, 4, 5].map((rank) => {
          const isCurrent = rank === value;
          const filled = isCurrent && value > 1;
          const idleFill = theme.colors.surfaceMuted;
          const idleBorder = theme.colors.textMuted;
          return (
            <Pressable
              key={rank}
              accessibilityRole="radio"
              accessibilityLabel={`${label} ${INTENSITY_LABELS[rank]}`}
              accessibilityState={{ selected: isCurrent }}
              hitSlop={12}
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                onChange(rank);
              }}
              style={({ pressed }) => [
                styles.dotHit,
                { opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <View
                style={[
                  styles.dot,
                  {
                    backgroundColor: filled
                      ? colorFor(rank)
                      : isCurrent
                        ? theme.colors.surface
                        : idleFill,
                    borderColor: filled
                      ? colorFor(rank)
                      : isCurrent
                        ? theme.colors.text
                        : idleBorder,
                    borderWidth: isCurrent ? 2 : 1.5,
                  },
                ]}
              />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {},
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 4,
  },
  dotRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  /** Larger press target around the tiny visual dot. */
  dotHit: {
    width: 36,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1.5,
  },
});
