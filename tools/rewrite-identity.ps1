$ErrorActionPreference = "Continue"
cd C:\Users\user\Downloads\Sotto
$env:HOME = "C:/Users/user/Downloads/Sotto/.ghhome"
$N = "Agent0xsophia"
$E = "370451651+Agent0xsophia@users.noreply.github.com"
$env:GIT_AUTHOR_NAME = $N
$env:GIT_AUTHOR_EMAIL = $E
$env:GIT_COMMITTER_NAME = $N
$env:GIT_COMMITTER_EMAIL = $E
$env:FILTER_BRANCH_SQUELCH_WARNING = "1"
git config --local user.name $N
git config --local user.email $E
git filter-branch -f --env-filter "" --msg-filter "grep -v '^Co-authored-by: Manus <dev-agent@manus.ai>$' || true" master 2>&1 | Select-Object -Last 5
git update-ref -d refs/original/refs/heads/master
"--- result"
git log --format="%h | %an <%ae> | C:%cn <%ce> | %s" | Group-Object { ($_ -split '\|')[0] } | Select Count, Name
"--- trailers left:"
(git log --format=%B | Select-String "Co-authored-by" | Measure).Count
git status --short
