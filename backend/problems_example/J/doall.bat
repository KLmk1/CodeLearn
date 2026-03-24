rem   *** validation ***
call scripts\run-validator-tests.bat
call scripts\run-checker-tests.bat

rem    *** 1 ***
md 1
call scripts\gen-answer.bat 1\01 1\01.a "1" ""
call scripts\gen-answer.bat 1\02 1\02.a "1" ""
call scripts\gen-answer.bat 1\03 1\03.a "1" ""
call scripts\gen-answer.bat 1\04 1\04.a "1" ""
call scripts\gen-answer.bat 1\05 1\05.a "1" ""

rem    *** tests ***

