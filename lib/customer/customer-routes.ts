import type { NextFunction, Request, Response } from 'express'
import { z } from 'zod'
import { formOptional } from '../common/zod_util.ts'

const customerSchema = z.object({
  name: z.string(),
  
  notes: formOptional(z.string()),

  adr1: formOptional(z.string()),
  adr2: formOptional(z.string()),
  district: formOptional(z.string()),
  locality: formOptional(z.string()),
  region: formOptional(z.string()),
  postcode: formOptional(z.string()),
  country: formOptional(z.string()),

  email: formOptional(z.email()),
  tel: formOptional(z.string()),
})

export const get = (req: Request, res: Response) => {
  const customers = res.locals.db.prepare(/* sql */ `
    SELECT
      id, refid, created_at,
      name, notes,
      adr1, adr2, district, locality, region, postcode, country,
      email, tel
    FROM customers c
    WHERE name like ?
    ORDER BY c.name DESC;
  `).all(req.query.q ? `%${req.query.q}%` : '%')
  
  const template = req.headers['hx-request']
    ? 'customer/customer-table.vto'
    : 'customer/customer-master.vto'
  return res.render(template, { customers })
}

export const getDetail = (req: Request, res: Response) => {
  const customer = res.locals.db.prepare(/* sql */ `
    SELECT
      id, refid, created_at,
      name, notes,
      adr1, adr2, district, locality, region, postcode, country,
      email, tel
    FROM customers c
    WHERE refid = ?;
  `).get(req.params.id as string)
  
  const events = res.locals.db.prepare(/* sql */ `
    WITH events_ AS (
      SELECT e.*
      FROM events e
      JOIN customers c on e.customer_id = c.id
      WHERE c.refid = @refid
      ORDER BY sort_date DESC
    ), balance AS (SELECT SUM(e.amount) as balance FROM events_ e)
    SELECT events_.*, balance.balance FROM events_, balance;
  `).all({ refid: req.params.id as string })
  
  return res.render('customer/customer-detail.vto', { customer, events, balance: (events as any)[0]?.balance ?? 0 })
}

export const createForm = (req: Request, res: Response) => {
  return res.render('customer/customer-form.vto', { mode: 'create' })
}

export const post = (req: Request, res: Response) => {
  const validation = customerSchema.safeParse(req.body)
  if (!validation.success) {
    res.status(400)
    return res.render('customer/customer-form.vto', { mode: 'create', error: validation.error })
  }
  
  const customer = validation.data
  
  const { refid } = res.locals.db.prepare(/* sql */`
    INSERT INTO customers (
      name, notes,
      adr1, adr2, district, locality, region, postcode, country,
      email, tel
    ) VALUES (
      @name, @notes,
      @adr1, @adr2, @district, @locality, @region, @postcode, @country,
      @email, @tel
    ) RETURNING *;
  `).get({ ...customer })!
  
  return res.redirect(303, `/customers/${refid}`)
}

export const updateForm = (req: Request, res: Response) => {
  const customer = res.locals.db.prepare(/* sql */ `
    SELECT
      refid,
      name, notes,
      adr1, adr2, district, locality, region, postcode, country,
      email, tel
    FROM customers c
    WHERE refid = ?
  `).get(req.params.id as string)
  return res.render('customer/customer-form.vto', { mode: 'update', customer })
}

export const update = (req: Request, res: Response) => {
  const validation = customerSchema.safeParse(req.body)
  if (!validation.success) {
    res.status(400)
    return res.render('customer/customer-form.vto', { mode: 'update', error: validation.error })
  }

  const { refid } = res.locals.db.prepare(/* sql */`
    UPDATE customers
    SET
      updated_at = datetime('now'),
      name = @name, notes = @notes,
      adr1 = @adr1, adr2 = @adr2, district = @district, locality = @locality,
      region = @region, postcode = @postcode, country = @country,
      email = @email, tel = @tel
    WHERE refid = @refid
    RETURNING *;
  `).get({ ...validation.data, refid: req.params.id as string })!
  
  return res.redirect(303, `/customers/${refid}`)
}

export const del = (req: Request, res: Response) => {
  res.locals.db.prepare(/* sql */`
    DELETE FROM customers WHERE refid = ?
  `).run(req.params.id as string)
  
  return res.redirect(303, `/customers`)
}
