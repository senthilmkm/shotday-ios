import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { CalorieDayPoint } from '../domain/foodCalories';
import { useTheme } from '../theme/ThemeProvider';

type Props = {
  series: CalorieDayPoint[];
  /** Optional soft goal line reference for bar fill scaling. */
  goalKcal?: number | null;
  avgLabel?: string | null;
};

/**
 * Compact 7-day calorie bars for Fuel.
 * Empty days stay visually empty — never painted as zero intake.
 */
export function CalorieWeekBars({
  series,
  goalKcal = null,
  avgLabel = null,
}: Props): React.ReactElement {
  const theme = useTheme();
  const maxForScale = Math.max(
    goalKcal && goalKcal > 0 ? goalKcal : 0,
    ...series.map((p) => (p.hasKcal ? p.calories : 0)),
    1,
  );

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
          borderRadius: theme.radii.lg,
        },
      ]}
      accessibilityRole="summary"
      accessibilityLabel={
        avgLabel
          ? `Last ${series.length} days calories. ${avgLabel}`
          : `Last ${series.length} days calories`
      }
    >
      <View style={styles.head}>
        <Text style={[theme.typography.captionMedium, { color: theme.colors.textMuted }]}>
          LAST {series.length} DAYS
        </Text>
        {avgLabel ? (
          <Text style={[theme.typography.caption, { color: theme.colors.textMuted }]}>
            {avgLabel}
          </Text>
        ) : null}
      </View>
      <View style={styles.bars}>
        {series.map((p) => {
          const pct = p.hasKcal ? Math.max(0.08, Math.min(1, p.calories / maxForScale)) : 0.06;
          return (
            <View key={p.day.toISOString()} style={styles.col}>
              <View
                style={[
                  styles.bar,
                  {
                    height: `${pct * 100}%`,
                    backgroundColor: !p.hasKcal
                      ? theme.colors.surfaceMuted
                      : p.isToday
                        ? theme.colors.primary
                        : theme.colors.primary + '55',
                  },
                ]}
              />
              <Text
                style={[
                  theme.typography.caption,
                  {
                    color: p.isToday ? theme.colors.primary : theme.colors.textMuted,
                    fontSize: 10,
                    fontWeight: p.isToday ? '700' : '500',
                  },
                ]}
              >
                {p.weekdayShort}
              </Text>
            </View>
          );
        })}
      </View>
      <Text
        style={[
          theme.typography.caption,
          { color: theme.colors.textMuted, marginTop: 8, lineHeight: 16, fontSize: 11 },
        ]}
      >
        Blank days mean no calories logged yet — not a zero-calorie day.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    marginTop: 12,
  },
  head: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  bars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 6,
    height: 72,
  },
  col: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
  },
  bar: {
    width: '100%',
    maxWidth: 28,
    borderRadius: 6,
    minHeight: 4,
  },
});
