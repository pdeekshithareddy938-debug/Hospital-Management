import { Stethoscope } from 'lucide-react';
import { PortalLoginView } from '../../components/PortalLoginView';
import { ROLE_PORTALS } from '../../utilities/rolePortals';

export function DoctorLoginPage() {
  return (
    <PortalLoginView
      portal={ROLE_PORTALS.DOCTOR}
      icon={Stethoscope}
      placeholderIdentifier="doctor@micro360.local or dr.elena"
    />
  );
}
