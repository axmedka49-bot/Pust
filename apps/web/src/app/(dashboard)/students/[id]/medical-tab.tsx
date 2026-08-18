'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { HeartPulse, Save, PhoneCall, UserRound } from 'lucide-react';
import { getStudent, upsertMedical } from '@/lib/students-api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function MedicalTab({ studentId }: { studentId: string }) {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['student', studentId], queryFn: () => getStudent(studentId) });
  const m = data?.medical;

  const [bloodGroup, setBloodGroup] = useState(m?.bloodGroup ?? '');
  const [allergies, setAllergies] = useState((m?.allergies ?? []).join(', '));
  const [conditions, setConditions] = useState((m?.conditions ?? []).join(', '));
  const [emergencyName, setEmergencyName] = useState(m?.emergencyName ?? '');
  const [emergencyPhone, setEmergencyPhone] = useState(m?.emergencyPhone ?? '');
  const [emergencyRelation, setEmergencyRelation] = useState(m?.emergencyRelation ?? '');

  useEffect(() => {
    // Populate the form once the medical record loads / refreshes.
    setBloodGroup(m?.bloodGroup ?? '');
    setAllergies((m?.allergies ?? []).join(', '));
    setConditions((m?.conditions ?? []).join(', '));
    setEmergencyName(m?.emergencyName ?? '');
    setEmergencyPhone(m?.emergencyPhone ?? '');
    setEmergencyRelation(m?.emergencyRelation ?? '');
  }, [m]);

  const invalidate = () => qc.invalidateQueries({ queryKey: ['student', studentId] });

  const save = useMutation({
    mutationFn: () =>
      upsertMedical(studentId, {
        bloodGroup: bloodGroup || undefined,
        allergies: split(allergies),
        conditions: split(conditions),
        emergencyName: emergencyName || undefined,
        emergencyPhone: emergencyPhone || undefined,
        emergencyRelation: emergencyRelation || undefined,
      }),
    onSuccess: invalidate,
  });

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <HeartPulse className="h-4 w-4" /> Medical profile
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="m-blood">Blood group</Label>
            <Input id="m-blood" placeholder="e.g. A+" value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="m-conditions">Conditions (comma separated)</Label>
            <Input id="m-conditions" value={conditions} onChange={(e) => setConditions(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="m-allergies">Allergies (comma separated)</Label>
            <Input id="m-allergies" value={allergies} onChange={(e) => setAllergies(e.target.value)} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <PhoneCall className="h-4 w-4" /> Emergency contact
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="m-emergency-name">Name</Label>
            <Input id="m-emergency-name" value={emergencyName} onChange={(e) => setEmergencyName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="m-emergency-phone">Phone</Label>
            <Input id="m-emergency-phone" value={emergencyPhone} onChange={(e) => setEmergencyPhone(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="m-emergency-relation">Relationship</Label>
            <Input id="m-emergency-relation" value={emergencyRelation} onChange={(e) => setEmergencyRelation(e.target.value)} />
          </div>
          <Button className="w-full" disabled={save.isPending} onClick={() => save.mutate()}>
            <UserRound /> Save medical record
          </Button>
          {save.isError && <p className="text-xs text-destructive">Could not save medical record.</p>}
        </CardContent>
      </Card>
    </div>
  );
}

function split(value: string): string[] {
  return value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}