import type { StaffRole } from "../db/schema";

/**
 * WHO CAN DO WHAT in the admin panel. Every page, server action and route checks one of these permissions on the server
 * (hiding a button in the interface is only a courtesy). To add a capability, add it here, give it to the roles that
 * should have it, and call `requireStaff("your:permission")` where it is used.
 */
export const PERMISSIONS = [
  "dashboard:view",
  "orders:view",
  "orders:update",
  "orders:cancel",
  "orders:payment",
  "products:view",
  "products:write",
  "products:delete",
  "inventory:adjust",
  "catalogue:write",
  "customers:view",
  "customers:manage",
  "coupons:manage",
  "messages:manage",
  "newsletter:manage",
  "content:write",
  "settings:write",
  "staff:manage",
  "audit:view",
  "outbox:view",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const OWNER: readonly Permission[] = PERMISSIONS;

const MANAGER: readonly Permission[] = PERMISSIONS.filter((p) => !["settings:write", "staff:manage", "audit:view", "outbox:view"].includes(p));

const SUPPORT: readonly Permission[] = [
  "dashboard:view",
  "orders:view",
  "orders:update",
  "products:view",
  "customers:view",
  "messages:manage",
];

const MATRIX: Record<StaffRole, ReadonlySet<Permission>> = {
  owner: new Set(OWNER),
  manager: new Set(MANAGER),
  support: new Set(SUPPORT),
};

export const can = (role: StaffRole, permission: Permission): boolean => MATRIX[role].has(permission);

export const ROLES: { id: StaffRole; label: string; blurb: string }[] = [
  { id: "owner", label: "Owner", blurb: "Everything, including settings, staff accounts and the audit log." },
  { id: "manager", label: "Manager", blurb: "Runs the shop day to day: products, orders, customers, coupons and content. No settings or staff." },
  { id: "support", label: "Support", blurb: "Looks after customers: views and updates orders, reads customers and answers messages." },
];

export const roleLabel = (role: StaffRole) => ROLES.find((r) => r.id === role)?.label ?? role;
