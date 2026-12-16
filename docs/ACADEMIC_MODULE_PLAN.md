# Academic Management Module: analysis and development plan

Status: **approved; phases 1–11 built** (end-to-end tested through the API), phase 12 done apart from a click-through in the browser. Phase 10 covers three-part marking (assessments 30, mid-term 20, final 50), one mark sheet per subject, supplementary exams, approved corrections to published results with their history, and PDF transcripts. Phase 11 covers six academic reports on screen, in Excel and in PDF: semester enrolment, semester results, course results, outstanding failed courses, progression decisions and batch performance. Last updated 16 December 2026.

## 1. What exists today

| Area | Existing | Gap against the requirements |
|---|---|---|
| Faculties, departments, programs | Generic one-screen CRUD | Dean and HOD are typed text. No detail pages, statistics, contact details or admission requirements |
| Academic years, semesters | CRUD, activate/complete/archive | No exam or result dates, no overlap check, no calendar events |
| Batches, shifts, student transfers | Basic (added this week) | No sections, capacity, admission year, import or batch performance |
| Courses | CRUD, program-course links | No curriculum versions, prerequisites or equivalencies |
| Semester registration | `semester_enrollments`, bulk promotion | No eligibility, requirement or finance checks |
| Progression | Bulk promotion only | No rules, evaluation, outcomes or approval |
| Carryover and retakes | None | One registration and one result per student per course, so a retake cannot be recorded |
| Timetable | Rooms, slots, conflicts, auto-schedule | No sections; manual booking checks need review |
| Examinations | Exams, marks, grade approval and publishing | Grading scale is hardcoded; no supplementary exams or result versions |
| Reports | General reports with export | Most academic reports are missing |
| Roles | Permissions stored in the database | No HOD or Examination Officer; no faculty or department scoping; re-seeding overwrites edited permissions |

### Problems to fix before progression can be built

1. **Published grades never reach the transcript.** Exam publishing writes `assessment_grades`. Transcripts, standing and the graduation audit read `course_results`, which no API code writes (only the seed).
2. **Retakes are impossible.** `student_enrollments` is unique on (student, course) and so is `course_results`.
3. **The grading scale is fixed in code** (`exams.service.ts`).

## 2. Database design

Existing identities are reused: `users` (students, lecturers, staff), `student_profiles`, `rooms`, `invoices`, `audit_logs`. No second student or lecturer table.

| Table | Action | Notes |
|---|---|---|
| `faculties`, `departments` | extend | `deanId` / `headId` reference `users`; contact fields; archive instead of delete |
| `programs` | extend | total semesters, admission requirements, description |
| `academic_levels`, `program_levels` | new | configurable Year 1..n per program |
| `academic_years`, `semesters` | extend | status, semester number, registration, exam and result dates |
| `academic_calendar_events` | new | type, date range, optional semester |
| `batches` | extend | admission year, starting semester, graduation year, capacity, status |
| `batch_sections` | new | batch, name, capacity |
| `shifts`, `student_movements` | keep | already built |
| `student_enrollments` (current) | rename to `student_course_registrations` | it is course registration today |
| `student_enrollments` (new) | new | a student's program, batch, section and curriculum history |
| `semester_enrollments` | rename to `student_semester_registrations` | extend with level, section, clearance, type |
| `student_course_registrations` | extended | one row per attempt (type, number, fee invoice); failed attempts are never overwritten |
| `program_curriculums`, `curriculum_courses` | new, replaces `program_courses` | versioned; level, semester, order, credits |
| `course_prerequisites`, `course_equivalencies` | new | |
| `progression_policies`, `student_progressions`, `progression_runs` | new | configurable rules, outcomes, approval, execution report |
| `grading_scales`, `grade_bands`, `assessment_components` | new | replaces the hardcoded scale |
| `assessment_grades` | keep, becomes the single result store | `course_results` data is migrated in, then retired |
| `result_versions` | new | corrections and supplementary exams, with values before and after; approval steps are recorded in `audit_logs` |
| `timetable_slots` | extend | add section; `rooms` serves as classrooms |
| `notifications` | new | for all users; `student_notifications` migrates in |
| `user_scopes` | new | limits a Dean or HOD to their faculty or department |

```mermaid
erDiagram
  FACULTY ||--o{ DEPARTMENT : has
  DEPARTMENT ||--o{ PROGRAM : offers
  PROGRAM ||--o{ BATCH : admits
  PROGRAM ||--o{ CURRICULUM : versions
  BATCH ||--o{ SECTION : "divided into"
  CURRICULUM ||--o{ CURRICULUM_COURSE : contains
  COURSE ||--o{ CURRICULUM_COURSE : "placed in"
  ACADEMIC_YEAR ||--o{ SEMESTER : has
  STUDENT ||--o{ ENROLLMENT : "program history"
  BATCH ||--o{ ENROLLMENT : groups
  STUDENT ||--o{ SEMESTER_REGISTRATION : registers
  SEMESTER ||--o{ SEMESTER_REGISTRATION : for
  SEMESTER_REGISTRATION ||--o{ COURSE_ATTEMPT : includes
  COURSE ||--o{ COURSE_ATTEMPT : attempted
  COURSE_ATTEMPT ||--o| RESULT : earns
  SEMESTER_REGISTRATION ||--o| PROGRESSION : evaluated
```

Rules for every table: UUID primary key, `createdAt` and `updatedAt`, indexed foreign keys, unique business keys. Academic history is never hard-deleted: reference data is deactivated (`archivedAt`), and foreign keys from history use `Restrict`.

Phase 12 security fixes so far: the old exam and exam-template routes are removed (any lecturer could approve and publish all grades through them); lecturers no longer open any student's record or manage other courses' assignments; only a Super Admin can create or change a Super Admin; sign-in routes are rate limited; re-seeding keeps edited role permissions.

Assessment items (added during phase 12): the office sets the items of a subject's assessment mark per semester (`assessment_items`, `assessment_item_scores`), lecturers enter points, and the total counts without approval once every item has points and the items add up to the assessment part.

Phase 12 also removed a second assignment submit route that let students overwrite submitted work, and limited lecturers to the submission files of their own courses. All end-to-end suites and the production build pass. Left in phase 12: a click-through in the browser.

Assessment types (added 16 December 2026): the examination office sets the parts every subject is marked in (`exam_templates`, now with a `key`, order and `system` flag). It can add, rename, reweight, switch off and remove types; the types in use must add up to 100. Assessments and the final exam always stay in use, and the three original types are switched off rather than removed. A type with marks is switched off, not removed. Results keep every part by key in `assessment_grades.partScores`, and the three original columns stay filled for reports. Changes apply to marks entered afterwards; submitted results keep the marks they hold. Reports and dashboards that break a mark into assessment, mid-term and final do not show added types, only the total.

Faculty and department scoping: a Faculty Dean or Head of Department (the dean and head set on the faculty or department) views students, results and reports in their own area and approves its results; setup, editing and publishing stay with the registrar. Examination Officer (added 16 December 2026): the `EXAMINATION_OFFICER` role holds the new `exams.office.manage` permission and works on every course: it edits assessment items and marks, requests corrections and supplementary exams, submits, approves and publishes results. It cannot set up academic structure or edit student records. The registrar and admins hold the same permission; roles that already held academic administration and exam management keep it through the migration. A Dean's area is the faculty they are dean of, and a Head's is the departments they head.

Prisma has no model factories. Seeders plus small test factory functions will cover that requirement.

## 3. Interface

- Nine sidebar sections as specified, each with its own pages and breadcrumbs. The sidebar collapses on desktop and becomes a drawer on mobile.
- Blue, white and neutral palette. This changes the colour tokens for the whole application, not only the academic pages.
- Shared components, built once: data table (search, filter, sort, server pagination), form dialog, confirm dialog, status badge, breadcrumbs, loading, empty and error states. Toasts use the existing `sonner`.

## 4. Phases

Old screens are removed only when their replacement works. Each phase ends with a migration, API, pages, permissions and end-to-end tests.

| Phase | Delivers | Depends on |
|---|---|---|
| 1 | New shell and sidebar, shared components, dashboard from live data | none |
| 2 | Faculties, departments, programs, levels, permissions and scoping | 1 |
| 3 | Academic years, semesters, calendar events | 2 |
| 4 | Batches and sections | 3 |
| 5 | Courses, curriculum versions, prerequisites, equivalencies | 2 |
| 6 | Semester registration with eligibility and finance clearance | 3, 4, 5 |
| 7 | Single result store, grading scales, progression | 6 |
| 8 | Carryover and retakes, with retake fees | 7 |
| 9 | Timetable with sections and conflict rules | 4, 5 |
| 10 | Examinations, supplementary exams, result versions, transcripts | 7 |
| 11 | Academic reports (PDF and Excel) | all above |
| 12 | Integration, testing, security review | all above |

Moving the result store into phase 7 is deliberate: progression needs correct results. Some dashboard charts (academic performance, progression) show an empty state until phases 7 and 10 produce data.

## 5. Impact on other modules

The table renames and the single result store touch the student portal, lecturer portal, exams, timetable, assignments, finance, registrar and reports. They are updated and tested in the same phase as each change.

## 6. Defaults assumed unless changed

- Existing data is kept and migrated, not reset.
- Shifts and shift transfers stay, although the requirements do not mention them.
- Unspecified business rules (GPA limits, failed-course limits, clearance policy) are configurable settings with no built-in value.
- Students keep their current assignment submission ability; their academic records remain read-only.
