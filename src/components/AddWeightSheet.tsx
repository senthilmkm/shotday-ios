import React, { useEffect, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useBottomSafePad } from '../hooks/useBottomSafePad';
import { useTheme } from '../theme/ThemeProvider';
import type { WeightUnit } from '../types/domain';
import { parseLocaleNumber } from '../utils/parseLocaleNumber';
import { Button } from './Button';
import { Chip } from './Chip';
import { FieldGuide } from './FieldGuide';
import { padKeyboardProps, textKeyboardProps } from './KeyboardDoneBar';

interface AddWeightSheetProps {
  visible: boolean;
  initialWeight: number;
  initialUnit: WeightUnit;
  onClose: () => void;
  onSave: (weight: number, unit: WeightUnit, note?: string) => void;
}

export function AddWeightSheet({
  visible,
  initialWeight,
  initialUnit,
  onClose,
  onSave,
}: AddWeightSheetProps): React.ReactElement {
  const theme = useTheme();
  const bottomPad = useBottomSafePad(20);
  const [weightStr, setWeightStr] = useState('');
  const [unit, setUnit] = useState<WeightUnit>(initialUnit);
  const [note, setNote] = useState('');
  /** Second tap after an unusual number — avoids Alert over Modal on iOS. */
  const [confirmOdd, setConfirmOdd] = useState(false);
  const [showRequired, setShowRequired] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setWeightStr(initialWeight > 0 ? String(initialWeight) : '');
    setUnit(initialUnit);
    setNote('');
    setConfirmOdd(false);
    setShowRequired(false);
  }, [initialUnit, initialWeight, visible]);

  const parsed = parseLocaleNumber(weightStr);
  const weightValid = Number.isFinite(parsed) && parsed > 0;
  const weightLooksOdd =
    weightValid &&
    ((unit === 'LB' && (parsed < 70 || parsed > 500)) ||
      (unit === 'KG' && (parsed < 30 || parsed > 230)));

  const handleSave = (): void => {
    if (!weightValid) {
      setShowRequired(true);
      setConfirmOdd(false);
      return;
    }
    if (weightLooksOdd && !confirmOdd) {
      setConfirmOdd(true);
      setShowRequired(false);
      return;
    }
    Keyboard.dismiss();
    onSave(parsed, unit, note.trim() || undefined);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <GestureHandlerRootView style={styles.flex}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.modalRoot}
      >
        <Pressable
          style={styles.backdrop}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close add weight"
        />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: theme.colors.bg,
              borderTopLeftRadius: theme.radii.xl,
              borderTopRightRadius: theme.radii.xl,
              paddingBottom: bottomPad,
            },
          ]}
          accessibilityViewIsModal
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            bounces={false}
            contentContainerStyle={{ paddingBottom: 4 }}
          >
            <Text style={[theme.typography.title, { color: theme.colors.text }]}>
              Add weight
            </Text>
            <Text style={[theme.typography.caption, { color: theme.colors.textMuted, marginTop: 4 }]}>
              Log once per shot cycle so Weekly Progress and Doctor Report can show a real trend.
            </Text>

            <Text style={[theme.typography.captionMedium, { color: theme.colors.textMuted, marginTop: 20, marginBottom: 8 }]}>
              CURRENT WEIGHT
            </Text>
            <View style={styles.weightRow}>
              <TextInput
                value={weightStr}
                onChangeText={(t) => {
                  setWeightStr(t);
                  setConfirmOdd(false);
                  setShowRequired(false);
                }}
                keyboardType="decimal-pad"
                placeholder={unit === 'LB' ? '203.5' : '92.3'}
                placeholderTextColor={theme.colors.textMuted}
                accessibilityLabel="Current weight"
                {...padKeyboardProps()}
                style={[
                  styles.weightInput,
                  theme.typography.hero,
                  {
                    color: theme.colors.text,
                    backgroundColor: theme.colors.surface,
                    borderColor:
                      weightStr.length > 0 && !weightValid
                        ? theme.colors.warning
                        : theme.colors.border,
                    borderRadius: theme.radii.lg,
                  },
                ]}
                maxLength={6}
              />
              <View style={styles.unitCol}>
                <Chip label="lb" selected={unit === 'LB'} onPress={() => setUnit('LB')} />
                <Chip label="kg" selected={unit === 'KG'} onPress={() => setUnit('KG')} />
              </View>
            </View>
            <FieldGuide
              required={showRequired || !weightValid}
              message={
                showRequired || !weightValid
                  ? 'Enter a positive weight for protein/water goals and doctor reports.'
                  : confirmOdd && weightLooksOdd
                    ? `${parsed} ${unit === 'LB' ? 'lb' : 'kg'} looks unusual. Tap again to save anyway.`
                    : weightLooksOdd
                      ? 'That number looks unusual — double-check before saving.'
                      : 'Saved to your log and used for Fuel targets + doctor reports.'
              }
            />

            <Text style={[theme.typography.captionMedium, { color: theme.colors.textMuted, marginTop: 18, marginBottom: 8 }]}>
              NOTE OPTIONAL
            </Text>
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder="Morning weight, doctor office, etc."
              placeholderTextColor={theme.colors.textMuted}
              accessibilityLabel="Weight note"
              {...textKeyboardProps()}
              style={[
                styles.noteInput,
                theme.typography.body,
                {
                  color: theme.colors.text,
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border,
                  borderRadius: theme.radii.md,
                },
              ]}
              maxLength={80}
            />

            <Button
              label={confirmOdd && weightLooksOdd ? 'Yes, save this weight' : 'Save weight'}
              fullWidth
              size="lg"
              onPress={handleSave}
              style={{ marginTop: 18 }}
            />
            <Button
              label="Cancel"
              variant="ghost"
              fullWidth
              haptic={false}
              onPress={() => {
                Keyboard.dismiss();
                onClose();
              }}
              style={{ marginTop: 8 }}
            />
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  modalRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15,23,42,0.35)',
  },
  sheet: {
    padding: 20,
  },
  weightRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 10,
  },
  weightInput: {
    flex: 1,
    borderWidth: 1,
    paddingHorizontal: 16,
    minHeight: 76,
  },
  unitCol: {
    width: 76,
    gap: 8,
  },
  noteInput: {
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 12,
    minHeight: 48,
  },
});
