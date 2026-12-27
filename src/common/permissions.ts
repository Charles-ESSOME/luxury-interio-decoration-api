import { UserRole } from '../users/schemas/user.schema';

export enum Permission {
    DASHBOARD_VIEW = 'dashboard.view',
    CATALOG_MANAGE = 'catalog.manage',
    ORDERS_MANAGE = 'orders.manage',
    BOOKINGS_MANAGE = 'bookings.manage',
    CONTENT_MANAGE = 'content.manage',
    COUPONS_MANAGE = 'coupons.manage',
    REFERRALS_MANAGE = 'referrals.manage',
    USERS_VIEW = 'users.view',
    USERS_MANAGE = 'users.manage',
    TEAM_MANAGE = 'team.manage',
}

/** Seule source des droits : l'admin reçoit cette liste à la connexion et s'y adapte. */
const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
    [UserRole.CLIENT]: [],
    [UserRole.ADMIN]: Object.values(Permission),
    [UserRole.MANAGER]: Object.values(Permission).filter((p) => p !== Permission.TEAM_MANAGE),
    [UserRole.SALES]: [Permission.ORDERS_MANAGE, Permission.BOOKINGS_MANAGE, Permission.USERS_VIEW],
    [UserRole.EDITOR]: [Permission.CATALOG_MANAGE, Permission.CONTENT_MANAGE],
};

export function permissionsOf(role?: string): Permission[] {
    return ROLE_PERMISSIONS[role as UserRole] ?? [];
}

export function hasPermission(user: { role?: string } | undefined, permission: Permission): boolean {
    return permissionsOf(user?.role).includes(permission);
}
