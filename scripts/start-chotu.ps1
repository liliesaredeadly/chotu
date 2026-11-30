param([switch]$PrepareOnly)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$chotuWorkspace = [System.IO.Path]::GetFullPath((Split-Path -Parent $PSScriptRoot))
$chotuArtifactDir = [System.IO.Path]::GetFullPath((Join-Path $chotuWorkspace 'artifacts/services'))
$chotuWorkspacePrefix = $chotuWorkspace.TrimEnd('\', '/') + [System.IO.Path]::DirectorySeparatorChar
if (-not $chotuArtifactDir.StartsWith($chotuWorkspacePrefix, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw 'The CHOTU trust-bundle directory must stay inside the workspace.'
}
$chotuCaFile = Join-Path $chotuArtifactDir 'chotu-windows-roots.pem'
$chotuHadCa = Test-Path Env:NODE_EXTRA_CA_CERTS
$chotuPreviousCa = $env:NODE_EXTRA_CA_CERTS
$chotuExitCode = 0

Push-Location -LiteralPath $chotuWorkspace
try {
    New-Item -ItemType Directory -Path $chotuArtifactDir -Force | Out-Null
    # RawData contains only the public certificate, never its private key.
    $chotuCertificates = @(Get-ChildItem Cert:\CurrentUser\Root, Cert:\LocalMachine\Root | Sort-Object Thumbprint -Unique)
    $chotuPem = [System.Text.StringBuilder]::new()
    foreach ($chotuCertificate in $chotuCertificates) {
        [void]$chotuPem.AppendLine('-----BEGIN CERTIFICATE-----')
        [void]$chotuPem.AppendLine([Convert]::ToBase64String($chotuCertificate.RawData, [Base64FormattingOptions]::InsertLineBreaks))
        [void]$chotuPem.AppendLine('-----END CERTIFICATE-----')
    }
    [System.IO.File]::WriteAllText($chotuCaFile, $chotuPem.ToString(), [System.Text.Encoding]::ASCII)
    Write-Output "Prepared CHOTU trust bundle from $($chotuCertificates.Count) public Windows root certificates."
    if ($PrepareOnly) { return }

    # Node must inherit this before startup; --env-file loads it too late on Node22.14.
    $env:NODE_EXTRA_CA_CERTS = $chotuCaFile
    & npm run dev
    $chotuExitCode = $LASTEXITCODE
}
finally {
    if ($chotuHadCa) {
        $env:NODE_EXTRA_CA_CERTS = $chotuPreviousCa
    }
    else {
        Remove-Item Env:NODE_EXTRA_CA_CERTS -ErrorAction SilentlyContinue
    }
    Pop-Location
}

exit $chotuExitCode
