import AsyncStorage from '@react-native-async-storage/async-storage';

const API_BASE_URL = 'https://modus-backend.onrender.com';
console.log('🔧 API_BASE_URL:', API_BASE_URL);

export interface User {
  id: string;
  email: string;
  name: string;
  userAgreementAccepted?: boolean;
  userAgreementAcceptedAt?: string | null;
  marketingEmailsAccepted?: boolean;
  marketingEmailsAcceptedAt?: string | null;
  optionalConsentAccepted?: boolean;
  optionalConsentAcceptedAt?: string | null;
  /** Set when user redeemed lifetime promo (e.g. modus10) via POST /api/subscription/redeem-promo */
  lifetimeAccess?: boolean;
  // Add other user properties as needed
}

export interface AuthResponse {
  token: string;
  user: User;
  expiresIn?: string;
}

export interface LoginRequest {
  email: string;
  password: string;                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           
}

export interface SignupRequest {
  email: string;
  password: string;
  name: string;
  agreeToUserAgreement?: boolean;
  agreeToMarketingEmails?: boolean;
  agreeToOptionalConsent?: boolean;
}

export interface ApiError {
  message: string;
  status?: number;
}

export class AuthApi {
  private baseUrl: string;
  private onSessionExpired: (() => void) | null = null;

  constructor(baseUrl: string = API_BASE_URL) {
    this.baseUrl = baseUrl;
  }

  getBaseUrl(): string {
    return this.baseUrl;
  }

  setOnSessionExpired(cb: (() => void) | null) {
    this.onSessionExpired = cb;
  }

  // Helper function to get auth headers
  private async getAuthHeaders(): Promise<Record<string, string>> {
    const token = await this.getToken();
    return {
      'Content-Type': 'application/json',
      ...(token && { 'Authorization': `Bearer ${token}` })
    };
  }

  // Check if user is authenticated
  async isAuthenticated(): Promise<boolean> {
    try {
      const token = await this.getToken();
      const userData = await this.getCurrentUser();
      console.log('Auth check - token:', !!token, 'userData:', !!userData);
      return !!(token && userData);
    } catch (error) {
      console.error('Auth check failed:', error);
      return false;
    }
  }

  // Get current user data
  async getCurrentUser(): Promise<User | null> {
    try {
      const userData = await AsyncStorage.getItem('userData');
      return userData ? JSON.parse(userData) : null;
    } catch (error) {
      console.error('Failed to get current user:', error);
      return null;
    }
  }

  // Get auth token
  async getToken(): Promise<string | null> {
    try {
      return await AsyncStorage.getItem('authToken');
    } catch (error) {
      console.error('Failed to get token:', error);
      return null;
    }
  }

  // Store authentication data
  private async storeAuthData(token: string, user: User, expiresIn?: string): Promise<void> {
    try {
      await AsyncStorage.multiSet([
        ['authToken', token],
        ['userData', JSON.stringify(user)],
        ...(expiresIn ? [['tokenExpires', expiresIn]] : [])
      ]);
    } catch (error) {
      console.error('Failed to store auth data:', error);
      throw new Error('Failed to save authentication data');
    }
  }

  // Clear authentication data
  async logout(): Promise<void> {
    try {
      console.log('Clearing AsyncStorage auth data');
      await AsyncStorage.multiRemove(['authToken', 'userData', 'tokenExpires']);
    } catch (error) {
      console.error('Failed to clear auth data:', error);
    }
  }

  // Force clear all auth data (for testing)
  async clearAll(): Promise<void> {
    try {
      console.log('Force clearing all AsyncStorage');
      await AsyncStorage.clear();
    } catch (error) {
      console.error('Failed to clear all data:', error);
    }
  }

  // Login user
  async login(credentials: LoginRequest): Promise<AuthResponse> {
    try {
      const loginUrl = `${this.baseUrl}/api/auth/login`;
      console.log('🔧 LOGIN URL:', loginUrl);
      console.log('🔧 LOGIN METHOD: POST');
      console.log('🔧 LOGIN CREDENTIALS:', credentials);
      
      const response = await fetch(loginUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ...credentials, persistentSession: true }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Login failed');
      }

      // Store token and user data
      await this.storeAuthData(data.token, data.user, data.expiresIn);

      return data;
    } catch (error) {
      console.error('Login error:', error);
      if (error instanceof Error) {
        throw error;
      }
      throw new Error('Login failed. Please try again.');
    }
  }

  // Signup user
  async signup(userData: SignupRequest): Promise<AuthResponse> {
    try {
      console.log('Signup request data:', userData);
      console.log('Signup URL:', `${this.baseUrl}/api/auth/signup`);
      
      const response = await fetch(`${this.baseUrl}/api/auth/signup`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ...userData, persistentSession: true }),
      });

      console.log('Signup response status:', response.status);
      const data = await response.json();
      console.log('Signup response data:', data);

      if (!response.ok) {
        throw new Error(data.message || 'Signup failed');
      }

      // Store token and user data
      await this.storeAuthData(data.token, data.user, data.expiresIn);

      return data;
    } catch (error) {
      console.error('Signup error:', error);
      if (error instanceof Error) {
        throw error;
      }
      throw new Error('Signup failed. Please try again.');
    }
  }

  // Validate token with server
  async validateToken(): Promise<boolean> {
    try {
      const token = await this.getToken();
      if (!token) return false;

      const response = await fetch(`${this.baseUrl}/api/auth/validate`, {
        method: 'GET',
        headers: await this.getAuthHeaders()
      });

      if (!response.ok) {
        await this.logout();
        return false;
      }

      return true;
    } catch (error) {
      console.error('Token validation failed:', error);
      await this.logout();
      return false;
    }
  }

  /** After redeem-promo or similar: save updated user (optional new JWT). */
  async persistAuthSession(user: User, tokenOverride?: string, expiresIn?: string): Promise<void> {
    const token =
      typeof tokenOverride === 'string' && tokenOverride.length > 0
        ? tokenOverride
        : await this.getToken();
    if (!token) {
      throw new Error('Not authenticated');
    }
    await this.storeAuthData(token, user, expiresIn);
  }

  // Delete user account
  async deleteAccount(): Promise<void> {
    try {
      console.log('🗑️ Deleting user account...');
      
      const response = await this.authenticatedFetch(`${this.baseUrl}/api/auth/account`, {
        method: 'DELETE'
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to delete account');
      }

      // Clear all local data after successful deletion
      await this.clearAll();
      console.log('✅ Account deleted successfully');
    } catch (error) {
      console.error('Delete account error:', error);
      if (error instanceof Error) {
        throw error;
      }
      throw new Error('Failed to delete account. Please try again.');
    }
  }

  // Higher-order function to add auth to API calls
  async authenticatedFetch(url: string, options: RequestInit = {}): Promise<Response> {
    
    const token = await this.getToken();
    
    if (!token) {
      console.error('❌ No authentication token found');
      throw new Error('No authentication token found');
    }

    const headers = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
      ...options.headers
    };


    const response = await fetch(url, {
      ...options,
      headers
    });


    // If unauthorized (token expired): clear storage and notify to redirect to login
    if (response.status === 401) {
      await this.logout();
      this.onSessionExpired?.();
      throw new Error('Session expired. Please log in again.');
    }

    return response;
  }
}

// Create and export a singleton instance
export const authApi = new AuthApi();

// Export the class for testing or custom instances
export default AuthApi;
