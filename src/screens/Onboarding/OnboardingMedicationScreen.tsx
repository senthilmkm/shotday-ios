import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { Alert, Keyboard, StyleSheet, TextInput, View } from 'react-native';
import { Button } from '../../components/Button';
import { Chip } from '../../components/Chip';
import { FieldGuide } from '../../components/FieldGuide';
import { textKeyboardProps } from '../../components/KeyboardDoneBar';
import { useTheme } from '../../theme/ThemeProvider';
import type { DrugFamily } from '../../types/domain';
import { OnboardingChrome } from './OnboardingChrome';
import { useOnboardingDraft } from './OnboardingDraftContext';
import type { OnboardingStackParamList } from './OnboardingNavigator';
import { OnboardingSkipLink } from './OnboardingSkipLink';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'OnboardingMedication'>;

const DRUG_OPTIONS: { value: DrugFamily; label: string }[] = [
  { value: 'OZEMPIC', label: 'Ozempic' },
  { value: 'WEGOVY', label: 'Wegovy' },
  { value: 'MOUNJARO', label: 'Mounjaro' },
  { value: 'ZEPBOUND', label: 'Zepbound' },
  { value: 'OTHER', label: 'Peptide / Other' },
];

export function OnboardingMedicationScreen({ navigation }: Props): React.ReactElement {
  const theme = useTheme();
  const { draft, patch } = useOnboardingDraft();
  const isOther = draft.drug === 'OTHER';
  const canContinue = !isOther || draft.customDrugName.trim().length > 0;

  const goNext = (): void => {
    Keyboard.dismiss();
    navigation.navigate('OnboardingDose');
  };

  const onContinue = (): void => {
    if (!canContinue) {
      Alert.alert(
        'Medication name needed',
        'Type the name of your medication so shot logs and doctor reports stay accurate — or skip and use Ozempic for now.',
      );
      return;
    }
    goNext();
  };

  const skip = (): void => {
    Keyboard.dismiss();
    // Keep a usable default if OTHER has no name yet.
    if (draft.drug === 'OTHER' && draft.customDrugName.trim().length === 0) {
      patch({ drug: 'OZEMPIC', customDrugName: '' });
    }
    goNext();
  };

  return (
    <OnboardingChrome
      step={1}
      title="What’s your medication?"
      subtitle="You can change this later in Settings. Skip keeps Ozempic as a starter default."
      onBack={() => navigation.goBack()}
      footer={
        <View style={{ gap: 4 }}>
          <Button label="Continue" fullWidth size="lg" onPress={onContinue} />
          <OnboardingSkipLink onPress={skip} label="Skip for now — use Ozempic" />
        </View>
      }
    >
      <View style={styles.chipRow}>
        {DRUG_OPTIONS.map((opt) => (
          <Chip
            key={opt.value}
            label={opt.label}
            selected={draft.drug === opt.value}
            large
            onPress={() => {
              Keyboard.dismiss();
              patch({
                drug: opt.value,
                currentDoseMg: 0,
                currentDoseLabel: '',
                customDrugName: opt.value === 'OTHER' ? draft.customDrugName : '',
              });
            }}
          />
        ))}
      </View>
      {isOther ? (
        <>
          <TextInput
            value={draft.customDrugName}
            onChangeText={(customDrugName) => patch({ customDrugName })}
            placeholder="e.g. Retatrutide, compounded tirzepatide"
            placeholderTextColor={theme.colors.textMuted}
            accessibilityLabel="Medication name"
            style={[
              styles.input,
              theme.typography.body,
              {
                color: theme.colors.text,
                backgroundColor: theme.colors.surface,
                borderColor: canContinue ? theme.colors.border : theme.colors.warning,
                borderRadius: theme.radii.md,
                marginTop: theme.spacing.md,
              },
            ]}
            autoCapitalize="words"
            autoCorrect={false}
            {...textKeyboardProps()}
          />
          {!canContinue ? (
            <FieldGuide
              required
              message="Enter a name so doctor reports and shot history show the right medication."
            />
          ) : (
            <FieldGuide message="This name appears on shot logs and your doctor report." />
          )}
        </>
      ) : (
        <FieldGuide
          message="Helps shot logs, dose ladder, and doctor reports stay accurate. Change anytime in Settings."
          style={{ marginTop: 12 }}
        />
      )}
    </OnboardingChrome>
  );
}

const styles = StyleSheet.create({
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: { borderWidth: 1, paddingHorizontal: 14, paddingVertical: 12 },
});
