import type { WeeklyView } from '@/lib/timetable-api';

export function TimetableGrid({ data }: { data: WeeklyView }) {
  const times = data.times;
  const rows = times.length
    ? times
    : ['08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00'];

  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full min-w-[760px] border-collapse text-sm">
        <thead>
          <tr className="bg-muted/50">
            <th className="w-24 border-b px-3 py-2 text-left font-medium text-muted-foreground">Time</th>
            {data.days.map((d) => (
              <th key={d.day} className="border-b px-3 py-2 text-left font-medium">
                <div>{d.label}</div>
                <div className="text-xs font-normal text-muted-foreground">{d.date}</div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((t) => (
            <tr key={t}>
              <td className="whitespace-nowrap border-b px-3 py-2 align-top font-mono text-xs text-muted-foreground">{t}</td>
              {data.days.map((d) => {
                const slot = d.slots.find((s) => s.startTime === t);
                return (
                  <td key={d.day} className="border-b border-l px-1.5 py-1 align-top">
                    {slot ? (
                      <div className="rounded-md bg-primary/10 p-2">
                        <div className="text-sm font-medium text-primary">
                          {slot.course?.code ?? slot.title ?? 'Session'}
                        </div>
                        <div className="mt-0.5 text-xs text-muted-foreground">
                          {slot.startTime}–{slot.endTime}
                          {slot.room?.code ? ` · ${slot.room.code}` : ''}
                        </div>
                        {slot.lecturer ? (
                          <div className="mt-0.5 text-xs text-muted-foreground">
                            {slot.lecturer.firstName} {slot.lecturer.lastName}
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}