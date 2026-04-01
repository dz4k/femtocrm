import { db } from "./db.ts"

db.exec(/* sql */ `
  create table if not exists users(
    id          integer primary key,
    created_at  text    default current_timestamp,
    updated_at  text,
  
    refid     text  not null unique, -- uuid4
    email     text  not null,
    forename  text  not null,
    surname   text  not null,
    pwhash    text  null
  );
`)

db.exec(/* sql */ `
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
`)

db.exec(/* sql */ `
  create table if not exists conversations (
    id          integer primary key,
    refid       text    not null unique,
    created_at  text    default current_timestamp,
    updated_at  text,
    
    customer_id int   not null  references customers(id),
    
    occurred_at text  not null  default current_timestamp,
    notes       text,
    medium      text,
    check (medium in ('tel', 'face-to-face', 'message', null))
  );
`)

db.exec(/* sql */ `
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
`)

db.exec(/* sql */ `
  create table if not exists sales (
    id          integer primary key,
    refid       text    not null unique,
    created_at  text    default current_timestamp,
    updated_at  text,
    
    customer_id integer not null  references customers(id),
    
    sold_at       text    default current_timestamp,
    total_amount  integer not null,
    currency      text    not null default ('TRY'),
    notes         text
  );
`)

db.exec(/* sql */ `
  create table if not exists sale_items (
    id          integer primary key,
    created_at  text    default current_timestamp,
  
    sale_id       integer not null  references sales(id) on delete cascade,
    product_id    integer           references products(id),
  
    name          text    not null,
    quantity      integer not null default 1 check (quantity > 0),
    unit_price    integer not null,
    currency      text    not null default ('TRY'),
    line_total    integer not null,
    notes         text
  );
`)

db.exec(/* sql */ `
  create table if not exists payments (
    id          integer primary key,
    refid       text    not null unique, -- uuid4
    created_at  text    default current_timestamp,
    updated_at  text,
  
    customer_id integer not null references customers(id),
  
    received_at text    not null  default current_timestamp,
    amount      integer not null,
    currency    text    not null  default ('TRY'),
    method      text,
    ext_refid   text,
    notes       text,
    check (method in ('cash','bank_transfer','card','cheque', null))
  );
`)

db.exec(/* sql */ `
  create view if not exists sale_details as
    select
      s.*,
      json_group_array(json_object(
        'name', si.name, 'quantity', si.quantity, 'unit_price', si.unit_price,
        'currency', si.currency, 'line_total', si.line_total, 'notes', si.notes,
        'product', json_object(
          'id', p.id, 'refid', p.refid, 'created_at', p.created_at,
          'name', p.name, 'price', p.price, 'barcode', p.barcode
        )
      )) as line_items
    from sale_items si
    join sales s on si.sale_id = s.id
    left join products p on si.product_id = p.id
    group by s.id;
`)

db.exec(/* sql */ `
  create view if not exists events as
    select
      co.id, co.refid, co.customer_id,
      co.occurred_at as sort_date, 'conversation' as event_type, 0 as amount,
      co.occurred_at, co.medium,
      null as received_at, null as amount, null as ext_refid, null as method,
      null as sold_at, null as total_amount, null as line_items,
      co.notes, null as currency
    from conversations co
  union all
    select
      p.id, p.refid, p.customer_id,
      p.received_at as sort_date, 'payment' as event_type, p.amount as amount,
      null as occurred_at, null as medium,
      p.received_at, p.amount, p.ext_refid, p.method,
      null as sold_at, null as total_amount, null as line_items,
      p.notes, p.currency
    from payments p
  union all
    select
      sd.id, sd.refid, sd.customer_id,
      sd.sold_at as sort_date, 'sale' as event_type, -sd.total_amount as amount,
      null as occurred_at, null as medium,
      null as received_at, null as amount, null as ext_refid, null as method,
      sd.sold_at, sd.total_amount, sd.line_items,
      sd.notes, sd.currency
    from sale_details sd;
`)

console.log('Migrations applied.')
