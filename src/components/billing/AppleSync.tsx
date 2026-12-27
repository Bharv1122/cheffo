import { useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { sellsThroughApple } from '../../utils/distribution';
import { confirmReceipt, onApplePurchase, syncApplePurchases } from '../../utils/appleBridge';

// Records purchases that finished while this screen was closed: renewals,
// parent approvals and purchases interrupted before the server saw them.
export function AppleSync() {
  const { user } = useAuth();
  const userId = user?.id;
  useEffect(() => {
    if (!userId || !sellsThroughApple()) return;
    // Quiet on failure: Restore Purchases on the plans screen reports problems.
    void syncApplePurchases(false).catch(() => undefined);
    return onApplePurchase(receipt => { void confirmReceipt(receipt).catch(() => undefined); });
  }, [userId]);
  return null;
}
