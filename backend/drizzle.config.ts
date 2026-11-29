import "dotenv/config";

import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./database/schema/index.ts",
  out: "./database/migrations",
  dialect: "postgresql", // Đổi thành "mysql" hoặc "sqlite" nếu DB của bạn khác
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
});