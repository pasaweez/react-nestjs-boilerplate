import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';

export function Login({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const m = useMutation({
    mutationFn: async () => {
      const { data, error } = await api.POST('/login', {
        body: { email, password },
      });
      if (error || !data) throw new Error(error?.error ?? 'login failed');
      localStorage.setItem('token', data.token);
    },
    onSuccess: onDone,
  });
  return (
    <form
      className="mx-auto mt-16 flex max-w-sm flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        m.mutate();
      }}
    >
      <h1 className="text-2xl font-semibold">Log in</h1>
      <label>
        Email{' '}
        <input
          className="w-full rounded border p-2"
          aria-label="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </label>
      <label>
        Password{' '}
        <input
          className="w-full rounded border p-2"
          type="password"
          aria-label="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      <Button type="submit">Log in</Button>
      {m.isError && (
        <p role="alert" className="text-red-600">
          {m.error.message}
        </p>
      )}
    </form>
  );
}
