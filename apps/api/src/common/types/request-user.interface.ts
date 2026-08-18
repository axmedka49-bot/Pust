export interface RequestUser {
  id: string;
  email: string;
  firstName?: string;
  lastName?: string;
  roles?: string[];
}

export interface AuthedRequest {
  user: RequestUser;
  [key: string]: unknown;
}
export type { RequestUser as AuthenticatedUser };