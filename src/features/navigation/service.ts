import { db } from "@/db";
import { navigationMenus, type NavigationMenu } from "@/db/schema";
import { asc, eq } from "drizzle-orm";
import type { SessionPayload } from "@/lib/auth/session";
import { requestCache } from "@/lib/cache";

export interface NavigationCategoryGroup {
  category: string;
  items: NavigationMenu[];
}

const loadActiveNavigationMenus = requestCache(async (): Promise<NavigationMenu[]> => {
  return db
    .select()
    .from(navigationMenus)
    .where(eq(navigationMenus.isActive, true))
    .orderBy(asc(navigationMenus.sortOrder));
});

/**
 * Resolve dynamic navigation menus strictly filtered by the user's role permissions.
 * Uses O(1) Set lookup for permission checks and per-request query deduplication.
 */
export async function getDynamicSidebarNavigation(
  session: SessionPayload | null | undefined
): Promise<NavigationCategoryGroup[]> {
  if (!session) return [];

  const allMenus = await loadActiveNavigationMenus();
  const isSuperAdmin = session.roleCode === "SUPER_ADMIN";
  const permSet = isSuperAdmin ? null : new Set(session.permissions);

  const groupsMap = new Map<string, NavigationMenu[]>();
  for (const item of allMenus) {
    if (!isSuperAdmin && !permSet?.has(item.requiredPermission)) {
      continue;
    }
    const list = groupsMap.get(item.category) ?? [];
    list.push(item);
    groupsMap.set(item.category, list);
  }

  const result: NavigationCategoryGroup[] = [];
  for (const [category, items] of groupsMap.entries()) {
    result.push({ category, items });
  }

  return result;
}
