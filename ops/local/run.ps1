$ErrorActionPreference = 'Stop'
Push-Location (Resolve-Path (Join-Path $PSScriptRoot '../..'))
try {
    $config = ConvertFrom-StringData (Get-Content -Raw -LiteralPath .env)
    if ($config.DB_URL -ne 'jdbc:postgresql://127.0.0.1:55432/schoolbilling_local') { throw 'Local database URL required' }
    if ($config.AUTH_ISSUER -match 'PROJECT_REF' -or $config.AUTH_JWKS_URI -match 'PROJECT_REF') {
        throw 'Set the issuer and public JWKS endpoint for the synthetic development identities in .env'
    }
    $env:SPRING_PROFILES_ACTIVE = 'local'
    foreach ($name in @('DB_URL','DB_PASSWORD','AUTH_ISSUER','AUTH_JWKS_URI','AUTH_AUDIENCE','CORS_ORIGIN')) {
        [Environment]::SetEnvironmentVariable($name,$config[$name],'Process')
    }
    .\mvnw.cmd -B -ntp spring-boot:run
    if ($LASTEXITCODE -ne 0) { throw 'Application failed' }
} finally { Pop-Location }
