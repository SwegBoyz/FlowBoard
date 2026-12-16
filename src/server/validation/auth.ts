import { z } from "zod";
export const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
const passwordInput = z.string().min(1).max(128);
export const newPassword = passwordInput.min(12, "Use at least 12 characters.");
export const credentials = z.object({ email, password: passwordInput });
export const registration = z.object({
  name: z.string().trim().min(1).max(80),
  email,
  password: newPassword,
});
export const passwordChange = z.object({
  currentPassword: passwordInput,
  password: newPassword,
});
