@echo off
rem Stops local PostgreSQL. (Close the start-local window to stop the Laravel server.)
"G:\pgsql-local\pgsql\bin\pg_ctl.exe" -D "G:\pgsql-local\data" stop -m fast
pause
