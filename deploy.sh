#!/bin/bash

# Exit immediately if a command exits with a non-zero status
set -e

echo "Starting deployment for adam-attendance-final..."

# 1. Ensure unique ports and essential environment variables (allow existing env overrides)
export WEB_PORT=${WEB_PORT:-3101}
export API_PORT=${API_PORT:-4101}
export POSTGRES_PORT=${POSTGRES_PORT:-5411}
export NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL:-https://attendance.webbea.qa/api}

export POSTGRES_DB=${POSTGRES_DB:-attendance}
export POSTGRES_USER=${POSTGRES_USER:-adam}
export POSTGRES_PASSWORD=${POSTGRES_PASSWORD:-adam_secure_password123}
export DATABASE_URL=${DATABASE_URL:-postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@postgres:5432/${POSTGRES_DB}?schema=public}
export JWT_SECRET=${JWT_SECRET:-super_secret_jwt_key_for_adam_attendance}

# Write variables to .env if not present or preserve
if [ ! -f .env ]; then
cat <<EOF > .env
WEB_PORT=$WEB_PORT
API_PORT=$API_PORT
POSTGRES_PORT=$POSTGRES_PORT
NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
POSTGRES_DB=$POSTGRES_DB
POSTGRES_USER=$POSTGRES_USER
POSTGRES_PASSWORD=$POSTGRES_PASSWORD
DATABASE_URL=$DATABASE_URL
JWT_SECRET=$JWT_SECRET
EOF
fi

PROJECT_DIR="/var/www/adam-attendance-final"
echo "Creating project directory at $PROJECT_DIR"
sudo mkdir -p "$PROJECT_DIR"
sudo chown -R $USER:$USER "$PROJECT_DIR"

# If you are running this from inside the project directory, we will copy it over:
if [ "$PWD" != "$PROJECT_DIR" ]; then
    echo "Copying files to $PROJECT_DIR..."
    rsync -a --exclude 'node_modules' --exclude '.next' ./ "$PROJECT_DIR/"
fi

cd "$PROJECT_DIR"

# 2. Modify docker-compose.prod.yml dynamically to bind ports safely
echo "Creating docker-compose.override.yml to map ports safely..."
cat <<EOF > docker-compose.override.yml
services:
  web:
    ports:
      - "172.17.0.1:${WEB_PORT}:3000"
  api:
    ports:
      - "172.17.0.1:${API_PORT}:4000"
  postgres:
    ports:
      - "172.17.0.1:${POSTGRES_PORT}:5432"
EOF

# 3. Build and start the docker containers
echo "Building and starting Docker containers..."
sudo docker-compose -f docker-compose.prod.yml -f docker-compose.override.yml down
sudo docker-compose -f docker-compose.prod.yml -f docker-compose.override.yml build
sudo docker-compose -f docker-compose.prod.yml -f docker-compose.override.yml up -d

# 4. Run database migrations safely
echo "Running Prisma migrations in api container..."
sudo docker-compose -f docker-compose.prod.yml -f docker-compose.override.yml exec -T api npx prisma migrate deploy || true

echo "------------------------------------------------------"
echo "Deployment finished! Web: http://172.17.0.1:${WEB_PORT} | API: http://172.17.0.1:${API_PORT}"
echo "Nginx will proxy external traffic to attendance.webbea.qa"
echo "------------------------------------------------------"
