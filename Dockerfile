# ────────────────────────────────────────────
# Stage 1: Build NestJS Backend
# ────────────────────────────────────────────
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci --prefer-offline
COPY . .
RUN npm run build

# ────────────────────────────────────────────
# Stage 2: Run production
# ────────────────────────────────────────────
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --prefer-offline --omit=dev
COPY --from=build /app/dist ./dist
COPY --from=build /app/scripts ./scripts
COPY --from=build /app/Catalogue_DreadLocks_CM2_Saisie_Client.xlsx ./Catalogue_DreadLocks_CM2_Saisie_Client.xlsx
EXPOSE 3000
CMD ["node", "dist/main"]
