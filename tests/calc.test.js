import test from 'node:test';
import assert from 'node:assert/strict';
import { press, evaluate, prettyExpr, hasOperator } from '../js/calc.js';

const type = (keys) => [...keys].reduce(press, '');

test('優先順序：先乘除後加減', () => {
  assert.equal(evaluate('1000×3+500').value, 3500);
  assert.equal(evaluate('2+3×4').value, 14);
  assert.equal(evaluate('10−4÷2').value, 8);
  assert.equal(evaluate('8÷4÷2').value, 1);
  assert.equal(evaluate('10−3−2').value, 5);
});

test('小數與浮點誤差', () => {
  assert.equal(evaluate('0.1+0.2').value, 0.3);
  assert.equal(evaluate('1.5×2').value, 3);
});

test('除以 0 回傳錯誤', () => {
  assert.equal(evaluate('5÷0').error, '無法除以 0');
});

test('尾端運算子時以前面的式子預覽', () => {
  assert.equal(evaluate('12+').value, 12);
  assert.equal(evaluate('12.').value, 12);
  assert.equal(evaluate('').value, null);
});

test('鍵盤輸入規則', () => {
  assert.equal(type('12+×3'), '12×3');          // 連按運算子取代
  assert.equal(type('1..2'), '1.2');            // 小數點只能一個
  assert.equal(type('.5'), '0.5');
  assert.equal(type('007'), '7');               // 去前導 0
  assert.equal(type('+5'), '5');                // 開頭不能 + 
  assert.equal(type('−5+2'), '−5+2');           // 開頭可負號
  assert.equal(evaluate('−5+2').value, -3);
  assert.equal(press('123', '⌫'), '12');
  assert.equal(press('123', 'AC'), '');
});

test('位數上限', () => {
  assert.equal(type('1234567890123456789').length, 15);
});

test('千分位與運算子判斷', () => {
  assert.equal(prettyExpr('1234567.89×1000'), '1,234,567.89×1,000');
  assert.equal(hasOperator('−5'), false);
  assert.equal(hasOperator('−5+1'), true);
  assert.equal(hasOperator('5−1'), true);
});
