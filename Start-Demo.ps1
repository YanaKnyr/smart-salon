Push-Location $PSScriptRoot
try {
    $project = 'smart-salon-submission-demo'
    $settings = '.env.demo'

    if (!(Test-Path -LiteralPath $settings)) {
        $config = Get-Content -LiteralPath '.env.example' -Raw | ConvertFrom-StringData
        $config.DB_NAME = 'smart_salon_demo'
        $config.DB_USER = 'smart_salon_demo'
        $config.WEB_PORT = '20181'
        $config.MAILPIT_UI_PORT = '20126'
        $config.DEMO_MYSQL_PORT = '20136'
        $config.DEMO_SEED_TARGET = $project
        $config.ADMIN_EMAIL = 'demo.admin@example.test'
        $config.ADMIN_PHONE = '+380500000441'
        $config.ADMIN_FIRST_NAME = 'Демо'
        $config.ADMIN_LAST_NAME = 'Адміністратор'
        foreach ($name in 'DB_PASSWORD', 'DB_ROOT_PASSWORD', 'JWT_SECRET', 'ADMIN_PASSWORD', 'DEMO_MASTER_PASSWORD', 'DEMO_CLIENT_PASSWORD') {
            $config[$name] = 'Demo9' + [Guid]::NewGuid().ToString('N')
        }
        $lines = $config.GetEnumerator() | Sort-Object Name | ForEach-Object {
            "$($_.Key)=$($_.Value)"
        }
        [IO.File]::WriteAllLines((Join-Path $PWD $settings), [string[]]$lines, [Text.UTF8Encoding]::new($false))
    }

    $config = Get-Content -LiteralPath $settings -Raw | ConvertFrom-StringData
    if ($config.DEMO_SEED_TARGET -ne $project -or $config.DB_NAME -ne 'smart_salon_demo' -or $config.DB_USER -ne 'smart_salon_demo') {
        throw 'Виберіть окремі налаштування демонстраційної БД.'
    }

    docker compose --env-file $settings -p $project -f docker-compose.yml -f docker-compose.demo.yml up -d --build --wait
    if ($LASTEXITCODE) { throw 'Демонстраційний стенд не запустився.' }

    npm.cmd --prefix server ci --omit=dev
    if ($LASTEXITCODE) { throw 'Не вдалося встановити залежності демонаповнення.' }

    $backup = node ops/backup.js backup $project "backups/$project" | ConvertFrom-Json
    if ($LASTEXITCODE -or !$backup.snapshot) { throw 'Демокопію не створено.' }
    node ops/backup.js verify $backup.snapshot
    if ($LASTEXITCODE) { throw 'Демокопія не пройшла перевірку.' }
    node --env-file=$settings server/quality/seedDemo.js $backup.snapshot
    if ($LASTEXITCODE) { throw 'Не вдалося завантажити демодані.' }

    Write-Output "Smart Salon: http://localhost:$($config.WEB_PORT)"
    Write-Output 'Дані для входу збережено в локальному .env.demo.'
} finally {
    Pop-Location
}