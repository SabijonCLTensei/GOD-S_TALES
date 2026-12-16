param(
    [string]$Version = "v2.1.1",
    [string]$Message = "Automated release update with APK build workflow"
)

Write-Host "=== GOD'S TALES Automated Release Tool ===" -ForegroundColor Cyan
Write-Host "Target Version: $Version" -ForegroundColor Yellow

git add .
Write-Host "Changes staged." -ForegroundColor Green

git commit -m "$Message ($Version)"
Write-Host "Changes committed." -ForegroundColor Green

# Remove local tag if exists and recreate
git tag -d $Version 2>$null
git tag $Version
Write-Host "Git tag $Version created." -ForegroundColor Green

git branch -M main
git push origin main --tags --force
Write-Host "Successfully pushed code and tags to https://github.com/SabijonCLTensei/GOD-S_TALES" -ForegroundColor Cyan
Write-Host "GitHub Actions will now automatically build the Android APK and attach it to release $Version!" -ForegroundColor Yellow
