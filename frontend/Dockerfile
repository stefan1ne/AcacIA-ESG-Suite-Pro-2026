# Usa un'immagine ufficiale di Node.js. `alpine` è una versione leggera, ottima per lo sviluppo.
FROM node:18-alpine

# Il comando 'apk' è il gestore di pacchetti di Alpine Linux.
RUN apk update && apk upgrade
RUN apk add --no-cache bash git

# Imposta la directory di lavoro all'interno del container
WORKDIR /app

# Copia package.json e package-lock.json (se esiste)
# Questo passaggio viene eseguito separatamente per sfruttare la cache di Docker,
# in modo da non reinstallare le dipendenze ad ogni modifica del codice.
COPY package*.json ./

# Installa le dipendenze del progetto
RUN npm install

# Copia il resto del codice sorgente dell'applicazione nella directory di lavoro
COPY . .

# Esponi la porta 3000, quella su cui Vite viene eseguito in modalità sviluppo
EXPOSE 3000

# Il comando per avviare l'applicazione quando il container parte.
# `npm run dev` avvierà il server di sviluppo di Vite, che grazie alla configurazione
# in vite.config.ts risponderà alle richieste dall'esterno del container.
CMD ["npm", "run", "dev"]