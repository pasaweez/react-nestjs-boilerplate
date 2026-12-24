import { useEffect, useState } from 'react';

export function Dep({ id }: { id: string }) {
  const [v, setV] = useState('');
  useEffect(() => {
    setV(id);
  }, []);
  return <p>{v}</p>;
}
