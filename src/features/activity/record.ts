import { activityEvents } from "@/db/schema";
import type { Db } from "@/db/types";
import type { ActivityEntityType, ActivityEvent } from "./events";

/** Writes one activity row. Call it inside the same transaction as the change it describes. */
export async function recordEvent(
  tx: Db,
  input: {
    groupId: string;
    actorMemberId: string;
    entityType: ActivityEntityType;
    entityId: string | null;
  } & ActivityEvent,
): Promise<void> {
  await tx.insert(activityEvents).values({
    groupId: input.groupId,
    actorMemberId: input.actorMemberId,
    type: input.type,
    entityType: input.entityType,
    entityId: input.entityId,
    payload: input.payload,
  });
}
