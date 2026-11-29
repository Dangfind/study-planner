import { users, usersProfile } from "./users.js"

import { permissions } from "./permission.js"
import { relations } from "drizzle-orm"
import { rolePermission } from "./rolePermission.js"
import { roles } from "./roles.js"

export const usersRelations=relations(users,({one})=>({
    profile:one(usersProfile),
    role:one(roles,{
        fields:[users.roleId],
        references:[roles.id]
    })
}))

export const userProfileRelations=relations(usersProfile,({one})=>({
    user:one(users,{
        fields:[usersProfile.userId],
        references:[users.id]
    })
}))

export const rolesRelation=relations(roles,({many})=>({
    user:many(users),
    permissions:many(rolePermission)
}))

export const rolePermissionRelations=relations(rolePermission,({one})=>({
    role:one(roles,{
        fields:[rolePermission.roleId],
        references:[roles.id]
    }),
    permission:one(permissions,{
        fields:[rolePermission.permissionId],
        references:[permissions.id]
    })
}))