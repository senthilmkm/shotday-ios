import React, { useEffect, useState } from 'react';
import {
  InputAccessoryView,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { palette } from '../theme/theme';

/** Shared native ID — wire to TextInput via `padKeyboardProps()`. */
export const KEYBOARD_DONE_NATIVE_ID = 'shotdayKeyboardDone';

/**
 * Attach the shared iOS Done accessory. Use for decimal/number pads
 * (no Return key) and multiline notes (Return inserts a newline).
 */
export function padKeyboardProps(): { inputAccessoryViewID?: string } {
  return Platform.OS === 'ios' ? { inputAccessoryViewID: KEYBOARD_DONE_NATIVE_ID } : {};
}

/** Alias — same Done accessory for any keyboard that needs an explicit dismiss. */
export const doneAccessoryProps = padKeyboardProps;

/** Props for standard text fields — Done on the Return key. */
export function textKeyboardProps(
  onDone?: () => void,
): {
  returnKeyType: 'done';
  blurOnSubmit: true;
  onSubmitEditing: () => void;
} {
  return {
    returnKeyType: 'done',
    blurOnSubmit: true,
    onSubmitEditing: () => {
      Keyboard.dismiss();
      onDone?.();
    },
  };
}

export function dismissKeyboard(): void {
  Keyboard.dismiss();
}

/**
 * Global iOS “Done” bar above number pads. Mount once near the app root
 * so every TextInput with `padKeyboardProps()` can attach to it.
 *
 * Remounts when the keyboard will show so Fabric re-binds the accessory
 * to the focused TextInput (a root-mounted accessory often never attaches
 * if no TextInput existed at first window attach).
 */
export function KeyboardDoneBar(): React.ReactElement | null {
  const [mountKey, setMountKey] = useState(0);

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    const show = Keyboard.addListener('keyboardWillShow', () => {
      setMountKey((k) => k + 1);
    });
    return () => show.remove();
  }, []);

  if (Platform.OS !== 'ios') return null;
  return (
    <InputAccessoryView nativeID={KEYBOARD_DONE_NATIVE_ID} key={mountKey}>
      <View style={styles.bar} accessibilityRole="toolbar">
        <View style={styles.spacer} />
        <Pressable
          onPress={dismissKeyboard}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Dismiss keyboard"
          style={({ pressed }) => [styles.doneHit, { opacity: pressed ? 0.55 : 1 }]}
        >
          <Text style={styles.doneText}>Done</Text>
        </Pressable>
      </View>
    </InputAccessoryView>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    paddingHorizontal: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: palette.grey300,
    backgroundColor: palette.grey100,
  },
  spacer: { flex: 1 },
  doneHit: { paddingHorizontal: 10, paddingVertical: 8 },
  doneText: {
    fontSize: 16,
    fontWeight: '600',
    color: palette.teal500,
  },
});
