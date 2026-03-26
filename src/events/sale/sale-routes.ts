import type { NextFunction, Request, Response } from 'express'
import { z } from 'zod'

import { db } from '../../db/db.ts'

const saleItemSchema = z.object({
  name: z.string(),
  product_refid: z.coerce.number().int().nullable().default(null),
  quantity: z.coerce.number().int(),
  unit_price: z.coerce.number().transform(it => Math.round(it * 100)),
  line_total: z.coerce.number().transform(it => Math.round(it * 100)).optional(),
  notes: z.string().optional(),
})

const saleSchema = z.object({
  sold_at: z.coerce.date(),
  total_amount: z.coerce.number().transform(it => Math.round(it * 100)).optional(),
  notes: z.string().optional(),
  line_items: z.array(saleItemSchema).nonempty(),
})

export const get = (req: Request, res: Response) => {
  const sales = db.prepare(/* sql */ `
    SELECT
      s.id, s.refid, s.created_at,
      s.sold_at, s.total_amount, s.currency, s.notes, s.line_items,
      cu.name as customer_name, cu.refid as customer_refid
    FROM sale_details s
    JOIN customers cu ON s.customer_id = cu.id
    ORDER BY s.sold_at DESC;
  `).all()
  
  sales.forEach((sale: any) => sale.line_items = JSON.parse(sale.line_items))
  
  return res.render('sale/sale-master.vto', { sales })
}

export const getDetail = (req: Request, res: Response) => {
  const sale = db.prepare(/* sql */ `
    SELECT
      s.id, s.refid, s.created_at,
      s.sold_at, s.total_amount, s.currency, s.notes, s.line_items,
      cu.name as customer_name, cu.refid as customer_refid
    FROM sale_details s
    LEFT JOIN customers cu ON s.customer_id = cu.id
    WHERE s.refid = ?;
  `).get(req.params.id)
  
  return res.render('sale/sale-detail.vto', { sale })
}

export const createForm = (req: Request, res: Response) => {
  const customer = db.prepare(/* sql */ `
    SELECT
      id, refid, name
    FROM customers
    WHERE refid = ?;
  `).get(req.params.customer_id)
  return res.render('sale/sale-form.vto', {
    mode: 'create',
    customer,
  })
}

export const post = (req: Request, res: Response) => {
  const customer = db.prepare<{}, { id: number }>(/* sql */ `
    SELECT
      id, refid, name
    FROM customers
    WHERE refid = ?;
  `).get(req.params.customer_id)

  if (!customer) {
    return res.status(404)
  }

  const validation = saleSchema.safeParse(req.body)
  if (!validation.success) {
    res.status(400)
    return res.render('sale/sale-form.vto', { mode: 'create', error: validation.error, customer })
  }
  
  const sale = validation.data
  
  computeTotals(sale)
  
  let id, refid
  db.transaction(() => {
    ({ id, refid } = db.prepare<{}, { id: number, refid: string }>(/* sql */`
      INSERT INTO sales (
        refid,
        customer_id,
        sold_at, total_amount, notes
      ) VALUES (
        @refid,
        @customer_id,
        @sold_at, @total_amount, @notes
      ) RETURNING id, refid;
    `).get({
      ...sale,
      sold_at: sale.sold_at.toISOString().slice(0, 10),
      customer_id: customer.id,
      refid: crypto.randomUUID(),
    })!)

    const insertItem = db.prepare(/* sql */ `
      INSERT INTO sale_items (
        sale_id,
        product_id,
        name, quantity, unit_price, line_total, notes
      ) VALUES (
        @sale_id,
        (select id from products where refid = @product_refid limit 1),
        @name, @quantity, @unit_price, @line_total, @notes
      )
    `)
    for (const item of sale.line_items) {
      insertItem.run({ ...item, sale_id: id })
    }
  })()
  
  return res.redirect(303, `/sales/${refid}`)
}

export const updateForm = (req: Request, res: Response) => {
  const sale = db.prepare(/* sql */ `
    SELECT
      id, refid, created_at,
      received_at, amount, method, ext_refid, notes
    FROM sales c
    WHERE refid = ?
  `).get(req.params.id)
  return res.render('sale/sale-form.vto', { mode: 'update', sale })
}

export const update = (req: Request, res: Response) => {
  const validation = saleSchema.safeParse(req.body)
  if (!validation.success) {
    res.status(400)
    return res.render('sale/sale-form.vto', { mode: 'update', error: validation.error })
  }

  const { refid } = db.prepare<{}, { refid: string }>(/* sql */`
    UPDATE sales
    SET
      updated_at = datetime('now'),
      received_at = @received_at, amount = @amount, method = @method,
      ext_refid = @ext_refid, notes = @notes
    WHERE refid = @refid
    RETURNING *;
  `).get({ ...validation.data, refid: req.params.id })!
  
  return res.redirect(303, `/sales/${refid}`)
}

const computeTotals = (sale: z.infer<typeof saleSchema>) => {
  sale.total_amount = 0
  for (const item of sale.line_items) {
    sale.total_amount += (item.line_total = item.unit_price * item.quantity)
  }
}
