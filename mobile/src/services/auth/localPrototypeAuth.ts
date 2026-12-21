import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import {
  AuthServiceError,
  type AuthCredentials,
  type AuthService,
  type AuthSession,
} from "./types";

export const PROTOTYPE_MODE = true;

// TODO: Replace prototype account/session storage with backend auth and expo-secure-store.
const ACCOUNTS_STORAGE_KEY = "@skinscan-lk/prototype-accounts-v1";
const SESSION_STORAGE_KEY = "@skinscan-lk/prototype-session-v1";
const MINIMUM_PASSWORD_LENGTH = 8;

interface PrototypeAccount {
  fullName: string;
  normalizedFullName: string;
  passwordSalt: string;
  passwordHash: string;
  createdAt: string;
}

function normalizeFullName(fullName: string): string {
  return fullName.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isPrototypeAccount(value: unknown): value is PrototypeAccount {
  return (
    isRecord(value) &&
    typeof value.fullName === "string" &&
    typeof value.normalizedFullName === "string" &&
    typeof value.passwordSalt === "string" &&
    typeof value.passwordHash === "string" &&
    typeof value.createdAt === "string"
  );
}

function isAuthSession(value: unknown): value is AuthSession {
  return (
    isRecord(value) &&
    value.active === true &&
    typeof value.fullName === "string" &&
    typeof value.normalizedFullName === "string" &&
    typeof value.signedInAt === "string"
  );
}

async function readAccounts(): Promise<PrototypeAccount[]> {
  const storedValue = await AsyncStorage.getItem(ACCOUNTS_STORAGE_KEY);
  if (storedValue === null) {
    return [];
  }

  let parsedValue: unknown;
  try {
    parsedValue = JSON.parse(storedValue);
  } catch {
    throw new AuthServiceError(
      "STORAGE_DATA_INVALID",
      "Stored prototype account data is not valid JSON.",
    );
  }

  if (!Array.isArray(parsedValue) || !parsedValue.every(isPrototypeAccount)) {
    throw new AuthServiceError(
      "STORAGE_DATA_INVALID",
      "Stored prototype account data has an invalid shape.",
    );
  }

  return parsedValue;
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

async function hashPassword(password: string, salt: string): Promise<string> {
  // Prototype-only salted SHA-256; replace with backend Argon2id/bcrypt before production.
  return Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    `${salt}:${password}`,
  );
}

function validateCredentials({ fullName, password }: AuthCredentials): {
  fullName: string;
  normalizedFullName: string;
} {
  const trimmedFullName = fullName.trim().replace(/\s+/g, " ");
  if (!trimmedFullName || password.length < MINIMUM_PASSWORD_LENGTH) {
    throw new AuthServiceError(
      "INVALID_INPUT",
      "A full name and a password of at least 8 characters are required.",
    );
  }

  return {
    fullName: trimmedFullName,
    normalizedFullName: normalizeFullName(trimmedFullName),
  };
}

export async function signUpLocal({
  fullName,
  password,
}: AuthCredentials): Promise<void> {
  const validated = validateCredentials({ fullName, password });
  const accounts = await readAccounts();

  if (
    accounts.some(
      (account) => account.normalizedFullName === validated.normalizedFullName,
    )
  ) {
    throw new AuthServiceError(
      "ACCOUNT_ALREADY_EXISTS",
      "An account with this full name already exists on this device.",
    );
  }

  const passwordSalt = toHex(await Crypto.getRandomBytesAsync(16));
  const passwordHash = await hashPassword(password, passwordSalt);
  const account: PrototypeAccount = {
    ...validated,
    passwordSalt,
    passwordHash,
    createdAt: new Date().toISOString(),
  };

  await AsyncStorage.setItem(
    ACCOUNTS_STORAGE_KEY,
    JSON.stringify([...accounts, account]),
  );
}

export async function loginLocal({
  fullName,
  password,
}: AuthCredentials): Promise<AuthSession> {
  const validated = validateCredentials({ fullName, password });
  const accounts = await readAccounts();
  const account = accounts.find(
    (candidate) =>
      candidate.normalizedFullName === validated.normalizedFullName,
  );

  if (
    !account ||
    (await hashPassword(password, account.passwordSalt)) !==
      account.passwordHash
  ) {
    throw new AuthServiceError(
      "INVALID_CREDENTIALS",
      "The full name or password is incorrect.",
    );
  }

  const session: AuthSession = {
    active: true,
    fullName: account.fullName,
    normalizedFullName: account.normalizedFullName,
    signedInAt: new Date().toISOString(),
  };
  await AsyncStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  return session;
}

export async function getCurrentSession(): Promise<AuthSession | null> {
  const storedValue = await AsyncStorage.getItem(SESSION_STORAGE_KEY);
  if (storedValue === null) {
    return null;
  }

  let parsedValue: unknown;
  try {
    parsedValue = JSON.parse(storedValue);
  } catch {
    throw new AuthServiceError(
      "STORAGE_DATA_INVALID",
      "Stored prototype session data is not valid JSON.",
    );
  }

  if (!isAuthSession(parsedValue)) {
    throw new AuthServiceError(
      "STORAGE_DATA_INVALID",
      "Stored prototype session data has an invalid shape.",
    );
  }

  return parsedValue;
}

export async function logoutLocal(): Promise<void> {
  await AsyncStorage.removeItem(SESSION_STORAGE_KEY);
}

export const localPrototypeAuth: AuthService = {
  signUp: signUpLocal,
  login: loginLocal,
  getCurrentSession,
  logout: logoutLocal,
};
