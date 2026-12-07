import DateTimePicker, {
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import React, { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useBottomSafePad } from '../hooks/useBottomSafePad';
import { useTheme } from '../theme/ThemeProvider';
import { Button } from './Button';

interface BaseProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  /** Initial date that the picker opens at. */
  initialDate: Date;
  /** Called when the user taps Done with the chosen value. */
  onConfirm: (value: Date) => void;
  /** Optional max date — for "Last filled" we don't allow future dates. */
  maximumDate?: Date;
  /** Optional min date. */
  minimumDate?: Date;
}

interface TimeProps extends BaseProps {
  mode: 'time';
}

interface DateProps extends BaseProps {
  mode: 'date';
}

interface DateTimeProps extends BaseProps {
  mode: 'datetime';
}

type Props = TimeProps | DateProps | DateTimeProps;

/**
 * iOS-native time / date picker rendered inside a bottom sheet so we
 * can show a sticky "Done" button. iOS 14+ shows the modern compact
 * picker by default — we force the wheel/spinner display because the
 * compact one doesn't fit nicely inside a sheet without the parent
 * managing its own modal.
 */
export function DateTimePickerSheet(props: Props): React.ReactElement {
  const theme = useTheme();
  const bottomPad = useBottomSafePad(20);
  const { visible, onClose, title, initialDate, onConfirm, mode, maximumDate, minimumDate } = props;
  const [draft, setDraft] = useState<Date>(initialDate);
  const wasVisible = React.useRef(false);

  // Seed draft only when the sheet opens — not on every parent re-render
  // (Settings entitlement sync used to reset the wheel mid-edit).
  React.useEffect(() => {
    if (visible && !wasVisible.current) {
      setDraft(initialDate);
    }
    wasVisible.current = visible;
  }, [visible, initialDate]);

  const handleChange = (_e: DateTimePickerEvent, next?: Date): void => {
    if (!next) return;
    if (mode === 'time') {
      // Reminder planner fires on the hour — snap minutes so the wheel
      // cannot imply :45 while we only persist getHours().
      const snapped = new Date(next);
      snapped.setMinutes(0, 0, 0);
      setDraft(snapped);
      return;
    }
    setDraft(next);
  };

  return (
    <Modal animationType="slide" transparent visible={visible} onRequestClose={onClose}>
      <GestureHandlerRootView style={styles.root}>
      <View style={styles.root}>
        <Pressable
          style={styles.backdrop}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={`Dismiss ${title}`}
        />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: theme.colors.surface,
              borderTopLeftRadius: theme.radii.xl,
              borderTopRightRadius: theme.radii.xl,
              paddingBottom: bottomPad,
            },
          ]}
        >
          <Text
            style={[
              theme.typography.heading,
              { color: theme.colors.text, paddingHorizontal: theme.spacing.lg, paddingTop: theme.spacing.lg },
            ]}
          >
            {title}
          </Text>

          {mode === 'time' ? (
            <Text
              style={[
                theme.typography.caption,
                {
                  color: theme.colors.textMuted,
                  paddingHorizontal: theme.spacing.lg,
                  marginTop: 4,
                },
              ]}
            >
              Reminder times fire on the hour.
            </Text>
          ) : null}

          <DateTimePicker
            value={draft}
            mode={mode}
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            onChange={handleChange}
            maximumDate={maximumDate}
            minimumDate={minimumDate}
            minuteInterval={mode === 'time' ? 60 : undefined}
            themeVariant={theme.mode === 'dark' ? 'dark' : 'light'}
            style={styles.picker}
          />

          <View style={{ paddingHorizontal: theme.spacing.lg }}>
            <Button
              label="Done"
              fullWidth
              size="lg"
              onPress={() => {
                onConfirm(draft);
                onClose();
              }}
            />
            <Button
              label="Cancel"
              variant="ghost"
              fullWidth
              haptic={false}
              onPress={onClose}
              style={{ marginTop: 8 }}
            />
          </View>
        </View>
      </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { paddingTop: 8 },
  picker: { alignSelf: 'stretch' },
});
