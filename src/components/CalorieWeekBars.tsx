import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { CalorieDayPoint } from '../domain/foodCalories';
import type { FiberDayPoint } from '../domain/foodFiber';
import { useTheme } from '../theme/ThemeProvider';

type Props = {
  series: CalorieDayPoint[];
  /** Optional soft goal line reference for bar fill scaling. */
  goalKcal?: number | null;
  avgLabel?: string | null;
  /** Optional 7-day fiber series (same length/order as calories when both shown). */
  fiberSeries?: FiberDayPoint[] | null;
  goalFiberG?: number | null;
  fiberAvgLabel?: string | null;
};

/**
 * Compact 7-day calorie (+ optional fiber) bars for Fuel.
 * Empty days stay visually empty — never painted as zero intake.
 * Bar track and weekday labels are separated so bars never overlap text.
 */
export function CalorieWeekBars({
  series,
  goalKcal = null,
  avgLabel = null,
  fiberSeries = null,
  goalFiberG = null,
  fiberAvgLabel = null,
}: Props): React.ReactElement {
  const theme = useTheme();
  const showCalories = series.some((p) => p.hasKcal);
  const showFiber = Boolean(fiberSeries?.some((p) => p.hasFiber));
  const dayLabels = showCalories ? series : fiberSeries ?? series;

  const maxKcal = Math.max(
    goalKcal && goalKcal > 0 ? goalKcal : 0,
    ...series.map((p) => (p.hasKcal ? p.calories : 0)),
    1,
  );
  const maxFiber = Math.max(
    goalFiberG && goalFiberG > 0 ? goalFiberG : 0,
    ...(fiberSeries ?? []).map((p) => (p.hasFiber ? p.fiberGrams : 0)),
    1,
  );

  const a11yParts = [`Last ${dayLabels.length} days`];
  if (showCalories && avgLabel) a11yParts.push(avgLabel);
  if (showFiber && fiberAvgLabel) a11yParts.push(fiberAvgLabel);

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
      accessibilityLabel={a11yParts.join('. ')}
    >
      <View style={styles.head}>
        <Text style={[theme.typography.captionMedium, { color: theme.colors.textMuted }]}>
          LAST {dayLabels.length} DAYS
        </Text>
      </View>

      {showCalories ? (
        <MetricBars
          title="Calories"
          avgLabel={avgLabel}
          series={series.map((p) => ({
            key: `kcal-${p.day.toISOString()}`,
            hasValue: p.hasKcal,
            pct: p.hasKcal ? Math.max(0.08, Math.min(1, p.calories / maxKcal)) : 0.06,
            isToday: p.isToday,
          }))}
        />
      ) : null}

      {showFiber && fiberSeries ? (
        <MetricBars
          title="Fiber"
          avgLabel={fiberAvgLabel}
          series={fiberSeries.map((p) => ({
            key: `fiber-${p.day.toISOString()}`,
            hasValue: p.hasFiber,
            pct: p.hasFiber ? Math.max(0.08, Math.min(1, p.fiberGrams / maxFiber)) : 0.06,
            isToday: p.isToday,
          }))}
          style={{ marginTop: showCalories ? 12 : 0 }}
        />
      ) : null}

      <View style={styles.barsRow}>
        {dayLabels.map((p) => (
          <View key={p.day.toISOString()} style={styles.col}>
            <Text
              style={[
                theme.typography.caption,
                styles.dayLabel,
                {
                  color: p.isToday ? theme.colors.primary : theme.colors.textMuted,
                  fontWeight: p.isToday ? '700' : '500',
                },
              ]}
            >
              {p.weekdayShort}
            </Text>
          </View>
        ))}
      </View>

      <Text
        style={[
          theme.typography.caption,
          { color: theme.colors.textMuted, marginTop: 8, lineHeight: 16, fontSize: 11 },
        ]}
      >
        {showCalories && showFiber
          ? 'Blank days mean nothing logged yet — not zero calories or fiber.'
          : showFiber
            ? 'Blank days mean no fiber logged yet — not a zero-fiber day.'
            : 'Blank days mean no calories logged yet — not a zero-calorie day.'}
      </Text>
    </View>
  );
}

type MetricBarPoint = {
  key: string;
  hasValue: boolean;
  pct: number;
  isToday: boolean;
};

function MetricBars({
  title,
  avgLabel,
  series,
  style,
}: {
  title: string;
  avgLabel?: string | null;
  series: MetricBarPoint[];
  style?: object;
}): React.ReactElement {
  const theme = useTheme();
  return (
    <View style={style}>
      <View style={styles.metricHead}>
        <Text style={[theme.typography.captionMedium, { color: theme.colors.textMuted }]}>
          {title}
        </Text>
        {avgLabel ? (
          <Text
            style={[
              theme.typography.caption,
              { color: theme.colors.textMuted, flexShrink: 1, textAlign: 'right' },
            ]}
            numberOfLines={1}
          >
            {avgLabel}
          </Text>
        ) : null}
      </View>
      <View style={styles.barsRow}>
        {series.map((p) => (
          <View key={p.key} style={styles.col}>
            <View style={styles.barTrack}>
              <View
                style={[
                  styles.bar,
                  {
                    height: `${p.pct * 100}%`,
                    backgroundColor: !p.hasValue
                      ? theme.colors.surfaceMuted
                      : p.isToday
                        ? theme.colors.primary
                        : theme.colors.primary + '55',
                  },
                ]}
              />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const BAR_TRACK_HEIGHT = 48;
const DAY_LABEL_HEIGHT = 16;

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
    marginBottom: 8,
  },
  metricHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 6,
  },
  col: {
    flex: 1,
    alignItems: 'center',
  },
  /** Bars live only in this track — labels sit below so they never overlap. */
  barTrack: {
    width: '100%',
    height: BAR_TRACK_HEIGHT,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  bar: {
    width: '100%',
    maxWidth: 28,
    borderRadius: 6,
    minHeight: 4,
  },
  dayLabel: {
    marginTop: 6,
    height: DAY_LABEL_HEIGHT,
    fontSize: 10,
    lineHeight: DAY_LABEL_HEIGHT,
    textAlign: 'center',
  },
});
