import { integer, pgTable, serial } from "drizzle-orm/pg-core";

import { permissions } from "./permission.js";
import { roles } from "./roles.js";

export const rolePermission=pgTable(
    "role_permission",
    {
        id:serial("id").primaryKey(),
        roleId:integer("role_id")
        .notNull()
        .references(()=>roles.id,{
            onDelete:"cascade"
        }),
        permissionId:integer("permission.id")
            .notNull()
            .references(()=>permissions.id,{
                onDelete:"cascade"
            })
    }
)

export type RolePermission=typeof rolePermission.$inferSelect;
export type NewRolePermission=typeof rolePermission.$inferInsert;