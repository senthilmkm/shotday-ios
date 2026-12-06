import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useMemo } from 'react';
import { Alert, Keyboard, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button } from '../../components/Button';
import { Chip } from '../../components/Chip';
import { FieldGuide } from '../../components/FieldGuide';
import { padKeyboardProps } from '../../components/KeyboardDoneBar';
import { proteinTargetGrams } from '../../domain/protein';
import { useTheme } from '../../theme/ThemeProvider';
import { parseLocaleNumber } from '../../utils/parseLocaleNumber';
import { OnboardingChrome } from './OnboardingChrome';
import { useOnboardingDraft } from './OnboardingDraftContext';
import type { OnboardingStackParamList } from './OnboardingNavigator';
import { OnboardingSkipLink } from './OnboardingSkipLink';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'OnboardingWeight'>;

export function OnboardingWeightScreen({ navigation }: Props): React.ReactElement {
  const theme = useTheme();
  const { draft, patch } = useOnboardingDraft();
  const parsed = parseLocaleNumber(draft.weightStr);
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
    if (!valid) {
      Alert.alert(
        'Weight helps tracking',
        'Enter a positive weight for protein and water targets (and doctor-report trends) — or Skip for now.',
      );
      return;
    }
    Keyboard.dismiss();
    patch({ weight: parsed });
    goNext();
  };

  const skip = (): void => {
    Keyboard.dismiss();
    patch({ weight: 0, weightStr: '' });
    goNext();
  };

  return (
    <OnboardingChrome
      step={4}
      title="Your weight"
      subtitle="Used for protein and water targets, plus doctor-report trends. Skip if you prefer."
      onBack={() => navigation.goBack()}
      footer={
        <View style={{ gap: 4 }}>
          <Button label="Continue" fullWidth size="lg" onPress={continueWithWeight} />
          <OnboardingSkipLink onPress={skip} />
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
        {...padKeyboardProps()}
        style={[
          styles.input,
          theme.typography.body,
          {
            color: theme.colors.text,
            backgroundColor: theme.colors.surface,
            borderColor:
              draft.weightStr.length > 0 && !valid ? theme.colors.warning : theme.colors.border,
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
      ) : (
        <FieldGuide
          message={
            draft.weightStr.length > 0 && !valid
              ? 'Enter a positive number — or Skip for now.'
              : 'Optional now. Adding it unlocks daily protein/water goals and clearer doctor reports.'
          }
          required={draft.weightStr.length > 0 && !valid}
        />
      )}
    </OnboardingChrome>
  );
}

const styles = StyleSheet.create({
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: { borderWidth: 1, paddingHorizontal: 14, paddingVertical: 12 },
});
