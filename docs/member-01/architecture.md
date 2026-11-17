
# NUWERAA – Member 01 Architecture

**Developer:** Ishara Kariyawasam  
**Team:** SMIST  
**Role:** Member 01  
**Version:** 1.0 – Initial Design

## 1. Module Name

Identity, Access, Organization and Tenant Lifecycle

## 2. Purpose

This module manages customer identity, authentication, authorization, organization structure, platform operator identity, and tenant lifecycle management.

## 3. Technology Stack

- Frontend: React and TypeScript
- Backend: NestJS
- Architecture: Modular Monolith
- API: REST
- Database: PostgreSQL
- ORM: Prisma
- Authentication: Secure JWT/session-based authentication
- MFA: Authenticator-app TOTP

## 4. Main Functional Modules

### 4.1 Customer Identity
- User registration through invitation
- Login and logout
- Password management
- MFA enrollment and verification
- Account recovery

### 4.2 Authorization
- Role management
- Permission management
- Scope management
- Backend API authorization
- Database query-level access control

### 4.3 Organization Management
- Organization management
- Dynamic OrganizationUnit hierarchy
- Team management
- Team membership
- Membership and transfer history

### 4.4 Platform Identity
- Platform Super Admin
- Support Agent
- Operations Agent
- Platform operator invitations
- Platform operator MFA

### 4.5 Tenant Management
- Tenant onboarding
- Tenant provisioning
- Tenant lifecycle management
- Tenant access gating
- Deletion request and approval workflow

## 5. Architectural Principles

- Follow a Modular Monolith architecture.
- Keep customer and platform identity boundaries separate.
- Enforce Role + Scope + Permission authorization.
- Never trust client-supplied tenant identifiers.
- Maintain organization and membership history.
- Enforce tenant isolation at API and database query levels.
- Record sensitive operations in audit logs.

## 6. Organization Hierarchy

Organization
  → OrganizationUnit (Parent / Child)
    → Team

## 7. Tenant Lifecycle

PENDING
  → PROVISIONING
    → ACTIVE
      → SUSPENDED
        → DEACTIVATED

Provisioning failures are handled separately as operational errors.

## 8. Module Ownership

Member 01 owns:
- Customer identity and authentication
- Customer authorization
- Organization and team administration
- Platform operator identity
- Tenant lifecycle and access gating
- Deletion authorization workflow

## 9. External Dependencies

- Member 02: Support and recovery case workflow
- Member 03: Subscription eligibility information
- Member 04: Audit event visibility and reporting integration
- Member 05: Shared AI adapter and operational health integration

## 10. Pending Architecture Decisions

- Final Prisma schema ownership and consolidation strategy
- Shared database migration workflow
- Customer organization to tenant mapping
- Platform operator authentication integration

These decisions must be reviewed before implementation.
