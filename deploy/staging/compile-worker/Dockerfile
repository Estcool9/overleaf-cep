ARG NODE_BASE_IMAGE
FROM ${NODE_BASE_IMAGE:?Set NODE_BASE_IMAGE to a verified immutable Node.js 24 image digest}
WORKDIR /app
COPY protocol.mjs state-crypto.mjs broker.mjs ./
RUN mkdir -p /var/lib/overleaf-broker && chown -R 10001:10001 /app /var/lib/overleaf-broker
VOLUME ["/var/lib/overleaf-broker"]
USER 10001:10001
ENV NODE_ENV=production
EXPOSE 8090
ENTRYPOINT ["node", "/app/broker.mjs"]
