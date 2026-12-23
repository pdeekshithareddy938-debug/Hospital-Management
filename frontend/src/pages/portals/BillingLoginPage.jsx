import { Receipt } from 'lucide-react';
import { PortalLoginView } from '../../components/PortalLoginView';
import { ROLE_PORTALS } from '../../utilities/rolePortals';

export function BillingLoginPage() {
  return (
    <PortalLoginView
      portal={ROLE_PORTALS.BILLING}
      icon={Receipt}
      placeholderIdentifier="billing@micro360.local or billing.kavya"
    />
  );
}
