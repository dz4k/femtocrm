import type { NextFunction, Request, Response } from 'express'
import { z } from 'zod'

const productSchema = z.object({
  name: z.string(),
  price: z.coerce.number().transform(it => Math.round(it * 100)),
  barcode: z.string().regex(/^\d+$/).nullable().default(null),
})

export const get = (req: Request, res: Response) => {
  const products = res.locals.db.prepare(/* sql */ `
    SELECT
      id, refid, created_at,
      name, price, barcode
    FROM products c
    WHERE name like ?
    ORDER BY c.name DESC;
  `).all(req.query.q ? `%${req.query.q}%` : '%')
  
  const template = req.headers['hx-request']
    ? 'product/product-table.vto'
    : 'product/product-master.vto'
  return res.render(template, { products })
}

export const getDetail = (req: Request, res: Response) => {
  const product = res.locals.db.prepare(/* sql */ `
    SELECT
      id, refid, created_at,
      name, price, barcode
    FROM products c
    WHERE refid = ?;
  `).get(req.params.id)
  
  return res.render('product/product-detail.vto', { product })
}

export const createForm = (req: Request, res: Response) => {
  return res.render('product/product-form.vto', { mode: 'create' })
}

export const post = (req: Request, res: Response) => {
  const validation = productSchema.safeParse(req.body)
  if (!validation.success) {
    res.status(400)
    return res.render('product/product-form.vto', { mode: 'create', error: validation.error })
  }
  
  const product = validation.data
  
  const { refid } = res.locals.db.prepare<{}, { refid: string }>(/* sql */`
    INSERT INTO products (
      name, price, barcode
    ) VALUES (
      @name, @price, @barcode
    ) RETURNING *;
  `).get({ ...product })!
  
  return res.redirect(303, `/products/${refid}`)
}

export const updateForm = (req: Request, res: Response) => {
  const product = res.locals.db.prepare(/* sql */ `
    SELECT
      refid,
      name, price, barcode
    FROM products c
    WHERE refid = ?
  `).get(req.params.id)
  return res.render('product/product-form.vto', { mode: 'update', product })
}

export const update = (req: Request, res: Response) => {
  const validation = productSchema.safeParse(req.body)
  if (!validation.success) {
    res.status(400)
    return res.render('product/product-form.vto', { mode: 'update', error: validation.error })
  }

  const { refid } = res.locals.db.prepare<{}, { refid: string }>(/* sql */`
    UPDATE products
    SET
      updated_at = datetime('now'),
      name = @name, price = @price, barcode = @barcode
    WHERE refid = @refid
    RETURNING *;
  `).get({ ...validation.data, refid: req.params.id })!
  
  return res.redirect(303, `/products/${refid}`)
}

export const del = (req: Request, res: Response) => {
  res.locals.db.prepare(/* sql */`
    DELETE FROM products WHERE refid = ?
  `).run(req.params.id)
  
  return res.redirect(303, `/products`)
}
