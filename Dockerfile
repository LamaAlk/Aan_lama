# Google Cloud Run: builds the site and serves it as static files on port 8080.
# Deploy from Cloud Shell:  gcloud run deploy raqim --source . --region me-central2 --allow-unauthenticated
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package*.json bun.lock* ./
RUN npm install --include=dev --no-audit --no-fund
COPY . .
RUN npm run build

FROM nginx:1.27-alpine
COPY --from=build /app/dist /usr/share/nginx/html
RUN printf 'server {\n  listen 8080;\n  root /usr/share/nginx/html;\n  location / { try_files $uri $uri/ /index.html; add_header Cache-Control "no-cache"; }\n  gzip on; gzip_types text/html application/javascript text/css image/svg+xml;\n}\n' > /etc/nginx/conf.d/default.conf
EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
