param(
    [switch]$Remove,
    [int]$FrontendPort = 5173,
    [int]$BackendPort = 5001
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$frontendRuleName = "FoodOrderVN Frontend (LAN $FrontendPort)"
$backendRuleName  = "FoodOrderVN Backend (LAN $BackendPort)"
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$projectRoot = Split-Path -Parent $scriptDir
$networkModule = Join-Path $projectRoot 'backend\src\common\utils\network.js'

function Test-IsAdmin {
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = New-Object Security.Principal.WindowsPrincipal($identity)
    return $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

function Get-LanIps {
    if (Test-Path $networkModule) {
        try {
            $urlPath = ([System.Uri]$networkModule).AbsoluteUri
            $output = node --input-type=module -e "import { getLanIPv4Addresses } from '$urlPath'; console.log(getLanIPv4Addresses().join('\n'));"
            if ($LASTEXITCODE -eq 0 -and $output) {
                return @($output -split "`r?`n" | Where-Object { $_.Trim() -ne '' })
            }
        } catch {
            # Bỏ qua lỗi đọc module
        }
    }
    return @()
}

if (-not (Test-IsAdmin)) {
    Write-Host "Dang yeu cau quyen Administrator (UAC) de cau hinh Windows Firewall..." -ForegroundColor Yellow
    $argList = @(
        '-ExecutionPolicy', 'Bypass',
        '-NoExit',
        '-File', "`"$PSCommandPath`"",
        '-FrontendPort', $FrontendPort,
        '-BackendPort', $BackendPort
    )
    if ($Remove) {
        $argList += '-Remove'
    }
    Start-Process -FilePath 'powershell.exe' -Verb RunAs -ArgumentList $argList
    exit 0
}

Write-Host "=====================================================" -ForegroundColor Cyan
Write-Host "  FoodOrder VN - Cau hinh Windows Firewall cho LAN" -ForegroundColor Cyan
Write-Host "=====================================================" -ForegroundColor Cyan

if ($Remove) {
    foreach ($ruleName in @($frontendRuleName, $backendRuleName)) {
        $existing = Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue
        if ($existing) {
            Remove-NetFirewallRule -DisplayName $ruleName
            Write-Host "[DA XOA] $ruleName" -ForegroundColor Green
        } else {
            Write-Host "[BO QUA] Khong tim thay rule: $ruleName" -ForegroundColor DarkGray
        }
    }
    Write-Host "`nDa xoa rule Firewall LAN thanh cong." -ForegroundColor Green
    exit 0
}

$rules = @(
    @{ Name = $frontendRuleName; Port = $FrontendPort },
    @{ Name = $backendRuleName;  Port = $BackendPort }
)

foreach ($rule in $rules) {
    $existing = Get-NetFirewallRule -DisplayName $rule.Name -ErrorAction SilentlyContinue
    if ($existing) {
        Remove-NetFirewallRule -DisplayName $rule.Name
    }
    New-NetFirewallRule `
        -DisplayName $rule.Name `
        -Direction Inbound `
        -Action Allow `
        -Protocol TCP `
        -LocalPort $rule.Port `
        -RemoteAddress LocalSubnet `
        -Profile Any `
        -Description "Cho phep thiet bi trong cung mang LAN (LocalSubnet) truy cap FoodOrder VN cong $($rule.Port)" | Out-Null
    Write-Host "[OK] Da mo cong TCP $($rule.Port) cho LocalSubnet: $($rule.Name)" -ForegroundColor Green
}

$lanIps = Get-LanIps
if ($lanIps.Count -gt 0) {
    Write-Host "`nDia chi IPv4 mang LAN cua may nay:" -ForegroundColor Cyan
    foreach ($ip in $lanIps) {
        Write-Host "  - Frontend (dev):  http://${ip}:${FrontendPort}" -ForegroundColor White
        Write-Host "  - Backend / prod:  http://${ip}:${BackendPort}" -ForegroundColor White
    }
}

Write-Host "`nLuu y: Chi mo quyen cho cac thiet bi trong cung mang noi bo (LocalSubnet)." -ForegroundColor DarkGray
Write-Host "De go bo rule sau nay, chay: .\setup-lan-firewall.bat -Remove" -ForegroundColor DarkGray
