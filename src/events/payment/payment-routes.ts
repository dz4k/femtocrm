import type { NextFunction, Request, Response } from 'express'
import { z } from 'zod'

const paymentSchema = z.object({
  received_at: z.coerce.date(),
  amount: z.coerce.number().transform(it => Math.round(it * 100)),
  method: z.enum(['cash', 'bank_transfer', 'card', 'cheque']).optional(),
  ext_refid: z.string().optional(),
  notes: z.string().optional(),
})

export const get = (req: Request, res: Response) => {
  const payments = res.locals.db.prepare(/* sql */ `
    SELECT
      p.id, p.refid, p.created_at,
      received_at, amount, method, ext_refid, notes,
      cu.name as customer_name, cu.refid as customer_refid
    FROM payments p
    JOIN customers cu ON p.customer_id = cu.id
    ORDER BY p.received_at DESC;
  `).all()
  
  return res.render('payment/payment-master.vto', { payments })
}

export const getDetail = (req: Request, res: Response) => {
  const payment = res.locals.db.prepare(/* sql */ `
    SELECT
      p.id, p.refid, p.created_at,
      received_at, amount, method, ext_refid, notes,
      cu.name as customer_name, cu.refid as customer_refid
    FROM payments p
    JOIN customers cu ON p.customer_id = cu.id
    WHERE p.refid = ?;
  `).get(req.params.id)
  
  return res.render('payment/payment-detail.vto', { payment })
}

export const createForm = (req: Request, res: Response) => {
  const customer = res.locals.db.prepare(/* sql */ `
    SELECT
      id, refid, name
    FROM customers
    WHERE refid = ?;
  `).get(req.params.customer_id)
  return res.render('payment/payment-form.vto', {
    mode: 'create',
    customer,
  })
}

export const post = (req: Request, res: Response) => {
  const customer = res.locals.db.prepare<{}, { id: number }>(/* sql */ `
    SELECT
      id, refid, name
    FROM customers
    WHERE refid = ?;
  `).get(req.params.customer_id)

  if (!customer) {
    return res.status(404)
  }

  const validation = paymentSchema.safeParse(req.body)
  if (!validation.success) {
    res.status(400)
    return res.render('payment/payment-form.vto', { mode: 'create', error: validation.error, customer })
  }
  
  const payment = validation.data
  
  const { refid } = res.locals.db.prepare<{}, { refid: string }>(/* sql */`
    INSERT INTO payments (
      customer_id,
      received_at, amount, method, ext_refid, notes
    ) VALUES (
      @customer_id,
      @received_at, @amount, @method, @ext_refid, @notes
    ) RETURNING *;
  `).get({
    ...payment,
    received_at: payment.received_at.toISOString().slice(0, 10),
    customer_id: customer.id,
  })!
  
  return res.redirect(303, `/payments/${refid}`)
}

export const updateForm = (req: Request, res: Response) => {
  const payment = res.locals.db.prepare<{}, { customer_id: number }>(/* sql */ `
    SELECT
      id, refid, created_at, customer_id,
      received_at, amount, method, ext_refid, notes
    FROM payments c
    WHERE refid = ?
  `).get(req.params.id)!
  const customer = res.locals.db.prepare<{}, { id: number }>(/* sql */ `
    SELECT id, refid, name FROM customers WHERE id = ?;
  `).get(payment.customer_id)
  return res.render('payment/payment-form.vto', { mode: 'update', customer, payment })
}

export const update = (req: Request, res: Response) => {
  const validation = paymentSchema.safeParse(req.body)
  if (!validation.success) {
    res.status(400)
    return res.render('payment/payment-form.vto', { mode: 'update', error: validation.error })
  }

  const { refid } = res.locals.db.prepare<{}, { refid: string }>(/* sql */`
    UPDATE payments
    SET
      updated_at = datetime('now'),
      received_at = @received_at, amount = @amount, method = @method,
      ext_refid = @ext_refid, notes = @notes
    WHERE refid = @refid
    RETURNING *;
  `).get({ ...validation.data, received_at: validation.data.received_at.toISOString(), refid: req.params.id })!
  
  return res.redirect(303, `/payments/${refid}`)
}

export const del = (req: Request, res: Response) => {
  const result = res.locals.db.prepare<{}, { cust_refid: string }>(/* sql */`
    DELETE FROM payments WHERE refid = ?
    RETURNING (
      SELECT c.refid FROM customers c
      WHERE c.id = payments.customer_id
    ) AS cust_refid
  `).get(req.params.id)
  if (!result) res.status(404)
  else return res.redirect(303, `/customers/${result.cust_refid}`)
}
