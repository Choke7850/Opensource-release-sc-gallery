FROM nginx:alpine

# Create dedicated non-root user (UID/GID 10101) and clean default configs
RUN addgroup -g 10101 -S scphoto \
    && adduser -u 10101 -S -G scphoto -H -s /sbin/nologin scphoto \
    && rm -rf /etc/nginx/conf.d/* /etc/nginx/nginx.conf \
    && mkdir -p /tmp/nginx/client_temp /tmp/nginx/proxy_temp /tmp/nginx/fastcgi_temp \
                /tmp/nginx/uwsgi_temp /tmp/nginx/scgi_temp \
                /srv/scphoto/media/originals_cache /srv/scphoto/media/thumb /srv/scphoto/media/preview /srv/scphoto/originals/photos \
    && chown -R 10101:10101 /tmp/nginx /var/cache/nginx /var/log/nginx

COPY infra/nginx/nginx.conf /etc/nginx/nginx.conf
COPY infra/nginx/snippets /etc/nginx/snippets
COPY infra/nginx/conf.d /etc/nginx/conf.d

USER 10101:10101
EXPOSE 16101

HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 \
    CMD wget -qO- http://127.0.0.1:16101/_nginx_healthz >/dev/null 2>&1 || exit 1

CMD ["nginx", "-g", "daemon off;"]
