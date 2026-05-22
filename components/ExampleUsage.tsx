// Example usage of the authentication system
import { showAppAlert } from '@/components/ui/AppAlert';
import { AppText } from '@/components/ui/AppText';
import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { meetingApi } from '../api';
import { useAuthContext } from '../contexts/AuthContext';

export default function ExampleUsage() {
  const { user, isAuthenticated, logout } = useAuthContext();

  const handleTestMeetingApi = async () => {
    if (!isAuthenticated) {
      showAppAlert('Error', 'Please login first');
      return;
    }

    try {
      const result = await meetingApi.explainMeeting({
        transcript: "This is a test transcript for the meeting explanation feature.",
        context: "general"
      });
      
      showAppAlert('Success', 'Meeting explanation generated successfully!');
      console.log('Meeting explanation result:', result);
    } catch (error) {
      showAppAlert('Error', error instanceof Error ? error.message : 'Failed to explain meeting');
    }
  };

  const handleTestFactCheck = async () => {
    if (!isAuthenticated) {
      showAppAlert('Error', 'Please login first');
      return;
    }

    try {
      const result = await meetingApi.factCheckMeeting({
        transcript: "The meeting discussed quarterly sales targets and budget allocations.",
        context: "business"
      });
      
      showAppAlert('Success', 'Fact-check completed successfully!');
      console.log('Fact-check result:', result);
    } catch (error) {
      showAppAlert('Error', error instanceof Error ? error.message : 'Failed to fact-check meeting');
    }
  };

  if (!isAuthenticated) {
    return (
      <View style={styles.container}>
        <AppText style={styles.text}>Please login to use the meeting features</AppText>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <AppText style={styles.welcomeText}>Welcome, {user?.name}!</AppText>
      <AppText style={styles.emailText}>Email: {user?.email}</AppText>
      
      <TouchableOpacity style={styles.button} onPress={handleTestMeetingApi}>
        <AppText style={styles.buttonText}>Test Meeting Explanation</AppText>
      </TouchableOpacity>
      
      <TouchableOpacity style={styles.button} onPress={handleTestFactCheck}>
        <AppText style={styles.buttonText}>Test Fact Check</AppText>
      </TouchableOpacity>
      
      <TouchableOpacity style={styles.logoutButton} onPress={logout}>
        <AppText style={styles.logoutButtonText}>Logout</AppText>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
    justifyContent: 'center',
    backgroundColor: '#f5f5f5',
  },
  text: {
    fontSize: 16,
    textAlign: 'center',
    color: '#666',
  },
  welcomeText: {
    fontSize: 24,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 10,
    color: '#333',
  },
  emailText: {
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 30,
    color: '#666',
  },
  button: {
    backgroundColor: '#007AFF',
    padding: 15,
    borderRadius: 8,
    marginBottom: 15,
    alignItems: 'center',
  },
  buttonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '600',
  },
  logoutButton: {
    backgroundColor: '#ef4444',
    padding: 15,
    borderRadius: 8,
    marginTop: 20,
    alignItems: 'center',
  },
  logoutButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '600',
  },
});
