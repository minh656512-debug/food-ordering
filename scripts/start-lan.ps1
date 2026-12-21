param(
    [ValidateSet('dev', 'prod')]
    [string]$Mode = 'dev',
    [switch]$SkipBuild,
    [int]$FrontendPort = 5173,
    [int]$BackendPort = 5001
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$projectRoot = Split-Path -Parent $scriptDir
$backendDir = Join-Path $projectRoot 'backend'
$frontendDir = Join-Path $projectRoot 'frontend'
$networkModule = Join-Path $backendDir 'src\common\utils\network.js'

function Get-LanIps {
    if (Test-Path $networkModule) {
        try {
            $urlPath = ([System.Uri]$networkModule).AbsoluteUri
            $output = node --input-type=module -e "import { getLanIPv4Addresses } from '$urlPath'; console.log(getLanIPv4Addresses().join('\n'));"
            if ($LASTEXITCODE -eq 0 -and $output) {
                return @($output -split "`r?`n" | Where-Object { $_.Trim() -ne '' })
            }
        } catch {
            # Fallback bên dưới
        }
    }
    return @()
}

function Test-TcpPort {
    param(
        [string]$HostName = '127.0.0.1',
        [int]$Port,
        [int]$TimeoutMs = 1500
    )
    $client = New-Object System.Net.Sockets.TcpClient
    try {
        $async = $client.BeginConnect($HostName, $Port, $null, $null)
        if (-not $async.AsyncWaitHandle.WaitOne($TimeoutMs, $false)) {
            return $false
        }
        $client.EndConnect($async)
        return $true
    } catch {
        return $false
    } finally {
        $client.Close()
    }
}

function Test-FirewallRuleExists {
    param([string]$RuleName)
    $null = & netsh advfirewall firewall show rule name="$RuleName" 2>$null
    return ($LASTEXITCODE -eq 0)
}

function Stop-ProcessTree {
    param([System.Diagnostics.Process]$Process)
    if ($null -eq $Process) { return }
    try {
        if (-not $Process.HasExited) {
            & taskkill /PID $Process.Id /T /F 2>$null | Out-Null
        }
    } catch {
        # Bỏ qua nếu tiến trình đã thoát
    }
}

Write-Host "=====================================================" -ForegroundColor Cyan
Write-Host "  FoodOrder VN - Khoi dong Website tren mang LAN" -ForegroundColor Cyan
Write-Host "=====================================================" -ForegroundColor Cyan

# 1. Phát hiện địa chỉ IP LAN
$lanIps = Get-LanIps
if ($lanIps.Count -gt 0) {
    $primaryIp = $lanIps[0]
    Write-Host "`nIPv4 mang LAN chinh: $primaryIp" -ForegroundColor Green
    if ($lanIps.Count -gt 1) {
        Write-Host "IPv4 khac:          $($lanIps[1..($lanIps.Count - 1)] -join ', ')" -ForegroundColor DarkGray
    }
} else {
    $primaryIp = '<LAN-IP>'
    Write-Host "`n[CANH BAO] Khong phat hien dia chi IPv4 mang LAN." -ForegroundColor Yellow
}

# 2. Kiểm tra MySQL
if (Test-TcpPort -HostName '127.0.0.1' -Port 3306) {
    Write-Host "[OK] MySQL dang chay tai 127.0.0.1:3306" -ForegroundColor Green
} else {
    Write-Host "[CANH BAO] Khong ket noi duoc MySQL tai 127.0.0.1:3306." -ForegroundColor Yellow
    Write-Host "           Hay bat MySQL / XAMPP / Laragon truoc khi su dung API that." -ForegroundColor Yellow
}

# 3. Kiểm tra Windows Firewall
$fwFrontName = "FoodOrderVN Frontend (LAN $FrontendPort)"
$fwBackName  = "FoodOrderVN Backend (LAN $BackendPort)"
$hasBackRule = Test-FirewallRuleExists -RuleName $fwBackName
$hasFrontRule = Test-FirewallRuleExists -RuleName $fwFrontName

if ($Mode -eq 'dev') {
    if (-not $hasFrontRule -or -not $hasBackRule) {
        Write-Host "[LUU Y] Chua thay rule Windows Firewall cho cong $FrontendPort / $BackendPort." -ForegroundColor Yellow
        Write-Host "        Neu thiet bi khac khong vao duoc, hay chay: setup-lan-firewall.bat (Run as Admin)" -ForegroundColor Yellow
    } else {
        Write-Host "[OK] Windows Firewall da mo cho cong $FrontendPort va $BackendPort (LocalSubnet)." -ForegroundColor Green
    }
} else {
    if (-not $hasBackRule) {
        Write-Host "[LUU Y] Chua thay rule Windows Firewall cho cong $BackendPort." -ForegroundColor Yellow
        Write-Host "        Neu thiet bi khac khong vao duoc, hay chay: setup-lan-firewall.bat (Run as Admin)" -ForegroundColor Yellow
    } else {
        Write-Host "[OK] Windows Firewall da mo cho cong $BackendPort (LocalSubnet)." -ForegroundColor Green
    }
}

Write-Host ""
if ($Mode -eq 'prod') {
    if (-not $SkipBuild) {
        Write-Host "[1/2] Dang build frontend (npm run build)..." -ForegroundColor Cyan
        Push-Location $frontendDir
        try {
            & npm.cmd run build
            if ($LASTEXITCODE -ne 0) {
                throw "Build frontend that bai (ma loi $LASTEXITCODE)."
            }
        } finally {
            Pop-Location
        }
    } else {
        Write-Host "[1/2] Bo qua build frontend (--SkipBuild)." -ForegroundColor DarkGray
    }

    Write-Host "`n[2/2] Dang chay che do Production LAN 1 cong ($BackendPort)..." -ForegroundColor Cyan
    Write-Host "  - May nay:      http://localhost:$BackendPort" -ForegroundColor White
    foreach ($ip in $lanIps) {
        Write-Host "  - Thiet bi LAN: http://${ip}:${BackendPort}" -ForegroundColor Green
    }
    Write-Host "  - API Docs:     http://${primaryIp}:${BackendPort}/api-docs" -ForegroundColor White
    Write-Host "`nNhan Ctrl+C de dung server.`n" -ForegroundColor DarkGray

    $env:HOST = '0.0.0.0'
    $env:PORT = "$BackendPort"
    $env:SERVE_FRONTEND = 'true'

    Push-Location $backendDir
    try {
        & node src/server.js --serve-frontend
    } finally {
        Pop-Location
    }
    exit $LASTEXITCODE
}

# Mode = dev (chạy song song backend + Vite dev proxy trên 0.0.0.0)
Write-Host "Dang khoi dong che do Dev LAN (Backend $BackendPort + Frontend $FrontendPort)..." -ForegroundColor Cyan
Write-Host "  - Website (may nay):      http://localhost:$FrontendPort" -ForegroundColor White
foreach ($ip in $lanIps) {
    Write-Host "  - Website (thiet bi LAN): http://${ip}:${FrontendPort}" -ForegroundColor Green
}
Write-Host "  - API Backend:            http://${primaryIp}:${BackendPort}/api/v1/health" -ForegroundColor White
Write-Host "  - API Docs:               http://${primaryIp}:${BackendPort}/api-docs" -ForegroundColor White
Write-Host "`nNhan Ctrl+C de dung ca Backend va Frontend.`n" -ForegroundColor DarkGray

$env:HOST = '0.0.0.0'
$env:PORT = "$BackendPort"
$env:VITE_BACKEND_TARGET = "http://127.0.0.1:$BackendPort"

$backendProc = $null
$frontendProc = $null

try {
    $backendProc = Start-Process -FilePath 'cmd.exe' `
        -ArgumentList '/c', 'npm run dev' `
        -WorkingDirectory $backendDir `
        -NoNewWindow `
        -PassThru

    $frontendProc = Start-Process -FilePath 'cmd.exe' `
        -ArgumentList '/c', "npm run dev -- --host 0.0.0.0 --port $FrontendPort" `
        -WorkingDirectory $frontendDir `
        -NoNewWindow `
        -PassThru

    while (-not $backendProc.HasExited -and -not $frontendProc.HasExited) {
        Start-Sleep -Milliseconds 500
    }
} finally {
    Write-Host "`nDang dung Backend va Frontend..." -ForegroundColor Yellow
    Stop-ProcessTree -Process $frontendProc
    Stop-ProcessTree -Process $backendProc
    Write-Host "Da dung xong." -ForegroundColor Green
}
