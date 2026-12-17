type RegistrationStep = "rate-limit" | "password-hash" | "create-user";
export function registrationDiagnostic(step: RegistrationStep, error: unknown) {
  const codes = new Set<string>();
  // Only controlled error codes are logged. Database messages can contain inputs.
  function collect(value: unknown, depth: number) {
    if (!value || typeof value !== "object" || depth > 4) return;
    const record = value as Record<string, unknown>;
    for (const key of ["code", "originalCode"])
      if (
        typeof record[key] === "string" &&
        /^(P\d{4}|[0-9A-Z]{5})$/.test(record[key])
      )
        codes.add(record[key]);
    for (const key of ["cause", "meta", "driverAdapterError"])
      collect(record[key], depth + 1);
  }
  collect(error, 0);
  return { event: "registration.failed", step, codes: [...codes] };
}
