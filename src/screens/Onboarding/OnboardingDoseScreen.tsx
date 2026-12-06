import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useMemo, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button } from '../../components/Button';
import { Chip } from '../../components/Chip';
import { DateTimePickerSheet } from '../../components/DateTimePickerSheet';
import { FieldGuide } from '../../components/FieldGuide';
import { padKeyboardProps } from '../../components/KeyboardDoneBar';
import { rungsForDrug } from '../../domain/dose';
import { useTheme } from '../../theme/ThemeProvider';
import { parseLocaleNumber } from '../../utils/parseLocaleNumber';
import { OnboardingChrome } from './OnboardingChrome';
import { useOnboardingDraft } from './OnboardingDraftContext';
import type { OnboardingStackParamList } from './OnboardingNavigator';
import { OnboardingSkipLink } from './OnboardingSkipLink';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'OnboardingDose'>;

export function OnboardingDoseScreen({ navigation }: Props): React.ReactElement {
  const theme = useTheme();
  const { draft, patch } = useOnboardingDraft();
  const [dateOpen, setDateOpen] = useState(false);
  const rungs = useMemo(() => rungsForDrug(draft.drug), [draft.drug]);
  const hasLadder = rungs.length > 0;
  const isOther = draft.drug === 'OTHER';
  const [customStr, setCustomStr] = useState(
    draft.currentDoseMg > 0 && !hasLadder ? String(draft.currentDoseMg) : '',
  );

  const goNext = (): void => {
    Keyboard.dismiss();
    navigation.navigate('OnboardingShotDay');
  };

  const skip = (): void => {
    Keyboard.dismiss();
    patch({ currentDoseMg: 0, currentDoseLabel: '' });
    goNext();
  };

  return (
    <OnboardingChrome
      step={2}
      title="Current dose?"
      subtitle="Optional — helps shot logs and doctor reports. Skip if you’re not sure."
      onBack={() => navigation.goBack()}
      footer={
        <View style={{ gap: 4 }}>
          <Button label="Continue" fullWidth size="lg" onPress={goNext} />
          <OnboardingSkipLink onPress={skip} />
        </View>
      }
    >
      {hasLadder ? (
        <View style={styles.chipRow}>
          {rungs.map((r) => (
            <Chip
              key={r.label}
              label={r.label}
              selected={draft.currentDoseMg === r.mg}
              large
              onPress={() => patch({ currentDoseMg: r.mg, currentDoseLabel: r.label })}
            />
          ))}
        </View>
      ) : (
        <TextInput
          value={customStr}
          onChangeText={(v) => {
            setCustomStr(v);
            const n = parseLocaleNumber(v);
            if (Number.isFinite(n) && n > 0) {
              patch({ currentDoseMg: n, currentDoseLabel: `${n} mg` });
            } else {
              patch({ currentDoseMg: 0, currentDoseLabel: '' });
            }
          }}
          placeholder="Dose in mg"
          keyboardType="decimal-pad"
          placeholderTextColor={theme.colors.textMuted}
          accessibilityLabel="Dose in milligrams"
          {...padKeyboardProps()}
          style={[
            styles.input,
            theme.typography.body,
            {
              color: theme.colors.text,
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
              borderRadius: theme.radii.md,
            },
          ]}
        />
      )}

      <FieldGuide
        message={
          draft.currentDoseMg > 0
            ? 'This dose stamps future shot logs and appears on your doctor report.'
            : 'Skip is fine — you can set dose later from Shot or Settings before your next log.'
        }
        style={{ marginTop: 12 }}
      />

      {draft.currentDoseMg > 0 ? (
        <Pressable
          onPress={() => setDateOpen(true)}
          style={{ marginTop: theme.spacing.lg }}
          accessibilityRole="button"
          accessibilityLabel="When did this dose start"
        >
          <Text style={[theme.typography.captionMedium, { color: theme.colors.textMuted }]}>
            On this dose since
          </Text>
          <Text style={[theme.typography.bodyMedium, { color: theme.colors.primary, marginTop: 4 }]}>
            {draft.doseStartedAt.toLocaleDateString(undefined, {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            })}
          </Text>
        </Pressable>
      ) : null}

      {isOther ? null : null}

      <DateTimePickerSheet
        visible={dateOpen}
        mode="date"
        title="On this dose since"
        initialDate={draft.doseStartedAt}
        onClose={() => setDateOpen(false)}
        onConfirm={(d) => {
          patch({ doseStartedAt: d });
          setDateOpen(false);
        }}
      />
    </OnboardingChrome>
  );
}

const styles = StyleSheet.create({
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: { borderWidth: 1, paddingHorizontal: 14, paddingVertical: 12 },
});
