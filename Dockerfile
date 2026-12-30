FROM node:26-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci --ignore-scripts
COPY tsconfig.json ./
COPY src/ src/
RUN npm exec -- tsc && npm prune --omit=dev --ignore-scripts

FROM node:26-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8080 BIND=0.0.0.0 STUDY_DIR=/data/nt-v6 PUBLIC_ORIGIN=https://khmerbible.com
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules node_modules/
COPY --from=build /app/dist dist/
COPY brand/*.svg brand/
COPY brand/icons/ brand/icons/
COPY brand/share/*.jpg brand/share/
COPY brand/themes/ brand/themes/
# The landing and review pages are assembled from these when the server starts.
COPY reader/ reader/
COPY ui/ ui/
COPY landing/ landing/
COPY review/ review/
USER node
EXPOSE 8080
HEALTHCHECK --interval=20s --timeout=4s --start-period=10s --retries=3 CMD ["node","-e","fetch('http://127.0.0.1:8080/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node","dist/http.js"]
