import { X } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { Pressable } from 'react-native-gesture-handler';
import { useTheme } from '../theme/ThemeProvider';

type Props = {
  onPress: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * Circular X close for native-stack modals.
 * Uses gesture-handler Pressable so native-stack / modal gestures cannot
 * swallow the tap (RN Pressable often goes dead on those surfaces).
 */
export function ModalCloseButton({
  onPress,
  accessibilityLabel = 'Close',
  style,
}: Props): React.ReactElement {
  const theme = useTheme();

  return (
    <Pressable
      onPress={onPress}
      hitSlop={12}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        styles.closeButton,
        {
          backgroundColor: theme.colors.surface,
          opacity: pressed ? 0.6 : 1,
        },
        style,
      ]}
    >
      <X size={18} color={theme.colors.text} strokeWidth={2} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
