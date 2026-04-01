import { db } from "../db/db.ts";

const [, , email, forename, surname] = process.argv;
const refid = crypto.randomUUID();
db.prepare(/* sql */ `
  INSERT INTO users ( refid,  email,  forename,  surname )
  VALUES            (@refid, @email, @forename, @surname )
`).run(             { refid,  email,  forename,  surname });
