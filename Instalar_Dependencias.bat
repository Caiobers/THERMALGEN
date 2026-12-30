@echo off
title Instalação - ThermalGen
echo ====================================================
echo             INSTALANDO THERMALGEN
echo ====================================================
echo.
echo Verificando Node.js...
node -v >nul 2>&1
IF %ERRORLEVEL% NEQ 0 (
    echo [ERRO] O Node.js nao esta instalado ou nao esta no PATH.
    echo Por favor, instale o Node.js antes de continuar.
    pause
    exit /b 1
)

echo Verificando Python...
REM O comando "python" pode ser so o atalho da Microsoft Store; nesse caso o "py" funciona.
set "PYTHON="
python -c "import sys" >nul 2>&1 && set "PYTHON=python"
if not defined PYTHON py -c "import sys" >nul 2>&1 && set "PYTHON=py"
IF NOT DEFINED PYTHON (
    echo [ERRO] O Python nao esta instalado ou nao esta no PATH.
    echo Por favor, instale o Python marcando "Add Python to PATH" antes de continuar.
    pause
    exit /b 1
)

set "FALHOU="
echo.
echo [1/3] Instalando dependencias do Servidor (Backend)...
cd backend
call npm install || set "FALHOU=1"
echo Instalando biblioteca de Automacao Word (pywin32)...
%PYTHON% -m pip install pywin32 lxml || set "FALHOU=1"
cd ..

echo.
echo [2/3] Instalando dependencias da Interface (Frontend)...
cd frontend
call npm install || set "FALHOU=1"
cd ..

echo.
echo [3/3] Instalando scripts da raiz...
call npm install || set "FALHOU=1"

if defined FALHOU (
    echo.
    echo [ERRO] Alguma instalacao falhou. Veja as mensagens acima, confira a internet
    echo e rode este arquivo de novo.
    pause
    exit /b 1
)

echo.
echo ====================================================
echo    INSTALACAO CONCLUIDA COM SUCESSO!
echo ====================================================
echo.
echo Agora voce pode dar um duplo clique em "Iniciar_ThermalGen.bat" 
echo para rodar o sistema sempre que precisar.
echo.
pause
