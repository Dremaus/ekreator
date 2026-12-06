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
if not exist "%EKREATOR_DATA%\projects\panel-demo\forge.json" (
  node scripts\seed-demo.mjs
  echo.
)

echo Startuje eKreator...
node server.mjs
