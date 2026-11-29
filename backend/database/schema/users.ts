import {boolean, integer, pgTable, text, timestamp, uniqueIndex, uuid, varchar} from "drizzle-orm/pg-core";

import { roles } from "./roles.js";
import { sql } from "drizzle-orm";

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    roleId:integer("role_id").notNull().references(()=>roles.id),
    email: varchar("email", { length: 255 }).notNull(),
    passwordHash: text("password_hash"),
    isVerified: boolean("is_verified").default(false).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull()
  },
  (t) => [uniqueIndex("users_email_lower_idx").on(sql`lower(${t.email})`)]
);

export const usersProfile=pgTable(
    "profiles",
    {
    userId:uuid("user_id").primaryKey().references(()=>users.id,{onDelete:"cascade"}),
    userName:varchar("user_name",{length:30}),
    avatarUrl:text("avatar_url"),
    phone:varchar("phone",{length:20})
})

export type User=typeof users.$inferInsert;
export type NewUser=typeof users.$inferInsert;
export type Profile=typeof usersProfile.$inferInsert;
export type NewProfile=typeof usersProfile.$inferInsert;