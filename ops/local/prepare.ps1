# Run from a local PowerShell terminal. The application never invokes this utility.
$ErrorActionPreference = 'Stop'
$project = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
Push-Location $project
try {
    python -B ops/migration_plan.py
    if ($LASTEXITCODE -ne 0) { throw 'Migration registry verification failed' }
    if (Test-Path Env:DOCKER_HOST) { throw 'Use the local Docker Desktop context' }
    $endpoint = docker context inspect --format '{{.Endpoints.docker.Host}}'
    if ($LASTEXITCODE -ne 0 -or $endpoint -notmatch '^(npipe:|unix:)') { throw 'Local Docker engine required' }
    if (!(Test-Path -LiteralPath .env)) {
        $lines = Get-Content -LiteralPath .env.example
        $filled = foreach ($line in $lines) {
            if ($line -match '^(LOCAL_BOOTSTRAP_PASSWORD|LOCAL_MIGRATION_PASSWORD|DB_PASSWORD)=$') {
                $Matches[1] + '=' + [Guid]::NewGuid().ToString('N') + [Guid]::NewGuid().ToString('N')
            } else { $line }
        }
        [IO.File]::WriteAllLines((Join-Path $project '.env'), [string[]]$filled)
    }
    $config = ConvertFrom-StringData (Get-Content -Raw -LiteralPath .env)
    if ($config.DB_URL -ne 'jdbc:postgresql://127.0.0.1:55432/schoolbilling_local') { throw 'Local database URL required' }
    docker compose up -d --wait db
    if ($LASTEXITCODE -ne 0) { throw 'Local PostgreSQL failed to start' }
    $env:FLYWAY_URL = $config.DB_URL
    $env:FLYWAY_USER = 'finance_migrator'
    $env:FLYWAY_PASSWORD = $config.LOCAL_MIGRATION_PASSWORD
    .\mvnw.cmd -B -ntp flyway:migrate flyway:validate
    if ($LASTEXITCODE -ne 0) { throw 'Migration failed' }
    docker compose exec -T db psql -X -v ON_ERROR_STOP=1 -U bootstrap_local -d schoolbilling_local -f /opt/local/seed.sql
    if ($LASTEXITCODE -ne 0) { throw 'Synthetic seed failed' }
} finally {
    Remove-Item Env:FLYWAY_URL,Env:FLYWAY_USER,Env:FLYWAY_PASSWORD -ErrorAction SilentlyContinue
    Pop-Location
}
