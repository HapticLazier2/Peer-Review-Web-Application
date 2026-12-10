# PeerProof front end: the Vite dev server, which also proxies /api to Django (see vite.config.js).
FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

EXPOSE 5173

# --host makes Vite listen on 0.0.0.0 so the browser can reach it from outside the container.
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]
