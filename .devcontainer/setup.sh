#!/usr/bin/env bash
# One-time setup when a Codespace (or dev container) is created.
set -euo pipefail

# .env is gitignored, so create one with a fresh session secret.
if [ ! -f .env ]; then
  cp .env.example .env
  secret=$(openssl rand -base64 32)
  sed -i "s|^SESSION_SECRET=.*|SESSION_SECRET=\"$secret\"|" .env
fi

npm ci                     # also runs `prisma generate` via postinstall
npx prisma migrate deploy  # creates dev.db with the current schema
npm run db:seed            # demo shop at /demo, owner password "demo-owner"
