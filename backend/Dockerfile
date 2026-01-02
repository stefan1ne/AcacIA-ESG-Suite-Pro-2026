# ==================================
# BACKEND DOCKERFILE
# ==================================
# Stage 1: Build - Installa tutte le dipendenze, incluse quelle di sviluppo
FROM node:18-alpine AS builder

# Il comando 'apk' è il gestore di pacchetti di Alpine Linux.
RUN apk update && apk upgrade
RUN apk add --no-cache bash git

# Imposta la directory di lavoro
WORKDIR /app

# Copia i file di dipendenze e installale
# In questo modo, Docker non rieseguirà 'npm install' ad ogni modifica del codice
COPY package.json package-lock.json ./
RUN npm install

# Copia il resto del codice dell'applicazione
COPY . .

# Stage 2: Production - Crea l'immagine finale più leggera
FROM node:18-alpine

# Il comando 'apk' è il gestore di pacchetti di Alpine Linux.
RUN apk update && apk upgrade
RUN apk add --no-cache bash git

# Imposta la directory di lavoro
WORKDIR /app

# Copia le dipendenze dalla fase 'builder'
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json

# Copia il codice dell'applicazione dalla fase 'builder'
COPY --from=builder /app .

# Espone la porta definita nel file .env (default 4000)
# docker-compose.yml si occuperà di mappare questa porta
EXPOSE ${PORT:-4000}

# Comando per avviare l'applicazione
CMD ["npm", "start", "run"]