# API integration contract

Base URL: `http://localhost:3001/api`

Successful JSON responses are wrapped as `{ success: true, data: ... }`. Errors use `{ success: false, statusCode, message, path, timestamp }`. Protected routes require `Authorization: Bearer <accessToken>`. Binary PDF/CSV/XLSX downloads are returned directly.

## Auth
- `POST /auth/register` — `{ firstName, lastName, email, phone?, password, preferredLocale?, preferredCurrency? }`
- `POST /auth/login` — `{ identifier }` or `{ email }` or `{ phone }`, plus `password`
- `POST /auth/refresh` — `{ refreshToken }` (rotates refresh token)
- `POST /auth/logout` — `{ refreshToken }`
- `POST /auth/change-password` — `{ currentPassword, newPassword }`
- `POST /auth/forgot-password` — `{ email }`
- `POST /auth/reset-password` — `{ token, password }`
- `POST /auth/verify-email` — `{ token }`
- `GET /auth/me`

## Public website
- `GET /home`, `GET /explore`, `GET /search?q=`
- `GET /destinations?page=1&limit=20&search=&region=&featured=` and `GET /destinations/:slug`
- `GET /tours?page=1&limit=20&destination=&region=&type=&minPrice=&maxPrice=&duration=&search=` and `GET /tours/:slug` (`/packages` aliases supported)
- `GET /guides`, `GET /guides/:id`, `GET /blog`, `GET /blog/:slug`, `GET /faq?locale=en`, `GET /reviews`, `GET /pages/:slug`, `GET /banners`, `GET /gallery`, `GET /offers`, `GET /visa-info`
- `GET /currencies`, `GET /currencies/rates?base=PKR`, `GET /languages`, `GET /translations/:locale`
- `POST /enquiries`, `POST /contact`, `POST /plan-my-trip`, `POST /newsletter/subscribe`, `POST /newsletter/unsubscribe`, `POST /guide-applications` (authenticated), `POST /reviews` (authenticated; completed-booking customers only)

## Booking and customer portal
- `POST /bookings` creates a pending booking and a 30-minute booking-scoped seat hold. The server calculates prices, currency conversion, add-ons, coupon discounts and tax.
- `GET /bookings/mine`, `GET /bookings/:id`
- `GET /account`, `/account/bookings`, `/account/bookings/:id`, `/account/profile`, `/account/travellers`, `/account/wishlist`, `/account/compare`, `/account/support`, `/account/notifications`, `/account/visa-requests`
- `POST /account/bookings/:id/cancellation`
- `POST /account/support/:id/messages`, `POST /account/support/:id/attachments`, `POST /account/support/:id/close`
- `GET /account/documents/:id/download`, `GET /account/visa-requests/:id/documents/:documentId/download`, and support attachment download routes are owner-checked.
- `GET /account/bookings/:id/invoice.pdf`, `/voucher.pdf`, `/itinerary.pdf`

## Payments
- `POST /payments/jazzcash/checkout` — `{ bookingId, amount, installmentId? }`; returns the JazzCash Mobile Account form POST URL and signed fields. JazzCash posts its signed result to `/payments/webhooks/jazzcash`.
- `POST /payments/safepay/checkout` — `{ bookingId, amount, installmentId? }`; returns a hosted checkout URL. Poll `/payments/:id/status`; Safepay posts signed events to `/payments/webhooks/safepay`.
- `POST /payments/installment-plan` — 2 or 3 instalments; interval 7–180 days (default 30).
- `POST /payments/manual-transfer` — `{ bookingId, amount, method?: BANK_TRANSFER|PAY_AT_OFFICE, receiptPath?, installmentId? }`; bank transfers require an owner-uploaded private receipt. Staff review at `POST /admin/payments/:id/review-receipt` with `{ approved, reason?, reconcileLate? }`; office payments are confirmed at `/admin/payments/:id/confirm-office`.
- `GET /payments/:id/status`
- `POST /account/refunds` — `{ paymentId, amount, reason }`; admin review and settlement under `/admin/refunds`.
- Payment receipts and private transfer evidence are downloaded through permission-protected routes, not public `/uploads`.

## Administration
- `GET /admin/dashboard/overview`
- Generic admin resources use `GET|POST /admin/resources/:resource`, `GET|PATCH|DELETE /admin/resources/:resource/:id`, plus `GET /admin/resources/:resource/export.csv` and `/export.xlsx`. Resource names are listed in `src/modules/admin/admin-resource.registry.ts`; each resource has explicit write-field allowlists and permission checks.
- Dedicated workflows: `/admin/bookings`, `/admin/payments`, `/admin/refunds`, `/admin/reports/*`, `/admin/support/:ticketId/messages`, `/admin/guide-applications/:id/approve`, `/admin/guide-applications/:id/reject`, `/admin/media/upload`, `/admin/media/:id/crop`.
- `POST /admin/staff/:userId/roles` assigns staff roles. The role-permission matrix can only be modified by a Super Admin.
- Private customer files are downloaded through permission-protected `/admin/customers/:userId/documents/:id/download` and `/admin/payments/:paymentId/receipt` routes.

Swagger is available at `/api/docs`; health at `/api/health`.
