import AsyncStorage from '@react-native-async-storage/async-storage';
import { authApi } from './authApi';

const API_BASE_URL = 'https://motiva-backend-bb6b.onrender.com/api';

// ============= Auth Sync Types =============

export interface SyncUserRequest {
    email: string;
  }
  
  export interface SyncUserResponse {
    message: string;
    user: {
      id: string;
      email: string;
    };
    token: string;
  }
  

// ============= TIPI Types =============

export interface TIPIQuestion {
    _id: string;
    key: string;
    content: string;
    timestamp: string;
    __v: number;
  }
  
  export interface TIPIQuestionsResponse {
    data: TIPIQuestion[];
  }
  
  export interface TIPISubmitRequest {
    item1: number;
    item2: number;
    item3: number;
    item4: number;
    item5: number;
    item6: number;
    item7: number;
    item8: number;
    item9: number;
    item10: number;
  }
  
  export interface TraitScore {
    score: number;
    label: string;
  }
  
  export interface TIPIResponse {
    _id: string;
    user: string;
    item1: number;
    item2: number;
    item3: number;
    item4: number;
    item5: number;
    item6: number;
    item7: number;
    item8: number;
    item9: number;
    item10: number;
    createdAt: string;
    updatedAt: string;
    __v: number;
  }
  
  export interface TIPIScore {
    extraversion: TraitScore;
    agreeableness: TraitScore;
    conscientiousness: TraitScore;
    emotionalStability: TraitScore;
    opennessToExperience: TraitScore;
    _id: string;
    user: string;
    rawResponse: string;
    createdAt: string;
    updatedAt: string;
    __v: number;
  }
  
  export interface TIPIResult {
    message: string;
    data: {
      tipiResponse: TIPIResponse;
      tipiScore: TIPIScore;
    };
    error?: string;
  }

  // ============= SSVS Types =============

export interface SSVSQuestion {
    _id: string;
    key: string;
    content: string;
    timestamp: string;
    __v: number;
  }
  
  export interface SSVSQuestionsResponse {
    data: SSVSQuestion[];
  }
  
  export interface SSVSSubmitRequest {
    item1: number;  // power
    item2: number;  // achievement
    item3: number;  // hedonism
    item4: number;  // stimulation
    item5: number;  // selfDirection
    item6: number;  // universalism
    item7: number;  // benevolence
    item8: number;  // tradition
    item9: number;  // conformity
    item10: number; // security
  }
  
  export interface ValueScore {
    score: number;
    label: string;
  }
  
  export interface SSVSResponse {
    _id: string;
    user: string;
    power: number;
    achievement: number;
    hedonism: number;
    stimulation: number;
    selfDirection: number;
    universalism: number;
    benevolence: number;
    tradition: number;
    conformity: number;
    security: number;
    createdAt: string;
    __v: number;
  }
  
  export interface SSVSScore {
    opennessToChange: ValueScore;
    selfEnhancement: ValueScore;
    conservation: ValueScore;
    selfTranscendence: ValueScore;
    _id: string;
    user: string;
    rawResponse: string;
    createdAt: string;
    updatedAt: string;
    __v: number;
  }
  
  export interface SSVSResult {
    message: string;
    data: {
      valueResponse: SSVSResponse;
      valueScore: SSVSScore;
    };
    error?: string;
  }
  
  export interface SSVSDeleteResponse {
    message: string;
  }

  // ============= BRS Types =============

export interface BRSQuestion {
    _id: string;
    key: string;
    content: string;
    timestamp: string;
    __v: number;
  }
  
  export interface BRSQuestionsResponse {
    data: BRSQuestion[];
  }
  
  export interface BRSSubmitRequest {
    item1: number;  // brs1
    item2: number;  // brs2
    item3: number;  // brs3
    item4: number;  // brs4
    item5: number;  // brs5
    item6: number;  // brs6
  }
  
  export interface ResilienceScore {
    score: number;
    label: string;
  }
  
  export interface BRSResponse {
    _id: string;
    user: string;
    brs1: number;
    brs2: number;
    brs3: number;
    brs4: number;
    brs5: number;
    brs6: number;
    createdAt: string;
    __v: number;
  }
  
  export interface BRSScore {
    resilience: ResilienceScore;
    _id: string;
    user: string;
    rawResponse: string;
    createdAt: string;
    updatedAt: string;
    __v: number;
  }
  
  export interface BRSResult {
    message: string;
    data: {
      resilienceResponse: BRSResponse;
      resilienceScore: BRSScore;
    };
    error?: string;
  }
  
  export interface BRSDeleteResponse {
    message: string;
  }

  // ============= Personality Profile Types =============

export interface PromptGuide {
    mood: string;
    prompt: string;
    _id: string;
    createdAt: string;
  }
  
  export interface ResponseGuide {
    mood: string;
    showsUpAs: string;
    bestResponse: string;
    avoid: string;
    conciseness: string;
  }
  
  export interface PersonalityLabels {
    tipi: {
      opennessToExperience: string;
      conscientiousness: string;
      extraversion: string;
      agreeableness: string;
      emotionalStability: string;
    };
    brs: {
      resilience: string;
    };
    ssvs: {
      selfEnhancement: string;
      selfTranscendence: string;
      conservation: string;
      opennessToChange: string;
    };
  }
  
  export interface PersonalityProfile {
    _id: string;
    user: string;
    name: string;
    description: string;
    labels: PersonalityLabels;
    responseGuide: ResponseGuide[];
    promptGuide?: PromptGuide[];
    createdAt: string;
    __v: number;
  }
  
  export interface PersonalityProfileResponse {
    data: PersonalityProfile;
  }
  
  export interface PromptGuideListResponse {
    data: PromptGuide[];
  }
  
  export interface PromptForMoodRequest {
    mood: string;
  }
  
  export interface PromptForMoodResponse {
    data: string;
  }
  
  export interface PersonalityProfileDeleteResponse {
    message: string;
  }

// Helper function to get auth token
async function getAuthToken(): Promise<string | null> {

  const motivaToken = await AsyncStorage.getItem('motivaToken');

  if (!motivaToken) {
    console.warn('⚠️ No motivaToken found. User may need to sync.');
    return null;
  }
  
  // check if the token is expired
  try {
    const payload = JSON.parse(atob(motivaToken.split('.')[1]));
    const now = Math.floor(Date.now() / 1000);
    
    if (payload.exp && payload.exp < now) {
      console.warn('⚠️ motivaToken is expired. Clearing it.');
      await AsyncStorage.removeItem('motivaToken');
      return null;
    }
  } catch (e) {
    console.error('Error checking token expiration:', e);
  }

  return motivaToken;
}

// Helper function to make authenticated requests
async function authenticatedFetch(
  endpoint: string,
  options: RequestInit = {},
  timeoutMs = 240_000
): Promise<Response> {
  const token = await getAuthToken();

  if (!token) throw new Error('No authentication token found');

  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers: {
        ...options.headers,       
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.message || `Request failed with status ${response.status}`);
    }

    return response;
  } finally {
    clearTimeout(id);
  }
}


// ============= Auth Sync API =============

export const authSyncApi = {
  // Sync user with Motiva backend and get personality test token
  async syncUser(email: string): Promise<SyncUserResponse> {
    const response = await fetch(`${API_BASE_URL}/auth/sync-user`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ email }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.message || `Sync failed with status ${response.status}`);
    }

    const data: SyncUserResponse = await response.json();
    
    // Store the Motiva token for personality test API calls
    await AsyncStorage.setItem('motivaToken', data.token);
    console.log('✅ motivaToken stored successfully');
    
    return data;
  },
};

// ============= TIPI API =============

export const tipiApi = {
    async getQuestions(): Promise<TIPIQuestion[]> {
      const response = await authenticatedFetch('/tipi/questions');
      const data: TIPIQuestionsResponse = await response.json();
      return data.data;
    },
  
    async submitResponses(responses: TIPISubmitRequest): Promise<TIPIResult> {
      const response = await authenticatedFetch('/tipi/', {
        method: 'POST',
        body: JSON.stringify(responses),
      });
      const data: TIPIResult = await response.json();
      return data;
    },
  
    async getResults(): Promise<TIPIResult | null> {
      try {
        const response = await authenticatedFetch('/tipi/');
        
        // Check if response is ok
        if (!response.ok) {
          if (response.status === 404) {
            return null;
          }
          throw new Error(`Request failed with status ${response.status}`);
        }
        
        // Check if response has content
        const text = await response.text();
        if (!text || text.trim().length === 0) {
          return null;
        }
        
        // Try to parse JSON
        try {
          const data: TIPIResult = JSON.parse(text);
          return data;
        } catch (parseError) {
          console.warn('Failed to parse TIPI result JSON:', parseError);
          return null;
        }
      } catch (error) {
        if (error instanceof Error && error.message.includes('404')) {
          return null;
        }
        // Return null for any other errors instead of throwing
        console.warn('Error fetching TIPI results:', error);
        return null;
      }
    },
  
    async deleteTest(testId: string): Promise<void> {
      await authenticatedFetch(`/tipi/${testId}`, {
        method: 'DELETE',
      });
    },
  };

  // ============= SSVS API =============

export const ssvsApi = {
    async getQuestions(): Promise<SSVSQuestion[]> {
      const response = await authenticatedFetch('/ssvs/questions');
      const data: SSVSQuestionsResponse = await response.json();
      return data.data;
    },
  
    async submitResponses(responses: SSVSSubmitRequest): Promise<SSVSResult> {
      const response = await authenticatedFetch('/ssvs/', {
        method: 'POST',
        body: JSON.stringify(responses),
      });
      const data: SSVSResult = await response.json();
      return data;
    },
  
    async getResults(): Promise<SSVSResult | null> {
      try {
        const response = await authenticatedFetch('/ssvs/');
        
        // Check if response is ok
        if (!response.ok) {
          if (response.status === 404) {
            return null;
          }
          throw new Error(`Request failed with status ${response.status}`);
        }
        
        // Check if response has content
        const text = await response.text();
        if (!text || text.trim().length === 0) {
          return null;
        }
        
        // Try to parse JSON
        try {
          const data: SSVSResult = JSON.parse(text);
          return data;
        } catch (parseError) {
          console.warn('Failed to parse SSVS result JSON:', parseError);
          return null;
        }
      } catch (error) {
        if (error instanceof Error && error.message.includes('404')) {
          return null;
        }
        // Return null for any other errors instead of throwing
        console.warn('Error fetching SSVS results:', error);
        return null;
      }
    },
  
    async deleteTest(testId: string): Promise<SSVSDeleteResponse> {
      const response = await authenticatedFetch(`/ssvs/${testId}`, {
        method: 'DELETE',
      });
      const data: SSVSDeleteResponse = await response.json();
      return data;
    },
  };

// ============= BRS API =============

export const brsApi = {
    async getQuestions(): Promise<BRSQuestion[]> {
      const response = await authenticatedFetch('/brs/questions');
      const data: BRSQuestionsResponse = await response.json();
      return data.data;
    },
  
    async submitResponses(responses: BRSSubmitRequest): Promise<BRSResult> {
      const response = await authenticatedFetch('/brs/', {
        method: 'POST',
        body: JSON.stringify(responses),
      });
      const data: BRSResult = await response.json();
      return data;
    },
  
    async getResults(): Promise<BRSResult | null> {
      try {
        const response = await authenticatedFetch('/brs/');
        
        // Check if response is ok
        if (!response.ok) {
          if (response.status === 404) {
            return null;
          }
          throw new Error(`Request failed with status ${response.status}`);
        }
        
        // Check if response has content
        const text = await response.text();
        if (!text || text.trim().length === 0) {
          return null;
        }
        
        // Try to parse JSON
        try {
          const data: BRSResult = JSON.parse(text);
          return data;
        } catch (parseError) {
          console.warn('Failed to parse BRS result JSON:', parseError);
          return null;
        }
      } catch (error) {
        if (error instanceof Error && error.message.includes('404')) {
          return null;
        }
        // Return null for any other errors instead of throwing
        console.warn('Error fetching BRS results:', error);
        return null;
      }
    },
  
    async deleteTest(testId: string): Promise<BRSDeleteResponse> {
      const response = await authenticatedFetch(`/brs/${testId}`, {
        method: 'DELETE',
      });
      const data: BRSDeleteResponse = await response.json();
      return data;
    },
  };

  // ============= Personality Profile API =============

export const personalityProfileApi = {
    // Get user's personality profile
    async getProfile(): Promise<PersonalityProfile | null> {
      try {
        const response = await authenticatedFetch('/personalityProfile/');
        
        // Check if response is ok
        if (!response.ok) {
          if (response.status === 404) {
            return null;
          }
          // For other errors, we still throw so they can be handled upstream
          throw new Error(`Request failed with status ${response.status}`);
        }
        
        // Check if response has content
        const text = await response.text();
        if (!text || text.trim().length === 0) {
          return null;
        }
        
        // Try to parse JSON
        try {
          const data: PersonalityProfileResponse = JSON.parse(text);
          return data.data || null;
        } catch (parseError) {
          // JSON parse error - log and return null (invalid response)
          console.warn('Failed to parse personality profile JSON:', parseError);
          return null;
        }
      } catch (error) {
        // Only catch JSON parse errors, let network/auth errors propagate
        if (error instanceof SyntaxError) {
          console.warn('JSON parse error fetching personality profile:', error);
          return null;
        }
        if (error instanceof Error && error.message.includes('404')) {
          return null;
        }
        if (error instanceof Error && error.message.includes('No authentication token found')) {
          // Treat unauthenticated state as "no profile yet" to avoid noisy runtime errors.
          return null;
        }
        // Re-throw other errors (network, auth, etc) so they can be handled properly
        throw error;
      }
    },
  
    // Create or regenerate personality profile
    async createOrRegenerateProfile(): Promise<PersonalityProfile> {
      const response = await authenticatedFetch('/personalityProfile/', {
        method: 'POST',
      });
      const data: PersonalityProfileResponse = await response.json();
      return data.data;
    },

    //Create or regenerate personality profile to get only response guide
    async createOrRegenerateProfileForResponseGuide(): Promise<PersonalityProfile> {
      const response = await authenticatedFetch('/personalityProfile/responseGuide', {
        method: 'POST',
      });
      const data: PersonalityProfileResponse = await response.json();
      return data.data;
    },
  
    // Delete personality profile
    async deleteProfile(): Promise<PersonalityProfileDeleteResponse> {
      const response = await authenticatedFetch('/personalityProfile/', {
        method: 'DELETE',
      });
      const data: PersonalityProfileDeleteResponse = await response.json();
      return data;
    },
  
    // Get all system prompts for personality profile
    async getPrompts(): Promise<PromptGuide[]> {
      const response = await authenticatedFetch('/personalityProfile/prompt');
      const data: PromptGuideListResponse = await response.json();
      return data.data;
    },
  
    // Get system prompt for a specific mood
    async getPromptForMood(mood: string): Promise<string> {
      const response = await authenticatedFetch('/personalityProfile/prompt/mood', {
        method: 'POST',
        body: JSON.stringify({ mood }),
      });
      const data: PromptForMoodResponse = await response.json();
      return data.data;
    },
  };

  // ============= Combined API Export =============

export const personalityTestApi = {
    tipi: tipiApi,
    ssvs: ssvsApi,
    brs: brsApi,
    profile: personalityProfileApi,
    auth: authSyncApi,
  
    // Convenience method to check if user has completed all tests
    async hasCompletedAllTests(): Promise<boolean> {
      try {
        const [tipiResult, ssvsResult, brsResult] = await Promise.all([
          tipiApi.getResults(),
          ssvsApi.getResults(),
          brsApi.getResults(),
        ]);
  
        return !!(tipiResult && ssvsResult && brsResult);
      } catch (error) {
        console.error('Error checking test completion:', error);
        return false;
      }
    },
  
    // Convenience method to check if user has personality profile
    async hasPersonalityProfile(): Promise<boolean> {
      try {
        const profile = await personalityProfileApi.getProfile();
        return !!profile;
      } catch (error) {
        console.error('Error checking personality profile:', error);
        return false;
      }
    },
  };
  // ============= Sync Modus API =============

  const MODUS_BASE_URL = `${authApi.getBaseUrl()}/api`;

  export interface SyncProfileResponse {
    success: boolean;
    message: string;
    data: {
      profileId: string;
      name: string;
      motivaProfileId: string;
      syncedAt: string;
    };
  }
  
  export const syncModusApi = {
    async syncUserProfile(profile: PersonalityProfile): Promise<SyncProfileResponse> {
      const response = await authApi.authenticatedFetch(`${MODUS_BASE_URL}/personality/sync`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ profile })
      });
  
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || `Sync failed with status ${response.status}`);
      }
  
      const data: SyncProfileResponse = await response.json();
      return data;
    }
  };