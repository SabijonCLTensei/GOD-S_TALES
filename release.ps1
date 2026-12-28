param(
    [string]$Version = "v2.3.9",
    [string]$Message = "Automated release update with APK build workflow"
)

$ErrorActionPreference = "Stop"

Write-Host "=== GOD'S TALES Automated Release Tool ===" -ForegroundColor Cyan
Write-Host "Target Version: $Version" -ForegroundColor Yellow

$branch = git branch --show-current
if ($LASTEXITCODE -ne 0) {
    throw "Unable to determine the current branch."
}
if ($branch -ne "main") {
    throw "Release from the main branch; current branch is '$branch'."
}

$stagedChanges = @(git diff --cached --name-only)
if ($LASTEXITCODE -ne 0) {
    throw "Unable to inspect staged changes."
}
if ($stagedChanges.Count -eq 0) {
    throw "Stage the intended release changes before running this script."
}

$unstagedChanges = @(git diff --name-only)
if ($LASTEXITCODE -ne 0) {
    throw "Unable to inspect unstaged changes."
}
$untrackedFiles = @(git ls-files --others --exclude-standard)
if ($LASTEXITCODE -ne 0) {
    throw "Unable to inspect untracked files."
}
if ($unstagedChanges.Count -gt 0 -or $untrackedFiles.Count -gt 0) {
    throw "Commit or remove unstaged and untracked changes before releasing."
}

$existingTag = @(git tag --list $Version)
if ($LASTEXITCODE -ne 0) {
    throw "Unable to inspect local tags."
}
if ($existingTag.Count -gt 0) {
    throw "Tag '$Version' already exists; refusing to replace it."
}

git commit -m "$Message ($Version)"
if ($LASTEXITCODE -ne 0) {
    throw "The release commit failed."
}

git tag -a $Version -m "$Version"
if ($LASTEXITCODE -ne 0) {
    throw "Creating tag '$Version' failed."
}

git push origin main $Version
if ($LASTEXITCODE -ne 0) {
    throw "Pushing the release failed; no remote refs were overwritten."
}

Write-Host "Successfully pushed main and tag $Version." -ForegroundColor Cyan
Write-Host "GitHub Actions will build the Android APK and create the release." -ForegroundColor Yellow
