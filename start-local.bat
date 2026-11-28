@echo off
rem Starts local PostgreSQL (if not already running) and the Laravel dev server.
set PGBIN=G:\pgsql-local\pgsql\bin
set PGDATA=G:\pgsql-local\data
set PHP=G:\Wamp\bin\php\php8.4.28\php.exe
set APP=G:\Wamp\www\ghanaWorks

echo Checking PostgreSQL...
"%PGBIN%\pg_ctl.exe" -D "%PGDATA%" status >nul 2>&1
if errorlevel 1 (
    echo Starting PostgreSQL...
    "%PGBIN%\pg_ctl.exe" -D "%PGDATA%" -l "G:\pgsql-local\pg.log" -w start >nul 2>&1
) else (
    echo PostgreSQL already running.
)

echo Starting Laravel at http://127.0.0.1:8000  (close this window to stop it)
cd /d "%APP%"
"%PHP%" artisan serve --host=127.0.0.1 --port=8000
pause
