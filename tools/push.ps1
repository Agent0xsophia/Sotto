$ErrorActionPreference = "Continue"
cd C:\Users\user\Downloads\Rebaterail
$env:HOME="C:/Users/user/Downloads/Rebaterail/.ghhome"
git push -u origin master 2>&1 | Select-Object -Last 8
