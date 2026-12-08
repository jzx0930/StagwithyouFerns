@echo off
chcp 65001 >nul
rem 建立 Windows 排程:每週日晚上 9 點自動備份一次(那個時間電腦要開著;沒開就等下週,或自己雙擊 backup_private.bat)
schtasks /Create /SC WEEKLY /D SUN /ST 21:00 /TN "StagwithyouFerns 私人資料備份" /TR "powershell -NoProfile -ExecutionPolicy Bypass -File \"%~dp0backup_private.ps1\" -Quiet" /F
if errorlevel 1 (echo 建立排程失敗) else (echo 已建立排程:每週日 21:00 自動備份。要取消:到「工作排程器」刪除「StagwithyouFerns 私人資料備份」)
pause
