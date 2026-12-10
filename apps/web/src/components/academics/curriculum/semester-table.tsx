import Link from 'next/link';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export interface Entry {
  id: string;
  semesterNumber: number;
  required: boolean;
  course: { id: string; code: string; title: string; credits: number };
  prerequisites: string[];
}

const selectCls = 'h-8 rounded-md border border-input bg-background px-2 text-sm';

export function SemesterTable({
  number,
  year,
  semesters,
  entries,
  editable,
  busy,
  onAdd,
  onChange,
  onMove,
  onRemove,
}: {
  number: number;
  year: number;
  semesters: number[];
  entries: Entry[];
  editable: boolean;
  busy: boolean;
  onAdd: () => void;
  onChange: (entry: Entry, change: { semesterNumber?: number; required?: boolean }) => void;
  onMove: (index: number, by: 1 | -1) => void;
  onRemove: (entry: Entry) => void;
}) {
  const credits = entries.reduce((n, e) => n + e.course.credits, 0);
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between border-b p-3">
        <h2 className="font-semibold">
          Semester {number} <span className="font-normal text-muted-foreground">· Year {year} · {credits} credits</span>
        </h2>
        {editable && (
          <Button size="sm" variant="outline" onClick={onAdd}>
            <Plus /> Add course
          </Button>
        )}
      </div>
      {!entries.length ? (
        <p className="p-4 text-sm text-muted-foreground">No courses.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50">
              <TableHead>Code</TableHead>
              <TableHead>Title</TableHead>
              <TableHead>Credits</TableHead>
              <TableHead>Requires</TableHead>
              <TableHead>Type</TableHead>
              {editable && <TableHead>Semester</TableHead>}
              {editable && (
                <TableHead className="w-32">
                  <span className="sr-only">Actions</span>
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {entries.map((e, index) => (
              <TableRow key={e.id}>
                <TableCell className="whitespace-nowrap">{e.course.code}</TableCell>
                <TableCell>
                  <Link href={`/academics/courses/${e.course.id}`} className="text-primary hover:underline">
                    {e.course.title}
                  </Link>
                </TableCell>
                <TableCell>{e.course.credits}</TableCell>
                <TableCell>{e.prerequisites.join(', ') || '—'}</TableCell>
                <TableCell>
                  {editable ? (
                    <select
                      aria-label={`Type of ${e.course.code}`}
                      className={selectCls}
                      disabled={busy}
                      value={e.required ? 'compulsory' : 'elective'}
                      onChange={(event) => onChange(e, { required: event.target.value === 'compulsory' })}
                    >
                      <option value="compulsory">Compulsory</option>
                      <option value="elective">Elective</option>
                    </select>
                  ) : e.required ? (
                    'Compulsory'
                  ) : (
                    'Elective'
                  )}
                </TableCell>
                {editable && (
                  <TableCell>
                    <select
                      aria-label={`Semester of ${e.course.code}`}
                      className={selectCls}
                      disabled={busy}
                      value={e.semesterNumber}
                      onChange={(event) => onChange(e, { semesterNumber: Number(event.target.value) })}
                    >
                      {semesters.map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </TableCell>
                )}
                {editable && (
                  <TableCell>
                    <div className="flex justify-end">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Move ${e.course.code} up`}
                        disabled={busy || index === 0}
                        onClick={() => onMove(index, -1)}
                      >
                        <ArrowUp />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Move ${e.course.code} down`}
                        disabled={busy || index === entries.length - 1}
                        onClick={() => onMove(index, 1)}
                      >
                        <ArrowDown />
                      </Button>
                      <Button variant="ghost" size="icon" aria-label={`Remove ${e.course.code}`} onClick={() => onRemove(e)}>
                        <Trash2 />
                      </Button>
                    </div>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Card>
  );
}
