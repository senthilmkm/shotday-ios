import React from 'react';
import { Pressable, Text } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';

type Props = {
  onPress: () => void;
  disabled?: boolean;
  label?: string;
};

/** Secondary escape on every onboarding step — ≥44pt hit target. */
export function OnboardingSkipLink({
  onPress,
  disabled = false,
  label = 'Skip for now',
}: Props): React.ReactElement {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={{ top: 8, bottom: 8, left: 12, right: 12 }}
      style={({ pressed }) => [
        {
          minHeight: 44,
          justifyContent: 'center',
          opacity: disabled ? 0.4 : pressed ? 0.55 : 1,
          paddingVertical: 10,
        },
      ]}
    >
      <Text
        style={[
          theme.typography.bodyMedium,
          { color: theme.colors.primary, textAlign: 'center' },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}
