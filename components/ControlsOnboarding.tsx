import { AppText } from '@/components/ui/AppText';
import { useRouter } from 'expo-router';
import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';

interface ControlsProps {
  onNext: () => void;
  onSkip: () => void;
}

export const ControlsOnboarding: React.FC<ControlsProps> = ({ onNext, onSkip }) => {
  const router = useRouter();

  const handleSkip = async () => {
    router.replace('/');
  };
  
  return (
    <View style={styles.controls}>
      <TouchableOpacity onPress={handleSkip}>
        <AppText style={styles.skip}>Skip</AppText>
      </TouchableOpacity>

      <TouchableOpacity onPress={onNext}>
        <AppText style={styles.next}>Next</AppText>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  controls: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginTop: 12,
  },
  skip: {
    color: '#9ca3af',
    fontSize: 16,
  },
  next: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
