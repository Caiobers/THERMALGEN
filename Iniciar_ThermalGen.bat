@echo off
title ThermalGen - Sistema
echo ====================================================
echo             INICIANDO THERMALGEN v2
echo ====================================================
echo.
echo O navegador abrira automaticamente em alguns segundos.
echo.
echo [ATENCAO] Mantenha esta janela preta aberta. 
echo Para desligar o sistema, basta fechar esta janela.
echo.
start "" http://localhost:5173
npm run dev
pause
