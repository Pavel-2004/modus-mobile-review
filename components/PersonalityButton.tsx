import { usePersonalityContext } from '@/contexts/PersonalityContext';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, TouchableOpacity, View } from 'react-native';

interface PersonalityButtonProps {
  onOpenTest: () => void;
  onViewProfile: () => void; // ← Nuevo prop
}

export function PersonalityButton({ onOpenTest, onViewProfile }: PersonalityButtonProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const rotateAnim = useRef(new Animated.Value(0)).current;
  const expandAnim = useRef(new Animated.Value(0)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  const {
    hasProfile,
    loadProfile,
    checkTestCompletion,
    clearTipiDraft,
    clearSSVSDraft,
    clearBRSDraft,
    clearProfile,
  } = usePersonalityContext();

  useEffect(() => {
    loadPersonalityData();
  }, []);

  const loadPersonalityData = async () => {
    try {
      await loadProfile();
      console.log('🔍 Profile loaded in PersonalityButton:', hasProfile);
      await checkTestCompletion();
    } catch (error) {
      console.error('Error loading personality data:', error);
    }
  };

  const toggleExpand = () => {
    setIsExpanded(!isExpanded);
  };

  useEffect(() => {
    Animated.parallel([
      Animated.timing(rotateAnim, {
        toValue: isExpanded ? 1 : 0,
        duration: 300,
        useNativeDriver: true,
      }),
      Animated.spring(expandAnim, {
        toValue: isExpanded ? 1 : 0,
        useNativeDriver: false,
        tension: 50,
        friction: 8,
      }),
      Animated.timing(fadeAnim, {
        toValue: isExpanded ? 1 : 0,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start();
  }, [isExpanded]);

  const rotation = rotateAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '45deg'],
  });

  const containerWidth = expandAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [44, 88],
  });

  const handleViewProfile = () => {
    setIsExpanded(false);
    onViewProfile(); // ← Llamar al prop en lugar de navegar
  };

  const handleTakeTest = async () => {
    setIsExpanded(false);

    onOpenTest();
  };

  return (
    <View style={styles.container}>
      <Animated.View 
        style={[
          styles.buttonContainer,
          { 
            width: containerWidth,
            backgroundColor: expandAnim.interpolate({
              inputRange: [0, 1],
              outputRange: ['rgba(131, 255, 249, 0)', 'rgba(131, 255, 249, 0.15)']
            }),
            borderWidth: expandAnim.interpolate({
              inputRange: [0, 1],
              outputRange: [0, 1]
            }),
          }
        ]}
      >
        <Animated.View 
          style={[
            styles.actionsContainer,
            { opacity: fadeAnim }
          ]}
          pointerEvents={isExpanded ? 'auto' : 'none'}
        >
          {hasProfile ?  (
            <TouchableOpacity
              style={styles.actionButton}
              onPress={handleViewProfile}
              activeOpacity={0.7}
            >
              <Ionicons name="eye-outline" size={18} color="#FFFF00" />
            </TouchableOpacity>
          )
          : (
          <TouchableOpacity
            style={styles.actionButton}
            onPress={handleTakeTest}
            activeOpacity={0.7}
          >
            <Ionicons 
              name={"sparkles"}
              size={18} 
              color="#FFFF00" 
            />
          </TouchableOpacity>
          )}
        </Animated.View>

        <TouchableOpacity
          style={styles.mainButton}
          onPress={toggleExpand}
          activeOpacity={0.8}
        >
          <Animated.View style={{ transform: [{ rotate: rotation }] }}>
            <Ionicons 
              name="add" 
              size={24} 
              color="#000000" 
            />
          </Animated.View>
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'relative',
  },
  buttonContainer: {
    height: 30,
    backgroundColor: 'rgba(131, 255, 249, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(131, 255, 249, 0.3)',
    borderRadius: 22,
    flexDirection: 'row',
    paddingHorizontal: 0,
    overflow: 'hidden',
  },
  actionsContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: 6,
  },
  actionButton: {
    width: 30,
    height: 30,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  mainButton: {
    width: 30,
    height: 30,
    borderRadius: 18,
    backgroundColor: '#57D6D2',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#83FFF9',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
});