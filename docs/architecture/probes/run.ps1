$ErrorActionPreference = 'Stop'
$container = 'phase13-' + [guid]::NewGuid().ToString('N')
$image = 'postgres:17@sha256:b60e90042aa6b8dbecd58e224b3e36114dbf8ad754465264c2476ad58a86e45c'
# No host port or persistent volume. Trust auth is confined to the disposable container.
docker run --rm --detach --network none --name $container --tmpfs /var/lib/postgresql/data -e POSTGRES_HOST_AUTH_METHOD=trust $image
if ($LASTEXITCODE -ne 0) { throw 'Disposable database failed to start' }
try {
    $ready = $false
    for ($i=0; $i -lt 60; $i++) {
        docker exec $container pg_isready -h 127.0.0.1 -U postgres *> $null
        if ($LASTEXITCODE -eq 0) { $ready=$true; break }
        Start-Sleep -Seconds 1
    }
    if (!$ready) { throw 'PostgreSQL readiness timeout' }
    foreach ($step in @(@('setup.sql','postgres'),@('assertions.sql','probe_runtime'))) {
        Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot $step[0]) | docker exec -i $container psql -X -v ON_ERROR_STOP=1 -U $step[1] -d postgres
        if ($LASTEXITCODE -ne 0) { throw "Failed $($step[0])" }
    }
    docker cp (Join-Path $PSScriptRoot 'concurrent.sql') ($container + ':/tmp/concurrent.sql')
    if ($LASTEXITCODE -ne 0) { throw 'Missing concurrency workload' }
    docker exec $container pgbench -n -c 2 -j 2 -t 1 -U probe_runtime -f /tmp/concurrent.sql postgres
    if ($LASTEXITCODE -ne 0) { throw 'Concurrent run failed' }
    $balances = docker exec $container psql -XAt -U postgres -c 'SELECT remaining FROM probe.obligation ORDER BY school_id'
    if ($LASTEXITCODE -ne 0 -or ($balances -join ',') -ne '20.00,100.00') { throw 'Concurrent cap or tenant isolation failed' }
    Write-Output 'PASS: final remaining balances A=20.00, B=100.00'
    Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot 'business.sql') | docker exec -i $container psql -X -q -v ON_ERROR_STOP=1 -U postgres -d postgres
    if ($LASTEXITCODE -ne 0) { throw 'Business scenario assertion failed' }
} finally {
    docker stop $container | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Cleanup failed for $container" }
}
