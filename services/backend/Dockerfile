FROM maven:3.9.11-eclipse-temurin-21 AS build
WORKDIR /src
COPY pom.xml ./
RUN mvn -B -ntp dependency:go-offline
COPY src src
RUN mvn -B -ntp -DskipTests package

FROM eclipse-temurin:21-jre-jammy
RUN apt-get update && apt-get install -y --no-install-recommends curl && rm -rf /var/lib/apt/lists/* && useradd -u 11001 -m arena
WORKDIR /app
COPY --from=build /src/target/arena-0.1.0.jar arena.jar
USER arena
EXPOSE 8080
ENTRYPOINT ["java","-jar","arena.jar"]
