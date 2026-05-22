import LogoutModal from '@/components/LogoutModal';
import { useAuthContext } from '@/contexts/AuthContext';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';

export default function LogoutScreen() {
  const { logout } = useAuthContext();
  const router = useRouter();
  const [visible, setVisible] = useState(false);

  useFocusEffect(
    useCallback(() => {
      setVisible(true);
      return () => setVisible(false);
    }, [])
  );

  const handleCancel = () => {
    setVisible(false);
  router.replace('/');
  };

  const handleConfirm = async () => {
    setVisible(false);
    await logout();
  };

  return (
    <LogoutModal visible={visible} onCancel={handleCancel} onConfirm={handleConfirm} />
  );
}

