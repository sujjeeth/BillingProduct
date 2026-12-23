FROM eclipse-temurin:21-jre-resolute@sha256:6685f53f44eb3e4878625c6995e05384066e9d400df2eb18fcc7888740492ec7
# USN-9730-1. Accept later Ubuntu security revisions and fail on stale mirrors.
# Java runs as PID 1. Remove Ubuntu's unused, non-dpkg Pebble supervisor and its embedded Go runtime.
RUN set -eu; \
    apt-get -o APT::Update::Error-Mode=any update; \
    DEBIAN_FRONTEND=noninteractive apt-get upgrade -y --no-install-recommends; \
    for pkg in libc-bin libc-gconv-modules-extra libc6 locales; do \
        dpkg --compare-versions "$(dpkg-query -W -f='${Version}' "$pkg")" ge 2.43-2ubuntu2.8; \
    done; \
    rm -f /usr/bin/pebble; \
    test -z "$(command -v pebble)"; \
    rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY target/school-billing-backend-0.1.0-SNAPSHOT.jar app.jar
USER 10001:10001
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=4s --start-period=60s --retries=3 CMD ["curl","--fail","--silent","--max-time","3","--output","/dev/null","http://127.0.0.1:8080/actuator/health/liveness"]
ENTRYPOINT ["java","-Duser.timezone=UTC","-jar","/app/app.jar"]
