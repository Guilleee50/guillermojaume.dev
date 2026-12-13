# API del ranking de la edición navidad y de la caja de contacto (Node sin dependencias:
# node:sqlite y node:http). La misma imagen corre portfolio-mensajes (api/mensajes.ts).
# Se construye desde la raíz del repo: usa api/ y el calendario de src/navidad/dias.ts.
FROM node:24-alpine
WORKDIR /app
COPY api/db.ts api/server.ts api/cli.ts api/regalo.ts api/contacto.ts api/mensajes.ts api/reto.ts ./api/
COPY src/navidad/dias.ts ./src/navidad/
# /data es el volumen de la base de datos: al crearse hereda este dueño (node, 1000)
RUN mkdir /data && chown node:node /data
USER node
ENV NODE_ENV=production NODE_OPTIONS=--disable-warning=ExperimentalWarning
EXPOSE 8082
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD node -e "fetch('http://127.0.0.1:8082/salud').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
CMD ["node", "api/server.ts"]
