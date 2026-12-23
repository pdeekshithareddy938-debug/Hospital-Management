import { HeartPulse } from 'lucide-react';
import { PortalLoginView } from '../../components/PortalLoginView';
import { ROLE_PORTALS } from '../../utilities/rolePortals';

export function NurseLoginPage() {
  return (
    <PortalLoginView
      portal={ROLE_PORTALS.NURSE}
      icon={HeartPulse}
      placeholderIdentifier="nurse@micro360.local or nurse.priya"
    />
  );
}
