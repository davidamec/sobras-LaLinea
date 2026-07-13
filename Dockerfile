# Node + Python en la misma imagen: Express es el servidor,
# opcut (Python) se invoca por CLI desde Node para optimizar cortes.
FROM node:20-slim

# Python 3 + opcut. opcut depende de pycairo, que se compila desde fuente:
# requiere compilador (gcc), cabeceras de Python y de cairo, y pkg-config.
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      python3 python3-pip python3-dev gcc pkg-config libcairo2 libcairo2-dev \
 && rm -rf /var/lib/apt/lists/* \
 && pip3 install --no-cache-dir --break-system-packages opcut==0.4.16 rectpack

WORKDIR /app

COPY package*.json ./
RUN npm install --omit=dev

COPY . .

EXPOSE 3600
CMD ["node", "src/index.js"]
