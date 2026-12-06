# Messenger

Next.js 16 + React 19 messenger with PostgreSQL, Prisma 7, Socket.IO and optional S3-compatible file storage.

## Requirements

- Node.js 22 LTS and npm
- Docker Engine with Docker Compose v2 (for PostgreSQL/Silo or container deployment)

## Local development (Windows PowerShell or other shells)

```powershell
npm run setup
npm run dev
```

`setup` installs the lockfile dependencies, creates `.env.test` from `.env.test.example` when needed, starts PostgreSQL, generates the Prisma client and applies development migrations. `dev` starts PostgreSQL and Silo if required, initializes the bucket, then starts Next.js and Socket.IO on the host.

Useful local commands:

| Command | Purpose |
| --- | --- |
| `npm run build` | Regenerate Prisma Client, compile Socket.IO, clear stale `.next` output and build Next.js for production |
| `npm run lint` | Run ESLint |
| `npm run prisma:validate` | Validate the Prisma schema |
| `npm run prisma:migrate` | Create/apply a local development migration |
| `npm run db:up` / `npm run db:down` | Start/stop the local PostgreSQL container |
| `npm run docker:test:up` | Run the complete development stack in Docker |

## Production deployment with Docker Compose

1. Copy `.env.prod.example` to `.env.prod`.
2. Replace every `REPLACE_WITH_*` value. Use long, unique secrets and set the public HTTPS domain and S3 public endpoint/CORS origin correctly.
3. Start the stack:

```powershell
npm run docker:prod:up
```

Use `npm run docker:prod:logs` and `npm run docker:prod:down` to inspect or stop it. PostgreSQL and object-storage data are kept in named volumes; `down` does not delete them.

## Home-host deployment (DuckDNS + Caddy)

1. Run `npm run home:init` once. It creates `.env.home`, generates database/JWT/Socket.IO/S3 secrets and writes them to that file.
2. Set `DUCKDNS_SUBDOMAIN`, `DUCKDNS_TOKEN` and `ACME_EMAIL` in `.env.home`.
3. Forward TCP ports 80 and 443 on the router to the host ports in `.env.home` (defaults: 18080 and 18443).
4. Run `npm run home:up`.

Useful commands: `npm run home:logs`, `npm run home:ps`, `npm run home:restart` and `npm run home:down`.

## Build and Docker design

There is one production build path: `npm run build`. It always generates the Prisma client from `prisma/schema.prisma`, compiles the Socket.IO server using `tsconfig.socket.json`, then runs `next build` after deleting the previous `.next` directory. This prevents stale route validators from a prior dev session from breaking production type checking.

`Dockerfile` builds the same production artifacts and creates a standalone Next.js runner image. `Dockerfile.dev` is only used by the full development Compose stack (`docker-compose.yml`). `docker-compose.prod.yml` and `docker-compose.home.yml` both use the production runner image.

Do not commit `.env`, `.env.test`, `.env.prod`, `.env.home` or any other real environment file. Only the `*.example` templates belong in source control. The `generated/`, `dist/` and `.next/` directories are build outputs and are intentionally excluded from the project archive/source control; Prisma Client and Socket.IO output are recreated by `npm run build`.
