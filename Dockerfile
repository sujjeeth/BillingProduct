FROM eclipse-temurin:21-jre@sha256:6685f53f44eb3e4878625c6995e05384066e9d400df2eb18fcc7888740492ec7
WORKDIR /app
COPY target/school-billing-backend-0.1.0-SNAPSHOT.jar app.jar
USER 10001:10001
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=4s --start-period=60s --retries=3 CMD ["curl","--fail","--silent","--max-time","3","--output","/dev/null","http://127.0.0.1:8080/actuator/health/liveness"]
ENTRYPOINT ["java","-Duser.timezone=UTC","-jar","/app/app.jar"]
