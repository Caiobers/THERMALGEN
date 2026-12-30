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
    exit /b
)

echo Verificando Python...
python --version >nul 2>&1
IF %ERRORLEVEL% NEQ 0 (
    echo [ERRO] O Python nao esta instalado ou nao esta no PATH.
    echo Por favor, instale o Python marcando "Add Python to PATH" antes de continuar.
    pause
    exit /b
)

echo.
echo [1/3] Instalando dependencias do Servidor (Backend)...
cd backend
call npm install
echo Instalando biblioteca de Automacao Word (pywin32)...
python -m pip install pywin32 lxml
cd ..

echo.
echo [2/3] Instalando dependencias da Interface (Frontend)...
cd frontend
call npm install
cd ..

echo.
echo [3/3] Instalando scripts da raiz...
call npm install

echo.
echo ====================================================
echo    INSTALACAO CONCLUIDA COM SUCESSO!
echo ====================================================
echo.
echo Agora voce pode dar um duplo clique em "Iniciar_ThermalGen.bat" 
echo para rodar o sistema sempre que precisar.
echo.
pause
