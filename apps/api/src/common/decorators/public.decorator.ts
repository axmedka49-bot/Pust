import { SetMetadata } from '@nestjs/common';

/** Marks a route as publicly accessible (skips JWT auth). */
export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);