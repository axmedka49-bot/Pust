'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageSquare, Plus, Send, Trash2 } from 'lucide-react';
import {
  getLecturerMessages,
  getMessageThread,
  getMessageRecipients,
  getLecturerAssignmentSemesters,
  sendLecturerMessage,
} from '@/lib/lecturer-api';
import { PageHeading } from '@/components/page-heading';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';

export default function MessagingPage() {
  const qc = useQueryClient();
  const conversations = useQuery({ queryKey: ['lecturer-conversations'], queryFn: getLecturerMessages });

  const [activeProfile, setActiveProfile] = useState<string | null>(null);
  const [compose, setCompose] = useState(false);
  const [mode, setMode] = useState<Mode>('student');
  const [courseId, setCourseId] = useState('');
  const [recipient, setRecipient] = useState('');
  const [notice, setNotice] = useState('');
  const semesters = useQuery({ queryKey: ['lecturer-semesters'], queryFn: getLecturerAssignmentSemesters });
  const semesterId = semesters.data?.data[0]?.id;
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');

  const thread = useQuery({
    queryKey: ['lecturer-thread', activeProfile],
    queryFn: () => getMessageThread(activeProfile!),
    enabled: !!activeProfile,
  });

  const send = useMutation({
    mutationFn: () =>
      sendLecturerMessage({
        ...(mode === 'student' ? { studentProfileId: recipient } : {}),
        ...(mode === 'course' ? { courseId, semesterId } : {}),
        ...(mode === 'semester' ? { semesterId } : {}),
        subject: subject || undefined,
        body,
      }),
    onSuccess: (r) => {
      setNotice(`Message sent to ${r.sent} student${r.sent === 1 ? '' : 's'}.`);
      qc.invalidateQueries({ queryKey: ['lecturer-conversations'] });
      if (activeProfile) qc.invalidateQueries({ queryKey: ['lecturer-thread', activeProfile] });
      setCompose(false);
      setRecipient('');
      setSubject('');
      setBody('');
    },
    onError: () => setNotice(''),
  });

  const conversationsList = conversations.data?.conversations ?? [];

  return (
    <div className="space-y-6">
      <PageHeading
        title="Messaging"
        description="Message students in your courses."
        backHref="/lecturer"
        backLabel="Dashboard"
        actions={
          <Button onClick={() => setCompose((v) => !v)} disabled={send.isPending}>
            {send.isPending ? 'Sending…' : (<><Plus className="mr-2 h-4 w-4" /> New message</>)}
          </Button>
        }
      />

      {notice ? <p className="rounded-md border border-green-300 bg-green-50 p-3 text-sm text-green-900">{notice}</p> : null}
      {send.isError ? <p className="text-sm text-destructive">{(send.error as Error).message}</p> : null}

      {compose ? <ComposeForm
        mode={mode}
        setMode={setMode}
        courseId={courseId}
        setCourseId={setCourseId}
        semesterName={semesters.data?.data[0]?.name}
        recipient={recipient}
        setRecipient={setRecipient}
        subject={subject}
        setSubject={setSubject}
        body={body}
        setBody={setBody}
        onSubmit={() => send.mutate()}
        sending={send.isPending}
      /> : null}

      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <MessageSquare className="h-5 w-5" /> Conversations
            </CardTitle>
          </CardHeader>
          <CardContent className="p-2">
            {conversations.isLoading ? (
              <div className="space-y-2 p-2">
                {[...Array(4)].map((_, i) => (
                  <Skeleton key={i} className="h-12" />
                ))}
              </div>
            ) : conversationsList.length === 0 ? (
              <p className="px-3 py-6 text-sm text-muted-foreground">No conversations yet.</p>
            ) : (
              <div className="space-y-1">
                {conversationsList.map((c) => (
                  <button
                    key={c.studentProfileId}
                    onClick={() => setActiveProfile(c.studentProfileId)}
                    className={`block w-full rounded-md px-3 py-2 text-left transition hover:bg-muted/60 ${activeProfile === c.studentProfileId ? 'bg-muted' : ''}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">{c.name}</span>
                      {c.unread > 0 ? (
                        <Badge className="h-5 min-w-5 px-1.5 text-xs">{c.unread}</Badge>
                      ) : null}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">{c.lastMessage}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground/70">
                      {new Date(c.lastAt).toLocaleString()}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{thread.data?.student.name ?? 'Thread'}</CardTitle>
          </CardHeader>
          <CardContent>
            {!activeProfile ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                Select a conversation, or start a new message.
              </p>
            ) : thread.isLoading ? (
              <div className="space-y-3">
                {[...Array(4)].map((_, i) => (
                  <Skeleton key={i} className="h-16" />
                ))}
              </div>
            ) : (
              <div className="space-y-3">
                {thread.data?.messages.map((m) => (
                  <div key={m.id} className={`max-w-[75%] rounded-lg border p-3 ${m.readAt ? 'bg-muted/40' : 'bg-muted'}`}>
                    <div className="flex items-center justify-between gap-2">
                      {m.subject ? <p className="text-xs font-semibold">{m.subject}</p> : <span />}
                      <p className="text-[11px] text-muted-foreground">{new Date(m.createdAt).toLocaleString()}</p>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-sm">{m.body}</p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

type Mode = 'student' | 'course' | 'semester';

function ComposeForm({ mode, setMode, courseId, setCourseId, semesterName, recipient, setRecipient, subject, setSubject, body, setBody, onSubmit, sending }: {
  mode: Mode;
  setMode: (v: Mode) => void;
  courseId: string;
  setCourseId: (v: string) => void;
  semesterName?: string;
  recipient: string;
  setRecipient: (v: string) => void;
  subject: string;
  setSubject: (v: string) => void;
  body: string;
  setBody: (v: string) => void;
  onSubmit: () => void;
  sending: boolean;
}) {
  const recipients = useQuery({ queryKey: ['lecturer-recipients'], queryFn: getMessageRecipients });
  const [courseFilter, setCourseFilter] = useState('');
  const students =
    courseFilter === ''
      ? recipients.data?.students ?? []
      : recipients.data?.courses?.find((c) => c.courseId === courseFilter)?.students ?? [];

  return (
    <Card className="border-primary/40">
      <CardContent className="space-y-4 pt-6">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">Send to</span>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as Mode)}
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="student">One student</option>
              <option value="course">All students in a course</option>
              <option value="semester">All my students this semester{semesterName ? ` (${semesterName})` : ''}</option>
            </select>
          </div>
          {mode === 'student' ? (
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">Student</span>
              <div className="flex gap-2">
                <select
                  value={courseFilter}
                  onChange={(e) => setCourseFilter(e.target.value)}
                  aria-label="Filter by course"
                  className="h-9 w-32 rounded-md border border-input bg-background px-2 text-sm"
                >
                  <option value="">All</option>
                  {(recipients.data?.courses ?? []).map((c) => (
                    <option key={c.courseId} value={c.courseId}>
                      {c.code}
                    </option>
                  ))}
                </select>
                <select
                  value={recipient}
                  onChange={(e) => setRecipient(e.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="">Select student…</option>
                  {students.map((s) => (
                    <option key={s.studentProfileId} value={s.studentProfileId}>
                      {s.name} ({s.studentId})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : mode === 'course' ? (
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">Course</span>
              <select
                value={courseId}
                onChange={(e) => setCourseId(e.target.value)}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="">Select course…</option>
                {(recipients.data?.courses ?? []).map((c) => (
                  <option key={c.courseId} value={c.courseId}>
                    {c.code} ({c.students.length} students)
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <p className="self-end pb-2 text-sm text-muted-foreground">
              {recipients.data?.students.length ?? 0} students across all your courses.
            </p>
          )}
        </div>
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">Subject</span>
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Optional subject"
            className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
          />
        </div>
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">Message</span>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={4}
            placeholder="Write your message…"
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          />
        </div>
        <div className="flex items-center gap-3">
          <Button onClick={onSubmit} disabled={(mode === 'student' ? !recipient : mode === 'course' ? !courseId : false) || !body.trim() || sending}>
            {sending ? 'Sending…' : (<><Send className="mr-2 h-4 w-4" /> Send</>)}
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              setRecipient('');
              setSubject('');
              setBody('');
            }}
          >
            <Trash2 className="mr-2 h-4 w-4" /> Clear
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}