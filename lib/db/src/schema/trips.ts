import { createInsertSchema } from "drizzle-zod";
import { date, integer, numeric, pgTable, serial, text } from "drizzle-orm/pg-core";
import { z } from "zod/v4";

export const tripsTable = pgTable("trips", {
  id: serial("id").primaryKey(),
  when: text("when").notNull(),
  orig: text("orig"),
  via: text("via"),
  dest: text("dest").notNull(),
  description: text("description"),
  km: numeric("km", { precision: 10, scale: 1, mode: "number" }).notNull(),
  rate: numeric("rate", { precision: 10, scale: 2, mode: "number" }).notNull(),
  desl: numeric("desl", { precision: 10, scale: 1, mode: "number" }),
  deslRate: numeric("desl_rate", { precision: 10, scale: 2, mode: "number" }),
  paidAt: date("paid_at", { mode: "string" }),
});

export const insertTripSchema = createInsertSchema(tripsTable).omit({ id: true });
export type InsertTrip = z.infer<typeof insertTripSchema>;
export type Trip = typeof tripsTable.$inferSelect;
