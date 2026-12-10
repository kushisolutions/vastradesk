#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(pwd)"
API_DIR="$ROOT_DIR/apps/api"
SCHEMA_FILE="$API_DIR/prisma/schema.prisma"
STORE_SERVICE="$API_DIR/src/modules/store/store.service.ts"

echo "==> Checking workspace paths..."
if [ ! -f "$SCHEMA_FILE" ]; then
  echo "Error: Could not find $SCHEMA_FILE. Run this from your repo root."
  exit 1
fi

echo "==> Fixing PrismaService import path in store.service.ts (if present)..."
if [ -f "$STORE_SERVICE" ]; then
  node -e '
    const fs = require("fs");
    const p = process.argv[1];
    let src = fs.readFileSync(p, "utf8");
    src = src.replace(/from\s+["\x27]\.\.\/\.\.\/prisma\/prisma\.service["\x27]/g, "from \"../../common/prisma/prisma.service\"");
    fs.writeFileSync(p, src, "utf8");
  ' "$STORE_SERVICE"
fi

echo "==> Normalizing generator client in schema.prisma if custom output is present..."
node -e '
  const fs = require("fs");
  const p = process.argv[1];
  let schema = fs.readFileSync(p, "utf8");
  schema = schema.replace(
    /(generator\s+client\s*\{[\s\S]*?)output\s*=\s*"[^"]*"\s*\n/m,
    "$1"
  );
  fs.writeFileSync(p, schema, "utf8");
' "$SCHEMA_FILE"

echo "==> Approving builds & generating Prisma Client..."
pnpm approve-builds @prisma/client prisma || true
pnpm --filter api exec prisma generate || (cd "$API_DIR" && pnpm exec prisma generate)

echo "==> Ensuring @prisma/client resolves cleanly in apps/api..."
if [ ! -e "$API_DIR/node_modules/@prisma/client" ] && [ -d "$ROOT_DIR/node_modules/@prisma/client" ]; then
  mkdir -p "$API_DIR/node_modules/@prisma"
  ln -sfn "$ROOT_DIR/node_modules/@prisma/client" "$API_DIR/node_modules/@prisma/client"
fi

echo "==> Running TypeScript typecheck in apps/api..."
pnpm --filter api exec tsc --noEmit || (cd "$API_DIR" && npx tsc --noEmit)

echo "==> Done! Prisma client generated and TypeScript checked."
