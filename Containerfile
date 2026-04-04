FROM node:25-alpine

RUN apk update && apk add sqlite

WORKDIR /usr/src/femtocrm
COPY package*.json .
RUN npm ci --production

VOLUME /var/lib/femtocrm
ENV NODE_ENV=production
ENV DATABASE=/var/lib/femtocrm/femtocrm.sqlite3
ENV PATH=$PATH:/usr/src/femtocrm/tool

COPY . .

ENTRYPOINT ["node", "/usr/src/femtocrm/src/main.ts"]
