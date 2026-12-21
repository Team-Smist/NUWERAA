import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export interface UserContext {
  id: string;
  email: string;
  displayName: string;
  organizationId: string;
  roles: string[];
  roleAssignments: Array<{
    id: string;
    roleName: string;
    scopeType: 'ORGANIZATION' | 'UNIT' | 'TEAM';
    organizationScopeId?: string;
    unitScopeId?: string;
    teamScopeId?: string;
  }>;
}

export const CurrentUser = createParamDecorator(
  (data: keyof UserContext | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    const user = request.user;
    return data ? user?.[data] : user;
  },
);
