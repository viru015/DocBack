FROM public.ecr.aws/docker/library/eclipse-temurin:21-jdk-alpine AS build
WORKDIR /workspace
COPY mvnw pom.xml ./
COPY .mvn .mvn
RUN chmod +x mvnw && ./mvnw -q -B dependency:go-offline
COPY src src
RUN ./mvnw -q -B package -DskipTests

FROM public.ecr.aws/docker/library/eclipse-temurin:21-jre-alpine AS runtime
RUN apk add --no-cache curl \
    && addgroup -S docback \
    && adduser -S docback -G docback

WORKDIR /app
COPY --from=build /workspace/target/*.jar app.jar
RUN chown -R docback:docback /app

USER docback
EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=5s --start-period=180s --retries=4 \
  CMD curl -fsS "http://127.0.0.1:${PORT:-${SERVER_PORT:-8080}}/api/health/ready" || exit 1

ENTRYPOINT ["sh", "-c", "exec java -Xms96m -Xmx208m -XX:MaxMetaspaceSize=100m -XX:ReservedCodeCacheSize=48m -Xss512k -XX:+UseSerialGC -Djava.security.egd=file:/dev/./urandom -Dserver.port=\"${PORT:-${SERVER_PORT:-8080}}\" -jar /app/app.jar"]
