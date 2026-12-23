import { ClipboardList } from 'lucide-react';
import { PortalLoginView } from '../../components/PortalLoginView';
import { ROLE_PORTALS } from '../../utilities/rolePortals';

export function ReceptionLoginPage() {
  return (
    <PortalLoginView
      portal={ROLE_PORTALS.RECEPTION}
      icon={ClipboardList}
      placeholderIdentifier="receptionist@micro360.local or reception.rohan"
    />
  );
}
