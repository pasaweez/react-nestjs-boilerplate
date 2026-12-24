import { useState } from 'react';

export function Cond({ on }: { on: boolean }) {
  if (on) {
    const [n] = useState(0);
    return <p>{n}</p>;
  }
  return <p>off</p>;
}
