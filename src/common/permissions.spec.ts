import { Reflector } from '@nestjs/core';
import { UserRole } from '../users/schemas/user.schema';
import { PermissionsGuard } from './guards/permissions.guard';
import { Permission, permissionsOf } from './permissions';

describe('permissionsOf', () => {
    it("réserve la gestion de l'équipe à l'administrateur", () => {
        const allowed = Object.values(UserRole).filter((role) => permissionsOf(role).includes(Permission.TEAM_MANAGE));
        expect(allowed).toEqual([UserRole.ADMIN]);
    });

    it("n'accorde rien à un client ni à un rôle inconnu", () => {
        expect(permissionsOf(UserRole.CLIENT)).toEqual([]);
        expect(permissionsOf('inconnu')).toEqual([]);
        expect(permissionsOf(undefined)).toEqual([]);
    });
});

describe('PermissionsGuard', () => {
    const check = (role: UserRole | undefined, required?: Permission[]) => {
        const guard = new PermissionsGuard({ getAllAndOverride: () => required } as unknown as Reflector);
        const context: any = {
            getHandler: () => null,
            getClass: () => null,
            switchToHttp: () => ({ getRequest: () => ({ user: role && { role } }) }),
        };
        return () => guard.canActivate(context);
    };

    it('accepte si une seule des permissions demandées est présente', () => {
        expect(check(UserRole.EDITOR, [Permission.ORDERS_MANAGE, Permission.CATALOG_MANAGE])()).toBe(true);
    });

    it('refuse sans la permission, sans utilisateur ou sans permission déclarée', () => {
        expect(check(UserRole.EDITOR, [Permission.ORDERS_MANAGE])).toThrow();
        expect(check(undefined, [Permission.ORDERS_MANAGE])).toThrow();
        expect(check(UserRole.ADMIN, undefined)).toThrow();
    });
});
