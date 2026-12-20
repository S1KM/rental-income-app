// tests/test_calculator_widget.js
// Verifies Floating Standard & Rental/GST Calculator UI, CSP-safe parser, tax shortcuts & proration math.

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

console.log('=== Testing Floating Standard & Rental/GST Calculator Widget ===');

const html = fs.readFileSync(path.resolve(__dirname, '../index.html'), 'utf8');

[
  'headerCalculatorBtn',
  'quickCalculatorPanel',
  'calcTabStandardBtn',
  'calcTabRentalBtn',
  'calcModeStandard',
  'calcModeRental',
  'calcExpressionDisplay',
  'calcResultDisplay',
  'calcTaxBreakdownDisplay',
  'calcEqualsBtn',
  'calcHistoryList',
  'calcRentInput',
  'calcDaysInput',
  'calcCycleDaysInput',
  'calcGstPctInput',
  'calcTdsPctInput',
  'calcEscPctInput',
  'calcOutNetPayable'
].forEach((id) => {
  assert.ok(html.includes(`id="${id}"`), `Missing calculator DOM element #${id}`);
});
console.log('✓ 1. All calculator DOM controls verified in index.html');

const storage = {};
const elements = {};
function makeEl(id, tag = 'div') {
  return {
    id,
    tagName: tag.toUpperCase(),
    value: id === 'calcRentInput' ? '60000' : id === 'calcDaysInput' ? '15' : id === 'calcCycleDaysInput' ? '30' : id === 'calcGstPctInput' ? '18' : id === 'calcTdsPctInput' ? '10' : id === 'calcEscPctInput' ? '10' : '',
    checked: false,
    className: '',
    textContent: '',
    innerHTML: '',
    style: {},
    dataset: {},
    children: [],
    classList: {
      _set: new Set(id === 'quickCalculatorPanel' || id === 'calcModeRental' || id.includes('Modal') ? ['hidden'] : []),
      add(...c) { c.forEach((x) => this._set.add(x)); },
      remove(...c) { c.forEach((x) => this._set.delete(x)); },
      contains(c) { return this._set.has(c); },
      toggle(c, force) {
        if (typeof force === 'boolean') {
          if (force) this._set.add(c); else this._set.delete(c);
          return force;
        }
        if (this._set.has(c)) { this._set.delete(c); return false; }
        this._set.add(c); return true;
      }
    },
    addEventListener() {},
    setAttribute(k, v) { this[k] = v; },
    getAttribute(k) { return this[k] || null; },
    closest() { return null; },
    appendChild(child) { this.children.push(child); return child; },
    querySelector() { return null; },
    querySelectorAll() { return []; }
  };
}

const domListeners = [];
const sandbox = {
  window: {},
  document: {
    getElementById: (id) => (elements[id] || (elements[id] = makeEl(id))),
    createElement: (tag) => makeEl('el_' + tag, tag),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    body: makeEl('body')
  },
  localStorage: {
    getItem: (k) => (k in storage ? storage[k] : null),
    setItem: (k, v) => { storage[k] = String(v); },
    removeItem: (k) => { delete storage[k]; },
    clear: () => { Object.keys(storage).forEach((k) => delete storage[k]); }
  },
  console,
  setTimeout: (fn) => fn(),
  clearTimeout: () => {},
  setInterval: () => 1,
  clearInterval: () => {},
  alert: () => {},
  confirm: () => true,
  prompt: () => ''
};
sandbox.window = sandbox;
sandbox.window.addEventListener = (ev, cb) => {
  if (ev === 'DOMContentLoaded') domListeners.push(cb);
};

const sStart = html.indexOf('<script>');
const sEnd = html.indexOf('</script>', sStart);
vm.createContext(sandbox);
vm.runInContext(html.slice(sStart + 8, sEnd), sandbox);
domListeners.forEach((fn) => fn());

// 2. Test CSP-safe mathematical expression parser
assert.strictEqual(sandbox.evaluateCalculatorExpression('12000 * 12 + 5000'), 149000);
assert.strictEqual(sandbox.evaluateCalculatorExpression('(45000 + 5000) × 1.18'), 59000);
assert.strictEqual(sandbox.evaluateCalculatorExpression('59000 ÷ 1.18'), 50000);
assert.strictEqual(sandbox.evaluateCalculatorExpression('100000 * 18%'), 18000);
assert.throws(() => sandbox.evaluateCalculatorExpression('500 / 0'), /divide by 0/i);
assert.throws(() => sandbox.evaluateCalculatorExpression('alert(1)'), /Invalid expression/i);
console.log('✓ 2. CSP-safe expression parser verified (BODMAS, parentheses, %, div-by-0 & injection blocked)');

// 3. Test Interactive Keypad, 1-Tap Rental Shortcuts & Memory
assert.strictEqual(sandbox.toggleQuickCalculator(), true, 'toggleQuickCalculator should open panel');
assert.strictEqual(elements.quickCalculatorPanel.classList.contains('hidden'), false);

sandbox.calcClear();
sandbox.calcInput('50000');
assert.strictEqual(sandbox.calcQuickRentalTransform('add_gst'), 59000, '+18% GST on 50,000 must equal 59,000');
assert.strictEqual(sandbox.calcQuickRentalTransform('remove_gst'), 50000, 'Base (-GST) on 59,000 must return 50,000');
assert.strictEqual(sandbox.calcQuickRentalTransform('minus_tds'), 45000, '-10% TDS on 50,000 must equal 45,000');
assert.strictEqual(sandbox.calcQuickRentalTransform('add_esc'), 49500, '+10% Escalation on 45,000 must equal 49,500');

// 3b. Verify Sec 194-I TDS-on-Base deduction after +18% GST (and reverse order) + breakdown display
sandbox.calcClear();
sandbox.calcInput('100');
assert.strictEqual(sandbox.calcQuickRentalTransform('add_gst'), 118, '100 + 18% GST must equal 118');
assert.strictEqual(sandbox.calcQuickRentalTransform('minus_tds'), 108, 'Base 100 + 18 GST − 10% TDS on Base (10) must equal 108 (NOT 106.2)');
assert.ok(elements.calcTaxBreakdownDisplay.textContent.includes('100'), 'Breakdown must show Base ₹100');
assert.ok(elements.calcTaxBreakdownDisplay.textContent.includes('18'), 'Breakdown must show GST ₹18');
assert.ok(elements.calcTaxBreakdownDisplay.textContent.includes('10'), 'Breakdown must show TDS ₹10 on Base');

sandbox.calcClear();
sandbox.calcInput('50000');
assert.strictEqual(sandbox.calcQuickRentalTransform('add_gst'), 59000, 'Step 1: 50,000 + 18% GST = 59,000');
assert.strictEqual(sandbox.calcQuickRentalTransform('minus_tds'), 54000, 'Step 2: -10% TDS must deduct ₹5,000 on Base ₹50,000 (59,000 - 5,000 = 54,000, NOT 53,100)');
assert.ok(elements.calcTaxBreakdownDisplay.textContent.includes('50,000'), 'Breakdown must show Base value ₹50,000');
assert.ok(elements.calcTaxBreakdownDisplay.textContent.includes('9,000'), 'Breakdown must show GST ₹9,000');
assert.ok(elements.calcTaxBreakdownDisplay.textContent.includes('5,000'), 'Breakdown must show TDS ₹5,000 deducted on Base');

sandbox.calcClear();
sandbox.calcInput('50000');
assert.strictEqual(sandbox.calcQuickRentalTransform('minus_tds'), 45000, 'Direct -10% TDS on base 50,000 = 45,000');
assert.strictEqual(sandbox.calcQuickRentalTransform('add_gst'), 54000, 'Adding +18% GST after TDS still applies GST on Base 50,000 -> 54,000');

// Restore 49,500 for memory test
sandbox.calcClear();
sandbox.calcInput('49500');
sandbox.calcEvaluate();

sandbox.calcMemoryAction('MC');
sandbox.calcMemoryAction('M+');
sandbox.calcClear();
sandbox.calcMemoryAction('MR');
assert.strictEqual(elements.calcResultDisplay.textContent, '49,500');
console.log('✓ 3. Standard keypad, 1-tap GST/TDS-on-Base/Escalation shortcuts, breakdown display & Memory verified');

// 4. Test Rental & GST Quick Calculator Mode (Rent=60,000, Days=15/30 -> Prorated=30,000, GST 18%=5,400, TDS 10%=3,000, Net=32,400, Esc 10%=66,000)
sandbox.setCalculatorMode('rental');
assert.strictEqual(elements.calcModeRental.classList.contains('hidden'), false);
const rentalRes = sandbox.computeRentalQuickCalc();
assert.strictEqual(rentalRes.proratedRent, 30000);
assert.strictEqual(rentalRes.gstAmount, 5400);
assert.strictEqual(rentalRes.grossTotal, 35400);
assert.strictEqual(rentalRes.tdsAmount, 3000);
assert.strictEqual(rentalRes.netPayable, 32400);
assert.strictEqual(rentalRes.escalatedRent, 66000);
console.log('✓ 4. Rental & GST Quick Calculator verified (Proration, CGST+SGST, Sec 194-I TDS, Net Payable & Escalation)');

console.log('\n✅ ALL CALCULATOR WIDGET TESTS PASSED 100%!');
