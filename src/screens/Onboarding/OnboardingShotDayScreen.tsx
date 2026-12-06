import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Button } from '../../components/Button';
import { Chip } from '../../components/Chip';
import { FieldGuide } from '../../components/FieldGuide';
import type { DayOfWeek } from '../../types/domain';
import { OnboardingChrome } from './OnboardingChrome';
import { useOnboardingDraft } from './OnboardingDraftContext';
import type { OnboardingStackParamList } from './OnboardingNavigator';
import { OnboardingSkipLink } from './OnboardingSkipLink';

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

  const goNext = (): void => navigation.navigate('OnboardingWeight');

  const onContinue = (): void => {
    if (draft.shotDay === null) {
      Alert.alert(
        'Pick a shot day',
        'Choose the weekday you usually inject so reminders and weekly progress stay on rhythm — or Skip to use Sunday for now.',
      );
      return;
    }
    goNext();
  };

  const skip = (): void => {
    // Default Sunday so flush + weekly rhythm still work; changeable in Settings.
    patch({ shotDay: draft.shotDay ?? 'SUNDAY' });
    goNext();
  };

  return (
    <OnboardingChrome
      step={3}
      title="Which day do you inject?"
      subtitle="We’ll use this for your weekly rhythm. Skip uses Sunday until you change it."
      onBack={() => navigation.goBack()}
      footer={
        <View style={{ gap: 4 }}>
          <Button label="Continue" fullWidth size="lg" onPress={onContinue} />
          <OnboardingSkipLink onPress={skip} label="Skip for now — use Sunday" />
        </View>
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
      {draft.shotDay === null ? (
        <FieldGuide
          required
          message="Pick a day (or Skip) — needed for reminders, your weekly cycle ring, and missed-shot detection."
          style={{ marginTop: 12 }}
        />
      ) : (
        <FieldGuide
          message="Used for shot reminders and your weekly progress ring. Change anytime in Settings."
          style={{ marginTop: 12 }}
        />
      )}
    </OnboardingChrome>
  );
}

const styles = StyleSheet.create({
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
