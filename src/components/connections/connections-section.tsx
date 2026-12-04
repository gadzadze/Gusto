import type * as React from "react";
import { getFormatter } from "next-intl/server";
import { ConnectionsPanel, type RequestView } from "@/components/connections/connections-panel";
import type { OrgCtx } from "@/server/domain/context";
import { convertOpenInvitationsQuietly } from "@/server/domain/connections/convert";
import { getFindable, listConnectionRequests, type RequestRow } from "@/server/domain/connections/connections";
import { listMyBrands } from "@/server/domain/suppliers/brands";
import { listPriceLists } from "@/server/domain/pricing/price-lists";

/**
 * Loads what the connections panel needs for the acting organization and renders it (active businesses only).
 * `children` is the page's own list, placed after any request waiting for an answer and before the lookup.
 */
export async function ConnectionsSection({ ctx, inviteHref, children }: { ctx: OrgCtx; inviteHref: string; children?: React.ReactNode }) {
  if (ctx.orgStatus !== "active") return <>{children}</>;
  const format = await getFormatter();
  // Invitations sent to this business by its code (before it was here, or while it was not findable).
  await convertOpenInvitationsQuietly(ctx.orgId);
  const [requests, findable, lists, brands] = await Promise.all([
    listConnectionRequests(ctx),
    getFindable(ctx),
    ctx.orgType === "supplier" ? listPriceLists(ctx) : Promise.resolve([]),
    listMyBrands(ctx),
  ]);
  const view = (row: RequestRow): RequestView => ({
    id: row.id,
    name: row.orgName,
    city: row.city,
    message: row.message,
    expires: format.dateTime(row.expiresAt, { dateStyle: "medium" }),
    offeredListName: row.offeredListName,
  });
  return (
    <ConnectionsPanel
      role={ctx.orgType}
      findable={findable}
      incoming={requests.incoming.map(view)}
      outgoing={requests.outgoing.map(view)}
      priceLists={lists.map((l) => ({ id: l.id, name: l.name, isDefault: l.isDefault }))}
      inviteHref={inviteHref}
      otherBrands={brands.filter((b) => b.id !== ctx.orgId)}
    >
      {children}
    </ConnectionsPanel>
  );
}
