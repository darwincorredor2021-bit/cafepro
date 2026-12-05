@echo off
echo ==============================================
echo   CafePro - iniciando el backend
echo ==============================================
cd /d "%~dp0cafepro-backend"

if not exist ".env" (
  echo.
  echo No existe el archivo .env. Se crea a partir de env.example...
  copy env.example .env >nul
  echo.
  echo SIGUIENTE PASO: abre cafepro-backend\.env, escribe tu contrasena de MySQL
  echo en DB_PASSWORD, guarda el archivo y ejecuta este atajo de nuevo.
  echo ^(Recuerda crear antes la base de datos con cafepro-backend\sql\schema.sql^)
  echo.
  pause
  exit /b
)

if not exist "node_modules" (
  echo Instalando dependencias, espera un momento...
  call npm install
)

echo.
echo Iniciando el servidor en http://localhost:3000 ...
call npm start
pause
