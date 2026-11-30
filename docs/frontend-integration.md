# Frontend-v2 integration notes

## Base URL

Local: `http://localhost:3001/api`

Set frontend-v2 `NEXT_PUBLIC_API_URL` to `http://localhost:3001/api` and backend `CORS_ORIGINS=http://localhost:3000`.

## Response envelope

JSON success responses are wrapped as:

```json
{ "success": true, "data": {} }
```

Errors use:

```json
{ "success": false, "statusCode": 400, "message": "Validation failed", "path": "/api/...", "timestamp": "..." }
```

File/PDF and CSV/XLSX routes return binary responses, not the JSON envelope.

## Authentication

- Register/login returns `accessToken`, `refreshToken`, expiry values and safe user data.
- Add `Authorization: Bearer <accessToken>` for protected requests.
- On 401, call `POST /auth/refresh` with `{ "refreshToken": "..." }`, replace both tokens, and retry once.
- `POST /auth/logout` revokes the refresh token. `POST /auth/change-password` requires current and new passwords and revokes active refresh tokens.
- Do not send totals from the browser as authoritative values; the server calculates booking totals.

## Main frontend calls

- Home: `GET /home`
- Explore map: `GET /explore?search=&region=`
- Destination list/detail: `GET /destinations?page=1&limit=20`, `GET /destinations/:slug`
- Tour list/detail: `GET /tours?page=1&limit=20&destination=&type=&minPrice=&maxPrice=`, `GET /tours/:slug`
- Currency/language: `GET /currencies`, `GET /currencies/rates?base=PKR`, `GET /languages`, `GET /translations/en|ur|ar`
- Booking: `POST /bookings` with packageId, departureId, currency, travellers, optional addonIds/couponCode and `termsAccepted: true`
- Customer portal: `/account`, `/account/bookings`, `/account/profile`, `/account/travellers`, `/account/wishlist`, `/account/compare`, `/account/support`, `/account/visa-requests`, `/account/notifications`
- Payments: Safepay returns a checkout URL; JazzCash returns a form POST URL plus signed fields; bank transfer requires a private receipt upload first; pay-at-office is confirmed by staff.

## Private files

Customer passport/visa/payment-receipt files are not served from `/uploads`. Use authenticated download endpoints such as `/account/documents/:id/download`. Public `/uploads/...` is reserved for approved media-library assets.

## Admin resources

Generic admin resources are under `/admin/resources/:resource`. Use the `resource` keys from `src/modules/admin/admin-resource.registry.ts`. Dedicated workflows have their own routes (bookings, payments, refunds, dashboard and reports). The caller's staff role must have the corresponding permission.
