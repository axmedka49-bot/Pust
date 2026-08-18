import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';

export default function VerifyEmail() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Verify your email</CardTitle>
        <CardDescription>
          Use the link sent to your inbox to verify your account. You can also verify from your
          email directly — no code is required here.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Link href="/login" className="block">
          <Button className="w-full">Back to sign in</Button>
        </Link>
      </CardContent>
    </Card>
  );
}