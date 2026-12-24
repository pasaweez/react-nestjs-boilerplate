import { useState } from 'react';

export function loadThing() {
  const [x] = useState(1);
  return x;
}
