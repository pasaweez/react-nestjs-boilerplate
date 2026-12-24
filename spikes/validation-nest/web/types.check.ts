// Compile-time proof that the API DTO type and the frontend form type are the same type.
import type { WatchAreaInput } from '../packages/contracts/src/index.js';
import type { WatchAreaDto } from '../src/b/app.js';
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;
export const same: Equal<InstanceType<typeof WatchAreaDto>, WatchAreaInput> = true;
// live check: this one must FAIL when WRONG_CHECK=1 is uncommented
// export const wrong: Equal<InstanceType<typeof WatchAreaDto>, WatchAreaInput & { extra: 1 }> = true;
