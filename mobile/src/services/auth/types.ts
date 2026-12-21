export interface AuthCredentials {
  fullName: string;
  password: string;
}

export interface AuthSession {
  active: true;
  fullName: string;
  normalizedFullName: string;
  signedInAt: string;
}

export type AuthServiceErrorCode =
  | "ACCOUNT_ALREADY_EXISTS"
  | "INVALID_CREDENTIALS"
  | "INVALID_INPUT"
  | "STORAGE_DATA_INVALID";

export class AuthServiceError extends Error {
  constructor(
    public readonly code: AuthServiceErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "AuthServiceError";
  }
}

export interface AuthService {
  signUp(credentials: AuthCredentials): Promise<void>;
  login(credentials: AuthCredentials): Promise<AuthSession>;
  getCurrentSession(): Promise<AuthSession | null>;
  logout(): Promise<void>;
}
