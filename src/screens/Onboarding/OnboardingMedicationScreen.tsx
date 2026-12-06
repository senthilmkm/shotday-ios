import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { Button } from '../../components/Button';
import { Chip } from '../../components/Chip';
import { useTheme } from '../../theme/ThemeProvider';
import type { DrugFamily } from '../../types/domain';
import { OnboardingChrome } from './OnboardingChrome';
import { useOnboardingDraft } from './OnboardingDraftContext';
import type { OnboardingStackParamList } from './OnboardingNavigator';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'OnboardingMedication'>;

const DRUG_OPTIONS: { value: DrugFamily; label: string }[] = [
  { value: 'OZEMPIC', label: 'Ozempic' },
  { value: 'WEGOVY', label: 'Wegovy' },
  { value: 'MOUNJARO', label: 'Mounjaro' },
  { value: 'ZEPBOUND', label: 'Zepbound' },
  { value: 'OTHER', label: 'Something else' },
];

export function OnboardingMedicationScreen({ navigation }: Props): React.ReactElement {
  const theme = useTheme();
  const { draft, patch } = useOnboardingDraft();
  const isOther = draft.drug === 'OTHER';
  const canContinue = !isOther || draft.customDrugName.trim().length > 0;

  return (
    <OnboardingChrome
      step={1}
      title="What’s your medication?"
      subtitle="You can change this later in Settings."
      onBack={() => navigation.goBack()}
      footer={
        <Button
          label="Continue"
          fullWidth
          size="lg"
          disabled={!canContinue}
          onPress={() => navigation.navigate('OnboardingDose')}
        />
      }
    >
      <View style={styles.chipRow}>
        {DRUG_OPTIONS.map((opt) => (
          <Chip
            key={opt.value}
            label={opt.label}
            selected={draft.drug === opt.value}
            large
            onPress={() =>
              patch({
                drug: opt.value,
                currentDoseMg: 0,
                currentDoseLabel: '',
                customDrugName: opt.value === 'OTHER' ? draft.customDrugName : '',
              })
            }
          />
        ))}
      </View>
      {isOther ? (
        <TextInput
          value={draft.customDrugName}
          onChangeText={(customDrugName) => patch({ customDrugName })}
          placeholder="Medication name"
          placeholderTextColor={theme.colors.textMuted}
          accessibilityLabel="Medication name"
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
          autoCapitalize="words"
          autoCorrect={false}
        />
      ) : null}
    </OnboardingChrome>
  );
}

const styles = StyleSheet.create({
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: { borderWidth: 1, paddingHorizontal: 14, paddingVertical: 12 },
});
