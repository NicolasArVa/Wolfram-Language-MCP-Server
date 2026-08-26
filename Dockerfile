FROM node:22

ENV PORT=3000
EXPOSE 3000

COPY package* .

RUN npm install

COPY . .

RUN npm run build

CMD ["node", "./build/index.js"]