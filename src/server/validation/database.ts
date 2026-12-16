import { z } from "zod";

export const databaseUrlSchema = z.url({
  protocol: /^postgres(?:ql)?$/,
  hostname: /.+/,
  error: "DATABASE_URL must be a PostgreSQL connection URL.",
});
