import { Droplet, HeartPulse, Utensils } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import { useTheme } from '../theme/ThemeProvider';

interface QuickLogMicroBarProps {
  onAddWaterOz: (oz: number) => void;
  onAddProteinGrams: (grams: number) => void;
  onOpenSymptoms: () => void;
  /** When true, water chip shows ml (still logs 8 oz under the hood). */
  isMetric?: boolean;
  /** Hide Symptoms chip when this bar sits inside a protein/water card. */
  showSymptoms?: boolean;
  /** Prefer parent top-of-screen toast so the pill doesn’t clip inside cards. */
  onToast?: (message: string) => void;
}

export function QuickLogMicroBar({
  onAddWaterOz,
  onAddProteinGrams,
  onOpenSymptoms,
  isMetric = false,
  showSymptoms = true,
  onToast,
}: QuickLogMicroBarProps): React.ReactElement {
  const theme = useTheme();
  const waterChip = isMetric ? '+250 ml' : '+8 oz';

  const handleWater = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    onAddWaterOz(8);
    onToast?.(`${waterChip} water logged`);
  };

  const handleProtein = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    onAddProteinGrams(25);
    onToast?.('+25 g protein logged');
  };

  const handleSymptoms = () => {
    Haptics.selectionAsync().catch(() => {});
    onOpenSymptoms();
  };

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
          borderRadius: theme.radii.lg,
        },
      ]}
    >
      <Pressable
        onPress={handleWater}
        accessibilityRole="button"
        accessibilityLabel={isMetric ? 'Quick log 250 milliliters of water' : 'Quick log 8 ounces of water'}
        style={({ pressed }) => [styles.microBtn, { opacity: pressed ? 0.6 : 1 }]}
      >
        <Droplet size={14} color="#06B6D4" strokeWidth={2.5} />
        <Text style={[theme.typography.captionMedium, { color: theme.colors.text, marginLeft: 5, fontSize: 11 }]}>
          {waterChip}
        </Text>
      </Pressable>

      <View style={[styles.divider, { backgroundColor: theme.colors.border }]} />

      <Pressable
        onPress={handleProtein}
        accessibilityRole="button"
        accessibilityLabel="Quick log 25 grams of protein"
        style={({ pressed }) => [styles.microBtn, { opacity: pressed ? 0.6 : 1 }]}
      >
        <Utensils size={14} color="#10B981" strokeWidth={2.5} />
        <Text style={[theme.typography.captionMedium, { color: theme.colors.text, marginLeft: 5, fontSize: 11 }]}>
          +25g Protein
        </Text>
      </Pressable>

      {showSymptoms ? (
        <>
          <View style={[styles.divider, { backgroundColor: theme.colors.border }]} />
          <Pressable
            onPress={handleSymptoms}
            accessibilityRole="button"
            accessibilityLabel="Open symptoms log"
            style={({ pressed }) => [styles.microBtn, { opacity: pressed ? 0.6 : 1 }]}
          >
            <HeartPulse size={14} color="#EC4899" strokeWidth={2.5} />
            <Text style={[theme.typography.captionMedium, { color: theme.colors.text, marginLeft: 5, fontSize: 11 }]}>
              Symptoms
            </Text>
          </Pressable>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  microBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 2,
    minHeight: 36,
  },
  divider: {
    width: 1,
    height: 18,
  },
});
