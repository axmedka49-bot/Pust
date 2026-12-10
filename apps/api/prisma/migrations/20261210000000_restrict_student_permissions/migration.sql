-- Students are self-service only. These permissions opened staff routes that
-- return any student's records, so revoke them from the STUDENT role.
-- "_PermissionToRole": "A" = permission id, "B" = role id.
DELETE FROM "_PermissionToRole"
WHERE "B" IN (SELECT "id" FROM "roles" WHERE "key" = 'STUDENT')
  AND "A" IN (
    SELECT "id" FROM "permissions"
    WHERE "key" IN ('student.records.view', 'attendance.view', 'results.view')
  );
