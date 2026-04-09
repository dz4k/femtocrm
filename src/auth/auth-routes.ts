import type { NextFunction, Request, Response } from 'express'
import { z } from 'zod'

import { hashPassword, verifyPassword } from './password-hash.ts';

declare global {
  namespace CookieSessionInterfaces {
    interface CookieSessionObject {
      user: string | undefined;
    }
  }
}

export const get = (req: Request, res: Response) =>
  res.render('auth/login.vto', { redirect_to: req.query.redirect_to })

export const post = (req: Request, res: Response) => {
  const validation = z.object({
    email: z.string(),
    password: z.string(),
    redirect_to: z.string().optional(),
  }).safeParse(req.body)
  if (!validation.success) {
    res.status(400)
    return res.render('auth/login.vto', { error: validation.error })
  }
  
  const { email, password, redirect_to } = validation.data
  const user = res.locals.db.prepare<[string], { refid: string, pwhash: string }>(/* sql */`
    SELECT refid, email, pwhash FROM users WHERE email = ?
  `).get(email)

  if (!user) {
    res.status(400)
    return res.render('auth/login.vto', {
      error: 'Yanlış kullanıcı adı veya şifre',
      redirect_to,
    })
  }
  
  if (!user.pwhash) {
    // User has no password.
    req.session!.user = user.refid
    return res.redirect('/me/set-password')
  }
  
  const pwcheck = verifyPassword(user.pwhash, password)

  if (!pwcheck) {
    res.status(400)
    return res.render('auth/login.vto', {
      error: 'Yanlış kullanıcı adı veya şifre',
      redirect_to,
    })
  }

  // Login successful

  req.session!.user = user.refid
  return res.redirect('/')
}

export const middleware = (req: Request, res: Response, next: NextFunction) => {
  if (req.session!.user) {
    res.locals.user = res.locals.db.prepare<[string], { refid: string, pwhash: string }>(/* sql */
      `SELECT refid, email, forename, surname, pwhash FROM users WHERE refid = ?`
    ).get(req.session!.user)
  }
  next()
}

export const requireLogin = (req: Request, res: Response, next: NextFunction) => {
  if (res.locals.user) next()
  else return res.redirect(302,
    `/login?redirect_to=${encodeURIComponent(req.url)}`)
}

export const setPasswordPage = (req: Request, res: Response) => {
  if (!res.locals.user) return res.redirect('/')
  if (res.locals.user.pwhash !== null) return res.redirect('/')
  
  return res.render('auth/set-password.vto', { user: res.locals.user })
}

export const setPassword = (req: Request, res: Response) => {
  if (!req.session!.user) return res.redirect('/')
  const user = res.locals.db.prepare<[string], { refid: string, pwhash: string }>(/* sql */`
    SELECT refid, email, pwhash FROM users WHERE refid = ?
  `).get(req.session!.user)
  if (!user) return res.redirect('/')
  
  // DO NOT LET SETTING PASSWORD FROM THIS ROUTE IF USER ALREADY HAS A PASSWORD
  if (user.pwhash !== null) return res.redirect('/')
  
  const validation = z.object({ password: z.string().min(8) })
    .safeParse(req.body)
  if (!validation.success) {
    res.status(400)
    return res.render('auth/login.vto', { error: validation.error })
  }
  
  const { password } = validation.data
  const pwHash = hashPassword(password)
  
  res.locals.db.prepare<[string, string]>(/* sql */`
    UPDATE users SET pwhash = ? WHERE refid = ?
  `).run(pwHash, user.refid)
  
  return res.redirect('/')
}

export const logout = (req: Request, res: Response) => {
  req.session!.user = undefined
  return res.redirect('/')
}
