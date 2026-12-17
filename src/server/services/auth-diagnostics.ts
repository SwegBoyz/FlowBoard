import { databaseErrorCodes } from "../db/error-codes.ts";
type RegistrationStep = "rate-limit" | "password-hash" | "create-user";
export function registrationDiagnostic(step: RegistrationStep, error: unknown) {
  return {
    event: "registration.failed",
    step,
    codes: databaseErrorCodes(error),
  };
}
