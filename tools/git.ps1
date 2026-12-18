$repo = Split-Path -Parent $PSScriptRoot
$env:HOME = Join-Path $repo ".ghhome"
git -C $repo @args
