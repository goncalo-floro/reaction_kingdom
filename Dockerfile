FROM nginx:alpine

COPY nginx.conf /etc/nginx/nginx.conf
COPY src/public /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q --spider http://127.0.0.1/ || exit 1
