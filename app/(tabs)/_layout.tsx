import { AppText } from '@/components/ui/AppText';
import { useAuthContext } from '@/contexts/AuthContext';
import { useMeeting } from '@/contexts/MeetingContext';
import { useTranslation } from '@/hooks/useTranslation';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Tabs, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Rect } from 'react-native-svg';


type Props = {
  size?: number;
  focused?: boolean;
};

export function SquarePlusIcon({ size = 24, focused = false }: Props) {
  const strokeWidth = 2;

  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Rect
        x={focused ? .5 : 3}
        y={focused ? .5 : 3}
        width={focused ? 24 : 18}
        height={focused ? 24 : 18}
        rx={focused ? 4 : 2}
        fill={focused ? '#FFFFFF' : 'none'}
        stroke={focused ? '#000000' : '#A7A9AC'}
        strokeWidth={strokeWidth}
      />

      <Path
        d="M8 12h8"
        stroke={focused ? '#000000' : '#A7A9AC'}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />

      <Path
        d="M12 8v8"
        stroke={focused ? '#000000' : '#A7A9AC'}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </Svg>
  );
}



const OPTIMISTIC_ICON_DURATION_MS = 2500;

type CenterRecordIcon = 'mic' | 'play' | 'pause' | 'listening';

function TabButton({ accessibilityState, onPress, onLongPress, children, isCenterButton, optimisticIcon, setOptimisticIconWithExpiry, ...rest }: any) {
  const { isListening, isPaused, isTransitioning } = useMeeting();
  const selected = accessibilityState?.selected;
  const router = useRouter();
  const lastPressedRef = useRef<CenterRecordIcon>('mic');
  
  if (isCenterButton) {
    const handleCenterButtonPress = async () => {
      if (isTransitioning) return;

      // Active listening: red dot opens the in-meeting view (same intent as "Back to Meeting"), not pause
      if (isListening && !isPaused) {
        lastPressedRef.current = 'listening';
        setOptimisticIconWithExpiry('listening', OPTIMISTIC_ICON_DURATION_MS);
        router.replace('/');
        await AsyncStorage.setItem('openActiveMeetingFromRecordButton', 'true');
        return;
      }
    
      let nextIcon: CenterRecordIcon = 'mic';
      if (isPaused) nextIcon = 'pause';
      else nextIcon = 'mic';
    
      lastPressedRef.current = nextIcon;
      setOptimisticIconWithExpiry(nextIcon, OPTIMISTIC_ICON_DURATION_MS);
    
      router.replace('/');
    
      if (isPaused) {
        await AsyncStorage.setItem('togglePauseFromRecordButton', 'true');
      } else {
        await AsyncStorage.setItem('startListeningFromRecordButton', 'true');
      }
    };
    
    return (
      <View style={styles.centerButtonWrapper}>
        <Pressable
          disabled={isTransitioning}
          onPress={handleCenterButtonPress}
          onLongPress={onLongPress}
          style={styles.centerButton}
          android_ripple={{ color: 'rgba(43, 178, 171, 0.3)', borderless: true }}
        >
          <View style={styles.centerButtonOuter}>
            <View style={styles.centerButtonMiddle}>
              <View style={styles.centerButtonInner}>
                {children}
              </View>
            </View>
          </View>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.buttonWrapper}>
      <Pressable
        {...rest}
        onPress={onPress}
        onLongPress={onLongPress}
        style={({ pressed }) => [
          styles.buttonInner,
          selected && styles.buttonInnerActive,
          !selected && pressed && styles.buttonInnerPressed,
        ]}
        android_ripple={{ color: 'rgba(255,255,255,0.08)', borderless: true }}
      >
        {children}
      </Pressable>
    </View>
  );
}

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const { user } = useAuthContext();
  const { showMeetingView } = useMeeting();
  const { t } = useTranslation();
  const [showWelcomeTooltip, setShowWelcomeTooltip] = useState(false);
  const [isCheckingFirstLaunch, setIsCheckingFirstLaunch] = useState(true);
  const FIRST_LAUNCH_KEY = '@modus_first_launch';
  const { isListening, isPaused, isTransitioning } = useMeeting();
  const [optimisticIcon, setOptimisticIcon] = useState<CenterRecordIcon>('mic');
  const [optimisticIconExpiresAt, setOptimisticIconExpiresAt] = useState(0);

  const setOptimisticIconWithExpiry = useCallback((icon: CenterRecordIcon, durationMs = OPTIMISTIC_ICON_DURATION_MS) => {
    setOptimisticIcon(icon);
    setOptimisticIconExpiresAt(Date.now() + durationMs);
  }, []);

  const height = Platform.OS === 'ios' ? 109 : 99 + Math.max(0, insets.bottom);
  const paddingBottom = Platform.OS === 'ios' ? 50 : 35 + Math.max(0, insets.bottom);

  const firstName = user?.name?.trim().split(' ')[0] ?? '';

  useEffect(() => {
    checkFirstLaunch();
  }, []);
  
  const checkFirstLaunch = async () => {
    try {
      const firstLaunch = await AsyncStorage.getItem(FIRST_LAUNCH_KEY);
      if (firstLaunch) {
        setShowWelcomeTooltip(true);
      }
    } catch (error) {
      console.error('Error checking first launch:', error);
    } finally {
      setIsCheckingFirstLaunch(false);
    }
  };
  
  const handleCloseWelcomeTooltip = async () => {
    try {
      await AsyncStorage.removeItem(FIRST_LAUNCH_KEY);
    } catch (e) {
      console.error('Error removing first launch flag', e);
    } finally {
      setShowWelcomeTooltip(false);
    }
  };

  function WelcomeTooltip({ onClose }: { onClose: () => void }) {
    return (
      <Pressable style={styles.tooltipBackdrop} onPress={onClose}>
        <View style={styles.tooltipWrapper}>
          <View
            style={styles.tooltip}
            onStartShouldSetResponder={() => true}
          >
  
            <AppText style={styles.tooltipGreeting}>
              Hello {firstName} 😊, I’m Modus
            </AppText>
  
            <AppText style={styles.tooltipDescription}>
              I listen to your conversations and provide helpful prompts, facts,
              and guidance without interrupting.
            </AppText>
  
            <View style={styles.tooltipArrow} />
          </View>
        </View>
      </Pressable>
    );
  }
  
  
  return (
    <>
    <View style={{ flex: 1, backgroundColor: '#0A0A0A' }}>
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: showMeetingView ? {
          display: 'none',
          height: 0,
          overflow: 'hidden',
        } : {
          backgroundColor: '#0A0A0A',
          borderTopWidth: 0,
          elevation: 0,
          height,
          paddingBottom,
          paddingTop: Platform.OS === 'ios' ? 30 : 20,
          paddingHorizontal: 10,
        },
        tabBarActiveTintColor: '#E6E7E8',
        tabBarInactiveTintColor: '#A7A9AC',
        tabBarShowLabel: true,
        tabBarLabelStyle: {
          fontFamily: 'Outfit-Regular',
          fontSize: 11,
          fontWeight: '500',
          marginTop: 6,
        },
        tabBarButton: (props) => <TabButton {...props} />,
      }}>
      
      <Tabs.Screen
        name="index"
        options={{
          title: t('tabs.home'),
          tabBarIcon: ({ focused, color }) => (
            <Ionicons
              name={focused ? 'home' : 'home-outline'}
              size={24}
              color={focused ? '#FFFFFF' : color}
            />
          ),
        }}
      />

      <Tabs.Screen
        name="history"
        options={{
          title: t('tabs.history'),
          tabBarIcon: ({ focused, color }) => (
            <Ionicons
              name={focused ? 'folder' : 'folder-outline'}
              size={24}
              color={focused ? '#FFFFFF' : color}
            />
          ),
        }}
      />

      <Tabs.Screen
        name="record"
        options={{
          title: '',
          tabBarButton: (props) => (
            <TabButton
              {...props}
              isCenterButton
              optimisticIcon={optimisticIcon}
              setOptimisticIconWithExpiry={setOptimisticIconWithExpiry}
            />
          ),
          tabBarIcon: ({ color }) => {
            let iconName: CenterRecordIcon = optimisticIcon;
            const useOptimistic = isTransitioning || Date.now() < optimisticIconExpiresAt;
            if (!useOptimistic) {
              if (isPaused) iconName = 'play';
              else if (isListening) iconName = 'listening';
              else iconName = 'mic';
            }
            return (
              <View style={{ marginTop: 18, zIndex: 99999999, position: 'absolute' }}>
                {iconName === 'listening' ? (
                  <View style={styles.listeningRecordDot} />
                ) : (
                  <Ionicons
                    name={iconName}
                    size={28}
                    color="#FFFFFF"
                  />
                )}
              </View>
            );
          },
        }}
      />

      <Tabs.Screen
        name="context"
        options={{
          title: t('tabs.context'),
          tabBarIcon: ({ focused }) => (
            <SquarePlusIcon focused={focused} />
          ),
        }}
      />


      <Tabs.Screen
        name="settings"
        options={{
          title: t('tabs.settings'),
          tabBarIcon: ({ focused, color }) => (
            <Ionicons
              name={focused ? 'settings' : 'settings-outline'}
              size={24}
              color={focused ? '#FFFFFF' : color}
            />
          ),
        }}
      />

      <Tabs.Screen
        name="logout"
        options={{
          href: null,
        }}
      />
    </Tabs>
    {showWelcomeTooltip && (
      <WelcomeTooltip
        onClose={handleCloseWelcomeTooltip}
      />
    )}
    </View>
  </>
  );
}

const styles = StyleSheet.create({
  buttonWrapper: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonInner: {
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    minWidth: 60,
  },
  buttonInnerActive: {},
  buttonInnerPressed: {
    opacity: 0.6,
  },
  
  centerButtonWrapper: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  
  },
  centerButton: {
    width: 90,
    height: 90,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerButtonOuter: {
    width: 84,
    height: 84,
    borderRadius: 45,
    backgroundColor:  'rgba(23, 94, 92, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerButtonMiddle: {
    width: 74,
    height: 74,
    borderRadius: 37,
    backgroundColor: 'rgba(23, 94, 92, 0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerButtonInner: {
    width: 59,
    height: 59,
    borderRadius: 29,
    backgroundColor: '#175E5C', 
    alignItems: 'center',
    justifyContent: 'center',
  },
  listeningRecordDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#EF4444',
  },
  tooltip: {
    backgroundColor: '#FFFFFF',
    borderRadius: 2,
    padding: 16,
    paddingTop: 20,
    width: '72%',
    maxWidth: 300,
    alignSelf: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 16,
    textAlign: 'justify',
    overflow: 'visible',
  },
  
  tooltipCloseButton: {
    position: 'absolute',
    top: 12,
    right: 12,
    padding: 6,
    borderRadius: 12,
    backgroundColor: 'rgba(107,114,128,0.1)',
  },
  
  tooltipGreeting: {
    fontSize: 14,
    fontWeight: '800',
    color: '#000',
    marginBottom: 8,
    paddingRight: 32,
  },
  
  tooltipDescription: {
    fontSize: 14,
    color: '#000',
    lineHeight: 20,
    textAlign: 'justify',
  },
  
  tooltipArrow: {
    position: 'absolute',
    bottom: -10,
    left: '50%',
    marginLeft: 7,
    width: 0,
    height: 0,
    borderLeftWidth: 10,
    borderRightWidth: 10,
    borderTopWidth: 10,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: '#FFFFFF',
  },  
  tooltipBackdrop: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 999,
  },
  
  tooltipWrapper: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingBottom: 135,
    pointerEvents: 'box-none',
  },
});