import type { NextFunction, Request, Response } from 'express'
import { z } from 'zod'

import { saleSchema } from './sale-schema.ts'
import { insertItem } from './sale-repository.ts'
import { transact } from '../../db/transact.ts'

export const get = (req: Request, res: Response) => {
  const sales = res.locals.db.prepare(/* sql */ `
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
  const sale = res.locals.db.prepare(/* sql */ `
    SELECT
      s.id, s.refid, s.created_at,
      s.sold_at, s.total_amount, s.currency, s.notes, s.line_items,
      cu.name as customer_name, cu.refid as customer_refid
    FROM sale_details s
    LEFT JOIN customers cu ON s.customer_id = cu.id
    WHERE s.refid = ?;
  `).get(req.params.id as string)
  
  return res.render('sale/sale-detail.vto', { sale })
}

export const createForm = (req: Request, res: Response) => {
  const customer = res.locals.db.prepare(/* sql */ `
    SELECT
      id, refid, name
    FROM customers
    WHERE refid = ?;
  `).get(req.params.customer_id as string)
  const products = res.locals.db.prepare(/* sql */ `
    SELECT
      id, refid, name, price
    FROM products;
  `).all()
  return res.render('sale/sale-form.vto', {
    mode: 'create',
    customer,
    products,
  })
}

export const post = (req: Request, res: Response) => {
  const customer = res.locals.db.prepare(/* sql */ `
    SELECT
      id, refid, name
    FROM customers
    WHERE refid = ?;
  `).get(req.params.customer_id as string)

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
  transact(res.locals.db, () => {
    ({ id, refid } = res.locals.db.prepare(/* sql */`
      INSERT INTO sales (
        customer_id,
        sold_at, total_amount, notes
      ) VALUES (
        @customer_id,
        @sold_at, @total_amount, @notes
      ) RETURNING id, refid;
    `).get({
      ...sale,
      sold_at: sale.sold_at.toISOString().slice(0, 10),
      customer_id: customer.id,
    } as any)!)

    for (const item of sale.line_items) {
      insertItem(res.locals.db, { ...item, sale_id: id as number })
    }
  })()
  
  return res.redirect(303, `/sales/${refid}`)
}

export const updateForm = (req: Request, res: Response) => {
  const sale = res.locals.db.prepare(/* sql */ `
    SELECT
      s.id, s.refid, s.created_at,
      s.customer_id,
      s.sold_at, s.total_amount, s.currency, s.notes, s.line_items
    FROM sale_details s
    WHERE s.refid = ?;
  `).get(req.params.id as string)!
  sale.line_items = JSON.parse(sale.line_items as string)

  const customer = res.locals.db.prepare(/* sql */ `
    SELECT
      id, refid, name
    FROM customers
    WHERE id = ?;
  `).get(sale.customer_id)
  
  const products = res.locals.db.prepare(/* sql */ `
    SELECT
      id, refid, name, price
    FROM products;
  `).all()

  return res.render('sale/sale-form.vto', { mode: 'update', sale, customer, products })
}

export const update = (req: Request, res: Response) => {
  const validation = saleSchema.safeParse(req.body)
  if (!validation.success) {
    res.status(400)
    return res.render('sale/sale-form.vto', { mode: 'update', error: validation.error })
  }
  
  const sale = validation.data
  computeTotals(sale)

  let id, refid
  transact(res.locals.db, () => {
    ({ id, refid } = res.locals.db.prepare(/* sql */`
      UPDATE sales
      SET
        updated_at = datetime('now'),
        sold_at = @sold_at, total_amount = @total_amount, currency = @currency, notes = @notes
      WHERE refid = @refid
      RETURNING *;
    `).get({
      ...validation.data,
      sold_at: validation.data.sold_at.toISOString(),
      refid: req.params.id,
    } as any)!)
    res.locals.db.prepare(/* sql */ `
      DELETE FROM sale_items WHERE sale_id = ?
    `).run(id)
    for (const item of validation.data.line_items) {
      insertItem(res.locals.db, { ...item, sale_id: id as number })
    }
  })()
  
  return res.redirect(303, `/sales/${refid}`)
}

const computeTotals = (sale: z.infer<typeof saleSchema>) => {
  sale.total_amount = 0
  for (const item of sale.line_items) {
    sale.total_amount += (item.line_total = item.unit_price * item.quantity)
  }
}

export const del = (req: Request, res: Response) => {
  const result = res.locals.db.prepare(/* sql */`
    DELETE FROM sales WHERE refid = ?
    RETURNING (
      SELECT c.refid FROM customers c
      WHERE c.id = sales.customer_id
    ) AS cust_refid
  `).get(req.params.id as string)
  if (!result) res.status(404)
  else return res.redirect(303, `/customers/${result.cust_refid}`)
}
