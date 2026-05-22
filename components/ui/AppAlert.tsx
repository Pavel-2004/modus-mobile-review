import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Modal,
  Pressable,
  StyleSheet,
  TouchableOpacity,
  View
} from 'react-native';
import { AppText } from './AppText';

export interface AppAlertButton {
  text: string;
  onPress?: () => void | Promise<void>;
  style?: 'default' | 'cancel' | 'destructive';
}

interface AppAlertProps {
  visible: boolean;
  title?: string;
  message: string;
  buttons?: AppAlertButton[];
  onDismiss?: () => void;
  icon?: React.ReactNode;
  cancelable?: boolean;
}

export const AppAlert: React.FC<AppAlertProps> = ({
  visible,
  title,
  message,
  buttons = [{ text: 'Continue', style: 'default' }],
  onDismiss,
  icon,
  cancelable = true,
}) => {
  const scaleAnim = useRef(new Animated.Value(0.9)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.spring(scaleAnim, {
          toValue: 1,
          tension: 50,
          friction: 7,
          useNativeDriver: true,
        }),
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      scaleAnim.setValue(0.9);
      opacityAnim.setValue(0);
    }
  }, [visible]);

  const handleBackdropPress = () => {
    if (cancelable && onDismiss) {
      onDismiss();
    }
  };

  const handleButtonPress = (button: AppAlertButton) => {
    const finish = () => {
      if (onDismiss) {
        onDismiss();
      }
    };

    if (!button.onPress) {
      finish();
      return;
    }

    const result = button.onPress();
    if (result != null && typeof (result as Promise<void>).then === 'function') {
      void (result as Promise<void>).finally(finish);
    } else {
      finish();
    }
  };

  if (!visible) return null;

  return (
    <Modal
      transparent
      visible={visible}
      animationType="none"
      statusBarTranslucent
      onRequestClose={handleBackdropPress}
    >
      <Pressable style={styles.backdrop} onPress={handleBackdropPress}>
        <View style={styles.backdropOverlay} />
      </Pressable>

      <View style={styles.container}>
        <Animated.View
          style={[
            styles.alertBox,
            {
              transform: [{ scale: scaleAnim }],
              opacity: opacityAnim,
            },
          ]}
        >
          {/* Close button (if cancelable) */}
          {cancelable && onDismiss && (
            <TouchableOpacity
              style={styles.closeButton}
              onPress={onDismiss}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="close" size={20} color="#FFFFFF" />
            </TouchableOpacity>
          )}

          {/* Icon */}
          {icon && <View style={styles.iconContainer}>{icon}</View>}

          {/* Title */}
          {title && <AppText style={styles.title}>{title}</AppText>}

          {/* Message */}
          <AppText style={styles.message}>{message}</AppText>

          {/* Buttons */}
          <View style={styles.buttonsContainer}>
            {buttons.map((button, index) => (
              <TouchableOpacity
                key={index}
                style={[
                  styles.button,
                  button.style === 'cancel' && styles.buttonCancel,
                  button.style === 'destructive' && styles.buttonDestructive,
                  buttons.length === 1 && styles.buttonSingle,
                ]}
                onPress={() => handleButtonPress(button)}
                activeOpacity={0.8}
              >
                <AppText
                  style={[
                    styles.buttonText,
                    button.style === 'cancel' && styles.buttonTextCancel,
                    button.style === 'destructive' && styles.buttonTextDestructive,
                  ]}
                >
                  {button.text}
                </AppText>
              </TouchableOpacity>
            ))}
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
};

// Hook helper to use AppAlert like the native Alert
class AppAlertManager {
  private static setAlert: ((props: Omit<AppAlertProps, 'visible'> & { visible?: boolean }) => void) | null = null;

  static setAlertHandler(handler: (props: Omit<AppAlertProps, 'visible'> & { visible?: boolean }) => void) {
    this.setAlert = handler;
  }

  static alert(
    title: string,
    message?: string,
    buttons?: AppAlertButton[],
    options?: { cancelable?: boolean; icon?: React.ReactNode }
  ) {
    if (!this.setAlert) {
      console.warn('AppAlert provider not found. Make sure to wrap your app with AppAlertProvider.');
      return;
    }

    this.setAlert({
      visible: true,
      title,
      message: message || '',
      buttons: buttons || [{ text: 'Continue' }],
      cancelable: options?.cancelable ?? true,
      icon: options?.icon,
    });
  }
}

// Provider component to use AppAlert
export const AppAlertProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [alertProps, setAlertProps] = React.useState<Omit<AppAlertProps, 'visible'> & { visible?: boolean }>({
    visible: false,
    message: '',
  });

  React.useEffect(() => {
    AppAlertManager.setAlertHandler(setAlertProps);
  }, []);

  const handleDismiss = () => {
    setAlertProps((prev) => ({ ...prev, visible: false }));
    if (alertProps.onDismiss) {
      alertProps.onDismiss();
    }
  };

  return (
    <>
      {children}
      <AppAlert
        {...alertProps}
        visible={alertProps.visible || false}
        onDismiss={handleDismiss}
      />
    </>
  );
};

// Export the alert function to use AppAlert
export const showAppAlert = AppAlertManager.alert.bind(AppAlertManager);

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 99999,
  },
  backdropOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
  },
  container: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
    zIndex: 100000,
    pointerEvents: 'box-none',
  },
  alertBox: {
    backgroundColor: '#1C1C1C',
    borderRadius: 20,
    paddingHorizontal: 30,
    maxWidth: 340,
    width: '100%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.5,
    shadowRadius: 24,
    elevation: 16,
    paddingTop: 50,
    paddingBottom: 16,
  },
  closeButton: {
    position: 'absolute',
    top: 16,
    right: 16,
    zIndex: 10,
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    
  },
  iconContainer: {
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: '#FFFFFF',
    textAlign: 'center',
    marginBottom: 12,
    fontFamily: 'Outfit-Regular',
    lineHeight: 30,
  },
  message: {
    fontSize: 15,
    fontWeight: '400',
    color: '#FFFFFF',
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 24,
    fontFamily: 'Outfit-Regular',
  },
  buttonsContainer: {
    flexDirection: 'column',
    gap: 10,
    width: '100%',
  },
  button: {
    backgroundColor: '#0D9488',
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    padding:10,
    gap: 10,
  },
  buttonSingle: {
    // Style when there is only one button
  },
  buttonCancel: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  buttonDestructive: {
    backgroundColor: '#EF4444',
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
    fontFamily: 'Outfit-SemiBold',
  },
  buttonTextCancel: {
    color: '#FFFFFF',
  },
  buttonTextDestructive: {
    color: '#FFFFFF',
  },
});