import { useCallback, useEffect, useState } from 'react';
import { Context, contextApi } from '../api/contextApi';

export interface ContextItem {
  id: string;
  name: string;
  description: string;
  files: string[];
  textContent: string;
  createdAt: Date;
}

// Helper function to convert backend Context to ContextItem
export const convertContextToItem = (context: Context): ContextItem => ({
  id: context._id,
  name: context.title,
  description: context.description || '',
  files: [], // Files are not supported in the backend API yet
  textContent: context.content,
  createdAt: new Date(context.createdAt),
});

// Helper function to convert ContextItem to backend format
export const convertItemToContext = (item: ContextItem) => ({
  title: item.name,
  content: item.textContent,
  description: item.description,
});

export const useContextStorage = () => {
  const [contexts, setContexts] = useState<ContextItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadContexts = useCallback(async (search?: string) => {
    try {
      setLoading(true);
      setError(null);
      const response = await contextApi.getContexts(search);
      const contextItems = response.contexts.map(convertContextToItem);
      setContexts(contextItems);
    } catch (err) {
      console.error('Error loading contexts:', err);
      setError(err instanceof Error ? err.message : 'Failed to load contexts');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadContexts();
  }, [loadContexts]);

  const addContext = async (context: ContextItem) => {
    try {
      setError(null);
      const contextData = convertItemToContext(context);
      const response = await contextApi.createContext(contextData);
      const newContextItem = convertContextToItem(response.context);
      
      // Add to local state
      setContexts(prev => [newContextItem, ...prev]);
      
      return newContextItem;
    } catch (error) {
      console.error('Error adding context:', error);
      setError(error instanceof Error ? error.message : 'Failed to create context');
      throw error;
    }
  };

  const updateContext = async (updatedContext: ContextItem) => {
    try {
      setError(null);
      const contextData = convertItemToContext(updatedContext);
      const response = await contextApi.updateContext(updatedContext.id, contextData);
      const updatedContextItem = convertContextToItem(response.context);
      
      // Update local state
      setContexts(prev => prev.map(context => 
        context.id === updatedContext.id ? updatedContextItem : context
      ));
      
      return updatedContextItem;
    } catch (error) {
      console.error('Error updating context:', error);
      setError(error instanceof Error ? error.message : 'Failed to update context');
      throw error;
    }
  };

  const deleteContext = async (contextId: string) => {
    try {
      setError(null);
      await contextApi.deleteContext(contextId);
      
      // Remove from local state
      setContexts(prev => prev.filter(context => context.id !== contextId));
    } catch (error) {
      console.error('Error deleting context:', error);
      setError(error instanceof Error ? error.message : 'Failed to delete context');
      throw error;
    }
  };

  const refreshContexts = useCallback(() => {
    loadContexts();
  }, [loadContexts]);

  return {
    contexts,
    loading,
    error,
    addContext,
    updateContext,
    deleteContext,
    refreshContexts,
    loadContexts,
  };
}; 