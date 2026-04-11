FROM node:20-alpine AS build

WORKDIR /app

COPY client/package.json client/package-lock.json ./client/
WORKDIR /app/client
RUN npm ci

COPY client ./ 

ENV VITE_API_BASE_URL=/api
ENV VITE_USE_MOCK=false
ENV VITE_USE_REAL_AUTH=true

RUN npm run build

FROM nginx:alpine

COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/client/dist /usr/share/nginx/html

EXPOSE 80
