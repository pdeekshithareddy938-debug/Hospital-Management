FROM node:22-alpine
WORKDIR /app
COPY backend/package*.json ./backend/
COPY database/prisma ./database/prisma
WORKDIR /app/backend
RUN npm ci --omit=dev
RUN npx prisma generate --schema=../database/prisma/schema.prisma
COPY backend/src ./src
EXPOSE 5050
CMD ["node", "src/server.js"]
