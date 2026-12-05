FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install --omit=dev
COPY . .
ENV PORT=4318
EXPOSE 4318
CMD ["node", "src/index.js"]
