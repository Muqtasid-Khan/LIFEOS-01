# Production container for Google Cloud Run or Docker hosts
FROM node:22-alpine AS base
WORKDIR /app

# Install all dependencies (vite & tsx are needed for build + production server entrypoint)
COPY package.json package-lock.json* ./
RUN npm ci

# Copy application source and build the Vite PWA bundle
COPY . .
RUN npm run build

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

CMD ["npm", "start"]
