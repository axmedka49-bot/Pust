import { classesOf, mergeTeaching, registrationsOf } from './teaching';

const row = (courseId: string, sectionId: string | null = null, semesterId: string | null = 's1') => ({
  courseId,
  sectionId,
  semesterId,
});

describe('what a lecturer teaches', () => {
  it('limits a lecturer to the classes assigned to them', () => {
    const teaching = mergeTeaching([row('python', 'a')], []);
    expect(classesOf(teaching, 'python')).toEqual(['a']);
    expect(registrationsOf(teaching).OR).toEqual([
      {
        courseId: 'python',
        semesterId: 's1',
        studentProfile: { classMemberships: { some: { sectionId: { in: ['a'] } } } },
      },
    ]);
  });

  it('gives the whole course when an assignment names no class', () => {
    const teaching = mergeTeaching([row('python'), row('python', 'a')], []);
    expect(classesOf(teaching, 'python')).toBeNull();
    expect(registrationsOf(teaching).OR).toEqual([{ courseId: 'python', semesterId: 's1' }]);
  });

  it('does not widen a class assignment because of a timetable entry without a class', () => {
    expect(classesOf(mergeTeaching([row('python', 'a')], [row('python')]), 'python')).toEqual(['a']);
    expect(classesOf(mergeTeaching([row('python', 'a')], [row('python', null, null)]), 'python')).toEqual(['a']);
  });

  it('adds classes found only in the timetable', () => {
    expect(classesOf(mergeTeaching([row('python', 'a')], [row('python', 'b')]), 'python')).toEqual(['a', 'b']);
  });

  it('keeps the old behaviour for a lecturer known only from a whole-course timetable entry', () => {
    expect(classesOf(mergeTeaching([], [row('python')]), 'python')).toBeNull();
  });

  it('shows nobody for a course that is not taught', () => {
    expect(classesOf([], 'python')).toEqual([]);
    // An empty OR would match everyone when nested, so it must never be produced.
    expect(registrationsOf([])).toEqual({ id: { in: [] } });
    expect(registrationsOf(mergeTeaching([row('python')], []), 'database')).toEqual({ id: { in: [] } });
  });
});
