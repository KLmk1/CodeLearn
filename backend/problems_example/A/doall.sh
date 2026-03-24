#!/usr/bin/env bash
#   *** validation ***
scripts/run-validator-tests.sh
scripts/run-checker-tests.sh

#    *** 1 ***
echo ""
mkdir -p 1
echo "Generating answer for test #1"
scripts/gen-answer.sh 1/01 1/01.a "1" ""
echo ""
echo "Generating answer for test #2"
scripts/gen-answer.sh 1/02 1/02.a "1" ""
echo ""
echo "Generating answer for test #3"
scripts/gen-answer.sh 1/03 1/03.a "1" ""
echo ""
echo "Generating answer for test #4"
scripts/gen-answer.sh 1/04 1/04.a "1" ""
echo ""
echo "Generating answer for test #5"
scripts/gen-answer.sh 1/05 1/05.a "1" ""
echo ""

#    *** tests ***
echo ""

