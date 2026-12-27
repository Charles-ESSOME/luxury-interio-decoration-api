import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator';
import { hasPermission, Permission } from '../permissions';

@Injectable()
export class PermissionsGuard implements CanActivate {
    constructor(private reflector: Reflector) { }

    canActivate(context: ExecutionContext): boolean {
        const required = this.reflector.getAllAndOverride<Permission[]>(
            PERMISSIONS_KEY,
            [context.getHandler(), context.getClass()],
        );
        // Une route protégée par ce guard sans permission déclarée est un oubli : on refuse.
        const { user } = context.switchToHttp().getRequest();
        if (!required?.some((p) => hasPermission(user, p))) {
            throw new ForbiddenException("Vous n'avez pas les droits nécessaires pour cette action");
        }
        return true;
    }
}
