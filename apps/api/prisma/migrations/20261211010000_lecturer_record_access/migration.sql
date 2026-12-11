-- Lecturers could open any student's record and transcript. Their portal does not need this.
DELETE FROM "_PermissionToRole"
WHERE "A" IN (SELECT "id" FROM "permissions" WHERE "key" = 'student.records.view')
  AND "B" IN (SELECT "id" FROM "roles" WHERE "key" = 'LECTURER');
