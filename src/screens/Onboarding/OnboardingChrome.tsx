import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CircleBackButton } from '../../components/CircleBackButton';
import { useTheme } from '../../theme/ThemeProvider';

const TOTAL_STEPS = 5; // Medication → Dose → Shot day → Weight → Reminders

type Props = {
  step: number; // 1..5
  title: string;
  subtitle: string;
  onBack: () => void;
  children: React.ReactNode;
  footer: React.ReactNode;
};

export function OnboardingChrome({
  step,
  title,
  subtitle,
  onBack,
  children,
  footer,
}: Props): React.ReactElement {
  const theme = useTheme();

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: theme.colors.bg }]} edges={['top', 'bottom']}>
      <View style={[styles.header, { paddingHorizontal: theme.spacing.lg }]}>
        <CircleBackButton onPress={onBack} />
        <View style={styles.dots}>
          {Array.from({ length: TOTAL_STEPS }, (_, i) => (
            <View
              key={i}
              style={[
                styles.dot,
                {
                  backgroundColor:
                    i < step ? theme.colors.primary : theme.colors.border,
                },
              ]}
            />
          ))}
        </View>
        <Text style={[theme.typography.captionMedium, { color: theme.colors.textMuted }]}>
          {step}/{TOTAL_STEPS}
        </Text>
      </View>

      <View style={[styles.body, { paddingHorizontal: theme.spacing.lg }]}>
        <Text style={[theme.typography.title, { color: theme.colors.text }]}>{title}</Text>
        <Text
          style={[
            theme.typography.body,
            { color: theme.colors.textMuted, marginTop: 8, lineHeight: 22 },
          ]}
        >
          {subtitle}
        </Text>
        <View style={{ marginTop: theme.spacing.lg, flex: 1 }}>{children}</View>
      </View>

      <View style={{ paddingHorizontal: theme.spacing.lg, paddingBottom: theme.spacing.lg }}>
        {footer}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 4,
    paddingBottom: 8,
    gap: 12,
  },
  dots: { flex: 1, flexDirection: 'row', gap: 6, justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  body: { flex: 1 },
});
