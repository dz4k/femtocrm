FROM node:25-alpine

RUN apk update && apk add sqlite

VOLUME /var/lib/femtocrm

ENV NODE_ENV=production
ENV DATABASE=/var/lib/femtocrm/femtocrm.sqlite3
ENV PATH=$PATH:/usr/src/femtocrm/bin:/usr/src/femtocrm/tool

WORKDIR /usr/src/femtocrm
COPY package*.json .
RUN npm ci --production

COPY . .

ENTRYPOINT ["femtocrm.ts"]
