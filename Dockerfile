# Offline-friendly Dockerfile.
#
# This environment cannot reliably reach https://registry.npmjs.org, so running
# `npm ci` inside Docker often fails and leads to "nest: not found".
# We instead reuse the existing `node_modules/` already installed on the host
# (Ubuntu) by including it in the build context.
#
# If you build on a clean machine, run `npm ci` in backend/ first (or restore the
# original Dockerfile that installs deps from the network).

FROM node:20-alpine AS build
WORKDIR /app

# Copy the whole backend including host-installed node_modules.
COPY . .

# Fail fast with a clear message if dependencies are missing from the context.
RUN test -d node_modules || (echo "Missing node_modules in build context. Run 'cd backend && npm ci' on the host first." >&2 && exit 1)

RUN npm run build

# Keep only production deps for the runtime image (does not require network).
RUN npm prune --omit=dev --no-audit --no-fund

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production

COPY --from=build /app/package*.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/scripts ./scripts
COPY --from=build /app/Catalogue_DreadLocks_CM2_Saisie_Client.xlsx ./Catalogue_DreadLocks_CM2_Saisie_Client.xlsx

EXPOSE 3000
CMD ["node", "dist/main"]

