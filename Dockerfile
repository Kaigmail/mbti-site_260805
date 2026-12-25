FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server ./server
COPY data/questions.json data/pairs.json data/labels.json ./data/
COPY public ./public
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3100 DB_TYPE=sqlite SQLITE_PATH=/var/lib/hikembti/results.db
USER node
EXPOSE 3100
CMD ["node","server/index.js"]
