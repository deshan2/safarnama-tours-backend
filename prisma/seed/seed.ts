import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client";
import { hashPassword } from "../../src/common/utils/crypto";

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
});

const prisma = new PrismaClient({ adapter });

const actions = ["view", "create", "update", "delete", "export"];

const modules = [
  "dashboard",
  "destinations",
  "tour_packages",
  "pricing_availability",
  "bookings",
  "payments_refunds",
  "customers",
  "enquiries_leads",
  "tour_guides",
  "blog_cms",
  "pages_banners",
  "reviews",
  "coupons_offers",
  "visa_tracking",
  "translations",
  "staff_roles",
  "reports",
  "notifications_templates",
  "media_library",
];

const permissionDefinitions = modules.flatMap((module) =>
  actions.map((action) => ({
    key: `${module}.${action}`,
    module,
    description: `${action} access for ${module.replaceAll("_", " ")}`,
  })),
);

// Settings and activity logs need separate permissions so Managers
// can access activity logs without receiving system-settings access.
permissionDefinitions.push(
  ...actions.map((action) => ({
    key: `settings.${action}`,
    module: "settings",
    description: `${action} access for system settings`,
  })),
  {
    key: "activity_logs.view",
    module: "activity_logs",
    description: "View system activity logs",
  },
  {
    key: "activity_logs.export",
    module: "activity_logs",
    description: "Export system activity logs",
  },
  {
    key: "tour_guides.view.own",
    module: "tour_guides",
    description: "View own guide profile",
  },
  {
    key: "tour_guides.update.own",
    module: "tour_guides",
    description: "Update own guide profile",
  },
  {
    key: "departures.view.assigned",
    module: "pricing_availability",
    description: "View assigned departures only",
  },
);

const roleDefinitions = [
  {
    name: "Super Admin",
    description: "Full access to all platform modules and settings.",
    allowed: () => true,
  },
  {
    name: "Manager",
    description: "Access to all modules except staff management and system settings.",
    allowed: (key: string) =>
      !key.startsWith("staff_roles.") && !key.startsWith("settings."),
  },
  {
    name: "Sales / Booking Agent",
    description: "Access to leads, customers, bookings and package quotations.",
    allowed: (key: string) => {
      const [module, action] = key.split(".");
      if (["enquiries_leads", "customers", "bookings"].includes(module)) {
        return ["view", "create", "update", "export"].includes(action);
      }
      if (module === "pricing_availability" || module === "tour_packages") {
        return action === "view";
      }
      return false;
    },
  },
  {
    name: "Accounts",
    description: "Access to payments, refunds, invoices and financial reports.",
    allowed: (key: string) => {
      const [module, action] = key.split(".");
      if (module === "payments_refunds") {
        return ["view", "create", "update", "export"].includes(action);
      }
      if (module === "reports") {
        return ["view", "export"].includes(action);
      }
      return (
        (module === "bookings" || module === "customers") &&
        action === "view"
      );
    },
  },
  {
    name: "Content Editor",
    description: "Manage destinations, package content, blog, pages and translations.",
    allowed: (key: string) => {
      const module = key.split(".")[0];
      return [
        "destinations",
        "tour_packages",
        "blog_cms",
        "pages_banners",
        "translations",
        "media_library",
      ].includes(module);
    },
  },
  {
    name: "Guide",
    description: "Access own guide profile and assigned departures only.",
    allowed: (key: string) =>
      [
        "tour_guides.view.own",
        "tour_guides.update.own",
        "departures.view.assigned",
      ].includes(key),
  },
];

const languages = [
  {
    code: "en",
    name: "English",
    nativeName: "English",
    direction: "LTR",
    isDefault: true,
    isActive: true,
  },
  {
    code: "ur",
    name: "Urdu",
    nativeName: "اردو",
    direction: "RTL",
    isDefault: false,
    isActive: true,
  },
  {
    code: "ar",
    name: "Arabic",
    nativeName: "العربية",
    direction: "RTL",
    isDefault: false,
    isActive: true,
  },
];

const currencies = [
  {
    code: "PKR",
    name: "Pakistani Rupee",
    symbol: "Rs",
    isDefault: true,
    isActive: true,
  },
  {
    code: "USD",
    name: "US Dollar",
    symbol: "$",
    isDefault: false,
    isActive: true,
  },
  {
    code: "AED",
    name: "UAE Dirham",
    symbol: "د.إ",
    isDefault: false,
    isActive: true,
  },
  {
    code: "EUR",
    name: "Euro",
    symbol: "€",
    isDefault: false,
    isActive: true,
  },
];

async function main() {
  console.log("Starting Safarnama database seed...");

  const permissionRecords = new Map<string, string>();

  for (const definition of permissionDefinitions) {
    const permission = await prisma.permission.upsert({
      where: { key: definition.key },
      update: {
        module: definition.module,
        description: definition.description,
      },
      create: definition,
    });

    permissionRecords.set(definition.key, permission.id);
  }

  console.log(`Permissions seeded: ${permissionRecords.size}`);

  const roleRecords = new Map<string, string>();

  for (const definition of roleDefinitions) {
    const role = await prisma.role.upsert({
      where: { name: definition.name },
      update: {
        description: definition.description,
        isSystem: true,
      },
      create: {
        name: definition.name,
        description: definition.description,
        isSystem: true,
      },
    });

    roleRecords.set(definition.name, role.id);
  }

  console.log(`Roles seeded: ${roleRecords.size}`);

  let assignments = 0;

  for (const definition of roleDefinitions) {
    const roleId = roleRecords.get(definition.name)!;

    const allowedPermissionIds = [...permissionRecords.entries()].filter(([key]) => definition.allowed(key)).map(([, id]) => id);
    await prisma.rolePermission.deleteMany({ where: { roleId, ...(allowedPermissionIds.length ? { permissionId: { notIn: allowedPermissionIds } } : {}) } });

    for (const [key, permissionId] of permissionRecords) {
      if (!definition.allowed(key)) continue;

      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId,
            permissionId,
          },
        },
        update: {},
        create: {
          roleId,
          permissionId,
        },
      });

      assignments++;
    }
  }

  console.log(`Role-permission assignments verified: ${assignments}`);

  for (const language of languages) {
    await prisma.language.upsert({
      where: { code: language.code },
      update: language,
      create: language,
    });
  }

  console.log(`Languages seeded: ${languages.length}`);

  for (const currency of currencies) {
    await prisma.currency.upsert({
      where: { code: currency.code },
      update: currency,
      create: currency,
    });
  }

  console.log(`Currencies seeded: ${currencies.length}`);

  const notificationTemplates = [
    { key: "booking-created", channel: "EMAIL", locale: "en", subject: "Safarnama booking received", body: "Your booking {{booking_reference}} has been received. Total: {{currency}} {{booking_total}}. Please complete payment within the checkout hold." },
    { key: "booking-created", channel: "WHATSAPP", locale: "en", subject: null, body: "Safarnama: booking {{booking_reference}} received. Total {{currency}} {{booking_total}}. Complete payment within 30 minutes." },
    { key: "payment-confirmed", channel: "EMAIL", locale: "en", subject: "Safarnama payment confirmed", body: "Payment {{currency}} {{payment_amount}} for booking {{booking_reference}} is confirmed. Thank you." },
    { key: "payment-confirmed", channel: "WHATSAPP", locale: "en", subject: null, body: "Safarnama: payment {{currency}} {{payment_amount}} confirmed for booking {{booking_reference}}." },
    { key: "payment-reminder", channel: "EMAIL", locale: "en", subject: "Safarnama payment reminder", body: "Your instalment {{currency}} {{amount}} for booking {{booking_reference}} is due in {{days}} days." },
    { key: "departure-reminder", channel: "EMAIL", locale: "en", subject: "Your Safarnama trip is approaching", body: "Your trip {{package_title}} ({{booking_reference}}) departs on {{departure_date}}." },
    { key: "review-request", channel: "EMAIL", locale: "en", subject: "How was your Safarnama trip?", body: "We hope you enjoyed {{package_title}}. Please sign in to share your review." },
    { key: "booking-created", channel: "EMAIL", locale: "ur", subject: "سفرنامہ بکنگ موصول ہوگئی", body: "آپ کی بکنگ {{booking_reference}} موصول ہوگئی ہے۔ کل رقم {{currency}} {{booking_total}} ہے۔" },
    { key: "booking-created", channel: "WHATSAPP", locale: "ur", subject: null, body: "سفرنامہ: آپ کی بکنگ {{booking_reference}} موصول ہوگئی ہے۔ رقم {{currency}} {{booking_total}}۔" },
    { key: "payment-confirmed", channel: "EMAIL", locale: "ur", subject: "ادائیگی کی تصدیق ہوگئی", body: "بکنگ {{booking_reference}} کے لیے {{currency}} {{payment_amount}} کی ادائیگی کی تصدیق ہوگئی ہے۔" },
    { key: "payment-confirmed", channel: "WHATSAPP", locale: "ur", subject: null, body: "سفرنامہ: بکنگ {{booking_reference}} کی ادائیگی کی تصدیق ہوگئی ہے۔" },
    { key: "booking-created", channel: "EMAIL", locale: "ar", subject: "تم استلام حجز سفرناما", body: "تم استلام حجزك {{booking_reference}}. الإجمالي {{currency}} {{booking_total}}." },
    { key: "booking-created", channel: "WHATSAPP", locale: "ar", subject: null, body: "سفرناما: تم استلام الحجز {{booking_reference}}. الإجمالي {{currency}} {{booking_total}}." },
    { key: "payment-confirmed", channel: "EMAIL", locale: "ar", subject: "تم تأكيد الدفع", body: "تم تأكيد دفعة {{currency}} {{payment_amount}} للحجز {{booking_reference}}." },
    { key: "payment-confirmed", channel: "WHATSAPP", locale: "ar", subject: null, body: "سفرناما: تم تأكيد الدفع للحجز {{booking_reference}}." },
  ] as const;
  for (const template of notificationTemplates) {
    await prisma.notificationTemplate.upsert({
      where: { key_channel_locale: { key: template.key, channel: template.channel, locale: template.locale } },
      update: { subject: template.subject, body: template.body, isActive: true },
      create: { ...template, isActive: true },
    });
  }
  const localizedTemplates: Record<string, Record<string, { subject: string; body: string }>> = {
    "booking-created": {
      en: { subject: "Safarnama booking received", body: "Booking {{booking_reference}} received. Total {{currency}} {{booking_total}}. Complete payment within the checkout hold." },
      ur: { subject: "سفرنامہ بکنگ موصول ہوگئی", body: "آپ کی بکنگ {{booking_reference}} موصول ہوگئی ہے۔ کل رقم {{currency}} {{booking_total}} ہے۔" },
      ar: { subject: "تم استلام حجز سفرناما", body: "تم استلام حجزك {{booking_reference}}. الإجمالي {{currency}} {{booking_total}}." },
    },
    "payment-receipt-rejected": {
      en: { subject: "Action required: bank transfer receipt", body: "Your receipt for booking {{booking_reference}} was not accepted. Please upload a new receipt. Reason: {{reason}}." },
      ur: { subject: "بینک ٹرانسفر رسید میں درستگی درکار ہے", body: "بکنگ {{booking_reference}} کی رسید قبول نہیں ہوئی۔ براہ کرم نئی رسید اپ لوڈ کریں۔ وجہ: {{reason}}۔" },
      ar: { subject: "مطلوب إجراء: إيصال التحويل البنكي", body: "لم يتم قبول إيصال الحجز {{booking_reference}}. يرجى رفع إيصال جديد. السبب: {{reason}}." },
    },
    "payment-confirmed": {
      en: { subject: "Safarnama payment confirmed", body: "Payment {{currency}} {{payment_amount}} for booking {{booking_reference}} is confirmed." },
      ur: { subject: "ادائیگی کی تصدیق ہوگئی", body: "بکنگ {{booking_reference}} کے لیے {{currency}} {{payment_amount}} کی ادائیگی کی تصدیق ہوگئی ہے۔" },
      ar: { subject: "تم تأكيد الدفع", body: "تم تأكيد دفعة {{currency}} {{payment_amount}} للحجز {{booking_reference}}." },
    },
    "payment-reminder": {
      en: { subject: "Safarnama payment reminder", body: "Instalment {{currency}} {{amount}} for booking {{booking_reference}} is due in {{days}} days." },
      ur: { subject: "یاد دہانی: ادائیگی واجب الادا ہے", body: "بکنگ {{booking_reference}} کی قسط {{currency}} {{amount}}، {{days}} دن میں واجب الادا ہے۔" },
      ar: { subject: "تذكير بالدفع", body: "القسط {{currency}} {{amount}} للحجز {{booking_reference}} مستحق خلال {{days}} أيام." },
    },
    "booking-balance-reminder": {
      en: { subject: "Your Safarnama booking balance is due", body: "Balance {{currency}} {{amount}} for booking {{booking_reference}} is due in {{days}} days, by {{due_date}}." },
      ur: { subject: "بکنگ کی باقی ادائیگی واجب الادا ہے", body: "بکنگ {{booking_reference}} کی باقی رقم {{currency}} {{amount}}، {{days}} دن میں یعنی {{due_date}} تک ادا کریں۔" },
      ar: { subject: "موعد سداد الرصيد المتبقي", body: "الرصيد المتبقي {{currency}} {{amount}} للحجز {{booking_reference}} مستحق خلال {{days}} أيام، بتاريخ {{due_date}}." },
    },
    "departure-reminder": {
      en: { subject: "Your Safarnama trip is approaching", body: "Trip {{package_title}} ({{booking_reference}}) departs on {{departure_date}}." },
      ur: { subject: "آپ کا سفر قریب ہے", body: "آپ کا سفر {{package_title}}، بکنگ {{booking_reference}}، {{departure_date}} کو روانہ ہوگا۔" },
      ar: { subject: "موعد رحلتك يقترب", body: "تنطلق رحلتك {{package_title}} للحجز {{booking_reference}} بتاريخ {{departure_date}}." },
    },
    "cancellation-status": {
      en: { subject: "Safarnama booking cancellation update", body: "Your cancellation request for booking {{booking_reference}} has been updated. Sign in for details." },
      ur: { subject: "بکنگ کی منسوخی کی تازہ کاری", body: "بکنگ {{booking_reference}} کی منسوخی کی درخواست کی صورتحال تبدیل ہوگئی ہے۔" },
      ar: { subject: "تحديث إلغاء الحجز", body: "تم تحديث طلب إلغاء الحجز {{booking_reference}}. سجّل الدخول لمعرفة التفاصيل." },
    },
    "guide-application-approved": {
      en: { subject: "Your Safarnama guide application was approved", body: "Congratulations {{guide_name}}. Your tour guide application is approved and your guide portal is now available." },
      ur: { subject: "آپ کی گائیڈ درخواست منظور ہوگئی", body: "مبارک ہو {{guide_name}}۔ آپ کی ٹور گائیڈ درخواست منظور ہوگئی ہے۔" },
      ar: { subject: "تمت الموافقة على طلب المرشد", body: "تهانينا {{guide_name}}. تمت الموافقة على طلبك وأصبح حساب المرشد متاحاً." },
    },
    "support-reply": {
      en: { subject: "Safarnama support team replied", body: "Our support team has replied to ticket {{ticket_reference}}. Sign in to view the message." },
      ur: { subject: "سفرنامہ سپورٹ ٹیم کا جواب", body: "ہماری سپورٹ ٹیم نے ٹکٹ {{ticket_reference}} کا جواب دیا ہے۔ پیغام دیکھنے کے لیے سائن اِن کریں۔" },
      ar: { subject: "رد فريق دعم سفرناما", body: "قام فريق الدعم بالرد على التذكرة {{ticket_reference}}. سجّل الدخول لعرض الرسالة." },
    },
    "refund-status": {
      en: { subject: "Safarnama refund request update", body: "Your refund request for booking {{booking_reference}} ({{currency}} {{refund_amount}}) has been updated. Please sign in for details." },
      ur: { subject: "رقم واپسی کی درخواست کی تازہ کاری", body: "بکنگ {{booking_reference}} کے لیے {{currency}} {{refund_amount}} کی رقم واپسی کی درخواست کی صورتحال تبدیل ہوگئی ہے۔" },
      ar: { subject: "تحديث طلب استرداد المبلغ", body: "تم تحديث طلب استرداد {{currency}} {{refund_amount}} للحجز {{booking_reference}}." },
    },
    "refund-settled": {
      en: { subject: "Safarnama refund settled", body: "Your refund {{currency}} {{refund_amount}} for booking {{booking_reference}} has been settled." },
      ur: { subject: "رقم واپسی مکمل ہوگئی", body: "بکنگ {{booking_reference}} کے لیے {{currency}} {{refund_amount}} کی رقم واپس کردی گئی ہے۔" },
      ar: { subject: "تمت تسوية الاسترداد", body: "تمت تسوية مبلغ {{currency}} {{refund_amount}} للحجز {{booking_reference}}." },
    },
    "review-request": {
      en: { subject: "How was your Safarnama trip?", body: "We hope you enjoyed {{package_title}}. Sign in to share your review." },
      ur: { subject: "آپ کا سفر کیسا رہا؟", body: "امید ہے آپ نے {{package_title}} کا لطف اٹھایا۔ اپنا جائزہ شیئر کرنے کے لیے سائن اِن کریں۔" },
      ar: { subject: "كيف كانت رحلتك؟", body: "نأمل أن تكون قد استمتعت بـ {{package_title}}. سجّل الدخول لمشاركة تقييمك." },
    },
  };
  const notificationChannels = ["EMAIL", "SMS", "WHATSAPP"] as const;
  for (const [key, locales] of Object.entries(localizedTemplates)) {
    for (const locale of ["en", "ur", "ar"] as const) {
      for (const channel of notificationChannels) {
        const content = locales[locale];
        await prisma.notificationTemplate.upsert({
          where: { key_channel_locale: { key, channel, locale } },
          update: { subject: channel === "EMAIL" ? content.subject : null, body: content.body, isActive: true },
          create: { key, channel, locale, subject: channel === "EMAIL" ? content.subject : null, body: content.body, isActive: true },
        });
      }
    }
  }
  console.log(`Notification templates seeded: ${notificationTemplates.length + Object.keys(localizedTemplates).length * 9}`);

  const adminEmail = process.env.SUPER_ADMIN_EMAIL?.toLowerCase().trim();
  const adminPassword = process.env.SUPER_ADMIN_PASSWORD;
  if (adminEmail && adminPassword) {
    if (adminPassword.length < 12) throw new Error("SUPER_ADMIN_PASSWORD must contain at least 12 characters");
    const admin = await prisma.user.upsert({
      where: { email: adminEmail },
      update: {},
      create: {
        firstName: process.env.SUPER_ADMIN_FIRST_NAME ?? "System",
        lastName: process.env.SUPER_ADMIN_LAST_NAME ?? "Administrator",
        email: adminEmail,
        passwordHash: hashPassword(adminPassword),
        emailVerifiedAt: new Date(),
      },
    });
    const superAdminRoleId = roleRecords.get("Super Admin")!;
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: admin.id, roleId: superAdminRoleId } },
      update: { status: "ACTIVE" },
      create: { userId: admin.id, roleId: superAdminRoleId, status: "ACTIVE" },
    });
    console.log(`Super Admin bootstrap account ensured for ${adminEmail}`);
  } else {
    console.log("Super Admin bootstrap skipped; set SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD before running the seed to create the first admin account.");
  }
  console.log("Exchange rates left empty until verified rates are provided.");
  console.log("Safarnama database seed completed successfully.");
}

main()
  .catch((error) => {
    console.error("Safarnama database seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
