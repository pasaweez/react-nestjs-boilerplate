import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useLogin } from '../api/gen';
import { setToken } from '../api/fetcher';

export function LoginPage({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const m = useLogin({
    mutation: {
      onSuccess: (r) => { setToken(r.data.token); onDone(); },
    },
  });
  return (
    <form className="mx-auto mt-16 flex max-w-sm flex-col gap-3" onSubmit={(e) => { e.preventDefault(); m.mutate({ data: { email, password } }); }}>
      <h1 className="text-2xl font-semibold">Log in</h1>
      <Label htmlFor="email">Email</Label>
      <Input id="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      <Label htmlFor="password">Password</Label>
      <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
      <Button type="submit">Log in</Button>
      {m.isError && <p role="alert" className="text-red-600">{(m.error as Error).message}</p>}
    </form>
  );
}
