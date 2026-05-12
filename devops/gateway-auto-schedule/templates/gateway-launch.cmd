@echo off
rem Hermes Agent Gateway - Messaging Platform Integration
rem Uses pythonw.exe for no console window (DO NOT use python.exe)
cd /d C:\Users\<user>\AppData\Local\hermes\hermes-agent
set "HERMES_HOME=C:\Users\<user>\.hermes"
set "PYTHONIOENCODING=utf-8"
set "HERMES_GATEWAY_DETACHED=1"
set "VIRTUAL_ENV=C:\Users\<user>\AppData\Local\Programs\Python"
C:\Users\<user>\AppData\Local\Programs\Python\Python311\pythonw.exe -m hermes_cli.main gateway run --replace
