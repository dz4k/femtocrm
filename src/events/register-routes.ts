import type { NextFunction, Request, Response } from 'express'
import { db } from '../db/db.ts'

export const get = (req: Request, res: Response) => {
  const events = db.prepare(/* sql */ `
    select
      p.id, p.refid, p.customer_id,
      c.name as customer_name, c.refid as customer_refid,
      p.received_at as sort_date, 'payment' as event_type, p.amount,
      p.ext_refid, p.method,
      null as line_items,
      p.notes, p.currency
    from payments p
    join customers c on p.customer_id = c.id
  union all
    select
      sd.id, sd.refid, sd.customer_id,
      c.name as customer_name, c.refid as customer_refid,
      sd.sold_at as sort_date, 'sale' as event_type, -sd.total_amount as amount,
      null as ext_refid, null as method,
      sd.line_items,
      sd.notes, sd.currency
    from sale_details sd
    join customers c on sd.customer_id = c.id
  order by sort_date;
  `).all()
  
  return res.render('register/register', { events })
}
