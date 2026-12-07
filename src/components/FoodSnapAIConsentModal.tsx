import { PRIVACY_URL } from '../copy/subscription';
import React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { openExternalUrl } from '../utils/openExternalUrl';
import { Button } from './Button';
import { useTheme } from '../theme/ThemeProvider';

type Props = {
  visible: boolean;
  onAllow: () => void;
  onDecline: () => void;
};

/**
 * CalSnap-style AI Data Sharing disclosure before first Food Snap.
 * Plain language — no jargon.
 */
export function FoodSnapAIConsentModal({
  visible,
  onAllow,
  onDecline,
}: Props): React.ReactElement {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onDecline}>
      <GestureHandlerRootView style={styles.flex}>
      {/* pageSheet already clears the status bar — only pad the home indicator. */}
      <View
        style={[
          styles.flex,
          { backgroundColor: theme.colors.bg, paddingTop: 16, paddingBottom: Math.max(insets.bottom, 12) },
        ]}
      >
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24 }}>
          <Text
            style={[
              theme.typography.captionMedium,
              {
                color: theme.colors.primary,
                backgroundColor: theme.colors.primary + '18',
                alignSelf: 'flex-start',
                paddingHorizontal: 10,
                paddingVertical: 4,
                borderRadius: 999,
                overflow: 'hidden',
              },
            ]}
          >
            DATA PRIVACY & PROTECTION
          </Text>
          <Text style={[theme.typography.hero, { color: theme.colors.text, marginTop: 12, fontSize: 24 }]}>
            AI data sharing
          </Text>
          <Text
            style={[
              theme.typography.body,
              { color: theme.colors.textMuted, marginTop: 8, lineHeight: 22 },
            ]}
          >
            Before estimating a meal from a photo, please review how that photo is handled.
          </Text>

          <View
            style={[
              styles.card,
              { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
            ]}
          >
            <Text style={[theme.typography.captionMedium, { color: theme.colors.textMuted }]}>
              1. What is sent
            </Text>
            <Text style={[theme.typography.body, { color: theme.colors.text, marginTop: 6, lineHeight: 22 }]}>
              A meal photo from your camera or photo library.
            </Text>
          </View>

          <View
            style={[
              styles.card,
              { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
            ]}
          >
            <Text style={[theme.typography.captionMedium, { color: theme.colors.textMuted }]}>
              2. Who helps estimate
            </Text>
            <Text style={[theme.typography.body, { color: theme.colors.text, marginTop: 6, lineHeight: 22 }]}>
              The photo is sent securely to Google Gemini (through Shotday’s private server) to estimate
              calories, protein, carbs, fat, and fiber. You can edit the estimate before saving.
            </Text>
          </View>

          <View
            style={[
              styles.card,
              { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
            ]}
          >
            <Text style={[theme.typography.captionMedium, { color: theme.colors.textMuted }]}>
              3. Privacy
            </Text>
            <Text style={[theme.typography.body, { color: theme.colors.text, marginTop: 6, lineHeight: 22 }]}>
              Sent over a secure connection. We don’t sell your photos. Your food journal stays on this
              iPhone. Estimates are not medical advice.
            </Text>
          </View>

          <Pressable
            onPress={() => openExternalUrl(PRIVACY_URL, { label: 'Privacy Policy' })}
            accessibilityRole="link"
            accessibilityLabel="Read Shotday Privacy Policy"
            hitSlop={8}
            style={{ marginTop: 8, marginBottom: 16, minHeight: 44, justifyContent: 'center' }}
          >
            <Text style={[theme.typography.bodyMedium, { color: theme.colors.primary }]}>
              Read Shotday Privacy Policy ›
            </Text>
          </Pressable>

          <Button label="Allow & continue" fullWidth size="lg" onPress={onAllow} />
          <Button
            label="Decline"
            variant="secondary"
            fullWidth
            size="lg"
            onPress={onDecline}
            style={{ marginTop: 10 }}
            haptic={false}
          />
        </ScrollView>
      </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    padding: 14,
    marginTop: 12,
  },
});
