import { BadRequestException } from '@nestjs/common';
import { REQUIRED_KEYS } from './mark-components';

export interface TypeInput {
  id?: string;
  label: string;
  weight: number;
  active: boolean;
}

export interface TypeRow {
  id: string;
  key: string;
  label: string;
  system: boolean;
  active: boolean;
  /** Marks already entered for it. A type with marks is switched off, not deleted. */
  marks: number;
}

/** The key for a new type: lower case words joined by hyphens, different from every key in use. */
export function newKey(label: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  const base =
    label
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 30) || 'type';
  let key = base;
  for (let n = 2; used.has(key); n++) key = `${base}-${n}`;
  return key;
}

/**
 * Checks the full list the office sends: what stays, what is new and what is left out (deleted).
 * Throws a message the office can act on.
 */
export function checkTypes(existing: TypeRow[], input: TypeInput[]) {
  const byId = new Map(existing.map((e) => [e.id, e]));
  const seen = new Set<string>();
  for (const row of input) {
    if (row.id) {
      if (!byId.has(row.id)) throw new BadRequestException('An assessment type in the list no longer exists. Reload the page');
      if (seen.has(row.id)) throw new BadRequestException('An assessment type is listed twice');
      seen.add(row.id);
    }
  }

  const labels = new Set<string>();
  for (const row of input) {
    const label = row.label.trim().toLowerCase();
    if (!label) throw new BadRequestException('Every assessment type needs a name');
    if (labels.has(label)) throw new BadRequestException(`"${row.label.trim()}" is used twice`);
    labels.add(label);
  }

  const active = input.filter((r) => r.active);
  if (active.some((r) => r.weight < 1)) throw new BadRequestException('Each assessment type in use needs at least 1 mark');
  const total = active.reduce((n, r) => n + r.weight, 0);
  if (total !== 100) throw new BadRequestException(`The assessment types in use add up to ${total}. They must add up to 100`);

  for (const key of REQUIRED_KEYS) {
    const row = existing.find((e) => e.key === key);
    const kept = row && input.find((r) => r.id === row.id);
    if (!kept) throw new BadRequestException(`"${row?.label ?? key}" cannot be removed`);
    if (!kept.active) throw new BadRequestException(`"${row!.label}" cannot be switched off`);
  }

  const removed = existing.filter((e) => !seen.has(e.id));
  for (const row of removed) {
    if (row.system) throw new BadRequestException(`"${row.label}" is part of the system. Switch it off instead of removing it`);
    if (row.marks > 0) {
      throw new BadRequestException(`"${row.label}" has ${row.marks} mark(s) entered. Switch it off instead of removing it`);
    }
  }
  return { removed };
}
