import { authApi } from './authApi';

export interface Context {
  _id: string;
  title: string;
  content: string;
  description?: string;
  isActive: boolean;
  createdBy: string;
  usageCount: number;
  lastUsedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateContextRequest {
  title: string;
  content: string;
  description?: string;
}

export interface UpdateContextRequest {
  title?: string;
  content?: string;
  description?: string;
}

export interface ContextResponse {
  message: string;
  context: Context;
}

export interface ContextsResponse {
  message: string;
  contexts: Context[];
}

export interface ApiError {
  message: string;
  status?: number;
  details?: Record<string, string>;
}

class ContextApi {
  private baseUrl: string;

  constructor(baseUrl?: string) {
    this.baseUrl = baseUrl ?? authApi.getBaseUrl();
  }

  // Create a new context
  async createContext(contextData: CreateContextRequest): Promise<ContextResponse> {
    try {
      const response = await authApi.authenticatedFetch(`${this.baseUrl}/api/context`, {
        method: 'POST',
        body: JSON.stringify(contextData),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Failed to create context');
      }

      return data;
    } catch (error) {
      console.error('Create context error:', error);
      if (error instanceof Error) {
        throw error;
      }
      throw new Error('Failed to create context. Please try again.');
    }
  }

  // Get all contexts for the authenticated user
  async getContexts(search?: string): Promise<ContextsResponse> {
    try {
      const searchParam = search ? `?search=${encodeURIComponent(search)}` : '';
      const response = await authApi.authenticatedFetch(`${this.baseUrl}/api/context${searchParam}`, {
        method: 'GET',
      });

      const bodyText = await response.text();
      let data: ContextsResponse;
      try {
        data = JSON.parse(bodyText);
      } catch {
        throw new Error('Failed to fetch contexts. Please try again.');
      }

      if (!response.ok) {
        throw new Error(data.message || 'Failed to fetch contexts');
      }

      return data;
    } catch (error) {
      console.error('Get contexts error:', error);
      if (error instanceof Error) {
        throw error;
      }
      throw new Error('Failed to fetch contexts. Please try again.');
    }
  }

  // Get a specific context by ID
  async getContext(contextId: string): Promise<ContextResponse> {
    try {
      const response = await authApi.authenticatedFetch(`${this.baseUrl}/api/context/${contextId}`, {
        method: 'GET',
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Failed to fetch context');
      }

      return data;
    } catch (error) {
      console.error('Get context error:', error);
      if (error instanceof Error) {
        throw error;
      }
      throw new Error('Failed to fetch context. Please try again.');
    }
  }

  // Update a context
  async updateContext(contextId: string, contextData: UpdateContextRequest): Promise<ContextResponse> {
    try {
      const response = await authApi.authenticatedFetch(`${this.baseUrl}/api/context/${contextId}`, {
        method: 'PUT',
        body: JSON.stringify(contextData),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Failed to update context');
      }

      return data;
    } catch (error) {
      console.error('Update context error:', error);
      if (error instanceof Error) {
        throw error;
      }
      throw new Error('Failed to update context. Please try again.');
    }
  }

  // Delete a context (soft delete)
  async deleteContext(contextId: string): Promise<{ message: string }> {
    try {
      const response = await authApi.authenticatedFetch(`${this.baseUrl}/api/context/${contextId}`, {
        method: 'DELETE',
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Failed to delete context');
      }

      return data;
    } catch (error) {
      console.error('Delete context error:', error);
      if (error instanceof Error) {
        throw error;
      }
      throw new Error('Failed to delete context. Please try again.');
    }
  }

  // Increment usage count for a context
  async incrementUsage(contextId: string): Promise<ContextResponse> {
    try {
      // This would need to be implemented on the backend as a separate endpoint
      // For now, we'll get the context and then update it
      const contextResponse = await this.getContext(contextId);
      const updatedContext = await this.updateContext(contextId, {
        ...contextResponse.context,
        usageCount: (contextResponse.context.usageCount || 0) + 1,
      });
      
      return updatedContext;
    } catch (error) {
      console.error('Increment usage error:', error);
      throw error;
    }
  }
}

// Create and export a singleton instance
export const contextApi = new ContextApi();

// Export the class for testing or custom instances
export default ContextApi;
