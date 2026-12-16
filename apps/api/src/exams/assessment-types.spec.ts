import { BadRequestException } from '@nestjs/common';
import { checkTypes, newKey, TypeInput, TypeRow } from './assessment-types';

const existing: TypeRow[] = [
  { id: 'a', key: 'assessment', label: 'Assessments', system: true, active: true, marks: 10 },
  { id: 'm', key: 'midterm', label: 'Mid-term', system: true, active: true, marks: 10 },
  { id: 'f', key: 'final', label: 'Final exam', system: true, active: true, marks: 10 },
  { id: 'p', key: 'practical', label: 'Practical', system: false, active: false, marks: 0 },
  { id: 'q', key: 'quiz', label: 'Quiz', system: false, active: false, marks: 4 },
];
const input = (over: Partial<Record<string, Partial<TypeInput> | null>> = {}): TypeInput[] => {
  const base: TypeInput[] = [
    { id: 'a', label: 'Assessments', weight: 30, active: true },
    { id: 'm', label: 'Mid-term', weight: 20, active: true },
    { id: 'f', label: 'Final exam', weight: 50, active: true },
    { id: 'p', label: 'Practical', weight: 0, active: false },
    { id: 'q', label: 'Quiz', weight: 0, active: false },
  ];
  return base.flatMap((r) => (over[r.id!] === null ? [] : [{ ...r, ...over[r.id!] }]));
};
const fails = (fn: () => unknown, text: RegExp) => {
  expect(fn).toThrow(BadRequestException);
  expect(fn).toThrow(text);
};

describe('checkTypes', () => {
  it('accepts the standard set', () => {
    expect(checkTypes(existing, input()).removed).toEqual([]);
  });

  it('accepts a new type when the weights still add up to 100', () => {
    const list = input({ f: { weight: 40 } });
    list.push({ label: 'Lab work', weight: 10, active: true });
    expect(() => checkTypes(existing, list)).not.toThrow();
  });

  it('rejects weights that do not add up to 100', () => {
    fails(() => checkTypes(existing, input({ f: { weight: 40 } })), /add up to 90/);
  });

  it('ignores the weight of types switched off', () => {
    expect(() => checkTypes(existing, input({ p: { weight: 25 } }))).not.toThrow();
  });

  it('needs at least 1 mark on a type in use', () => {
    fails(() => checkTypes(existing, input({ f: { weight: 50 }, m: { weight: 0 } })), /at least 1 mark/);
  });

  it('allows the mid-term to be switched off', () => {
    expect(() => checkTypes(existing, input({ m: { active: false }, f: { weight: 70 } }))).not.toThrow();
  });

  it('does not allow assessments or the final exam to be switched off or removed', () => {
    fails(() => checkTypes(existing, input({ f: { active: false }, m: { weight: 70 } })), /cannot be switched off/);
    fails(() => checkTypes(existing, input({ a: null, m: { weight: 50 } })), /cannot be removed/);
  });

  it('does not remove a system type', () => {
    fails(() => checkTypes(existing, input({ m: null, f: { weight: 70 } })), /part of the system/);
  });

  it('removes a type without marks and returns it', () => {
    const { removed } = checkTypes(existing, input({ p: null }));
    expect(removed.map((r) => r.key)).toEqual(['practical']);
  });

  it('does not remove a type that has marks', () => {
    fails(() => checkTypes(existing, input({ q: null })), /has 4 mark\(s\) entered/);
  });

  it('rejects a name used twice, ignoring case', () => {
    const list = input();
    list.push({ label: ' quiz ', weight: 0, active: false });
    fails(() => checkTypes(existing, list), /used twice/);
  });

  it('rejects an id that no longer exists', () => {
    const list = input();
    list.push({ id: 'zzz', label: 'Ghost', weight: 0, active: false });
    fails(() => checkTypes(existing, list), /no longer exists/);
  });
});

describe('newKey', () => {
  it('makes a short key from the name', () => {
    expect(newKey('Lab Work (Part 1)', [])).toBe('lab-work-part-1');
  });

  it('avoids keys in use, including the three fixed ones', () => {
    expect(newKey('Final', ['final'])).toBe('final-2');
    expect(newKey('Final', ['final', 'final-2'])).toBe('final-3');
  });

  it('copes with a name that has no letters', () => {
    expect(newKey('???', [])).toBe('type');
  });
});
