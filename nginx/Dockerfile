FROM node:24-alpine AS build
WORKDIR /app
COPY client/package*.json ./
RUN npm ci
COPY client/index.html client/vite.config.js ./
COPY client/src ./src
COPY client/public ./public
RUN npm run build

FROM nginx:stable-alpine
COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY nginx/salon-routes.inc nginx/salon-headers.inc /etc/nginx/
COPY --from=build /app/dist /usr/share/nginx/html
