import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = 'isPublic';
/** Opens a route. Every route without it needs a session. */
export const Public = () => SetMetadata(IS_PUBLIC, true);
