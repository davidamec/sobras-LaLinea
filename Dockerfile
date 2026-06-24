# Node + Python en la misma imagen: Express es el servidor,
# opcut (Python) se invoca por CLI desde Node para optimizar cortes.
FROM node:20-slim

# Python 3 + opcut (incluye dependencia de cairo para generar SVG/PDF).
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 python3-pip libcairo2 \
 && rm -rf /var/lib/apt/lists/* \
 && pip3 install --no-cache-dir --break-system-packages opcut==0.4.16

WORKDIR /app

COPY package*.json ./
RUN npm install --omit=dev

COPY . .

EXPOSE 3600
CMD ["node", "src/index.js"]
