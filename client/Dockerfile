FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install
COPY . .
ARG VITE_API_URL=http://localhost:4318
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build

FROM node:22-alpine
WORKDIR /app
RUN npm install -g vite@6
COPY --from=build /app/dist ./dist
EXPOSE 4317
CMD ["vite", "preview", "--host", "0.0.0.0", "--port", "4317", "--strictPort", "--outDir", "dist"]
