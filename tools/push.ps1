$ErrorActionPreference = "Continue"
$repo = Split-Path -Parent $PSScriptRoot
$env:HOME = Join-Path $repo ".ghhome"
git -C $repo push -u origin master 2>&1 | Select-Object -Last 8
