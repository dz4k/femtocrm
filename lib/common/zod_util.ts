import z from "zod";

export const formOptional = <T extends z.ZodType>(schema: T) =>
  z.preprocess(x => x == '' ? null : x, schema.nullable().optional())
