import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';
import { authApi, LoginRequest, personalityTestApi, SignupRequest, User } from '../api';

export interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  requiresPersonalityProfile: boolean;
  isPersonalityProfileLoading: boolean;
  isInitialized: boolean;
  sessionExpired: boolean;
}

export interface AuthActions {
  login: (credentials: LoginRequest) => Promise<void>;
  signup: (userData: SignupRequest) => Promise<void>;
  logout: () => Promise<void>;
  clearError: () => void;
  refreshAuth: () => Promise<void>;
  checkPersonalityProfileRequirement: () => Promise<boolean>;
  syncPersonalityUser: () => Promise<boolean>;
}

export function useAuth(): AuthState & AuthActions {
  /** Bumped after successful login/signup so a slow in-flight `checkAuthStatus` cannot overwrite the new session. */
  const authEpochRef = useRef(0);
  const [user, setUser] = useState<User | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const FIRST_LAUNCH_KEY = '@modus_first_launch';
  const [requiresPersonalityProfile, setRequiresPersonalityProfile] = useState(false);
  const [isPersonalityProfileLoading, setIsPersonalityProfileLoading] = useState(false);
  const [isInitialized, setIsInitialized] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);

  const handleSessionExpired = useCallback(() => {
    setUser(null);
    setIsAuthenticated(false);
    setError(null);
    setSessionExpired(true);
  }, []);

  useEffect(() => {
    authApi.setOnSessionExpired(handleSessionExpired);
    return () => authApi.setOnSessionExpired(null);
  }, [handleSessionExpired]);

  // Reset sessionExpired when user becomes authenticated (fixes stuck-on-login after renewing token)
  useEffect(() => {
    if (isAuthenticated) {
      setSessionExpired(false);
    }
  }, [isAuthenticated]);

  // Check authentication status on mount
  useEffect(() => {
    checkAuthStatus();
  }, []);

  const checkAuthStatus = async () => {
    const epochAtStart = authEpochRef.current;
    try {
      setIsLoading(true);
      const isAuth = await authApi.isAuthenticated();
      const currentUser = await authApi.getCurrentUser();

      if (epochAtStart !== authEpochRef.current) {
        return;
      }

      setIsAuthenticated(isAuth);
      setUser(currentUser);

      if (isAuth && currentUser?.email) {
        console.log('🔄 User authenticated, syncing with Motiva backend...');
        try {
          await personalityTestApi.auth.syncUser(currentUser.email);
          console.log('✅ Motiva sync complete on app init');
        } catch (syncError) {
          console.error('⚠️ Failed to sync with Motiva on init:', syncError);
        }
      }
    } catch (err) {
      if (epochAtStart !== authEpochRef.current) {
        return;
      }
      console.error('Auth check failed:', err);
      setError(err instanceof Error ? err.message : 'Authentication check failed');
      setIsAuthenticated(false);
      setUser(null);
    } finally {
      setIsLoading(false);
      setIsInitialized(true);
    }
  };

  const login = useCallback(async (credentials: LoginRequest) => {
    try {
      setIsLoading(true);
      setError(null);

      const response = await authApi.login(credentials);
      authEpochRef.current += 1;
      setUser(response.user);
      setIsAuthenticated(true);
      setSessionExpired(false);

      // sync personality user with Motiva backend
      if (response.user?.email) {
        console.log('🔄 Syncing with Motiva backend after login...');
        try {
          await personalityTestApi.auth.syncUser(response.user.email);
          console.log('✅ Personality user synced on login');
        } catch (error) {
          console.error('❌ Failed to sync personality user on login:', error);
        }
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Login failed';
      setError(errorMessage);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const signup = useCallback(async (userData: SignupRequest) => {
    try {
      setIsLoading(true);
      setError(null);

      const response = await authApi.signup(userData);
      authEpochRef.current += 1;
      setUser(response.user);
      setIsAuthenticated(true);
      setSessionExpired(false);

      await AsyncStorage.setItem(FIRST_LAUNCH_KEY, 'true');
      
      // sync personality user with Motiva backend
      if (response.user?.email) {
        console.log('🔄 Syncing with Motiva backend after signup...');
        try {
          await personalityTestApi.auth.syncUser(response.user.email);
          console.log('✅ Personality user synced on signup');
        } catch (error) {
          console.error('❌ Failed to sync personality user on signup:', error);
        }
      }
      
      setRequiresPersonalityProfile(true);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Signup failed';
      setError(errorMessage);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      console.log('🚪 Logout starting...');
      setIsLoading(true);
      await authApi.logout();
      
      // clear motivaToken
      await AsyncStorage.removeItem('motivaToken');
      // Clear personality prompt flag so it shows again on next login
      await AsyncStorage.removeItem('@personality_prompt_shown');
      
      console.log('🚪 AsyncStorage cleared, setting state...');
      setUser(null);
      setIsAuthenticated(false);
      setError(null);
      console.log('🚪 Logout state updated: user=null, isAuthenticated=false');
    } catch (err) {
      console.error('Logout error:', err);
      setUser(null);
      setIsAuthenticated(false);
    } finally {
      setIsLoading(false);
      console.log('🚪 Logout complete, isLoading=false');
    }
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const refreshAuth = useCallback(async () => {
    await checkAuthStatus();
  }, []);

  // Sync user to use in personality profile API calls with Motiva backend
  const syncPersonalityUser = useCallback(async (): Promise<boolean> => {
    try {
      if (!user?.email) {
        console.warn('⚠️ No user email, cannot sync personality user');
        return false;
      }

      console.log('🔄 Syncing user with Motiva backend...');
      await personalityTestApi.auth.syncUser(user.email);
      console.log('✅ User synced successfully with Motiva');
      return true;
    } catch (error) {
      console.error('❌ Error syncing personality user:', error);
      return false;
    }
  }, [user?.email]);

  const checkPersonalityProfileRequirement = useCallback(async (): Promise<boolean> => {
    try {
      setIsPersonalityProfileLoading(true);
      console.log('[AUTH] 🔍 Checking personality profile requirement...');
      
      if (!user?.email) {
        console.log('[AUTH] ⚠️ No user email, personality profile required');
        setRequiresPersonalityProfile(true);
        return true;
      }

      // Check if user has completed all tests and has a profile
      const hasProfile = await personalityTestApi.hasPersonalityProfile();
      const hasAllTests = await personalityTestApi.hasCompletedAllTests();
      
      const needsProfile = !hasProfile || !hasAllTests;
      
      console.log('[AUTH] ✅ Personality profile check:', {
        hasProfile,
        hasAllTests,
        needsProfile
      });
      
      setRequiresPersonalityProfile(needsProfile);
      return needsProfile;
    } catch (error) {
      console.error('[AUTH] ❌ Error checking personality profile requirement:', error);
      setRequiresPersonalityProfile(true);
      return true;
    } finally {
      setIsPersonalityProfileLoading(false);
    }
  }, [user?.email]);

  return {
    user,
    isAuthenticated,
    isLoading,
    error,
    requiresPersonalityProfile,
    isPersonalityProfileLoading,
    isInitialized,
    sessionExpired,
    checkPersonalityProfileRequirement,
    syncPersonalityUser,
    login,
    signup,
    logout,
    clearError,
    refreshAuth,
  };
}
