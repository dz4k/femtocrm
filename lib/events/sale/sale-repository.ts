import type { Database } from "../../db/db.ts";
import { saleItemSchema } from "./sale-schema.ts";
import z from "zod";

export const insertSaleItemSchema = saleItemSchema.and(z.object({
  sale_id: z.int(),
}))

export const insertItem = (db: Database, sale: z.infer<typeof insertSaleItemSchema>) =>
  db.prepare(/* sql */ `
    INSERT INTO sale_items (
      sale_id,
      product_id,
      name, quantity, unit_price, line_total, notes
    ) VALUES (
      @sale_id,
      (select id from products where refid = @product_refid limit 1),
      @name, @quantity, @unit_price, @line_total, @notes
    )
  `).run(sale)
