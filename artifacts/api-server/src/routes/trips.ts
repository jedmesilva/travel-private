import { Router, type IRouter } from "express";
import { inArray } from "drizzle-orm";
import { db, tripsTable } from "@workspace/db";
import {
  ListTripsResponse,
  UpdateTripPaymentsBody,
  UpdateTripPaymentsResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/trips", async (_req, res): Promise<void> => {
  const trips = await db.select().from(tripsTable).orderBy(tripsTable.when);
  res.json(ListTripsResponse.parse(trips));
});

router.patch("/trips/payments", async (req, res): Promise<void> => {
  const parsed = UpdateTripPaymentsBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const tripIds = [...new Set(parsed.data.tripIds)];
  const existingTrips = await db
    .select({ id: tripsTable.id })
    .from(tripsTable)
    .where(inArray(tripsTable.id, tripIds));

  if (existingTrips.length !== tripIds.length) {
    res.status(404).json({ error: "One or more trips do not exist" });
    return;
  }

  const updatedTrips = await db
    .update(tripsTable)
    .set({ paidAt: parsed.data.paidAt })
    .where(inArray(tripsTable.id, tripIds))
    .returning();

  res.json(UpdateTripPaymentsResponse.parse(updatedTrips));
});

export default router;
