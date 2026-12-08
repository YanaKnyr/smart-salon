root /usr/share/nginx/html;
index index.html;
client_max_body_size 10m;
gzip on;
gzip_types text/css application/javascript application/json image/svg+xml;

location /api/ {
  proxy_pass http://api:3000;
  proxy_http_version 1.1;
  proxy_set_header Host $http_host;
  proxy_set_header X-Real-IP $remote_addr;
  proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  proxy_set_header X-Forwarded-Proto $scheme;
}

location ~ "^/uploads/portfolio/[0-9a-f-]{36}(-thumb)?\.webp$" {
  root /var/www;
  try_files $uri =404;
  expires 5m;
}

location /uploads/ {
  return 404;
}

location / {
  try_files $uri /index.html;
}
