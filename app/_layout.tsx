import AppUpdateGate from '@/components/AppUpdateGate';
import AuthWrapper from '@/components/AuthWrapper';
import { AppAlertProvider } from '@/components/ui/AppAlert';
import { AuthProvider } from '@/contexts/AuthContext';
import { MaxWordCountProvider } from '@/contexts/MaxWordCountContext';
import { MeetingProvider } from '@/contexts/MeetingContext';
import { PersonalityProvider } from '@/contexts/PersonalityContext';
import { SelectedContextProvider } from '@/contexts/SelectedContextContext';
import { SettingsProvider } from '@/contexts/SettingsContext';
import { useColorScheme } from '@/hooks/useColorScheme';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const [loaded] = useFonts({
    'Outfit-Regular': require('../assets/fonts/Outfit-Regular.ttf'),
    'Outfit-Medium': require('../assets/fonts/Outfit-Medium.ttf'),
    'Outfit-Bold': require('../assets/fonts/Outfit-Bold.ttf'),
    'Outfit-SemiBold': require('../assets/fonts/Outfit-SemiBold.ttf'),
  });

  if (!loaded) return null;

  return (
    <GestureHandlerRootView style={[StyleSheet.absoluteFill, { backgroundColor: '#0A0A0A' }]}>
    <BottomSheetModalProvider>
    <AppAlertProvider>
      <AuthProvider>
        <PersonalityProvider>
          <SettingsProvider>
            <MaxWordCountProvider>
              <SelectedContextProvider>
                <MeetingProvider>
                  <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
                    <AppUpdateGate>
                      <AuthWrapper>
                        <Stack
                          screenOptions={{
                            headerShown: false,
                            contentStyle: { backgroundColor: '#0A0A0A' },
                          }}
                        >
                    
                          <Stack.Screen 
                            name="(tabs)" 
                            options={{ headerShown: false }}
                          />
                          <Stack.Screen name="+not-found" />
                        </Stack>
                      </AuthWrapper>
                    </AppUpdateGate>
                    <StatusBar style="auto" />
                  </ThemeProvider>
                </MeetingProvider>
              </SelectedContextProvider>
            </MaxWordCountProvider>
          </SettingsProvider>
        </PersonalityProvider>
      </AuthProvider>
    </AppAlertProvider>
    </BottomSheetModalProvider>
    </GestureHandlerRootView>
  );
}
