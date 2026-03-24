# Stage 1: Build the Vite React app
FROM node:20-alpine AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# In Docker, the client talks to the same origin via nginx reverse proxy
ENV VITE_API_BASE_URL=/api
ENV VITE_USE_MOCK=false
ENV VITE_USE_REAL_AUTH=true

RUN npm run build

# Stage 2: Serve with nginx
FROM nginx:alpine

COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
