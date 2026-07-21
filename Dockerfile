# Imagen de producción: solo Node. El motor de optimización
# (src/rectpack-engine.js) es JavaScript puro — ya no se usa opcut/Python.
FROM node:20-slim

WORKDIR /app

COPY package*.json ./
RUN npm install --omit=dev

COPY . .

EXPOSE 3600
CMD ["node", "src/index.js"]
