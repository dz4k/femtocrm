import type { NextFunction, Request, Response } from 'express'
import { z } from 'zod'

const conversationSchema = z.object({
  occurred_at: z.coerce.date(),
  notes: z.string().optional(),
  medium: z.enum(["tel", "face-to-face", "message"]).optional(),
})

export const get = (req: Request, res: Response) => {
  const conversations = res.locals.db.prepare(/* sql */ `
    SELECT
      co.id, co.refid, co.created_at,
      occurred_at, notes, medium,
      cu.name as customer_name, cu.refid as customer_refid
    FROM conversations co
    JOIN customers cu ON co.customer_id = cu.id
    ORDER BY co.occurred_at DESC;
  `).all()
  
  return res.render('conversation/conversation-master.vto', { conversations })
}

export const getDetail = (req: Request, res: Response) => {
  const conversation = res.locals.db.prepare(/* sql */ `
    SELECT
      c.id, c.refid, c.created_at,
      occurred_at, notes, medium,
      cu.name as customer_name, cu.refid as customer_refid
    FROM conversations c
    JOIN customers cu ON c.customer_id = cu.id
    WHERE c.refid = ?;
  `).get(req.params.id)
  
  return res.render('conversation/conversation-detail.vto', { conversation })
}

export const createForm = (req: Request, res: Response) => {
  const customer = res.locals.db.prepare(/* sql */ `
    SELECT
      id, refid, name
    FROM customers
    WHERE refid = ?;
  `).get(req.params.customer_id)
  return res.render('conversation/conversation-form.vto', {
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

  const validation = conversationSchema.safeParse(req.body)
  if (!validation.success) {
    res.status(400)
    return res.render('conversation/conversation-form.vto', { mode: 'create', error: validation.error, customer })
  }
  
  const conversation = validation.data
  
  const { refid } = res.locals.db.prepare<{}, { refid: string }>(/* sql */`
    INSERT INTO conversations (
      customer_id,
      occurred_at, notes, medium
    ) VALUES (
      @customer_id,
      @occurred_at, @notes, @medium
    ) RETURNING *;
  `).get({
    ...conversation,
    occurred_at: conversation.occurred_at.toISOString().slice(0, 10),
    customer_id: customer.id,
  })!
  
  return res.redirect(303, `/conversations/${refid}`)
}

export const updateForm = (req: Request, res: Response) => {
  const conversation = res.locals.db.prepare(/* sql */ `
    SELECT
      id, refid, created_at,
      occurred_at, notes, medium
    FROM conversations c
    WHERE refid = ?
  `).get(req.params.id)
  return res.render('conversation/conversation-form.vto', { mode: 'update', conversation })
}

export const update = (req: Request, res: Response) => {
  const validation = conversationSchema.safeParse(req.body)
  if (!validation.success) {
    res.status(400)
    return res.render('conversation/conversation-form.vto', { mode: 'update', error: validation.error })
  }

  const { refid } = res.locals.db.prepare<{}, { refid: string }>(/* sql */`
    UPDATE conversations
    SET
      updated_at = datetime('now'),
      @occurred_at = occurred_at, @notes = notes, @medium = medium
    WHERE refid = @refid
    RETURNING *;
  `).get({ ...validation.data, refid: req.params.id })!
  
  return res.redirect(303, `/conversations/${refid}`)
}

export const del = (req: Request, res: Response) => {
  const result = res.locals.db.prepare<{}, { cust_refid: string }>(/* sql */`
    DELETE FROM conversations WHERE refid = ?
    RETURNING (
      SELECT c.refid FROM customers c
      WHERE c.id = conversations.customer_id
    ) AS cust_refid
  `).get(req.params.id)
  if (!result) res.status(404)
  else return res.redirect(303, `/customers/${result.cust_refid}`)
}
