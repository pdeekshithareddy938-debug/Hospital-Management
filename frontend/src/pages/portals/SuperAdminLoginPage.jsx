import { ShieldCheck } from 'lucide-react';
import { PortalLoginView } from '../../components/PortalLoginView';
import { ROLE_PORTALS } from '../../utilities/rolePortals';

export function SuperAdminLoginPage() {
  return (
    <PortalLoginView
      portal={ROLE_PORTALS.SUPER_ADMIN}
      icon={ShieldCheck}
      placeholderIdentifier="superadmin@micro360.local or superadmin"
    />
  );
}
