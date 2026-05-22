import { AppUpdateDownloadingScreen } from '@/components/app-update/AppUpdateDownloadingScreen';
import { AppUpdatePromptScreen } from '@/components/app-update/AppUpdatePromptScreen';
import { useState } from 'react';

type Props = {
  onDismiss: () => void;
};

export function AppUpdateFlow({ onDismiss }: Props) {
  const [step, setStep] = useState<'prompt' | 'downloading'>('prompt');

  if (step === 'prompt') {
    return (
      <AppUpdatePromptScreen
        onContinue={() => setStep('downloading')}
        onCancel={onDismiss}
      />
    );
  }

  return <AppUpdateDownloadingScreen onBackToPrompt={() => setStep('prompt')} />;
}
