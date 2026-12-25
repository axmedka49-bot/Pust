import { SetMetadata } from '@nestjs/common';

export const ALLOW_PASSWORD_CHANGE_KEY = 'allowPasswordChange';

/** Routes that stay open to someone who still has to replace their starting password. */
export const AllowBeforePasswordChange = () => SetMetadata(ALLOW_PASSWORD_CHANGE_KEY, true);
