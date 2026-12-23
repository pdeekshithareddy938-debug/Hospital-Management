import { UserCheck } from 'lucide-react';
import { PortalLoginView } from '../../components/PortalLoginView';
import { ROLE_PORTALS } from '../../utilities/rolePortals';

export function PatientLoginPage() {
  return (
    <PortalLoginView
      portal={ROLE_PORTALS.PATIENT}
      icon={UserCheck}
      placeholderIdentifier="patient@micro360.local or patient.sample"
    />
  );
}
