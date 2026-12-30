@echo off
cd /d "%~dp0"
where py >nul 2>&1 || (echo Instale Python 3.11 ou 3.12 de python.org e tente novamente. & pause & exit /b 1)
if not exist ".vision-env\Scripts\python.exe" py -3 -m venv .vision-env
if errorlevel 1 exit /b 1
".vision-env\Scripts\python.exe" -m pip install "transformers>=4.50,<5" "torch>=2.6,<3" "torchvision>=0.21,<1" Pillow
if errorlevel 1 (pause & exit /b 1)
".vision-env\Scripts\python.exe" comic_vision.py
pause
