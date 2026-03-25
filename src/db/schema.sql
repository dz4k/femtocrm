create table if not exists users (
  id          integer primary key,
  created_at  text    default current_timestamp,
  updated_at  text,

  refid     text  not null unique, -- uuid4
  email     text  not null,
  forename  text  not null,
  surname   text  not null,
  pwhash    text  null
);

create table if not exists customers (
  id          integer primary key,
  refid       text    not null unique,
  created_at  text    default current_timestamp,
  updated_at  text,
  
  name      text  not null,

  adr1      text, -- street address
  adr2      text, -- cont'd
  district  text, -- TR: district
  locality  text, -- TR: county
  region    text, -- TR: city
  postcode  text,
  country   text,
  
  email     text,
  tel       text
);

create table if not exists conversations (
  id          integer primary key,
  refid       text    not null unique,
  created_at  text    default current_timestamp,
  updated_at  text,
  
  customer_id int   not null  references customers(id),
  
  occurred_at text  not null  default current_timestamp,
  notes       text,
  medium      text,
  check (medium in ("tel", "face-to-face", "message"))
);

create table if not exists products (
  id          integer primary key,
  refid       text    not null unique,
  created_at  text    default current_timestamp,
  updated_at  text,
  
  name            text    not null,
  price           integer not null,
  price_currency  text    not null default ('TRY'),
  barcode         text
);
