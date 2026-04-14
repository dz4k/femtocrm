#       femtoCRM

A really simple CRM for my dad

- single-tenant
- tracks client conversations, purchases and payments

architecture inspired by [<cite>Building the Hundred-Year Web Service</cite>](https://unplannedobsolescence.com/talks/building-the-hundred-year-web-service/)

##      development prerequisites

- Node.js v25+

Optional:

- a POSIX-compliant shell (to run scripts from the `tool` directory)
- watchexec (used by <./tool/dev> to run a dev server that restarts on code changes)
- sqlite3 command-line tool (used by <./tool/local-db> to provide a SQL shell into the development database)
- flyctl (for deployment)

For runtime dependencies, see package.json.

##      runtime requirements

Environment variables:

- `DATABASE`: a SQLite connection string, usually a file path.
  If not set, an in-memory database will be used that resets when the app restarts
- `SECRET`: a secret key used for encrypting and signing session cookies.
  You can generate a random string to use here in many ways,
  e.g. with the command `head -c 36 /dev/random | base64`
- `NODE_ENV`: Set to `production` if you're running in production.
- `PORT`: Defaults to 5000.
