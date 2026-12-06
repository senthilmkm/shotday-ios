import { ChevronLeft } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeProvider';

type Props = {
  onPress: () => void;
  /** When true, position absolute top-leading under the safe area (Paywall / full-bleed). */
  floating?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
};

/**
 * CalSnap-style circular back control — never leave users stuck.
 */
export function CircleBackButton({
  onPress,
  floating = false,
  style,
  accessibilityLabel = 'Back',
}: Props): React.ReactElement {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <Pressable
      onPress={onPress}
      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        styles.circle,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
          opacity: pressed ? 0.65 : 1,
        },
        floating
          ? {
              position: 'absolute',
              left: 16,
              top: insets.top + 8,
              zIndex: 10,
            }
          : null,
        style,
      ]}
    >
      <ChevronLeft size={22} color={theme.colors.text} strokeWidth={2.2} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  circle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
