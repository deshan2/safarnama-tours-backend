export const SYSTEM_ROLES = ['Super Admin','Manager','Sales / Booking Agent','Accounts','Content Editor','Guide'] as const;
export type SystemRole = typeof SYSTEM_ROLES[number];
