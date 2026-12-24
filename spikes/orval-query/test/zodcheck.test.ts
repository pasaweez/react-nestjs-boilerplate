import { it } from 'vitest';
it('zod agreement (writes results/zod-agreement.json)', async () => { await import('../bench/zodcheck'); });
