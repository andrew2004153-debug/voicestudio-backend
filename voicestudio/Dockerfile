FROM node:20-alpine

WORKDIR /app

# Copy dependency files first (for Docker layer caching)
COPY package*.json ./
RUN npm install --omit=dev

# Copy source code
COPY . .

# Create audio output folder
RUN mkdir -p audio_output

# Cloud Run uses PORT env variable
ENV PORT=8080
EXPOSE 8080

CMD ["node", "src/index.js"]
