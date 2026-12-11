# Module 1 - Accounts and Access Control

## Implemented functionality

- PostgreSQL user schema with UUID identifiers.
- Candidate registration.
- Secure password hashing using bcrypt with 12 rounds.
- JWT authentication using HS256.
- Access tokens valid for 15 minutes.
- Role-based authorization middleware.
- Administrator and assessor CLI provisioning.
- Account deactivation enforcement.
- Authentication rate limiting.
- Swagger/OpenAPI documentation.
- Automated and PostgreSQL integration tests.

## API endpoints

| Method | Endpoint                  | Access        |
| ------ | ------------------------- | ------------- |
| POST   | /api/v1/accounts/register | Public        |
| POST   | /api/v1/accounts/login    | Public        |
| GET    | /api/v1/accounts/profile  | Authenticated |

## Roles

- candidate
- assessor
- admin

Public registration creates candidate accounts only.

## Local development

The isolated Module 1 database is skills_assessment_accounts.

Apply migrations:

    DB_NAME=skills_assessment_accounts npm run db:migrate

Start the API:

    DB_NAME=skills_assessment_accounts npm run dev

Run tests:

    npm test
    npm run test:db

## Environment variables

JWT_SECRET must contain at least 64 characters.
JWT_EXPIRES_IN defaults to 15m.

Never commit actual credentials or JWT secrets.

## Integration contract

Protected routes must use authenticate middleware.

Role-restricted routes must additionally use authorize middleware.

The authenticated user is available through req.user.
User identifiers are PostgreSQL UUIDs.

Authorization checks use the current database role and account status.

## Privileged provisioning

The account:create command requires trusted operator access.

Required environment variables:

- ACCOUNT_NAME
- ACCOUNT_EMAIL
- ACCOUNT_PASSWORD
- ACCOUNT_ROLE

Allowed privileged roles are admin and assessor.

## Verification

- 85 automated tests passed locally, including PostgreSQL integration.
- 16 separate live authentication checks passed.
- Formatting and ESLint passed.
- No dependency vulnerabilities were reported in the previous audit.

## Outstanding requirements and limitations

- Original F08 requirements require stakeholder confirmation.
- GitHub Actions execution requires remote verification.
- Refresh tokens, password recovery and email verification are not implemented.
- Account administration APIs are not implemented.
- Rate limiting uses single-instance memory storage.
- Production reverse proxy configuration requires validation.
- OpenAPI response schemas require further enrichment.
- Module 2 must integrate authentication and authorization.
- Local development databases must be reconciled after branch integration.
- Production deployment and HTTPS verification remain pending.
