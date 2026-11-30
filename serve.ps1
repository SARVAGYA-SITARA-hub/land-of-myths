param(
    [int]$Port = 8780
)

$Root = $PSScriptRoot
$Prefix = "http://127.0.0.1:$Port/"
$Listener = New-Object System.Net.HttpListener
$Listener.Prefixes.Add($Prefix)
$Listener.Start()

Write-Host "Serving Land of Myths (Workspace Version 2) at $Prefix"
Write-Host "Press Ctrl+C to stop."

$MimeTypes = @{
    '.html'        = 'text/html; charset=utf-8'
    '.css'         = 'text/css; charset=utf-8'
    '.js'          = 'application/javascript; charset=utf-8'
    '.json'        = 'application/json; charset=utf-8'
    '.webmanifest' = 'application/manifest+json; charset=utf-8'
    '.xml'         = 'application/xml; charset=utf-8'
    '.txt'         = 'text/plain; charset=utf-8'
    '.png'         = 'image/png'
    '.jpg'         = 'image/jpeg'
    '.jpeg'        = 'image/jpeg'
    '.webp'        = 'image/webp'
    '.svg'         = 'image/svg+xml'
}

try {
    while ($Listener.IsListening) {
        $Ctx = $Listener.GetContext()
        $RelPath = [System.Uri]::UnescapeDataString($Ctx.Request.Url.AbsolutePath.TrimStart('/'))
        if ([string]::IsNullOrEmpty($RelPath)) { $RelPath = 'index.html' }
        $FullPath = [System.IO.Path]::GetFullPath((Join-Path $Root ($RelPath -replace '/', '\')))

        if (-not $FullPath.StartsWith($Root) -or -not (Test-Path $FullPath -PathType Leaf)) {
            $Ctx.Response.StatusCode = 404
            $Bytes = [System.Text.Encoding]::UTF8.GetBytes('404 Not Found')
            $Ctx.Response.OutputStream.Write($Bytes, 0, $Bytes.Length)
            $Ctx.Response.Close()
            continue
        }

        $Ext = [System.IO.Path]::GetExtension($FullPath).ToLowerInvariant()
        $Ctx.Response.ContentType = if ($MimeTypes.ContainsKey($Ext)) { $MimeTypes[$Ext] } else { 'application/octet-stream' }
        $Ctx.Response.Headers.Add('Cache-Control', 'no-cache')
        $Bytes = [System.IO.File]::ReadAllBytes($FullPath)
        $Ctx.Response.ContentLength64 = $Bytes.Length
        $Ctx.Response.OutputStream.Write($Bytes, 0, $Bytes.Length)
        $Ctx.Response.Close()
    }
} finally {
    $Listener.Stop()
}
