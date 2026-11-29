import { pgTable, serial, varchar } from "drizzle-orm/pg-core";

export const permissions=pgTable("permission",{
    id:serial("id").primaryKey(),
    name:varchar("name",{length:40}).notNull().unique()
});

export type Permissions=typeof permissions.$inferSelect;
export type NewPermissions=typeof permissions.$inferInsert;