import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button } from '../../components/Button';
import { Chip } from '../../components/Chip';
import { proteinTargetGrams } from '../../domain/protein';
import { useTheme } from '../../theme/ThemeProvider';
import { OnboardingChrome } from './OnboardingChrome';
import { useOnboardingDraft } from './OnboardingDraftContext';
import type { OnboardingStackParamList } from './OnboardingNavigator';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'OnboardingWeight'>;

export function OnboardingWeightScreen({ navigation }: Props): React.ReactElement {
  const theme = useTheme();
  const { draft, patch } = useOnboardingDraft();
  const parsed = parseFloat(draft.weightStr);
  const valid = Number.isFinite(parsed) && parsed > 0;

  const preview = useMemo(() => {
    if (!valid) return '';
    try {
      return `About ${proteinTargetGrams(parsed, draft.weightUnit)} g protein / day`;
    } catch {
      return '';
    }
  }, [parsed, draft.weightUnit, valid]);

  const goNext = (): void => navigation.navigate('OnboardingReminders');

  const continueWithWeight = (): void => {
    if (!valid) return;
    patch({ weight: parsed });
    goNext();
  };

  const skip = (): void => {
    patch({ weight: 0, weightStr: '' });
    goNext();
  };

  return (
    <OnboardingChrome
      step={4}
      title="Your weight"
      subtitle="Used for a protein target. Skip if you prefer."
      onBack={() => navigation.goBack()}
      footer={
        <View style={{ gap: 10 }}>
          <Button
            label="Continue"
            fullWidth
            size="lg"
            disabled={!valid}
            onPress={continueWithWeight}
          />
          <Pressable onPress={skip} accessibilityRole="button" accessibilityLabel="Skip for now">
            <Text
              style={[
                theme.typography.bodyMedium,
                { color: theme.colors.primary, textAlign: 'center' },
              ]}
            >
              Skip for now
            </Text>
          </Pressable>
        </View>
      }
    >
      <View style={styles.chipRow}>
        <Chip
          label="lb"
          selected={draft.weightUnit === 'LB'}
          onPress={() => patch({ weightUnit: 'LB' })}
        />
        <Chip
          label="kg"
          selected={draft.weightUnit === 'KG'}
          onPress={() => patch({ weightUnit: 'KG' })}
        />
      </View>
      <TextInput
        value={draft.weightStr}
        onChangeText={(weightStr) => patch({ weightStr })}
        placeholder={draft.weightUnit === 'KG' ? 'Weight in kg' : 'Weight in lb'}
        keyboardType="decimal-pad"
        placeholderTextColor={theme.colors.textMuted}
        accessibilityLabel="Weight"
        style={[
          styles.input,
          theme.typography.body,
          {
            color: theme.colors.text,
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
            borderRadius: theme.radii.md,
            marginTop: theme.spacing.md,
          },
        ]}
      />
      {preview ? (
        <Text
          style={[
            theme.typography.captionMedium,
            { color: theme.colors.primary, marginTop: theme.spacing.md },
          ]}
        >
          {preview}
        </Text>
      ) : null}
    </OnboardingChrome>
  );
}

const styles = StyleSheet.create({
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: { borderWidth: 1, paddingHorizontal: 14, paddingVertical: 12 },
});
