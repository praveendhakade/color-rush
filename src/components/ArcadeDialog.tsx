import { Modal, StyleSheet, Text, View } from 'react-native';
import { PrimaryButton } from '@/src/components/PrimaryButton';

export type ArcadeDialogAction = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'pink' | 'quiet';
};

export type ArcadeDialogConfig = {
  eyebrow?: string;
  title: string;
  message: string;
  actions: ArcadeDialogAction[];
  dismissible?: boolean;
};

export const ArcadeDialog = ({
  dialog,
  onDismiss,
}: {
  dialog: ArcadeDialogConfig | null;
  onDismiss: () => void;
}) => (
  <Modal
    animationType="fade"
    onRequestClose={dialog?.dismissible === false ? () => undefined : onDismiss}
    statusBarTranslucent
    transparent
    visible={dialog !== null}
  >
    {dialog && (
      <View style={styles.backdrop}>
        <View
          accessibilityViewIsModal
          accessibilityRole="alert"
          style={styles.card}
        >
          <View style={styles.accent} />
          {dialog.eyebrow ? (
            <Text style={styles.eyebrow}>{dialog.eyebrow}</Text>
          ) : null}
          <Text style={styles.title}>{dialog.title}</Text>
          <Text style={styles.message}>{dialog.message}</Text>
          <View style={styles.actions}>
            {dialog.actions.map((action) => (
              <PrimaryButton
                key={action.label}
                label={action.label}
                onPress={action.onPress}
                variant={action.variant ?? 'primary'}
              />
            ))}
          </View>
        </View>
      </View>
    )}
  </Modal>
);

const styles = StyleSheet.create({
  backdrop: {
    alignItems: 'center',
    backgroundColor: 'rgba(10, 8, 25, 0.78)',
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    backgroundColor: '#1C1933',
    borderColor: '#51476F',
    borderRadius: 22,
    borderWidth: 1,
    gap: 13,
    maxWidth: 430,
    overflow: 'hidden',
    padding: 22,
    width: '100%',
  },
  accent: {
    backgroundColor: '#4DEBFF',
    height: 4,
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  eyebrow: {
    color: '#A78BFA',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.8,
    marginTop: 4,
    textAlign: 'center',
  },
  title: {
    color: '#FFFFFF',
    fontSize: 23,
    fontWeight: '900',
    textAlign: 'center',
  },
  message: {
    color: '#D3CFF0',
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
  },
  actions: { gap: 10, marginTop: 7 },
});
