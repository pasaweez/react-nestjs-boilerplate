// Compile-time check: is the TS type derived from the schema, and is it precise (unions, optionals, nesting)?
// `npx tsc -p .` must exit 0. A failing assertion shows up as a compile error.
import type { ZWatch, VWatch, TbWatch } from './schemas.ts';
import type { CvWatch } from './schemas.ts';

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;
type Expect<T extends true> = T;

type Sev = 'minor' | 'moderate' | 'major';
type Locale = 'en' | 'th' | 'ja';

// severity is a literal union (not just string) in each
export type _z1 = Expect<Equal<ZWatch['severity'], Sev>>;
export type _v1 = Expect<Equal<VWatch['severity'], Sev>>;
export type _t1 = Expect<Equal<TbWatch['severity'], Sev>>;
// nested field precise
export type _z2 = Expect<Equal<ZWatch['user']['locale'], Locale>>;
export type _v2 = Expect<Equal<VWatch['user']['locale'], Locale>>;
export type _t2 = Expect<Equal<TbWatch['user']['locale'], Locale>>;
// optional field is `string | undefined`
export type _z3 = Expect<Equal<ZWatch['webhookUrl'], string | undefined>>;
export type _v3 = Expect<Equal<VWatch['webhookUrl'], string | undefined>>;
export type _t3 = Expect<Equal<TbWatch['webhookUrl'], string | undefined>>;
// class-validator: the class IS the type (declared by hand with `string`), so unions are NOT narrowed by the decorator
export type _c1 = Expect<Equal<CvWatch['severity'], string>>;
// and the decorator does not stop a wrong declaration: nothing ties @IsIn([...]) to the field type
export type _c2 = Expect<Equal<CvWatch['user']['locale'], string>>;
