import { z } from 'zod';
import { parseDatetimeLocal } from '../../common/date_util.ts';

export const saleItemSchema = z.object({
  name: z.string(),
  product_refid: z.coerce.number().int().nullable().default(null),
  quantity: z.coerce.number().int(),
  unit_price: z.coerce.number().transform(it => Math.round(it * 100)),
  line_total: z.coerce.number().transform(it => Math.round(it * 100)).optional(),
  currency: z.string().optional().default("TRY"),
  notes: z.string().optional(),
});

export const saleSchema = z.object({
  sold_at: z.iso.datetime({ local: true }).transform(parseDatetimeLocal),
  total_amount: z.coerce.number().transform(it => Math.round(it * 100)).optional(),
  currency: z.string().optional().default("TRY"),
  notes: z.string().optional(),
  line_items: z.array(saleItemSchema).nonempty(),
});
