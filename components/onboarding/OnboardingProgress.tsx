import { StyleSheet, View } from 'react-native';

interface Props {
  step: number;
  totalSteps: number;
}

export default function OnboardingProgress({ step, totalSteps }: Props) {
  return (
    <View style={styles.container}>
      {Array.from({ length: totalSteps }).map((_, index) => {
        const isActive = index <= step;
        return (
          <View
            key={index}
            style={[
              styles.segment,
              isActive ? styles.active : styles.inactive,
            ]}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginTop: 8,
    marginBottom: 16,
  },
  segment: {
    height: 4,
    borderRadius: 4,
  },
  active: {
    width: 34,
    backgroundColor: '#34C759',
  },
  inactive: {
    width: 16,
    backgroundColor: 'rgba(255,255,255,0.25)',
  },
});
