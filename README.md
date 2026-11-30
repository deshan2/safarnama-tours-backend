# Safarnama Tours — Backend API

NestJS 11 + TypeScript + Prisma 7.10.1 + PostgreSQL backend for the Safarnama Tours internship project. This implementation targets the supplied 17-page requirements PDF and the existing frontend-v2 API boundary.

## Important database safety

The supplied Prisma schema and both existing migrations are retained byte-for-byte. No schema changes or new migrations were added. Do not run `prisma migrate dev` against the internship database. Use `npm run prisma:validate` and `npm run prisma:generate` to validate and regenerate the client from the existing schema. Apply migrations only if your supervisor explicitly confirms the target database is not already migrated.

## Setup

1. Use Node.js 22 LTS or newer and PostgreSQL.
2. Run `npm install` inside `backend`.
3. Copy `.env.example` to `.env` and set `DATABASE_URL` plus three different random JWT secrets (at least 32 characters each).
4. Set `CORS_ORIGINS` to the frontend origin(s), comma-separated. Local frontend-v2 default: `http://localhost:3000`.
5. Run `npm run prisma:validate` and `npm run prisma:generate`.
6. To bootstrap the first Super Admin, set `SUPER_ADMIN_EMAIL` and a unique `SUPER_ADMIN_PASSWORD` (12+ characters) in `.env`, then run `npm run prisma:seed`. The seed upserts roles, permissions and localized notification templates. It assigns the bootstrap account but does not reset an existing admin password.
7. Start with `npm run start:dev`.
8. Open `http://localhost:3001/api/docs`; health check: `http://localhost:3001/api/health`.

Never commit `.env`, uploaded private documents, or production credentials.

## Main API groups

- Authentication: `/api/auth/*` (register, email/phone login, refresh rotation, logout, change password, forgot/reset password, email verification, current user).
- Public website: `/api/home`, `/api/explore`, `/api/search`, `/api/destinations`, `/api/tours`, `/api/guides`, `/api/blog`, `/api/faq`, `/api/reviews`, `/api/pages/:slug`, `/api/banners`, `/api/gallery`, `/api/offers`, `/api/visa-info`, `/api/languages`, `/api/currencies`, `/api/currencies/rates`, `/api/translations/:locale`.
- Lead capture: `/api/enquiries`, `/api/contact`, `/api/plan-my-trip`, `/api/newsletter/subscribe`, `/api/newsletter/unsubscribe`, authenticated `/api/guide-applications`.
- Booking and customer portal: `/api/bookings/*`, `/api/account/*` (profile, bookings, saved travellers, package wishlist/compare, private documents, support, visa requests, notifications, cancellation requests).
- Payments: Safepay card checkout `/api/payments/safepay/checkout`; JazzCash Mobile Account `/api/payments/jazzcash/checkout`; bank transfer and pay-at-office `/api/payments/manual-transfer`; status polling `/api/payments/:id/status`; callbacks `/api/payments/webhooks/safepay` and `/api/payments/webhooks/jazzcash`; refunds `/api/account/refunds` and `/api/admin/refunds`.
- Documents: authenticated invoice, voucher, itinerary and payment receipt PDFs under `/api/account/...`.
- Admin: `/api/admin/dashboard/overview`, generic CRUD under `/api/admin/resources/:resource`, dedicated bookings/payments/refunds/reports, staff role assignment, support replies and media library.
- Media: public media is served from `/uploads/...`. Passport, visa and bank receipt files are stored under a private directory and are only served through authenticated owner/admin download routes.

## Authentication and security

Send `Authorization: Bearer <accessToken>` for protected routes. Refresh tokens are returned at login/register, stored as hashes server-side, rotated on refresh and revoked on logout/password change. Do not store access tokens in URLs. Global DTO validation rejects unknown fields. The API uses Helmet, CORS allowlisting, rate limiting, request IDs, structured errors, logging, and permission checks.

## RBAC

Expected staff roles: Super Admin, Manager, Sales / Booking Agent, Accounts, Content Editor and Guide. Role/permission records are seeded from the existing seed script. Staff users receive roles through `POST /api/admin/staff/:userId/roles`; Super Admin can manage the role-permission matrix through the admin role resources. Generic admin resources are permission-gated, field-allowlisted, audited, searchable, paginated and exportable as CSV/XLSX. Soft delete is used where the existing schema has `deletedAt`; tables without that field cannot be soft-deleted without changing the database.

## Booking and payment rules

- Booking creation reserves seats with a 30-minute hold scoped to that booking.
- Availability accounts for confirmed seats and active unexpired holds.
- International tour bookings require passport number and expiry; passport expiry must be at least six months after departure.
- Coupon validity, minimum spend, usage limit and per-customer limit are checked inside the booking transaction.
- Totals are calculated server-side; client-supplied totals are ignored. Initial payment minimum defaults to 30% (`MIN_BOOKING_DEPOSIT_PERCENT`) and tax defaults to 0% (`DEFAULT_TAX_RATE`). Confirm both business values with the company before production.
- Payment confirmation, booking balance, installment status, invoice and voucher updates run transactionally. A payment received after an expired hold is not silently confirmed; it requires manual reconciliation.
- Safepay hosted card checkout uses the official Node core SDK, signed SHA-512 webhook verification, amount/currency reconciliation and status polling.
- JazzCash Mobile Account uses its hosted redirect form and HMAC-SHA256 response verification. The integrity-hash routine has deterministic unit coverage.
- Manual bank transfer receipts are private uploads and require staff approval. Pay-at-office payments require staff confirmation.

## External providers and remaining company inputs

SMTP email is implemented when credentials are configured. SMS and WhatsApp use configurable HTTP adapters and localized templates (English, Urdu, Arabic). reCAPTCHA is enforced when a production secret is configured; production startup rejects missing reCAPTCHA configuration for enquiry forms.

Safepay and JazzCash checkout flows are implemented, but sandbox/production credentials, callback allowlisting and merchant onboarding are company-provided. Easypaisa is not enabled: the current merchant API guide, credentials and signature/callback contract must be supplied by the company before implementing and validating that rail. PayFast is not configured. No live payment can be claimed until sandbox end-to-end tests pass with the company's merchant accounts.

## Existing-schema limitations (no database changes made)

- The existing `Wishlist` model supports package wishlists but has no destination relation, so persistent destination wishlisting is not implemented.
- The existing `Review` model has moderation fields but no admin-reply field/model, so review approval/feature/hide works; threaded business replies require a schema extension approved by the company.
- Some existing tables do not contain `deletedAt`; those records use hard deletion where the schema provides no soft-delete column.

## Verification

Run `npm test`, `npm run test:e2e`, `npm run prisma:validate`, and `npm run build` after installing dependencies and configuring a disposable test database. The e2e bootstrap requires a reachable test database. Do not report a test as passed unless it has been executed against the target environment.
