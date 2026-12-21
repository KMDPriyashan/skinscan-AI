import { localPrototypeAuth } from "./localPrototypeAuth";
export { PROTOTYPE_MODE } from "./localPrototypeAuth";

export { AuthServiceError } from "./types";
export type {
  AuthCredentials,
  AuthService,
  AuthServiceErrorCode,
  AuthSession,
} from "./types";

// Replace this binding with the first-party API adapter when backend auth is ready.
export const authService = localPrototypeAuth;
