param(
    [string]$Version = "v2.1.0",
    [string]$Message = "Automated release update for GOD'S TALES"
)

Write-Host "=== GOD'S TALES Automated Release Tool ===" -ForegroundColor Cyan
Write-Host "Target Version: $Version" -ForegroundColor Yellow

git add .
Write-Host "Changes staged." -ForegroundColor Green

git commit -m "$Message ($Version)"
Write-Host "Changes committed." -ForegroundColor Green

git tag $Version
Write-Host "Git tag $Version created." -ForegroundColor Green

# Ensure branch is main and push
git branch -M main
git push -u origin main --tags
Write-Host "Successfully pushed code and tags to https://github.com/SabijonCLTensei/GOD-S_TALES" -ForegroundColor Cyan
