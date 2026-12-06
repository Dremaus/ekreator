@echo off
setlocal
cd /d "%~dp0"

if not "%EKREATOR_ADMIN_PIN%"=="" goto havepin
for /f "delims=" %%i in ('node -e "console.log(Math.floor(100000+Math.random()*900000))"') do set "EKREATOR_ADMIN_PIN=%%i"
echo Wygenerowany PIN administratora: %EKREATOR_ADMIN_PIN%
echo Zmien go pozniej przez EKREATOR_ADMIN_PIN.
echo.

:havepin
if "%EKREATOR_DATA%"=="" set "EKREATOR_DATA=./data"
if "%SKILL_MASTER_DIR%"=="" if exist "%~dp0..\Skill-Master\catalog\skills.json" set "SKILL_MASTER_DIR=%~dp0..\Skill-Master"
if "%NVIDIA_API_KEY%"=="" if exist "%~dp0nvidia.key" for /f "usebackq delims=" %%k in ("%~dp0nvidia.key") do set "NVIDIA_API_KEY=%%k"
if not exist "%EKREATOR_DATA%\projects\panel-demo\forge.json" (
  node scripts\seed-demo.mjs
  echo.
)

echo Startuje eKreator...
node server.mjs
