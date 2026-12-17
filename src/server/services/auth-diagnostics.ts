import { databaseErrorCodes } from "../db/error-codes.ts";
type RegistrationStep = "rate-limit" | "password-hash" | "create-user";
export function registrationDiagnostic(step: RegistrationStep, error: unknown) {
  return {
    event: "registration.failed",
    step,
    codes: databaseErrorCodes(error),
  };
}

export function sessionDiagnostic(error: unknown) {
  const causes = new Set<string>();
  const knownNames = new Set([
    "PrismaClientKnownRequestError",
    "PrismaClientUnknownRequestError",
    "PrismaClientInitializationError",
    "PrismaClientValidationError",
    "DriverAdapterError",
    "JWEDecryptionFailed",
    "JWEInvalid",
    "JWTExpired",
    "JWTInvalid",
    "JWTClaimValidationFailed",
    "TypeError",
  ]);
  function inspect(value: unknown, depth: number) {
    if (!value || typeof value !== "object" || depth > 5) return;
    const record = value as Record<string, unknown>;
    if (typeof record.name === "string" && knownNames.has(record.name))
      causes.add(record.name);
    if (record.message === "no matching decryption secret")
      causes.add("NoMatchingDecryptionSecret");
    for (const key of ["cause", "err", "meta", "driverAdapterError"])
      inspect(record[key], depth + 1);
  }
  inspect(error, 0);
  return {
    event: "session.failed",
    codes: databaseErrorCodes(error),
    causes: [...causes],
  };
}
