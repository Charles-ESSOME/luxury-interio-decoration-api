import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { AuditAction } from '../audit/schemas/audit-log.schema';
import { UserRole } from './schemas/user.schema';
import { UsersAdminService } from './users-admin.service';

const ID = { admin: 'a'.repeat(24), manager: 'b'.repeat(24), client: 'c'.repeat(24), invited: 'd'.repeat(24) };

function build() {
    const make = (id: string, role: UserRole, extra = {}) => {
        const data: any = { _id: id, role, email: `${role}@example.com`, isActive: true, profile: { firstName: 'Ada' }, passwordHash: 'secret', ...extra };
        return { ...data, toObject: () => ({ ...data }) };
    };
    const users: Record<string, any> = {
        [ID.admin]: make(ID.admin, UserRole.ADMIN),
        [ID.manager]: make(ID.manager, UserRole.MANAGER),
        [ID.client]: make(ID.client, UserRole.CLIENT),
        [ID.invited]: make(ID.invited, UserRole.CLIENT, { invitedAt: new Date() }),
    };
    const query = (value: any) => {
        const q: any = { exec: () => Promise.resolve(value) };
        for (const name of ['select', 'sort', 'skip', 'limit', 'lean']) q[name] = () => q;
        return q;
    };
    const userModel: any = {
        find: jest.fn(() => query([])),
        countDocuments: jest.fn(() => Promise.resolve(0)),
        exists: jest.fn(() => Promise.resolve(null)),
        create: jest.fn((data) => Promise.resolve(make('e'.repeat(24), data.role, data))),
        findById: (id: string) => query(users[id] ?? null),
        findByIdAndUpdate: jest.fn((id: string, update: any) => query(make(id, update.$set?.role ?? users[id].role, update.$set))),
    };
    const auth: any = { issuePasswordToken: jest.fn(() => Promise.resolve('jeton')) };
    const mails: any = {
        sendPasswordReset: jest.fn(() => Promise.resolve(true)),
        sendAccountInvitation: jest.fn(() => Promise.resolve(false)),
        passwordUrl: (token: string) => `https://site/reset?token=${token}`,
    };
    const audit: any = { record: jest.fn() };
    const none: any = {};
    const service = new UsersAdminService(userModel, none, none, none, auth, mails, audit, { get: () => 'https://admin' } as any);
    return { service, users, userModel, mails, audit, admin: users[ID.admin], manager: users[ID.manager] };
}

describe('UsersAdminService', () => {
    it("cache les comptes de l'équipe à un gérant", async () => {
        const { service, manager, userModel } = build();
        await expect(service.updateStatus(manager, ID.admin, false)).rejects.toThrow(NotFoundException);
        await expect(service.sendAccessLink(manager, ID.admin)).rejects.toThrow(NotFoundException);
        await service.list(manager, { role: UserRole.ADMIN }, 1, 20);
        expect(userModel.find.mock.calls[0][0].$and).toContainEqual({ role: UserRole.CLIENT });
    });

    it("empêche un gérant de créer un membre de l'équipe", async () => {
        const { service, manager, userModel } = build();
        const dto = { email: 'x@example.com', firstName: 'X', lastName: 'Y', role: UserRole.ADMIN };
        await expect(service.create(manager, dto)).rejects.toThrow(ForbiddenException);
        expect(userModel.create).not.toHaveBeenCalled();
    });

    it('interdit de changer son propre rôle ou statut', async () => {
        const { service, admin, userModel } = build();
        await expect(service.updateRole(admin, ID.admin, UserRole.CLIENT)).rejects.toThrow(ForbiddenException);
        await expect(service.updateStatus(admin, ID.admin, false)).rejects.toThrow(ForbiddenException);
        expect(userModel.findByIdAndUpdate).not.toHaveBeenCalled();
    });

    it('note le changement de rôle dans le journal', async () => {
        const { service, admin, audit } = build();
        await service.updateRole(admin, ID.client, UserRole.SALES);
        expect(audit.record).toHaveBeenCalledWith(admin, AuditAction.USER_ROLE_CHANGED, expect.anything(), { from: 'client', to: 'sales' });
    });

    it('ferme les sessions à la suspension', async () => {
        const { service, manager, userModel } = build();
        await service.updateStatus(manager, ID.client, false, 'Impayés');
        expect(userModel.findByIdAndUpdate.mock.calls[0][1].$set).toMatchObject({
            isActive: false, suspendedReason: 'Impayés', sessionsRevokedAt: expect.any(Date),
        });
    });

    it("ne renvoie jamais à l'équipe le lien de réinitialisation d'un compte existant", async () => {
        const { service, admin } = build();
        await expect(service.sendAccessLink(admin, ID.client)).resolves.toEqual({ emailSent: true });
    });

    it("donne le lien d'une invitation, même si l'e-mail n'est pas parti", async () => {
        const { service, admin } = build();
        await expect(service.sendAccessLink(admin, ID.invited)).resolves.toEqual({
            emailSent: false, activationUrl: 'https://site/reset?token=jeton',
        });
    });

    it('refuse un e-mail déjà utilisé et ne renvoie pas le mot de passe haché', async () => {
        const { service, admin, userModel } = build();
        const dto = { email: 'x@example.com', firstName: 'X', lastName: 'Y', role: UserRole.EDITOR };
        const { user } = await service.create(admin, dto);
        expect(user).not.toHaveProperty('passwordHash');
        userModel.exists.mockResolvedValueOnce({ _id: 'x' });
        await expect(service.create(admin, dto)).rejects.toThrow(ConflictException);
    });

    it('neutralise les formules dans le CSV sans toucher aux téléphones', async () => {
        const { service, admin, userModel } = build();
        const q = { sort: () => q, limit: () => q, lean: () => q, exec: () => Promise.resolve([
            { email: 'a@b.c', role: 'client', isActive: true, profile: { firstName: '=HYPERLINK("x")', phone: '+237 611 11 11 11' } },
        ]) };
        userModel.find.mockReturnValueOnce(q);
        const csv = await service.exportCsv(admin, {});
        expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
        expect(csv).toContain('"+237 611 11 11 11"');
    });
});
