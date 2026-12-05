# Instala o Sussa no Windows a partir da última GitHub Release.
#
#   irm https://raw.githubusercontent.com/LucasDpaulo/sussa/main/install.ps1 | iex
#
# Variáveis opcionais (defina antes de rodar):
#   $env:SUSSA_VERSION = 'v0.3.5'   instala uma versão específica
#   $env:SUSSA_SILENT  = '1'        instala sem abrir o assistente

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'  # deixa o download muito mais rápido no Windows PowerShell 5.1
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

$repo = 'LucasDpaulo/sussa'
$version = if ($env:SUSSA_VERSION) { $env:SUSSA_VERSION } else { 'latest' }

if (-not [Environment]::Is64BitOperatingSystem) {
    throw 'Só há instalador para Windows x64 por enquanto.'
}

# Não usa a API do GitHub (limite de 60 consultas/hora por IP): segue o redirecionamento
# público de /releases/latest para descobrir a tag e monta a URL do instalador.
$releases = "https://github.com/$repo/releases"
if ($version -eq 'latest') {
    Write-Host '==> Consultando a última release do Sussa...' -ForegroundColor Green
    try {
        $request = [Net.HttpWebRequest]::Create("$releases/latest")
        $request.Method = 'HEAD'
        $request.UserAgent = 'sussa-installer'
        $response = $request.GetResponse()
        $version = $response.ResponseUri.Segments[-1]
        $response.Close()
    } catch {
        throw "Não foi possível consultar a última release. Verifique a conexão. ($_)"
    }
}
if ($version -notmatch '^v\d+\.\d+\.\d+$') { throw "Versão inválida: $version" }

$name = "sussa-setup-$($version.Substring(1)).exe"
$file = Join-Path $env:TEMP $name
Write-Host "==> Baixando $name..." -ForegroundColor Green
try {
    Invoke-WebRequest -Uri "$releases/download/$version/$name" -OutFile $file -UseBasicParsing
} catch {
    throw "Não foi possível baixar $name. Verifique a conexão ou se a versão $version existe. ($_)"
}

Write-Host '==> Abrindo o instalador...' -ForegroundColor Green
$installerArgs = @()
if ($env:SUSSA_SILENT -eq '1') { $installerArgs += '/S' }
$proc = if ($installerArgs.Count) {
    Start-Process -FilePath $file -ArgumentList $installerArgs -Wait -PassThru
} else {
    Start-Process -FilePath $file -Wait -PassThru
}
Remove-Item $file -ErrorAction SilentlyContinue

if ($proc.ExitCode -ne 0) { throw "O instalador terminou com código $($proc.ExitCode)." }
Write-Host '==> Pronto! Abra o Sussa pelo menu Iniciar.' -ForegroundColor Green
