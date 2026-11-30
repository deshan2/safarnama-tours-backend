# Original PDF coverage matrix

| PDF scope | Implementation | Status / constraint |
|---|---|---|
| Authentication and customer accounts | `modules/auth`, `modules/customer-portal` | Register, email/phone login, JWT access, hashed rotating refresh tokens, logout, change password, email verification, reset password, profile, saved travellers, documents |
| Public destinations and translations | `modules/public`, `modules/admin` | Published list/detail, search, explore map data, language and translation endpoints; admin CRUD via resource registry |
| Tour packages, itinerary, hotels, FAQs, prices, departures | `modules/public`, `modules/admin` | Public details and filters; admin CRUD for packages and child resources |
| Booking workflow | `modules/bookings` | Transactional booking, per-booking 30-minute seat hold, capacity accounting, traveller/passport validation, coupons, manual admin booking, traveller updates, status history and cancellation review |
| Payments | `modules/payments` | Safepay hosted card checkout + signed webhook/polling; JazzCash Mobile Account hosted form + HMAC-SHA256 response validation; bank transfer receipt approval; pay-at-office confirmation |
| Easypaisa / PayFast | Provider integration boundary | Easypaisa requires current merchant API guide, credentials and callback-signature contract; PayFast not configured. No live provider test claimed. |
| Invoices, vouchers, receipts and itinerary | `modules/bookings/booking-documents.service.ts`, `modules/payments/payment-documents.controller.ts` | Authenticated invoice, fully-paid voucher, itinerary and payment-receipt PDFs |
| CRM and enquiries | `modules/public`, `modules/admin` | Contact/trip-planner enquiries, source/campaign attribution, reCAPTCHA, staff email notification, assignment and status pipeline |
| Guides | `modules/public`, `modules/guides`, `modules/admin` | Public guide listing, guide applications, authenticated own profile and assigned departures |
| Blog and CMS | `modules/public`, `modules/admin` | Published posts/pages, categories, translations, blog comments moderation |
| Reviews | `modules/public`, `modules/admin` | Review submission requires a completed booking; admin approve/feature/hide. Existing schema has no admin-reply model/field. |
| Coupons and offers | `modules/bookings`, `modules/admin` | Coupon validity, minimum spend, usage/per-user limits; offers endpoint and admin CRUD |
| Visa tracking | `modules/public`, `modules/customer-portal`, `modules/media`, `modules/admin` | Visa info, requests, private document upload/download, admin status tracking |
| Staff, roles and permissions | `modules/auth`, `modules/admin`, `prisma/seed` | Six staff roles, role/permission matrix CRUD, staff role assignment, protected admin resources |
| Dashboard | `modules/dashboard` | Customer/content/booking metrics, today bookings, pending payments, currency-separated revenue, enquiries, tickets, upcoming departures, top packages and trends |
| Reports | `modules/reports` | Date-filtered sales/booking reports, currency-separated totals, package/destination/month/staff breakdown, CSV and XLSX export |
| Notifications | `modules/notifications`, `integrations` | In-app notifications; localized email/SMS/WhatsApp templates; payment/departure/review reminders when provider configuration exists |
| Media library | `modules/media` | Authenticated upload, image resize/compression, crop, alt text/folder metadata, soft delete; public media separated from private customer documents |
| Settings and activity log | `modules/admin` | Settings, currencies, languages, exchange rates, notification templates and audit logs |
| Customer wishlist and comparison | `modules/customer-portal`, `modules/public` | Package wishlist and package compare for account/guest. Existing schema has no destination-wishlist relation. |
| Customer support | `modules/customer-portal`, `modules/admin` | Tickets, replies, private attachments, staff responses and status management |
| Payment / departure reminders | `modules/notifications/booking-maintenance.service.ts` | 14/7/3-day installment and outstanding-balance reminders, 3-day departure reminder, post-trip review request |
| Security / API documentation | `main.ts`, `common`, Swagger | DTO whitelist, RBAC, rate limits, Helmet, CORS, request IDs, structured error responses and `/api/docs` |

## Database preservation

The original `schema.prisma` and both existing migrations are preserved unchanged. Limitations above are intentionally documented rather than silently changing the supplied database design.
