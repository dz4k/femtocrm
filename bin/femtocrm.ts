#!/usr/bin/env node

import { db, type Database } from "../lib/db/db.ts";
import { migrate } from "../lib/db/migrate.ts";

migrate(db);

import { z } from "zod"
z.config(z.locales.tr())

import express from "express";
import cookieSession from "cookie-session";

import ventoEngine, { getIcon } from '../lib/common/views.ts';

const app = express();

declare global {
  namespace Express {
    interface Locals {
      db: Database
    }
  }
}

app.set("trust proxy", 1)

app.engine("vto", ventoEngine);
app.set("view engine", "vto");
app.set("views", "./src/views");

app.use(express.urlencoded({ extended: true }))

app.use((_, res, next) => {
  res.locals.db = db
  next()
})

app.use((_, res, next) => {
  res.header('x-content-type-options', 'nosniff')
  res.header('referrer-policy', 'strict-origin-when-cross-origin')
  res.header('x-frame-options', 'DENY')
  res.header('strict-transport-security', 'max-age=31536000; includeSubDomains')
  res.header('x-xss-protection', '0')
  res.header('content-security-policy',
    "default-src  'self';" +
    "script-src   'self' 'unsafe-inline' https://cdn.jsdelivr.net 'unsafe-eval';" +
    "style-src    'self' 'unsafe-inline' https://cdn.jsdelivr.net;" +
    "img-src      'self' data:;")
  next()
})

app.use(
  cookieSession({
    name: 'session',
    secret: process.env.SECRET as string,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    sameSite: 'lax',
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
  }),
);

import * as auth from "../lib/auth/auth-routes.ts";
import * as customers from "../lib/customer/customer-routes.ts";
import * as conversations from "../lib/events/conversation/conversation-routes.ts";
import * as payments from "../lib/events/payment/payment-routes.ts";
import * as sales from "../lib/events/sale/sale-routes.ts";
import * as products from "../lib/products/product-routes.ts";
import * as register from "../lib/events/register-routes.ts";

app.get("/favicon.svg", (req, res) =>
  res.header('content-type', 'image/svg+xml').send(getIcon('arrow-right-left')));
app.use("/public", express.static('src/public'))

app.use(auth.middleware);

app.get("/login", auth.get);
app.post("/login", auth.post);
app.post("/logout", auth.logout);

app.get("/me/set-password", auth.setPasswordPage);
app.post("/me/set-password", auth.setPassword);

app.get("/", auth.requireLogin, customers.get)
app.get("/customers", auth.requireLogin, customers.get)
app.get("/customers/new", auth.requireLogin, customers.createForm)
app.post("/customers", auth.requireLogin, customers.post)
app.get("/customers/:id", auth.requireLogin, customers.getDetail)
app.get("/customers/:id/edit", auth.requireLogin, customers.updateForm)
app.put("/customers/:id", auth.requireLogin, customers.update)
app.post("/customers/:id/edit", auth.requireLogin, customers.update)
app.delete("/customers/:id", auth.requireLogin, customers.del)

app.get("/conversations", auth.requireLogin, conversations.get)
app.get("/customers/:customer_id/conversations", auth.requireLogin, conversations.get)
app.get("/customers/:customer_id/conversations/new", auth.requireLogin, conversations.createForm)
app.post("/customers/:customer_id/conversations", auth.requireLogin, conversations.post)
app.get("/conversations/:id", auth.requireLogin, conversations.getDetail)
app.get("/conversations/:id/edit", auth.requireLogin, conversations.updateForm)
app.put("/conversations/:id", auth.requireLogin, conversations.update)
app.post("/conversations/:id/edit", auth.requireLogin, conversations.update)
app.delete("/conversations/:id", auth.requireLogin, conversations.del)

app.get("/payments", auth.requireLogin, payments.get)
app.get("/customers/:customer_id/payments", auth.requireLogin, payments.get)
app.get("/customers/:customer_id/payments/new", auth.requireLogin, payments.createForm)
app.post("/customers/:customer_id/payments", auth.requireLogin, payments.post)
app.get("/payments/:id", auth.requireLogin, payments.getDetail)
app.get("/payments/:id/edit", auth.requireLogin, payments.updateForm)
app.put("/payments/:id", auth.requireLogin, payments.update)
app.post("/payments/:id/edit", auth.requireLogin, payments.update)
app.delete("/payments/:id", auth.requireLogin, payments.del)

app.get("/sales", auth.requireLogin, sales.get)
app.get("/customers/:customer_id/sales", auth.requireLogin, sales.get)
app.get("/customers/:customer_id/sales/new", auth.requireLogin, sales.createForm)
app.post("/customers/:customer_id/sales", auth.requireLogin, sales.post)
app.get("/sales/:id", auth.requireLogin, sales.getDetail)
app.get("/sales/:id/edit", auth.requireLogin, sales.updateForm)
app.put("/sales/:id", auth.requireLogin, sales.update)
app.post("/sales/:id/edit", auth.requireLogin, sales.update)
app.delete("/sales/:id", auth.requireLogin, sales.del)

app.get("/products", auth.requireLogin, products.get)
app.get("/products/new", auth.requireLogin, products.createForm)
app.post("/products", auth.requireLogin, products.post)
app.get("/products/:id", auth.requireLogin, products.getDetail)
app.get("/products/:id/edit", auth.requireLogin, products.updateForm)
app.put("/products/:id", auth.requireLogin, products.update)
app.post("/products/:id/edit", auth.requireLogin, products.update)
app.delete("/products/:id", auth.requireLogin, products.del)

app.get("/register", auth.requireLogin, register.get)

const port = Number(process.env.PORT ?? 5000);
app.listen(port, (e) => {
  if (e) {
    console.error(e);
    process.exit(1);
  } else console.log(`Listening...`);
});
