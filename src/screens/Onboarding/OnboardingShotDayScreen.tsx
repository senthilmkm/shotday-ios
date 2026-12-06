import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Button } from '../../components/Button';
import { Chip } from '../../components/Chip';
import type { DayOfWeek } from '../../types/domain';
import { OnboardingChrome } from './OnboardingChrome';
import { useOnboardingDraft } from './OnboardingDraftContext';
import type { OnboardingStackParamList } from './OnboardingNavigator';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'OnboardingShotDay'>;

const DAYS: { value: DayOfWeek; label: string }[] = [
  { value: 'MONDAY', label: 'Mon' },
  { value: 'TUESDAY', label: 'Tue' },
  { value: 'WEDNESDAY', label: 'Wed' },
  { value: 'THURSDAY', label: 'Thu' },
  { value: 'FRIDAY', label: 'Fri' },
  { value: 'SATURDAY', label: 'Sat' },
  { value: 'SUNDAY', label: 'Sun' },
];

export function OnboardingShotDayScreen({ navigation }: Props): React.ReactElement {
  const { draft, patch } = useOnboardingDraft();

  return (
    <OnboardingChrome
      step={3}
      title="Which day do you inject?"
      subtitle="We’ll use this for your weekly rhythm."
      onBack={() => navigation.goBack()}
      footer={
        <Button
          label="Continue"
          fullWidth
          size="lg"
          disabled={draft.shotDay === null}
          onPress={() => navigation.navigate('OnboardingWeight')}
        />
      }
    >
      <View style={styles.chipRow}>
        {DAYS.map((d) => (
          <Chip
            key={d.value}
            label={d.label}
            selected={draft.shotDay === d.value}
            large
            onPress={() => patch({ shotDay: d.value })}
          />
        ))}
      </View>
    </OnboardingChrome>
  );
}

const styles = StyleSheet.create({
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
