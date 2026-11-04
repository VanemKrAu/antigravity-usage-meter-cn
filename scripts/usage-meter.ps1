#Requires -Version 7
<#
    Antigravity 用量面板（usage-meter）
    =================================================================
    只管一件事：用量面板插件的检测 / 修复 / 更新。
    汉化与上下文补丁请用「汉化与上下文补丁.cmd」。

    检测 5 层：
      1. 文件完整性   —— 7 个关键文件是否齐全、是否为空
      2. 清单校验     —— plugin.json 版本、sidecar.json 的 has_web_ui 与入口点
      3. 配置启用     —— ~/.gemini/config/config.json 的两个开关
      4. 运行时探针   —— 从侧车日志取端口，实打 GET /healthz
      5. 版本漂移     —— 记录上次检查时的 App 版本
    任何一层不过 → 从 assets 里的包自动重装 + 补配置。

    用法：双击同目录的「用量面板.cmd」

    参数：
      -DryRun          只检测，不改任何文件
      -ForceReinstall  无论检测结果如何，强制重装文件
      -CheckUpdate     额外查上游 GitHub 是否有新版本
#>
[CmdletBinding()]
param(
    [switch]$DryRun,
    [switch]$ForceReinstall,
    [switch]$CheckUpdate
)

$ErrorActionPreference = 'Stop'

# ==================== 配置 ====================
$ScriptDir      = $PSScriptRoot
$RepoRoot       = Split-Path $ScriptDir -Parent
$PluginZip      = Join-Path $RepoRoot 'dist\usage-meter-cn-v1.0.0.zip'
$GeminiConfig   = Join-Path $env:USERPROFILE '.gemini\config'
$PluginRoot     = Join-Path $GeminiConfig 'plugins'
$PluginDir      = Join-Path $PluginRoot 'usage-meter'
$PluginConfFile = Join-Path $GeminiConfig 'config.json'
$PluginStateFile= Join-Path $ScriptDir 'usage-panel-state.json'
$LogFile        = Join-Path $ScriptDir 'usage-panel.log'
$PluginKey      = 'usage-meter'
$SidecarKey     = 'usage-meter/usage-meter'
$UpstreamRepo   = 'olcanaskar/antigravity-usage-meter'
$LocalVersion   = '1.0.0-cn'

$PluginCriticalFiles = @(
    'plugin.json',
    'sidecars\usage-meter\sidecar.json',
    'sidecars\usage-meter\main.mjs',
    'sidecars\usage-meter\app.js',
    'sidecars\usage-meter\index.html',
    'sidecars\usage-meter\styles.css',
    'sidecars\usage-meter\header-widget.mjs'
)

# ==================== 输出助手 ====================
function Step($n, $m) { Write-Host ''; Write-Host "[$n] $m" -ForegroundColor Cyan }
function Ok($m)       { Write-Host "    [OK] $m"   -ForegroundColor Green }
function Warn($m)     { Write-Host "    [!!] $m"   -ForegroundColor Yellow }
function Fail($m)     { Write-Host "    [XX] $m"   -ForegroundColor Red }
function Info($m)     { Write-Host "    $m"       -ForegroundColor DarkGray }

function LogLine($m) {
    try { Add-Content -LiteralPath $LogFile -Value ("[{0}] {1}" -f (Get-Date -Format 's'), $m) -ErrorAction SilentlyContinue } catch {}
}

function Abort($m) {
    Write-Host ''
    Write-Host '  --------------------------------------------------' -ForegroundColor Red
    Write-Host "  [中止] $m" -ForegroundColor Red
    Write-Host '  --------------------------------------------------' -ForegroundColor Red
    LogLine ("ABORT: {0}" -f $m)
    throw [System.OperationCanceledException]::new($m)
}

Write-Host ''
Write-Host '  ==========================================================' -ForegroundColor Cyan
Write-Host '      Antigravity 用量面板 · 检测 / 修复 / 更新' -ForegroundColor Cyan
Write-Host '  ==========================================================' -ForegroundColor Cyan
if ($DryRun)          { Write-Host '     [DryRun] 只检测，不改任何文件' -ForegroundColor Yellow }
if ($ForceReinstall)  { Write-Host '     [ForceReinstall] 强制重装' -ForegroundColor Yellow }
if ($CheckUpdate)     { Write-Host '     [CheckUpdate] 检查上游更新' -ForegroundColor Yellow }

$repaired = $false
$needReinstall = $false
$needEnable = $false
$notes = New-Object System.Collections.Generic.List[string]
$appRunning = @(Get-Process -Name 'Antigravity' -ErrorAction SilentlyContinue).Count -gt 0

try {

# ---------- 1. 环境 ----------
Step 1 '检查 Antigravity 与 .gemini 配置目录'
if ($appRunning) { Ok 'Antigravity 正在运行' } else { Info 'Antigravity 当前未运行（不影响装插件）' }

if (-not (Test-Path -LiteralPath $GeminiConfig)) {
    Warn ".gemini\config 不存在：$GeminiConfig"
    if ($DryRun) { Warn '[DryRun] 将创建该目录' }
    else { New-Item -ItemType Directory -Path $GeminiConfig -Force | Out-Null; Ok '已创建' }
} else { Ok "配置目录：$GeminiConfig" }

if (-not (Test-Path -LiteralPath $PluginZip)) { Abort "找不到插件包：$PluginZip（assets 目录被删了？）" }
Ok "插件包：$(Split-Path $PluginZip -Leaf)（$((Get-Item -LiteralPath $PluginZip).Length) 字节）"

# ---------- 2. 文件完整性 ----------
Step 2 '检查插件文件完整性'
$missing = @()
if (-not (Test-Path -LiteralPath $PluginDir)) {
    Warn '插件目录不存在（尚未安装）'
    $needReinstall = $true
} else {
    foreach ($rel in $PluginCriticalFiles) {
        $p = Join-Path $PluginDir $rel
        if (-not (Test-Path -LiteralPath $p)) { $missing += $rel }
        elseif ((Get-Item -LiteralPath $p).Length -le 0) { $missing += "$rel（空文件）" }
    }
    if ($missing.Count) {
        Warn ("缺失/损坏 {0} 个：{1}" -f $missing.Count, ($missing -join ', '))
        $needReinstall = $true
    } else {
        Ok "关键文件齐全（$($PluginCriticalFiles.Count) 个）"
        try {
            $pj = Get-Content -LiteralPath (Join-Path $PluginDir 'plugin.json') -Raw | ConvertFrom-Json
            Ok "插件版本：$($pj.version)  显示名：$($pj.displayName)"
        } catch { Warn 'plugin.json 解析失败，将重装'; $needReinstall = $true }

        try {
            $sj = Get-Content -LiteralPath (Join-Path $PluginDir 'sidecars\usage-meter\sidecar.json') -Raw | ConvertFrom-Json
            if (-not $sj.has_web_ui) { Warn 'sidecar.json 缺 has_web_ui'; $needReinstall = $true }
            $entry = $sj.ui_config.views[0].entrypoint
            if ($entry -ne 'SIDECAR_UI_ENTRYPOINT_AUX_PANE') { Warn "入口点异常：$entry"; $needReinstall = $true }
            elseif (-not $needReinstall) { Ok "入口点：$entry（右侧辅助面板）" }
        } catch { Warn 'sidecar.json 解析失败，将重装'; $needReinstall = $true }

        # 汉化标记检查：header-widget 里是否有我们的改动
        $hw = Join-Path $PluginDir 'sidecars\usage-meter\header-widget.mjs'
        if (Test-Path -LiteralPath $hw) {
            $hwText = Get-Content -LiteralPath $hw -Raw
            if ($hwText -match 'findPanelToggle') { Ok '汉化与 2.29.0 适配补丁在位' }
            else { Warn '插件是英文原版（缺汉化/适配补丁），将重装汉化版'; $needReinstall = $true }
        }
    }
}
if ($ForceReinstall) { Warn '[ForceReinstall] 强制重装'; $needReinstall = $true }

# ---------- 3. config.json ----------
Step 3 '检查 config.json 启用状态'
$cfg = $null
if (Test-Path -LiteralPath $PluginConfFile) {
    try {
        $cfg = Get-Content -LiteralPath $PluginConfFile -Raw | ConvertFrom-Json -AsHashtable
        Ok 'config.json 可解析'
    } catch {
        Warn "config.json 解析失败：$($_.Exception.Message)"
        Abort 'config.json 损坏，为避免覆盖你的其他设置，本脚本不自动改动它'
    }
} else { Info 'config.json 不存在，将新建'; $cfg = @{} }

$pluginsOn = $false; $sidecarOn = $false
if ($cfg -is [hashtable]) {
    if ($cfg.ContainsKey('plugins') -and $cfg['plugins'] -is [hashtable] -and
        $cfg['plugins'].ContainsKey($PluginKey) -and $cfg['plugins'][$PluginKey] -is [hashtable]) {
        $pluginsOn = [bool]$cfg['plugins'][$PluginKey]['enabled']
    }
    if ($cfg.ContainsKey('sidecars') -and $cfg['sidecars'] -is [hashtable] -and
        $cfg['sidecars'].ContainsKey($SidecarKey) -and $cfg['sidecars'][$SidecarKey] -is [hashtable]) {
        $sidecarOn = [bool]$cfg['sidecars'][$SidecarKey]['enabled']
    }
}
if ($pluginsOn -and $sidecarOn) {
    Ok 'plugins.usage-meter = enabled'
    Ok 'sidecars.usage-meter/usage-meter = enabled'
} else {
    if (-not $pluginsOn) { Warn '缺 plugins.usage-meter.enabled = true' }
    if (-not $sidecarOn) { Warn '缺 sidecars.usage-meter/usage-meter.enabled = true' }
    $needEnable = $true
}

# ---------- 4. 运行时探针 ----------
Step 4 '运行时探针'
$devtools = Join-Path $env:APPDATA 'Antigravity\DevToolsActivePort'
if (Test-Path -LiteralPath $devtools) { Ok 'CDP 端口文件存在（顶栏徽章依赖它）' }
elseif ($appRunning) { Warn 'CDP 端口文件缺失 —— 徽章不会出现（面板不受影响）'; $notes.Add('徽章不可用：DevToolsActivePort 缺失') }
else { Info 'App 未运行，跳过 CDP 探测' }

$scLog = Join-Path $env:USERPROFILE '.gemini\antigravity\sidecar_data\usage-meter\usage-meter\logs\sidecar.log'
$healthy = $false
if (Test-Path -LiteralPath $scLog) {
    $lastListen = Get-Content -LiteralPath $scLog -ErrorAction SilentlyContinue |
        Select-String 'listening on 127\.0\.0\.1:(\d+)' | Select-Object -Last 1
    if ($lastListen -and $lastListen.Line -match 'listening on 127\.0\.0\.1:(\d+)') {
        $scPort = $matches[1]
        try {
            $hz = Invoke-RestMethod -Uri ("http://127.0.0.1:{0}/healthz" -f $scPort) -TimeoutSec 4
            if ($hz.ok -and $hz.service -eq 'usage-meter') {
                Ok ("健康检查通过：127.0.0.1:{0}/healthz  v{1}  语言服务器 {2}  缓存会话 {3}" -f `
                    $scPort, $hz.version, $hz.lsAddress, $hz.cachedConversations)
                $healthy = $true
            }
        } catch { Warn "侧车日志显示监听 $scPort，但 /healthz 无响应 —— 可能半死" }
    }
    $hwLine = Get-Content -LiteralPath $scLog -ErrorAction SilentlyContinue |
        Select-String 'header widget (enabled|disabled)' | Select-Object -Last 1
    if ($hwLine) {
        if ($hwLine.Line -match 'enabled') { Ok '顶栏徽章：已启用' } else { Warn '顶栏徽章：已关闭（USAGE_METER_HEADER=0）' }
    }
} else { Info '还没有侧车日志（首次启动后才会出现）' }

if (-not $healthy) {
    if ($appRunning) { Warn '侧车没起来 —— 检查 config.json 启用后重启 App'; $notes.Add('侧车未通过健康检查：重启 Antigravity') }
    else { Info 'App 未运行，无法验证侧车' }
}

# ---------- 5. 版本漂移 ----------
Step 5 '版本漂移检查'
$appVer = $null
try {
    $reg = Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*', `
                            'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*' -ErrorAction SilentlyContinue |
           Where-Object { $_.DisplayName -match 'Antigravity' } | Select-Object -First 1
    if ($reg -and $reg.DisplayVersion) { $appVer = $reg.DisplayVersion.Trim() }
} catch {}
if ($appVer) {
    $prevVer = $null
    if (Test-Path -LiteralPath $PluginStateFile) {
        try { $prevVer = (Get-Content -LiteralPath $PluginStateFile -Raw | ConvertFrom-Json).appVersion } catch {}
    }
    if ($prevVer -and $prevVer -ne $appVer) {
        Warn "App 版本变化：$prevVer -> $appVer（面板数据结构可能变，请看一次面板）"
        $notes.Add("版本漂移 $prevVer -> $appVer：如面板无数据，等插件作者跟进")
    } elseif ($prevVer) { Ok "版本未变：$prevVer" }
    else { Info "首次记录：$appVer" }
} else { Info '读不到 App 版本，跳过' }

# ---------- 6. 上游更新检查 ----------
if ($CheckUpdate) {
    Step 6 "检查上游更新（$UpstreamRepo）"
    $proxyUp = @(Get-NetTCPConnection -State Listen -LocalPort 10808 -ErrorAction SilentlyContinue).Count -gt 0
    if ($proxyUp) { $env:HTTPS_PROXY = 'http://127.0.0.1:10808'; $env:HTTP_PROXY = 'http://127.0.0.1:10808' }
    $gh = (Get-Command gh -ErrorAction SilentlyContinue).Source
    if ($gh) {
        try {
            $latest = & $gh api "repos/$UpstreamRepo/releases/latest" --jq '.tag_name' 2>$null
            if ($latest) {
                Ok "上游最新：$latest   本地汉化版基于：v1.0.0"
                if ($latest -notmatch 'v?1\.0\.0') {
                    Warn '上游有新版本 —— 需要重新构建汉化包才能升级'
                    Info '做法：解压新版到 usage-meter-src/usage-meter，重跑 tools\build-cn.mjs'
                } else { Ok '与本地基础版本一致' }
            }
        } catch { Warn '查询上游失败（网络或代理）' }
    } else { Warn '找不到 gh，跳过' }
    $stepNo = 7
} else { $stepNo = 6 }

# ---------- 修复 ----------
if (-not ($needReinstall -or $needEnable)) {
    Step $stepNo '结论'
    Ok '插件状态正常，无需修复'
} else {
    Step $stepNo '执行修复'
    if ($DryRun) {
        if ($needReinstall) { Warn '[DryRun] 将重装插件文件' }
        if ($needEnable)    { Warn '[DryRun] 将补齐 config.json 启用项' }
    } else {
        # 重装文件
        if ($needReinstall) {
            if (Test-Path -LiteralPath $PluginDir) {
                $ts = Get-Date -Format 'yyyyMMdd-HHmmss'
                $bakDir = Join-Path $PluginRoot ("usage-meter.bak-$ts")
                try {
                    Copy-Item -LiteralPath $PluginDir -Destination $bakDir -Recurse -Force
                    Ok "旧插件已备份 -> $(Split-Path $bakDir -Leaf)"
                } catch { Warn "备份失败（继续）：$($_.Exception.Message)" }
            }
            if (-not (Test-Path -LiteralPath $PluginRoot)) { New-Item -ItemType Directory -Path $PluginRoot -Force | Out-Null }
            Expand-Archive -LiteralPath $PluginZip -DestinationPath $PluginRoot -Force
            $okCount = 0
            foreach ($rel in $PluginCriticalFiles) { if (Test-Path -LiteralPath (Join-Path $PluginDir $rel)) { $okCount++ } }
            if ($okCount -ne $PluginCriticalFiles.Count) { Abort "解压后关键文件仍不全（$okCount/$($PluginCriticalFiles.Count)）" }
            Ok "插件文件已重装（$okCount/$($PluginCriticalFiles.Count)）"
            $repaired = $true
        }
        # 补配置
        if ($needEnable) {
            $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
            if (Test-Path -LiteralPath $PluginConfFile) {
                Copy-Item -LiteralPath $PluginConfFile -Destination "$PluginConfFile.bak-$stamp" -Force
                Ok "config.json 已备份"
            }
            if (-not ($cfg -is [hashtable])) { $cfg = @{} }
            if (-not $cfg.ContainsKey('plugins') -or -not ($cfg['plugins'] -is [hashtable])) { $cfg['plugins'] = @{} }
            if (-not $cfg['plugins'].ContainsKey($PluginKey)) { $cfg['plugins'][$PluginKey] = @{} }
            $cfg['plugins'][$PluginKey]['enabled'] = $true
            if (-not $cfg.ContainsKey('sidecars') -or -not ($cfg['sidecars'] -is [hashtable])) { $cfg['sidecars'] = @{} }
            if (-not $cfg['sidecars'].ContainsKey($SidecarKey)) { $cfg['sidecars'][$SidecarKey] = @{} }
            $cfg['sidecars'][$SidecarKey]['enabled'] = $true
            Set-Content -LiteralPath $PluginConfFile -Value ($cfg | ConvertTo-Json -Depth 30) -Encoding UTF8
            $check = Get-Content -LiteralPath $PluginConfFile -Raw | ConvertFrom-Json -AsHashtable
            if ($check['plugins'][$PluginKey]['enabled'] -and $check['sidecars'][$SidecarKey]['enabled']) {
                Ok 'config.json 已写入并复核通过'
            } else { Abort 'config.json 写入后复核失败' }
            $repaired = $true
        }
    }
}

# ---------- 记状态 ----------
if (-not $DryRun -and $appVer) {
    @{ appVersion = $appVer; pluginVersion = $LocalVersion; checkedAt = (Get-Date -Format 's') } |
        ConvertTo-Json | Set-Content -LiteralPath $PluginStateFile -Encoding UTF8
}

} catch [System.OperationCanceledException] {
    Fail "中断：$($_.Exception.Message)"
} catch {
    Fail "异常：$($_.Exception.Message)"
}

# ---------- 汇总 ----------
Write-Host ''
Write-Host '  ==========================================================' -ForegroundColor Cyan
Write-Host '     汇总' -ForegroundColor Cyan
Write-Host '  ==========================================================' -ForegroundColor Cyan
$status = if ($repaired) { '已修复' } elseif ($needReinstall -or $needEnable) { '待修复（DryRun）' } else { '正常' }
$color = if ($repaired -or $status -eq '正常') { 'Green' } else { 'Yellow' }
Write-Host ("   用量面板   [{0}]" -f $status) -ForegroundColor $color
if ($notes.Count) { foreach ($n in $notes) { Write-Host ("   · {0}" -f $n) -ForegroundColor DarkGray } }

Write-Host ''
Write-Host '  提示：' -ForegroundColor DarkGray
Write-Host '   · 装/改完插件后必须**完全重启 Antigravity** 才生效' -ForegroundColor DarkGray
Write-Host '   · 打开面板：顶栏 ⋮ → Extensions → 用量面板（或点 ⋮ 左边的小徽章）' -ForegroundColor DarkGray
Write-Host '   · 徽章只在窗口宽度 ≥ 960px 且处在对话页时显示（面板不受此限制）' -ForegroundColor DarkGray
Write-Host '   · 汉化与上下文补丁请用「汉化与上下文补丁.cmd」' -ForegroundColor DarkGray
Write-Host "   · 日志：$LogFile" -ForegroundColor DarkGray
Write-Host ''

if ($status -eq '正常' -or $repaired) { exit 0 } else { exit 0 }
