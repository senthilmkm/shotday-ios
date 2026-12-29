import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient as SvgGradient, Path, Stop } from 'react-native-svg';
import { useTheme } from '../theme/ThemeProvider';

interface MedicationCurvePreviewProps {
  /** Compact mode for Home card; full mode for Paywall hero. */
  compact?: boolean;
  /** Optional caption pill on top-right. */
  badge?: string;
}

/**
 * Pure-SVG 7-day GLP-1 concentration curve preview.
 * Gives users an immediate visual sense of peak → steady → trough timing.
 */
export function MedicationCurvePreview({
  compact = false,
  badge = '7-day curve',
}: MedicationCurvePreviewProps): React.ReactElement {
  const theme = useTheme();
  const width = 300;
  const height = compact ? 64 : 92;

  // Smooth PK-style rise (day 1-2 peak) followed by exponential decay (day 3-7 trough)
  const strokePath = compact
    ? 'M 6 52 C 32 50, 52 12, 82 14 C 122 17, 190 36, 294 52'
    : 'M 8 76 C 36 74, 58 14, 88 16 C 130 19, 198 48, 292 74';
  const fillPath = compact
    ? `${strokePath} L 294 64 L 6 64 Z`
    : `${strokePath} L 292 92 L 8 92 Z`;

  const peakX = compact ? 82 : 88;
  const peakY = compact ? 14 : 16;

  return (
    <View
      style={[
        styles.wrap,
        {
          backgroundColor: theme.colors.surfaceMuted,
          borderColor: theme.colors.border,
          borderRadius: theme.radii.md,
          padding: compact ? 10 : 14,
        },
      ]}
    >
      <View style={styles.headerRow}>
        <Text style={[theme.typography.captionMedium, { color: theme.colors.primary, fontSize: 11 }]}>
          PEAK · STEADY · TROUGH
        </Text>
        <View
          style={[
            styles.badge,
            { backgroundColor: theme.colors.primary + '1A', borderRadius: theme.radii.full },
          ]}
        >
          <Text style={[theme.typography.captionMedium, { color: theme.colors.primary, fontSize: 10 }]}>
            {badge}
          </Text>
        </View>
      </View>

      <Svg
        width="100%"
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        style={{ marginTop: compact ? 4 : 8 }}
      >
        <Defs>
          <SvgGradient id="shotdayCurveFill" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor={theme.colors.primary} stopOpacity={0.32} />
            <Stop offset="100%" stopColor={theme.colors.primary} stopOpacity={0.02} />
          </SvgGradient>
        </Defs>
        <Path d={fillPath} fill="url(#shotdayCurveFill)" />
        <Path
          d={strokePath}
          fill="none"
          stroke={theme.colors.primary}
          strokeWidth={2.5}
          strokeLinecap="round"
        />
        <Circle cx={peakX} cy={peakY} r={6} fill={theme.colors.primary} fillOpacity={0.22} />
        <Circle cx={peakX} cy={peakY} r={3.5} fill={theme.colors.primary} />
      </Svg>

      {!compact && (
        <View style={styles.axisRow}>
          <Text style={[theme.typography.caption, { color: theme.colors.textMuted, fontSize: 10 }]}>
            Shot day
          </Text>
          <Text style={[theme.typography.caption, { color: theme.colors.primary, fontSize: 10 }]}>
            Peak (~48h)
          </Text>
          <Text style={[theme.typography.caption, { color: theme.colors.textMuted, fontSize: 10 }]}>
            Trough (Day 6–7)
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderWidth: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  axisRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
});
