import type { Request, Response } from "express"
import { ZodType } from "zod"

export const HTTPError = class extends Error {
  constructor(status, message, detail) {
    
  }
}

export const parseBody = <T>(
  req: Request,
  res: Response,
  schema: ZodType<T>
) => {
  const result = schema.safeParse(req.body)
  if (result.error) {
    res.status(400)
    res.render("common/views/validation-error", result.error)
  }
}
