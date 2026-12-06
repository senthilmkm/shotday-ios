import React from 'react';
import { Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';

type Props = {
  /** Short, calm reason to fill a field — never scolding. */
  message: string;
  /** When true, tones the hint as a soft requirement. */
  required?: boolean;
  style?: object;
};

/**
 * Inline comfort copy under required / helpful fields.
 * Prefer this over silent disabled buttons with no explanation.
 */
export function FieldGuide({ message, required = false, style }: Props): React.ReactElement {
  const theme = useTheme();
  return (
    <View style={[{ marginTop: 8 }, style]} accessibilityRole="text">
      <Text
        style={[
          theme.typography.caption,
          {
            color: required ? theme.colors.primary : theme.colors.textMuted,
            lineHeight: 18,
          },
        ]}
      >
        {required ? `Required · ${message}` : message}
      </Text>
    </View>
  );
}
