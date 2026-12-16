import { Permission } from '@university-erp/shared';
import { useAuth } from './auth-context';

/** Entering and correcting marks. The examination office, registrar and admins do. Deans and Heads of Department only look and approve. */
export function useCanEditMarks() {
  const permissions = useAuth().user?.permissions ?? [];
  return permissions.includes(Permission.MANAGE_EXAMS) && permissions.includes(Permission.MANAGE_EXAM_OFFICE);
}
