# syntax=docker/dockerfile:1
FROM node:22-alpine

# Herramientas básicas
RUN apk add --no-cache bash unzip

# El script vive en /app; el trabajo real en /work (que montaremos)
WORKDIR /app
COPY scripts/normalize-notion-export.mjs /app/normalize-notion-export.mjs
COPY entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

# Carpeta de trabajo (montada por -v)
WORKDIR /work
ENTRYPOINT ["/entrypoint.sh"]
