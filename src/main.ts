import express from "express";
import cookieSession from "cookie-session";

import ventoEngine from './common/views.ts';

const app = express();

app.engine("vto", ventoEngine);
app.set("view engine", "vto");
app.set("views", "./src/views");

app.use(express.urlencoded({ extended: true }))

app.use(
  cookieSession({
    secret: process.env.SECRET as string,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  }),
);

import * as auth from "./auth/auth-routes.ts";
import * as customers from "./customer/customer-routes.ts";
import * as conversations from "./events/conversation/conversation-routes.ts";
import * as products from "./products/product-routes.ts";

app.use(auth.middleware)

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

app.get("/conversations", auth.requireLogin, conversations.get)
app.get("/customers/:customer_id/conversations", auth.requireLogin, conversations.get)
app.get("/customers/:customer_id/conversations/new", auth.requireLogin, conversations.createForm)
app.post("/customers/:customer_id/conversations", auth.requireLogin, conversations.post)
app.get("/conversations/:id", auth.requireLogin, conversations.getDetail)
app.get("/conversations/:id/edit", auth.requireLogin, conversations.updateForm)
app.put("/conversations/:id", auth.requireLogin, conversations.update)
app.post("/conversations/:id/edit", auth.requireLogin, conversations.update)

app.get("/", auth.requireLogin, products.get)
app.get("/products", auth.requireLogin, products.get)
app.get("/products/new", auth.requireLogin, products.createForm)
app.post("/products", auth.requireLogin, products.post)
app.get("/products/:id", auth.requireLogin, products.getDetail)
app.get("/products/:id/edit", auth.requireLogin, products.updateForm)
app.put("/products/:id", auth.requireLogin, products.update)
app.post("/products/:id/edit", auth.requireLogin, products.update)

if (import.meta.main) {
  const port = Number(process.env.PORT ?? 5000);
  app.listen(port, (e) => {
    if (e) console.error(e);
    else console.log(`Listening...`);
  });
}
